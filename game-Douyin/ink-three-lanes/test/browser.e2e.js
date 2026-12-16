/**
 * 浏览器端到端 + 截图断言（零第三方依赖，直接走 Chrome DevTools Protocol）。
 *
 * 覆盖：题名 → 开始 → 拖动 → 调试面板刷道具 → 打碎增益 → 三皮肤切换数值不变
 *       → 暴击飘字 → 三皮肤同尺寸定格 → 结算 → Mock 广告复活 → 再来一局 → 360×640。
 * 产物：screenshots/*.png + battle-clip.gif（ffmpeg）。
 * 用法：node test/browser.e2e.js
 * 前置：本机有 /opt/google/chrome/chrome（或 CHROME_BIN 指定）。
 */
'use strict';

var fs = require('fs');
var path = require('path');
var http = require('http');
var crypto = require('crypto');
var childProcess = require('child_process');

var ROOT = path.join(__dirname, '..');
var SHOTS = path.join(ROOT, 'screenshots');
var PORT = Number(process.env.PORT || 8166);
var CDP_PORT = Number(process.env.CDP_PORT || 9452);
var CHROME = process.env.CHROME_BIN || '/opt/google/chrome/chrome';
var BASE = 'http://127.0.0.1:' + PORT + '/index.html';

var passed = 0;
var failed = 0;
var pageErrors = [];
var shots = {};
var server = null;
var chrome = null;
var ws = null;
var msgId = 0;
var pending = {};
var chromeProfile = '/tmp/ink-lanes-chrome-' + process.pid;

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function check(name, cond, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail === undefined ? '' : ' | ' + JSON.stringify(detail))); }
}

function mimeFor(file) {
  if (/\.html$/.test(file)) return 'text/html; charset=utf-8';
  if (/\.js$/.test(file)) return 'application/javascript; charset=utf-8';
  if (/\.json$/.test(file)) return 'application/json; charset=utf-8';
  if (/\.png$/.test(file)) return 'image/png';
  if (/\.gif$/.test(file)) return 'image/gif';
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
      fs.createReadStream(file).pipe(res);
    });
    server.on('error', reject);
    server.listen(PORT, '127.0.0.1', resolve);
  });
}

function launchChrome() {
  return new Promise(function (resolve, reject) {
    var args = [
      '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
      '--hide-scrollbars', '--mute-audio', '--no-first-run', '--disable-extensions',
      '--remote-debugging-port=' + CDP_PORT,
      '--user-data-dir=' + chromeProfile,
      '--window-size=390,844',
      'about:blank'
    ];
    chrome = childProcess.spawn(CHROME, args, { stdio: 'ignore' });
    chrome.on('error', reject);
    var tries = 0;
    (function poll() {
      tries++;
      fetch('http://127.0.0.1:' + CDP_PORT + '/json/list').then(function (res) {
        return res.json();
      }).then(function (list) {
        var page = list.filter(function (t) { return t.type === 'page'; })[0];
        if (page) resolve(page);
        else if (tries < 60) setTimeout(poll, 200);
        else reject(new Error('没有可用的页面 target'));
      }).catch(function () {
        if (tries < 60) setTimeout(poll, 200);
        else reject(new Error('Chrome CDP 未就绪'));
      });
    })();
  });
}

