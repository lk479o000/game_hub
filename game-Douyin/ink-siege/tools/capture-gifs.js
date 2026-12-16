/**
 * 生成四段测试动态图（GIF）：新手引导 / 城池升级 / 投降变 NPC / 观战结束。
 *
 * 做法：起一个本地静态服务 + headless Chrome，用 CDP 逐帧截屏，
 * 再用 ffmpeg 合成调色板 GIF。产物写到 screenshots/gif/*.gif。
 *
 * 用法：node tools/capture-gifs.js
 * 前置：/opt/google/chrome/chrome（或 CHROME_BIN）、ffmpeg。
 */
'use strict';

var fs = require('fs');
var path = require('path');
var http = require('http');
var childProcess = require('child_process');

var ROOT = path.join(__dirname, '..');
var OUT = path.join(ROOT, 'screenshots', 'gif');
var TMP = path.join('/tmp', 'ink-siege-gif-' + process.pid);
var PORT = Number(process.env.PORT || 8159);
var CDP_PORT = Number(process.env.CDP_PORT || 9449);
var CHROME = process.env.CHROME_BIN || '/opt/google/chrome/chrome';
var FPS = 10;

var server = null, chrome = null, ws = null, msgId = 0, pending = {};

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function mimeFor(file) {
  if (/\.html$/.test(file)) return 'text/html; charset=utf-8';
  if (/\.js$/.test(file)) return 'application/javascript; charset=utf-8';
  if (/\.json$/.test(file)) return 'application/json; charset=utf-8';
  if (/\.wav$/.test(file)) return 'audio/wav';
  if (/\.png$/.test(file)) return 'image/png';
  return 'application/octet-stream';
}

function startServer() {
  return new Promise(function (resolve, reject) {
    server = http.createServer(function (req, res) {
      var urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      if (urlPath === '/') urlPath = '/index.html';
      var file = path.join(ROOT, urlPath);
      if (file.indexOf(ROOT) !== 0 || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'Content-Type': mimeFor(file), 'Cache-Control': 'no-store' });
      res.end(fs.readFileSync(file));
    });
    server.on('error', reject);
    server.listen(PORT, '127.0.0.1', resolve);
  });
}

function waitHttp(url, tries) {
  tries = tries || 0;
  return fetch(url).then(function (res) {
    if (res.ok) return true;
    if (tries > 60) throw new Error('未就绪 ' + url);
    return sleep(120).then(function () { return waitHttp(url, tries + 1); });
  }).catch(function () {
    if (tries > 60) throw new Error('未就绪 ' + url);
    return sleep(120).then(function () { return waitHttp(url, tries + 1); });
  });
}

function launchChrome() {
  var args = [
    '--headless=new',
    '--remote-debugging-port=' + CDP_PORT,
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    '--force-device-scale-factor=2',
    '--window-size=390,844',
    '--user-data-dir=' + path.join(TMP, 'chrome'),
    '--autoplay-policy=no-user-gesture-required',
    'about:blank'
  ];
  chrome = childProcess.spawn(CHROME, args, { stdio: 'ignore' });
  return waitHttp('http://127.0.0.1:' + CDP_PORT + '/json/version');
}

function cdp(method, params) {
  return new Promise(function (resolve, reject) {
    var id = ++msgId;
    pending[id] = { resolve: resolve, reject: reject };
    ws.send(JSON.stringify({ id: id, method: method, params: params || {} }));
  });
}

function connect() {
  return fetch('http://127.0.0.1:' + CDP_PORT + '/json/list').then(function (r) { return r.json(); }).then(function (list) {
    var target = null;
    for (var i = 0; i < list.length; i++) if (list[i].type === 'page') { target = list[i]; break; }
    if (!target) throw new Error('没有 page target');
    return new Promise(function (resolve, reject) {
      ws = new WebSocket(target.webSocketDebuggerUrl);
      ws.onopen = function () { resolve(); };
      ws.onerror = function (e) { reject(e); };
      ws.onmessage = function (evt) {
        var msg = JSON.parse(evt.data);
        if (msg.id && pending[msg.id]) {
          var p = pending[msg.id];
          delete pending[msg.id];
          if (msg.error) p.reject(new Error(msg.error.message));
          else p.resolve(msg.result);
        }
      };
    });
  });
}