function connect(url) {
  return new Promise(function (resolve, reject) {
    ws = new WebSocket(url);
    ws.onopen = function () {
      resolve({
        send: function (method, params) {
          return new Promise(function (res, rej) {
            var id = ++msgId;
            pending[id] = { res: res, rej: rej, method: method };
            ws.send(JSON.stringify({ id: id, method: method, params: params || {} }));
          });
        }
      });
    };
    ws.onerror = function (e) { reject(e); };
    ws.onmessage = function (event) {
      var msg = JSON.parse(event.data);
      if (msg.id && pending[msg.id]) {
        var item = pending[msg.id];
        delete pending[msg.id];
        if (msg.error) item.rej(new Error(item.method + ': ' + JSON.stringify(msg.error)));
        else item.res(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        pageErrors.push(msg.params.exceptionDetails.text + ' ' +
          (msg.params.exceptionDetails.exception && msg.params.exceptionDetails.exception.description || ''));
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        pageErrors.push(msg.params.args.map(function (a) { return a.value || a.description || ''; }).join(' '));
      }
    };
  });
}

(async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  await startServer();
  var target = await launchChrome();
  var client = await connect(target.webSocketDebuggerUrl);
  var send = client.send;

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await setViewport(390, 844, 2);

  async function setViewport(width, height, dsf) {
    await send('Emulation.setDeviceMetricsOverride', {
      width: width, height: height, deviceScaleFactor: dsf, mobile: true
    });
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await sleep(220);
  }

  async function evaluate(expression) {
    var result = await send('Runtime.evaluate', {
      expression: expression, returnByValue: true, awaitPromise: true
    });
    if (result.exceptionDetails) {
      throw new Error('页面脚本异常: ' + JSON.stringify(result.exceptionDetails));
    }
    return result.result.value;
  }

  async function shot(name) {
    await sleep(90);
    var data = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    var file = path.join(SHOTS, name + '.png');
    fs.writeFileSync(file, Buffer.from(data.data, 'base64'));
    shots[name] = file;
    return file;
  }

  function pngSize(file) {
    var buf = fs.readFileSync(file);
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20), bytes: buf.length };
  }

  function md5(file) {
    return crypto.createHash('md5').update(fs.readFileSync(file)).digest('hex');
  }

  async function view() {
    return evaluate('window.__INK_LANES__.app.view');
  }

  async function toScreen(lx, ly) {
    var v = await view();
    return { x: lx * v.scale + v.ox, y: ly * v.scale + v.oy };
  }

  async function touch(type, x, y) {
    var points = type === 'touchEnd' ? [] : [{ x: x, y: y, id: 1, radiusX: 6, radiusY: 6, force: 1 }];
    await send('Input.dispatchTouchEvent', { type: type, touchPoints: points });
  }

  async function tapLogical(lx, ly) {
    var p = await toScreen(lx, ly);
    await touch('touchStart', p.x, p.y);
    await sleep(35);
    await touch('touchEnd', p.x, p.y);
    await sleep(110);
  }

  async function dragLogical(x1, y1, x2, y2, steps) {
    var a = await toScreen(x1, y1);
    var b = await toScreen(x2, y2);
    await touch('touchStart', a.x, a.y);
    var n = steps || 8;
    for (var i = 1; i <= n; i++) {
      var t = i / n;
      await touch('touchMove', a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
      await sleep(24);
    }
    await touch('touchEnd', b.x, b.y);
    await sleep(120);
  }

  async function waitFor(expr, timeout, label) {
    var tries = Math.ceil((timeout || 3000) / 100);
    for (var i = 0; i < tries; i++) {
      if (await evaluate(expr)) return true;
      await sleep(100);
    }
    console.log('    (等待超时: ' + label + ')');
    return false;
  }

  console.log('\n[加载]');
  await send('Page.navigate', { url: BASE });
  await waitFor('!!window.__INK_LANES__', 8000, 'app boot');
  await sleep(400);
  check('页面无启动异常', pageErrors.length === 0, pageErrors);
  check('停在题名页', await evaluate('__INK_LANES__.app.screen') === 'title');
  check('三套皮肤注册', await evaluate('InkLanes.SkinList.list.length') === 3);
  check('广告位明确标注 Mock', (await evaluate('__INK_LANES__.app.ads.short()')).indexOf('模拟广告') >= 0);
  await evaluate('(function(){var a=__INK_LANES__.app;a.meta.coins=860;a.meta.unlocked=8;a.meta.highest=7;a.meta.wins={1:2,2:1,3:1,4:1,5:1};a.saveMeta();a.setLevel(8);return true;})()');
  await sleep(150);
  await shot('01-title');
  var size = pngSize(shots['01-title']);
  check('截图尺寸 = 390×844 @2x', size.w === 780 && size.h === 1688, size);
  check('截图非空白（> 15KB）', size.bytes > 15000, size);

  console.log('\n[题名换肤]');
  var title = await evaluate('InkLanes.Scene.titleLayout()');
  await tapLogical(title.cards[1].rect.cx, title.cards[1].rect.cy);
  check('点第二张卡切到道士皮', await evaluate('__INK_LANES__.app.skin.id') === 'taoist');
  await tapLogical(title.cards[2].rect.cx, title.cards[2].rect.cy);
  check('点第三张卡切到皮影皮', await evaluate('__INK_LANES__.app.skin.id') === 'shadow');
  await tapLogical(title.cards[0].rect.cx, title.cards[0].rect.cy);
  check('点回水墨皮', await evaluate('__INK_LANES__.app.skin.id') === 'ink');

  console.log('\n[关卡选择 / 修炼]');
  await evaluate('(function(){var a=__INK_LANES__.app;a.toast="";a.toastT=0;return true;})()');
  await tapLogical(title.nav[0].cx, title.nav[0].cy);
  check('进入关卡选择', await evaluate('__INK_LANES__.app.screen') === 'levels');
  await shot('15-levels');
  var levelsSize = pngSize(shots['15-levels']);
  check('关卡页截图非空', levelsSize.bytes > 15000, levelsSize);
  await tapLogical(await evaluate('InkLanes.Scene.levelsLayout().back.cx'), 32);
  check('返回主界面', await evaluate('__INK_LANES__.app.screen') === 'title');
  await tapLogical(title.nav[1].cx, title.nav[1].cy);
  check('进入修炼页', await evaluate('__INK_LANES__.app.screen') === 'meta');
  await shot('16-meta');
  var metaLay = await evaluate('InkLanes.Scene.metaLayout()');
  var coinsBefore = await evaluate('__INK_LANES__.app.meta.coins');
  await tapLogical(metaLay.rows[0].buy.cx, metaLay.rows[0].buy.cy);
  check('修炼购买成功', await evaluate('__INK_LANES__.app.meta.upgrades.atk') === 1 &&
    await evaluate('__INK_LANES__.app.meta.coins') < coinsBefore);
  await tapLogical(metaLay.back.cx, metaLay.back.cy);

  console.log('\n[开始 + 三路]');
  await tapLogical(title.start.cx, title.start.cy);
  check('进入战斗', await evaluate('__INK_LANES__.app.screen') === 'battle');
  await sleep(1400);
  check('自动开火', await evaluate('__INK_LANES__.app.battle.shots') > 3);
  check('Web Audio 合成音效已触发', await evaluate('(function(){var a=__INK_LANES__.app;return a.audio.played>0 && a.audio.mode!=="silent";})()'),
    await evaluate('__INK_LANES__.app.audio.stats()'));
  check('中路出怪', await evaluate('__INK_LANES__.app.battle.monsters.length') > 0);
  check('怪物都在中线 ±14', await evaluate('__INK_LANES__.app.battle.monsters.every(function(m){return Math.abs(m.x-240)<=14.5;})'));
  var heroX0 = await evaluate('__INK_LANES__.app.battle.hero.x');
  await dragLogical(240, 640, 90, 640, 10);
  await sleep(500);
  var heroX1 = await evaluate('__INK_LANES__.app.battle.hero.x');
  check('拖动后英雄左移', heroX1 < heroX0 - 60, { from: heroX0, to: heroX1 });

  console.log('\n[三列分割]');
  await sleep(200);
  await shot('20-lanes');
  var laneShot = pngSize(shots['20-lanes']);
  check('三列分割截图非空', laneShot.bytes > 15000, laneShot);

  console.log('\n[调试面板 + 击碎增益]');
  var hud = await evaluate('InkLanes.Hud.layout()');
  await tapLogical(hud.debugButton.cx, hud.debugButton.cy);
  check('调试面板展开', await evaluate('__INK_LANES__.app.debug.open') === true);
  await shot('10-debug-panel');
  var dp = await evaluate('InkLanes.DebugPanel.layout(true)');
  var leftItem = dp.items.filter(function (it) { return it.id === 'left'; })[0];
  await tapLogical(leftItem.rect.cx, leftItem.rect.cy);
  await sleep(200);
  var prop = await evaluate('(function(){var p=__INK_LANES__.app.battle.props.filter(function(x){return x.side==="left";})[0];return p?{x:p.x,y:p.y}:null;})()');
  check('左路刷出道具', !!prop, prop);
  if (prop) {
    await dragLogical(heroX1, 640, prop.x, 640, 8);
    var broke = await waitFor('__INK_LANES__.app.battle.propsBroken>0', 4500, 'prop break');
    check('滑到左路击碎道具', broke);
    var stacks = await evaluate('__INK_LANES__.app.battle.stacks');
    check('只获得左侧增益', stacks.fen + stacks.ji + stacks.han > 0 &&
      stacks.bei + stacks.bao + stacks.po === 0, stacks);
  }
  // 关掉调试面板，再补一次道具击碎，拍干净的吸收特效
  await evaluate('(function(){var a=__INK_LANES__.app;a.debug.open=false;var b=a.battle;' +
    'var p=b.spawnProp("left","fen");p.y=470;p.hp=6;p.maxHp=6;p.life=20;' +
    'b.hero.x=p.x;b.hero.targetX=p.x;return true;})()');
  var broke2 = await waitFor('__INK_LANES__.app.battle.propsBroken>=2', 4000, 'prop break 2');
  var motes = await waitFor('__INK_LANES__.app.effects.particles.some(function(p){return p.kind==="mote";})', 1500, 'motes');
  check('第二次击碎用于干净截图', broke2);
  check('击碎时产生吸收粒子', motes);
  await shot('05-prop-break');

  console.log('\n[皮肤切换数值不变 + 三皮肤同场景]');
  // 定格同一战斗场景（同一批怪/道具/子弹/增益），只切皮肤，逐字段比对数值
  await evaluate('(function(){var a=__INK_LANES__.app;a.startRun(606062);var b=a.battle;' +
    'b.freeze=true;b.fireT=1e9;b.wave=6;b.waveT=0;b.time=62;b.updateScore();' +
    'b.monsters.length=0;b.props.length=0;b.bullets.length=0;b.hero.x=240;b.hero.targetX=240;' +
    'b.spawnProp("left","fen");b.spawnProp("right","bei");b.props[0].y=446;b.props[1].y=446;' +
    'b.spawnMonster("bing",{x:172,y:368,hp:9999});b.spawnMonster("yao",{x:240,y:302,hp:9999});b.spawnMonster("gui",{x:310,y:368,hp:9999});' +
    'b.spawnBoss();b.monsters[b.monsters.length-1].y=206;' +
    'b.bullets.push({id:9001,x:228,y:560,vy:0,r:6,dmg:5,crit:false,pierce:0,hit:{},phase:0});' +
    'b.bullets.push({id:9002,x:240,y:536,vy:0,r:6,dmg:10,crit:false,pierce:1,hit:{},phase:1});' +
    'b.bullets.push({id:9003,x:252,y:512,vy:0,r:6,dmg:10,crit:true,pierce:2,hit:{},phase:2});' +
    'for(var i=0;i<2;i++)b.applyBuff("fen");b.applyBuff("ji");b.applyBuff("han");b.applyBuff("bei");b.applyBuff("bao");b.applyBuff("bao");b.applyBuff("po");' +
    'a.effects.reset();a.toast="";a.toastT=0;return true;})()');
  await sleep(400);
  var before = await evaluate('(function(){var b=__INK_LANES__.app.battle;var s=b.snapshot();return {wave:s.wave,kills:s.kills,props:s.propsBroken,heroX:s.heroX,hpSum:s.hpSum,stacks:s.stacks,bullets:s.bullets,interval:s.interval,crit:s.crit,pierce:s.pierce,count:b.monsters.length};})()');
  var bgList = [];
  var names = ['02-battle-ink', '03-battle-taoist', '04-battle-shadow'];
  for (var s = 0; s < 3; s++) {
    if (s > 0) {
      var lay = await evaluate('InkLanes.Hud.layout()');
      await tapLogical(lay.skinButton.cx, lay.skinButton.cy);
      await sleep(320);
    }
    await evaluate('(function(){var a=__INK_LANES__.app;var b=a.battle;a.toast="";a.toastT=0;a.effects.reset();' +
      'b.monsters[0].flash=0.9;' +
      'a.effects.burst(172,368,"#a5352c",12,130);a.effects.burst(310,344,"#b98a2e",8,95);' +
      'a.effects.text(240,286,"暴击 18","#ffd66e",20,1.1);a.effects.ring(240,332,"#d9a441",44,0.5);return true;})()');
    bgList.push(await evaluate('(function(){var c=document.getElementById("game-canvas");var g=c.getContext("2d");var d=g.getImageData(12,300,1,1).data;return [d[0],d[1],d[2]];})()'));
    var snap = await evaluate('(function(){var b=__INK_LANES__.app.battle;var s=b.snapshot();return {wave:s.wave,kills:s.kills,props:s.propsBroken,heroX:s.heroX,hpSum:s.hpSum,stacks:s.stacks,bullets:s.bullets,interval:s.interval,crit:s.crit,pierce:s.pierce,count:b.monsters.length};})()');
    if (s === 0) {
      check('定格场景仍有完整单位', snap.count === 4 && snap.bullets === 3, snap);
    } else {
      check('换肤后数值逐字段一致（第 ' + s + ' 次）', JSON.stringify(before) === JSON.stringify(snap),
        { before: before, after: snap });
    }
    await shot(names[s]);
  }
  check('三套皮肤背景像素不同', new Set(bgList.map(function (c) { return c.join(','); })).size === 3, bgList);
  check('切肤计数记录 3 次', await evaluate('__INK_LANES__.app.skinSwitches') >= 3);

  console.log('\n[暴击飘字]');
  await evaluate('(function(){var a=__INK_LANES__.app;a.startRun(606063);a.setSkinById("taoist");var b=a.battle;' +
    'for(var i=0;i<8;i++)b.applyBuff("bao");for(var j=0;j<2;j++)b.applyBuff("fen");b.applyBuff("ji");b.applyBuff("po");' +
    'b.applyBuff("bei");b.spawnMonster("bing",{x:200,y:470,hp:9999});b.spawnMonster("yao",{x:240,y:420,hp:9999});b.spawnMonster("gui",{x:282,y:480,hp:9999});a.toast="";a.toastT=0;return true;})()');
  var crit = await waitFor('__INK_LANES__.app.effects.texts.some(function(t){return String(t.text).indexOf("暴击")===0;})', 4000, 'crit text');
  check('出现「暴击」飘字', crit);
  check('有受击粒子', await evaluate('__INK_LANES__.app.effects.particles.length>0'));
  await evaluate('(function(){var a=__INK_LANES__.app;a.toast="";a.toastT=0;return true;})()');
  await shot('06-crit');

  console.log('\n[Boss 后三选一奇遇]');
  await evaluate('(function(){var a=__INK_LANES__.app;a.setLevel(5);a.startRun(1002);var b=a.battle;b.wave=4;b.debugAddWave();' +
    'var boss=b.monsters.filter(function(m){return m.boss;})[0];b.killMonster(boss,true,"test");return true;})()');
  await sleep(500);
  check('奇遇面板出现', await evaluate('__INK_LANES__.app.battle.pendingPerk && __INK_LANES__.app.battle.pendingPerk.length===3'));
  await shot('17-perk');
  var pl = await evaluate('InkLanes.Scene.perkLayout()');
  await tapLogical(pl.cards[0].rect.cx, pl.cards[0].rect.cy);
  check('选择奇遇后继续', await evaluate('__INK_LANES__.app.battle.pendingPerk') === null &&
    await evaluate('Object.keys(__INK_LANES__.app.battle.perks).length') === 1);

  console.log('\n[开局双倍火力广告]');
  await evaluate('(function(){var a=__INK_LANES__.app;a.ads.get("double").mockDelay=600;a.requestDoubleFire();return true;})()');
  await sleep(80);
  check('双倍火力广告遮罩', await evaluate('__INK_LANES__.app.adBusy') === true);
  await shot('18-ad-double');
  await sleep(1200);
  check('看完广告后开局并生效', await evaluate('__INK_LANES__.app.screen==="battle" && __INK_LANES__.app.battle.adDoubleUntil>__INK_LANES__.app.battle.time'));
  check('伤害倍率 = 2', await evaluate('__INK_LANES__.app.battle.stats().damageMul') === 2);

  console.log('\n[三皮肤同尺寸定格]');
  await setViewport(480, 854, 1);
  await evaluate('(function(){var a=__INK_LANES__.app;a.startRun(424242);var b=a.battle;b.freeze=true;b.fireT=1e9;b.monsters.length=0;b.props.length=0;b.bullets.length=0;' +
    'b.hero.x=240;b.hero.targetX=240;b.spawnProp("left","fen");b.spawnProp("right","bei");' +
    'b.props[0].y=300;b.props[1].y=300;' +
    'b.spawnMonster("bing",{x:150,y:430,hp:999});b.spawnMonster("yao",{x:240,y:370,hp:999});b.spawnMonster("gui",{x:330,y:430,hp:999});' +
    'b.spawnBoss();b.monsters[b.monsters.length-1].y=250;' +
    'b.bullets.push({id:9001,x:210,y:560,vy:0,r:6,dmg:5,crit:false,pierce:0,hit:{},phase:0});' +
    'b.bullets.push({id:9002,x:240,y:548,vy:0,r:6,dmg:10,crit:false,pierce:1,hit:{},phase:1});' +
    'b.bullets.push({id:9003,x:270,y:560,vy:0,r:6,dmg:10,crit:true,pierce:2,hit:{},phase:2});' +
    'a.debug.showHit=true;a.debug.open=false;return true;})()');
  await sleep(300);
  var rulerState = null;
  var skins = ['ink', 'taoist', 'shadow'];
  for (var si = 0; si < skins.length; si++) {
    await evaluate('__INK_LANES__.app.setSkinById("' + skins[si] + '")');
    await sleep(260);
    var state = await evaluate('(function(){var b=__INK_LANES__.app.battle;return {monsters:b.monsters.map(function(m){return [m.x,m.y,m.type];}),props:b.props.map(function(p){return [p.x,p.y,p.side];}),hero:b.hero.x,units:InkLanes.Shapes.UNIT};})()');
    if (!rulerState) rulerState = state;
    else check('定格场景与首次完全一致（' + skins[si] + '）', JSON.stringify(state) === JSON.stringify(rulerState));
    await evaluate('(function(){var a=__INK_LANES__.app;a.toast="";a.toastT=0;return true;})()');
    await shot('07-ruler-' + skins[si]);
  }
  check('尺寸规范来自同一张表', JSON.stringify(rulerState.units.hero) === JSON.stringify({ w: 36, h: 50, hit: 16 }));
  await evaluate('__INK_LANES__.app.setSkinById("ink")');

  console.log('\n[结算 + Mock 广告复活]');
  await setViewport(390, 844, 2);
  await sleep(250);
  await evaluate('(function(){var a=__INK_LANES__.app;a.startRun(777);var b=a.battle;' +
    'b.wave=7;b.time=132;b.kills=64;b.propsBroken=11;b.stacks={fen:2,ji:2,han:1,bei:0,bao:3,po:1};b.updateScore();' +
    'b.shieldUntil=0;b.spawnMonster("bing",{x:240,y:811});return true;})()');
  await waitFor('__INK_LANES__.app.screen==="result"', 3000, 'result');
  check('进入结算页', await evaluate('__INK_LANES__.app.screen') === 'result');
  await shot('11-result');
  var rl = await evaluate('InkLanes.Scene.resultLayout(false)');
  await tapLogical(rl.revive.cx, rl.revive.cy);
  await sleep(120);
  check('广告遮罩出现（Mock 标注）', await evaluate('__INK_LANES__.app.adBusy') === true);
  await shot('12-ad-mock');
  await sleep(1400);
  check('看完 Mock 广告后复活', await evaluate('__INK_LANES__.app.battle.phase') === 'running');
  check('复活清场 + 护盾', await evaluate('(function(){var b=__INK_LANES__.app.battle;return b.monsters.length===0 && b.shieldUntil>b.time;})()'), await evaluate('(function(){var b=__INK_LANES__.app.battle;return {monsters:b.monsters.length,shield:+(b.shieldUntil-b.time).toFixed(2),phase:b.phase};})()'));

  await evaluate('(function(){var b=__INK_LANES__.app.battle;b.shieldUntil=0;b.spawnMonster("bing",{x:240,y:811});return true;})()');
  await waitFor('__INK_LANES__.app.screen==="result"', 3000, 'result 2');
  await tapLogical(rl.revive.cx, rl.revive.cy);
  await sleep(300);
  check('每局复活只有一次', await evaluate('__INK_LANES__.app.battle.reviveUsed') === true &&
    await evaluate('__INK_LANES__.app.battle.phase') === 'defeat');
  await tapLogical(rl.retry.cx, rl.retry.cy);
  await sleep(300);
  check('再来一局重置', await evaluate('(function(){var b=__INK_LANES__.app.battle;return __INK_LANES__.app.screen==="battle"&&b.wave===1&&b.kills===0;})()'));

  console.log('\n[通关结算 + 解锁]');
  await evaluate('(function(){var a=__INK_LANES__.app;a.setLevel(1);a.startRun(1003);var b=a.battle;b.wave=4;b.time=72;b.kills=48;b.propsBroken=9;b.waveT=99;b.debugKillAll();b.updateScore();return true;})()');
  await waitFor('__INK_LANES__.app.screen==="result"', 3000, 'victory');
  check('第 1 关通关结算', await evaluate('__INK_LANES__.app.battle.phase') === 'victory' &&
    await evaluate('__INK_LANES__.app.resultCoins') > 0);
  check('通关解锁下一关', await evaluate('__INK_LANES__.app.meta.unlocked') >= 2);
  await shot('19-victory');
  var rlv = await evaluate('InkLanes.Scene.resultLayout(true)');
  await tapLogical(rlv.next.cx, rlv.next.cy);
  check('下一关按钮进入第 2 关', await evaluate('(function(){return __INK_LANES__.app.screen==="battle"&&__INK_LANES__.app.levelId===2;})()'));

  console.log('\n[性能采样]');
  await evaluate('(function(){var a=__INK_LANES__.app;a.setLevel(10);a.startRun(909090);var b=a.battle;' +
    'for(var i=0;i<3;i++)b.applyBuff("fen");for(var j=0;j<4;j++)b.applyBuff("ji");for(var k=0;k<8;k++)b.applyBuff("bao");b.applyBuff("po");' +
    'for(var n=0;n<12;n++)b.spawnMonster(["bing","yao","gui"][n%3],{x:120+(n%5)*62,y:180+Math.floor(n/5)*54,hp:800});' +
    'for(var q=0;q<4;q++)a.effects.burst(120+q*80,300+q*60,["#a5352c","#b98a2e","#e2b34a","#9fe8d8"][q],40,180);' +
    'a.effects.text(240,300,"性能采样","#ffe3a0",20,1.1);return true;})()');
  await sleep(2200);
  var perf = await evaluate('__INK_LANES__.app.perfSummary()');
  fs.writeFileSync(path.join(SHOTS, 'perf.json'), JSON.stringify(perf, null, 2));
  check('性能采样包含对象池与帧数据', !!perf && perf.frames > 0 && !!perf.pools && perf.samples.length > 0,
    perf && { frames: perf.frames, avg: perf.avgMs, pools: perf.pools });

  console.log('\n[窄屏 360×640]');
  await setViewport(360, 640, 2);
  await sleep(400);
  await evaluate('(function(){var a=__INK_LANES__.app;if(a.screen!=="battle")a.startRun(31);return true;})()');
  await sleep(500);
  await shot('13-phone-360x640');
  var narrow = pngSize(shots['13-phone-360x640']);
  check('窄屏截图 720×1280', narrow.w === 720 && narrow.h === 1280, narrow);
  var gap = await evaluate('(function(){var a=__INK_LANES__.app;return {scale:a.view.scale,oy:a.view.oy,w:a.cssW,h:a.cssH};})()');
  check('窄屏等比缩放不裁切', gap.scale > 0.6 && gap.oy >= 0, gap);
  var corner = await evaluate('(function(){var c=document.getElementById("game-canvas");var g=c.getContext("2d");var d=g.getImageData(2,2,1,1).data;return [d[0],d[1],d[2]];})()');
  check('四角没有清屏色黑边', !(corner[0] < 12 && corner[1] < 12 && corner[2] < 12), corner);

  console.log('\n[动态图帧采集]');
  await setViewport(390, 844, 1);
  await sleep(250);
  await evaluate('(function(){var a=__INK_LANES__.app;a.startRun(20261216);var b=a.battle;for(var i=0;i<3;i++)b.applyBuff("fen");for(var j=0;j<5;j++)b.applyBuff("bao");b.applyBuff("po");b.spawnProp("left","fen");b.spawnProp("right","bao");return true;})()');
  var frameDir = path.join(SHOTS, '.frames');
  fs.mkdirSync(frameDir, { recursive: true });
  fs.readdirSync(frameDir).forEach(function (f) { if (/\.png$/.test(f)) fs.unlinkSync(path.join(frameDir, f)); });
  var startT = Date.now();
  var frameNo = 0;
  while (Date.now() - startT < 9000) {
    if (frameNo === 14) await dragLogical(240, 650, 90, 650, 5);
    if (frameNo === 34) await dragLogical(90, 650, 390, 650, 5);
    if (frameNo === 52) await dragLogical(390, 650, 240, 650, 4);
    var data = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    fs.writeFileSync(path.join(frameDir, 'f' + ('0000' + frameNo).slice(-4) + '.png'), Buffer.from(data.data, 'base64'));
    frameNo++;
    await sleep(45);
  }
  check('采集到足够帧', frameNo >= 30, frameNo);

  console.log('\n[汇总]');
  check('整个流程无 JS 异常', pageErrors.length === 0, pageErrors.slice(0, 5));
  var canon = ['01-title', '02-battle-ink', '03-battle-taoist', '04-battle-shadow',
    '05-prop-break', '06-crit', '10-debug-panel', '11-result', '12-ad-mock', '13-phone-360x640',
    '15-levels', '16-meta', '17-perk', '18-ad-double', '19-victory'];
  canon.forEach(function (name) {
    var file = shots[name];
    check('截图存在且非空：' + name, !!file && fs.existsSync(file) && fs.statSync(file).size > 8000,
      file && fs.statSync(file).size);
  });
  var hashes = canon.map(function (n) { return md5(shots[n]); });
  check('关键截图内容互不相同', new Set(hashes).size === hashes.length);

  // 三皮肤定格行拼图
  try {
    childProcess.execFileSync('ffmpeg', [
      '-y',
      '-i', shots['07-ruler-ink'], '-i', shots['07-ruler-taoist'], '-i', shots['07-ruler-shadow'],
      '-filter_complex', '[0:v]scale=480:854[a];[1:v]scale=480:854[b];[2:v]scale=480:854[c];[a][b][c]hstack=inputs=3',
      path.join(SHOTS, '08-skin-ruler-row.png')
    ], { stdio: 'ignore' });
    check('生成三皮肤同尺寸拼图', fs.existsSync(path.join(SHOTS, '08-skin-ruler-row.png')));
  } catch (error) {
    check('生成三皮肤同尺寸拼图', false, String(error.message).slice(0, 120));
  }

  // GIF
  try {
    childProcess.execFileSync('ffmpeg', [
      '-y', '-framerate', '14', '-i', path.join(frameDir, 'f%04d.png'),
      '-vf', 'scale=390:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=160[p];[s1][p]paletteuse=dither=bayer',
      '-loop', '0', path.join(SHOTS, 'battle-clip.gif')
    ], { stdio: 'ignore' });
    var gifSize = fs.statSync(path.join(SHOTS, 'battle-clip.gif')).size;
    check('生成动态图 battle-clip.gif', gifSize > 100000, Math.round(gifSize / 1024) + ' KB');
    fs.rmSync(frameDir, { recursive: true, force: true });
  } catch (error) {
    check('生成动态图', false, String(error.message).slice(0, 120));
  }

  console.log('\n通过 ' + passed + ' / ' + (passed + failed));
  try { ws.close(); } catch (e) { /* ignore */ }
  if (chrome) chrome.kill('SIGKILL');
  if (server) server.close();
  try { fs.rmSync(chromeProfile, { recursive: true, force: true, maxRetries: 6, retryDelay: 120 }); } catch (e) { /* ignore */ }
  process.exit(failed ? 1 : 0);
})().catch(function (error) {
  console.error('\nE2E 失败：', error && error.stack || error);
  try { ws && ws.close(); } catch (e) { /* ignore */ }
  if (chrome) chrome.kill('SIGKILL');
  if (server) server.close();
  try { fs.rmSync(chromeProfile, { recursive: true, force: true, maxRetries: 6, retryDelay: 120 }); } catch (e) { /* ignore */ }
  process.exit(1);
});