function evaluate(expr) {
  return cdp('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }).then(function (r) {
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception ? r.exceptionDetails.exception.description : r.exceptionDetails.text);
    return r.result.value;
  });
}

async function tap(x, y) {
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: x, y: y, button: 'left', buttons: 1, clickCount: 1 });
  await sleep(36);
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x, y: y, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(90);
}

var seq = 0;
async function grab(dir) {
  var r = await cdp('Page.captureScreenshot', { format: 'png' });
  var name = 'f' + String(seq++).padStart(4, '0') + '.png';
  fs.writeFileSync(path.join(dir, name), Buffer.from(r.data, 'base64'));
}

/** 录一段：ms 毫秒内按 FPS 截帧，中途可执行一次 action。 */
async function record(dir, ms, actionAt, action) {
  var frames = Math.max(2, Math.round(ms / 1000 * FPS));
  var fired = false;
  for (var i = 0; i < frames; i++) {
    if (!fired && actionAt !== undefined && i >= Math.round(actionAt / 1000 * FPS)) {
      fired = true;
      if (action) await action();
    }
    await grab(dir);
    await sleep(1000 / FPS);
  }
}

function gif(dir, name) {
  fs.mkdirSync(OUT, { recursive: true });
  var out = path.join(OUT, name + '.gif');
  var args = [
    '-y', '-framerate', String(FPS), '-i', path.join(dir, 'f%04d.png'),
    '-vf', 'scale=390:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128[p];[s1][p]paletteuse=dither=bayer',
    '-loop', '0', out
  ];
  childProcess.execFileSync('ffmpeg', args, { stdio: 'ignore' });
  var kb = Math.round(fs.statSync(out).size / 1024);
  console.log('  ' + path.relative(ROOT, out) + '  ' + kb + ' KB');
  return out;
}

/**
 * 采集旁车：写下当前帧的城池屏幕坐标与「外圈直径」（CSS px）。
 * GIF 抽帧测量（tools/measure-scale.js 模式 B）用它把城盘里的墨块排除掉，
 * 剩下的墨块才是兵，才能在不看代码的情况下量出「兵 / 城」的真实比值。
 */
async function writeMeta(name) {
  var meta = await evaluate('(function(){var a=window.__IS_APP__;var b=a.battle;if(!b)return null;' +
    'var f=a.hudLay().field;var r=Math.max(4.5,b.cityR*f.scale);' +
    'var sz=window.InkSiege.Field.sizesFor(a.platform,r,r<13,a.artStyleId);' +
    'var cs=b.cities.map(function(c){return {x:+(f.ox+c.x*f.scale).toFixed(1),' +
    'y:+(f.oy+c.y*f.scale).toFixed(1),d:+sz.cityD.toFixed(1)};});' +
    'return {vw:a.w,vh:a.h,cities:cs,field:{x:(f.ox||f.x||0),y:(f.oy||f.y||0),w:f.w,h:f.h}};})()');
  if (meta) fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify(meta));
}

(async function main() {
  fs.mkdirSync(TMP, { recursive: true });
  await startServer();
  await launchChrome();
  await connect();
  await cdp('Page.enable');
  await cdp('Runtime.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Page.navigate', { url: 'http://127.0.0.1:' + PORT + '/index.html' });
  await sleep(1200);
  for (var t = 0; t < 40; t++) {
    if (await evaluate('!!window.__IS_APP__')) break;
    await sleep(200);
  }
  await evaluate('(function(){var a=window.__IS_APP__;a.screen="home";return true;})()');

  /* 1. 新手引导：选兵 → 下令 → 跳过 */
  console.log('[1/4] 新手引导');
  var d1 = path.join(TMP, 'guide'); fs.mkdirSync(d1, { recursive: true });
  seq = 0;
  await evaluate('(function(){var a=window.__IS_APP__;a.save.data.guideDone=false;a.levelId=1;a.startLevel(1);return true;})()');
  await record(d1, 1200);
  var sel = await evaluate('(function(){var a=window.__IS_APP__;var u=a.battle.units.filter(function(x){return x.faction===0;})[0];' +
    'var f=a.hudLay().field;return {x:f.ox+u.x*f.scale,y:f.oy+u.y*f.scale};})()');
  await record(d1, 1600, 200, async function () { await tap(sel.x, sel.y); });
  var gskip = await evaluate('(function(){var r=window.InkSiege.Guide.skipRect(window.__IS_APP__.w,window.__IS_APP__.h,24);' +
    'return {x:r.x+r.w/2,y:r.y+r.h/2};})()');
  await record(d1, 1000, 300, async function () { await tap(gskip.x, gskip.y); });
  await writeMeta('01-tutorial');
  gif(d1, '01-tutorial');

  /* 2. 城池升级：人口满自动升（层级圈 + 人口条清零 + 飘字） */
  console.log('[2/4] 城池升级');
  var d2 = path.join(TMP, 'upgrade'); fs.mkdirSync(d2, { recursive: true });
  seq = 0;
  await evaluate('(function(){var a=window.__IS_APP__;a.levelId=6;a.mapId="";a.beginBattle();' +
    'var sim=a.battle;for(var i=0;i<sim.cities.length;i++){var c=sim.cities[i];' +
    'if(c.owner===0){c.tier=0;c.maxLevel=3;c.pop=0;sim.recount();return true;}}return false;})()');
  await record(d2, 900);
  await record(d2, 2200, 200, async function () {
    await evaluate('(function(){var a=window.__IS_APP__;var sim=a.battle;' +
      'for(var i=0;i<sim.cities.length;i++){var c=sim.cities[i];if(c.owner===0){' +
      'sim.addPop(c,' + 'window.InkSiege.Config.RULE.popNeed[0]' + ',0);return true;}}return false;})()');
  });
  await writeMeta('02-city-upgrade');
  gif(d2, '02-city-upgrade');

  /* 3. 投降 → 无主 NPC 城 */
  console.log('[3/4] 投降变 NPC 城');
  var d3 = path.join(TMP, 'surrender'); fs.mkdirSync(d3, { recursive: true });
  seq = 0;
  await evaluate('(function(){var a=window.__IS_APP__;a.levelId=6;a.mapId="";a.beginBattle();return true;})()');
  await record(d3, 900);
  await record(d3, 3400, 150, async function () { await evaluate('window.__IS_APP__.doSurrender()'); });
  await writeMeta('03-surrender-npc');
  gif(d3, '03-surrender-npc');

  /* 4. 观战 → 剩余玩家全灭立即收尾 */
  console.log('[4/4] 观战结束');
  var d4 = path.join(TMP, 'spectate'); fs.mkdirSync(d4, { recursive: true });
  seq = 0;
  await evaluate('(function(){var a=window.__IS_APP__;if(!a.battle||a.battle.status==="running"){a.levelId=6;a.mapId="";a.beginBattle();}' +
    'var b=a.battle;if(b.status==="running")b.surrender(0);b.spectate();a.resultInfo=null;a.modal=null;a.paused=false;return true;})()');
  await record(d4, 2400);
  await record(d4, 2400, 600, async function () {
    await evaluate('(function(){var a=window.__IS_APP__;var s=a.battle;for(var f=1;f<s.factions.length;f++)s.factions[f].alive=false;return true;})()');
  });
  await writeMeta('04-spectate-end');
  gif(d4, '04-spectate-end');

  console.log('\nGIF 目录：' + OUT);
  try { ws.close(); } catch (e) { /* ignore */ }
  if (chrome) chrome.kill('SIGKILL');
  if (server) server.close();
  process.exit(0);
})().catch(function (e) {
  console.error('GIF 采集失败：', e && e.stack || e);
  try { ws.close(); } catch (err) { /* ignore */ }
  if (chrome) chrome.kill('SIGKILL');
  if (server) server.close();
  process.exit(1);
});
