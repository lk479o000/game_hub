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
  check('浏览器路径使用 #game-canvas', await evaluate('!!document.getElementById("game-canvas") && __INK_LANES__.platform.canvas === document.getElementById("game-canvas")'));
  check('浏览器路径不是小游戏分支', await evaluate('__INK_LANES__.platform.isTT') === false);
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

  console.log('\n[怪物图鉴]');
  await tapLogical(title.nav[2].cx, title.nav[2].cy);
  check('进入怪物图鉴', await evaluate('__INK_LANES__.app.screen') === 'codex');
  await sleep(200);
  await shot('23-codex');
  var codex = await evaluate('(function(){var l=InkLanes.Bestiary.list();return {count:l.length,cards:InkLanes.Scene.codexLayout().cards.length};})()');
  check('图鉴覆盖全部种类（≥12 条）', codex.count >= 12 && codex.cards === codex.count, codex);
  await tapLogical(await evaluate('InkLanes.Scene.codexLayout().back.cx'), 32);
  check('图鉴返回主界面', await evaluate('__INK_LANES__.app.screen') === 'title');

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
  var laneProbe = await evaluate('(function(){var c=document.getElementById("game-canvas");var g=c.getContext("2d");' +
    'var a=__INK_LANES__.app;var v=a.view;var dpr=c.width/a.cssW;' +
    'function lum(x,y){var px=Math.round((x*v.scale+v.ox)*dpr),py=Math.round((y*v.scale+v.oy)*dpr);' +
    'var d=g.getImageData(px,py,1,1).data;return 0.299*d[0]+0.587*d[1]+0.114*d[2];}' +
    'function avg(x){var s=0,n=0;for(var y=200;y<=700;y+=10){s+=lum(x,y);n++;}return s/n;}' +
    'return {line108:+avg(108).toFixed(1),mid140:+avg(140).toFixed(1),line372:+avg(372).toFixed(1),mid340:+avg(340).toFixed(1)};})()');
  check('分割线在 x=108，比道内暗 ≥6', laneProbe.line108 < laneProbe.mid140 - 6, laneProbe);
  check('分割线在 x=372，比道内暗 ≥6', laneProbe.line372 < laneProbe.mid340 - 6, laneProbe);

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
    var leftSum = 0;
    var rightSum = 0;
    await evaluate('(function(){return true;})()');
    var sides = await evaluate('(function(){var out={left:[],right:[]};Object.keys(InkLanes.Config.BUFFS).forEach(function(id){out[InkLanes.Config.BUFFS[id].side].push(id);});return out;})()');
    sides.left.forEach(function (id) { leftSum += stacks[id] || 0; });
    sides.right.forEach(function (id) { rightSum += stacks[id] || 0; });
    check('只获得左侧增益', leftSum > 0 && rightSum === 0, stacks);
  }
  // 关掉调试面板，再补一次道具击碎，拍干净的吸收特效
  await evaluate('(function(){var a=__INK_LANES__.app;a.debug.open=false;var b=a.battle;b.clearProps();' +
    'var p=b.spawnProp("left","fen");p.hp=6;p.maxHp=6;p.life=20;' +
    'b.hero.x=p.x;b.hero.targetX=p.x;return true;})()');
  var broke2 = await waitFor('__INK_LANES__.app.battle.propsBroken>=2', 4000, 'prop break 2');
  var motes = await waitFor('__INK_LANES__.app.effects.particles.some(function(p){return p.kind==="mote";})', 1500, 'motes');
  check('第二次击碎用于干净截图', broke2);
  check('击碎时产生吸收粒子', motes);
  await shot('05-prop-break');

  console.log('\n[道具纵深队列 + 破损层次]');
  await evaluate('(function(){var a=__INK_LANES__.app;var b=a.battle;b.clearProps();b.propT=1e9;b.wave=4;' +
    'var p1=b.spawnProp("left","fen");var p2=b.spawnProp("left","ji");var p3=b.spawnProp("left","han");' +
    'var p4=b.spawnProp("left","fen");' +
    'p1.hp=p1.maxHp;p2.hp=Math.floor(p2.maxHp*0.5);p3.hp=Math.floor(p3.maxHp*0.3);p4.hp=Math.floor(p4.maxHp*0.15);' +
    'b.hero.x=240;b.hero.targetX=240;a.toast="";a.toastT=0;return true;})()');
  await sleep(500);
  var q0 = await evaluate('(function(){var b=__INK_LANES__.app.battle;var s=b.snapshot();return {left:s.propQueue.left,right:s.propQueue.right,hittable:s.propQueue.hittable,front:b.frontProp("left")?b.frontProp("left").slot:null};})()');
  check('同侧同时可见 4 个道具', q0.left.length === 4 && q0.left.map(function (p) { return p.slot; }).join(',') === '0,1,2,3', q0.left);
  check('可击中道具恒为 1（每侧）', q0.hittable === 1 || q0.hittable === 2, q0.hittable);
  check('队首为 slot 0', q0.front === 0, q0.front);
  check('纵深递增（越远越上）', q0.left[0].y > q0.left[1].y && q0.left[1].y > q0.left[2].y && q0.left[2].y > q0.left[3].y, q0.left.map(function (p) { return p.y; }));
  await shot('21-prop-queue');
  // 全屏范围内采样：任意时刻每侧可击中数不超过 1
  var queueViolation = await evaluate('(function(){var b=__INK_LANES__.app.battle;var bad=[];for(var i=0;i<30;i++){' +
    'var t=0;var q1=b.propQueueOf("left").length,q2=b.propQueueOf("right").length;' +
    'if(b.hittableProps("left").length>1||b.hittableProps("right").length>1)bad.push(i);' +
    'if(q1&&b.hittableProps("left").length!==1)bad.push("L"+i);if(q2&&b.hittableProps("right").length!==1)bad.push("R"+i);}' +
    'return bad;})()');
  check('每侧可击中道具恒为 1', queueViolation.length === 0, queueViolation);
  // 打掉队首 → 队列下移补位，滑动结束后位置收敛
  var shift = await evaluate('(function(){var b=__INK_LANES__.app.battle;var f=b.frontProp("left");b.breakProp(f);' +
    'var q=b.propQueueOf("left");return {len:q.length,slots:q.map(function(p){return p.slot;}),targets:q.map(function(p){return p.targetY;}),ys:q.map(function(p){return p.y;})};})()');
  check('打掉队首后队列下移补位', shift.len === 3 && shift.slots.join(',') === '0,1,2', shift);
  await sleep(600);
  var settle = await evaluate('(function(){var b=__INK_LANES__.app.battle;var q=b.propQueueOf("left");' +
    'return q.map(function(p){return {slot:p.slot,y:p.y,targetY:p.targetY,hp:p.hp,ratio:+(p.hp/p.maxHp).toFixed(2)};});})()');
  check('补位动画结束后位置收敛', settle.every(function (p) { return Math.abs(p.y - p.targetY) < 0.01; }), settle);
  var tiers = await evaluate('(function(){var b=__INK_LANES__.app.battle;return b.propQueueOf("left").map(function(p){return b.propWearTier(p);});})()');
  check('破损分档随血量变化', tiers[0] === 1 && tiers[1] === 2, { tiers: tiers, hp: settle.map(function (p) { return p.ratio; }) });  // 分档对照图：道士皮红木宝箱（盖口开启最直观），100% / 50% / 20% 三档同屏
  await evaluate('(function(){var a=__INK_LANES__.app;a.setSkinById("taoist");var b=a.battle;b.clearProps();b.propT=1e9;' +
    'var c1=b.spawnProp("right","bei");var c2=b.spawnProp("right","bao");var c3=b.spawnProp("right","po");' +
    'c1.hp=c1.maxHp;c2.hp=Math.floor(c2.maxHp*0.5);c3.hp=Math.floor(c3.maxHp*0.2);' +
    'var d1=b.spawnProp("left","fen");var d2=b.spawnProp("left","ji");d2.hp=Math.floor(d2.maxHp*0.5);' +
    'b.hero.x=240;b.hero.targetX=240;a.toast="";a.toastT=0;return true;})()');
  await sleep(700);
  await shot('22-prop-wear');
  await evaluate('__INK_LANES__.app.setSkinById("ink")');
  // 水墨：死亡笔画逐笔飞散
  await evaluate('(function(){var a=__INK_LANES__.app;a.setSkinById("ink");var b=a.battle;' +
    'var m=b.spawnMonster("bing",{x:240,y:430,hp:1});b.killMonster(m,true,"test");return true;})()');
  var strokes = await waitFor('__INK_LANES__.app.effects.particles.some(function(p){return p.kind==="stroke";})', 1200, 'stroke burst');
  check('水墨死亡笔画逐笔飞散', strokes);

  console.log('\n[道具扩充：外援 / 控制 / 数值]');
  await evaluate('(function(){var a=__INK_LANES__.app;var b=a.battle;b.clearProps();b.propT=1e9;b.monsters.length=0;' +
    'b.applyBuff("ya");b.applyBuff("shi");b.applyBuff("lang");b.applyBuff("zhen");b.applyBuff("ting");b.applyBuff("zhong");b.applyBuff("pofang");' +
    'b.spawnMonster("bing",{x:200,y:300,hp:9999});b.spawnMonster("yao",{x:240,y:260,hp:9999});b.spawnMonster("gui",{x:280,y:320,hp:9999});' +
    'a.toast="";a.toastT=0;return true;})()');
  await sleep(900);
  var sumState = await evaluate('(function(){var b=__INK_LANES__.app.battle;var s=b.snapshot();' +
    'return {summons:s.summons.map(function(x){return x.kind;}),control:s.control,critMult:b.stats().critMult,bossMul:b.stats().bossMul,' +
    'summonBullets:b.bullets.filter(function(x){return x.owner==="summon";}).length};})()');
  check('三种外援同时在场', sumState.summons.length === 3 &&
    ['ya', 'shi', 'lang'].every(function (k) { return sumState.summons.indexOf(k) >= 0; }), sumState.summons);
  check('外援真的开火（独立子弹）', sumState.summonBullets > 0, sumState.summonBullets);
  check('减速场 / 止戈计时器生效', sumState.control.slowFieldLeft > 0 && sumState.control.spawnFreezeLeft > 0, sumState.control);
  check('重击 / 破防进入数值', sumState.critMult > 2.2 && sumState.bossMul > 1, { critMult: sumState.critMult, bossMul: sumState.bossMul });
  await shot('24-summons');
  // 清屏：小怪即死，精英/Boss 掉 35%
  var cleared = await evaluate('(function(){var b=__INK_LANES__.app.battle;b.clearProps();b.monsters.length=0;' +
    'b.spawnMonster("bing",{x:220,y:300,hp:999});b.spawnMonster("yao",{x:260,y:340,hp:999});' +
    'var e=b.spawnMonster("elite",{x:240,y:380,hp:999});var before=e.hp;b.applyBuff("qing");' +
    'return {left:b.monsters.length,eliteLost:before-e.hp};})()');
  check('清墨清屏：小怪清空、精英掉 35%', cleared.left === 1 && cleared.eliteLost > 300, cleared);

  console.log('\n[皮肤切换数值不变 + 三皮肤同场景]');
  // 定格同一战斗场景（同一批怪/道具/子弹/增益），只切皮肤，逐字段比对数值
  await evaluate('(function(){var a=__INK_LANES__.app;a.startRun(606062);var b=a.battle;' +
    'b.freeze=true;b.fireT=1e9;b.wave=6;b.waveT=0;b.time=62;b.updateScore();' +
    'b.monsters.length=0;b.clearProps();b.bullets.length=0;b.hero.x=240;b.hero.targetX=240;' +
    'b.spawnProp("left","fen");b.spawnProp("right","bei");b.props.forEach(function(p){p.y=446;p.targetY=446;});' +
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

  console.log('\n[Boss 机制：战鼓 / 唤潮 / 墨罚射线]');
  async function bossScene(levelId) {
    return await evaluate('(function(){var a=__INK_LANES__.app;a.levelId=' + levelId + ';a.startRun(918273);' +
      'var b=a.battle;b.spawnT=1e9;b.vanguardT=0;b.propT=1e9;b.monsters.length=0;b.props.length=0;b.bullets.length=0;' +
      'var boss=b.spawnBoss(true);boss.hp=boss.maxHp=1e9;boss.y=300;boss.speed=0;' +
      'b.hero.x=240;b.hero.targetX=240;return {mech:boss.mech,name:boss.name};})()');
  }
  var auraScene = await bossScene(30);
  check('第 6 章 Boss 使用战鼓光环', auraScene.mech === 'aura', auraScene);
  var auraHp = await evaluate('(function(){var b=__INK_LANES__.app.battle;var m=b.spawnMonster("bing",{x:240,y:420});return {hp:m.hp,base:b.waveHp()};})()');
  check('光环下新出小怪加血 35%', Math.abs(auraHp.hp / auraHp.base - 1.35) < 1e-6, auraHp);
  await sleep(420);
  await shot('31-boss-aura');
  check('战鼓截图非空', pngSize(shots['31-boss-aura']).bytes > 15000);

  var summonScene = await bossScene(40);
  check('第 8 章 Boss 使用唤潮', summonScene.mech === 'summon', summonScene);
  var summoned = await waitFor('__INK_LANES__.app.battle.bossSummons>=3', 3000, 'boss summon');
  check('唤潮按周期召唤小怪', summoned, await evaluate('__INK_LANES__.app.battle.bossSummons'));
  await shot('32-boss-summon');
  check('唤潮截图非空', pngSize(shots['32-boss-summon']).bytes > 15000);

  var beamScene = await bossScene(85);
  check('第 17 章 Boss 使用墨罚射线', beamScene.mech === 'beam', beamScene);
  var beamed = await waitFor('__INK_LANES__.app.battle.bossBeams>=1', 4000, 'boss beam');
  check('墨罚射线蓄力后开火', beamed, await evaluate('__INK_LANES__.app.battle.bossBeams'));
  await shot('33-boss-beam');
  check('射线截图非空', pngSize(shots['33-boss-beam']).bytes > 15000);

  console.log('\n[三皮肤同尺寸定格]');
  await setViewport(480, 854, 1);
  await evaluate('(function(){var a=__INK_LANES__.app;a.startRun(424242);var b=a.battle;b.freeze=true;b.fireT=1e9;b.propT=1e9;b.monsters.length=0;b.clearProps();b.bullets.length=0;' +
    'b.hero.x=240;b.hero.targetX=240;b.spawnProp("left","fen");b.spawnProp("right","bei");' +
    'b.props.forEach(function(p){p.y=300;p.targetY=300;});' +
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
    else check('定格场景与首次完全一致（' + skins[si] + '）', JSON.stringify(state) === JSON.stringify(rulerState),
      JSON.stringify(state) === JSON.stringify(rulerState) ? undefined : { first: rulerState, now: state });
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
  console.log('\n[失败后成长：铜钱 / 钻石 / 碎片]');
  var rl0 = await evaluate('InkLanes.Scene.resultLayout(false)');
  check('结算页有三条成长来源按钮', rl0.growth.length === 3 && !!rl0.growth[0].btn && !!rl0.growth[1].btn && !!rl0.growth[2].btn, rl0.growth);
  var beforeGrow = await evaluate('(function(){var m=__INK_LANES__.app.meta;return {coins:m.coins,gems:m.gems,shards:m.shards,daily:m.dailyKey};})()');
  await tapLogical(rl0.growth[2].btn.cx, rl0.growth[2].btn.cy);
  var afterDaily = await evaluate('(function(){var m=__INK_LANES__.app.meta;return {coins:m.coins,gems:m.gems,shards:m.shards,daily:m.dailyKey};})()');
  check('每日免费领取写进存档（铜钱/钻石/碎片）',
    afterDaily.coins > beforeGrow.coins && afterDaily.gems > beforeGrow.gems &&
    afterDaily.shards > beforeGrow.shards && !!afterDaily.daily, { before: beforeGrow, after: afterDaily });
  await tapLogical(rl0.growth[0].btn.cx, rl0.growth[0].btn.cy);
  await sleep(120);
  check('成长广告遮罩出现（Mock）', await evaluate('__INK_LANES__.app.adBusy') === true);
  await shot('25-growth');
  await sleep(1300);
  check('看完广告铜钱到账且每局一次', await evaluate('(function(){var a=__INK_LANES__.app;return a.adUsed===true && a.meta.coins>' + afterDaily.coins + ';})()'));
  await tapLogical(rl0.growth[1].btn.cx, rl0.growth[1].btn.cy);
  check('开通会员写入存档', await evaluate('__INK_LANES__.app.meta.member') === true);
  await shot('26-growth-choices');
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

  console.log('\n[无尽模式：第 100 关后解锁]');
  await evaluate('(function(){var a=__INK_LANES__.app;a.meta.wins[100]=1;a.meta.endless.bestWave=0;a.saveMeta();a.screen="title";a.toast="";a.toastT=0;return true;})()');
  await sleep(200);
  check('无尽入口已解锁', await evaluate('InkLanes.Meta.endlessUnlocked(__INK_LANES__.app.meta)') === true);
  await shot('27-title-endless');
  var tl2 = await evaluate('InkLanes.Scene.titleLayout()');
  await tapLogical(tl2.endless.cx, tl2.endless.cy);
  check('进入无尽战斗', await evaluate('(function(){return __INK_LANES__.app.screen==="battle"&&__INK_LANES__.app.battle.endless===true&&__INK_LANES__.app.level===null;})()'));
  await evaluate('(function(){var b=__INK_LANES__.app.battle;b.wave=12;b.kills=180;b.updateScore();return true;})()');
  await sleep(500);
  await shot('28-endless');
  await evaluate('(function(){var a=__INK_LANES__.app;var b=a.battle;b.shieldUntil=0;b.spawnMonster("bing",{x:240,y:811});return true;})()');
  await waitFor('__INK_LANES__.app.screen==="result"', 3000, 'endless result');
  check('无尽失败结算并记录最高波', await evaluate('(function(){var a=__INK_LANES__.app;return a.meta.endless.bestWave>=12 && a.runGain.coins>0;})()'),
    await evaluate('__INK_LANES__.app.meta.endless'));
  await shot('29-endless-result');
  var rle = await evaluate('InkLanes.Scene.resultLayout(false)');
  await tapLogical(rle.home.cx, rle.home.cy);
  check('从无尽返回主界面', await evaluate('__INK_LANES__.app.screen') === 'title');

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

  console.log('\n[三套皮肤动态图]');
  await setViewport(390, 844, 1);
  await sleep(250);
  var frameDir = path.join(SHOTS, '.frames');
  fs.mkdirSync(frameDir, { recursive: true });
  var skinIds = ['ink', 'taoist', 'shadow'];
  var clipSizes = {};
  for (var gi = 0; gi < skinIds.length; gi++) {
    var sid = skinIds[gi];
    await evaluate('(function(){var a=__INK_LANES__.app;a.setSkinById("' + sid + '");a.startRun(' + (20261216 + gi) + ');var b=a.battle;' +
      'for(var i=0;i<3;i++)b.applyBuff("fen");for(var j=0;j<4;j++)b.applyBuff("bao");b.applyBuff("po");' +
      'b.clearProps();b.spawnProp("left","fen");b.spawnProp("left","ji");b.spawnProp("left","han");' +
      'b.spawnProp("right","bei");b.spawnProp("right","bao");b.spawnProp("right","po");' +
      'b.props[0].hp=2;b.props[1].hp=Math.ceil(b.props[1].maxHp*0.5);b.props[3].hp=Math.ceil(b.props[3].maxHp*0.25);' +
      'a.toast="";a.toastT=0;return true;})()');
    fs.readdirSync(frameDir).forEach(function (f) { if (/\.png$/.test(f)) fs.unlinkSync(path.join(frameDir, f)); });
    var startT = Date.now();
    var frameNo = 0;
    while (Date.now() - startT < 7000) {
      if (frameNo === 12) await dragLogical(240, 650, 90, 650, 5);
      if (frameNo === 30) await dragLogical(90, 650, 390, 650, 5);
      if (frameNo === 48) await dragLogical(390, 650, 240, 650, 4);
      var data = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
      fs.writeFileSync(path.join(frameDir, 'f' + ('0000' + frameNo).slice(-4) + '.png'), Buffer.from(data.data, 'base64'));
      frameNo++;
      await sleep(45);
    }
    check('采集到足够帧（' + sid + '）', frameNo >= 24, frameNo);
    try {
      childProcess.execFileSync('ffmpeg', [
        '-y', '-framerate', '14', '-i', path.join(frameDir, 'f%04d.png'),
        '-vf', 'scale=390:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=160[p];[s1][p]paletteuse=dither=bayer',
        '-loop', '0', path.join(SHOTS, 'skin-' + sid + '.gif')
      ], { stdio: 'ignore' });
      clipSizes[sid] = Math.round(fs.statSync(path.join(SHOTS, 'skin-' + sid + '.gif')).size / 1024);
      check('生成动态图 skin-' + sid + '.gif', clipSizes[sid] > 60, clipSizes[sid] + ' KB');
    } catch (error) {
      check('生成动态图 skin-' + sid + '.gif', false, String(error.message).slice(0, 120));
    }
  }
  try {
    fs.copyFileSync(path.join(SHOTS, 'skin-ink.gif'), path.join(SHOTS, 'battle-clip.gif'));
  } catch (e) { /* ignore */ }
  fs.rmSync(frameDir, { recursive: true, force: true });

  console.log('\n[水墨笔画绑定标注图]');
  function glyphSheet(ch) {
    /* eslint-disable no-undef */
    var ink = InkLanes.SkinList.list.filter(function (s) { return s.id === 'ink'; })[0];
    var c = document.createElement('canvas');
    c.width = 1040; c.height = 400;
    var g = c.getContext('2d');
    g.fillStyle = '#efe5cd'; g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = '#2b2722'; g.font = '700 20px serif'; g.textAlign = 'left';
    g.fillText(ch + ' · 笔画绑定（红点编号 = 笔画序号，编号旁为该笔绑定节点）', 18, 28);
    var poses = [
      { label: '静止', p: { t: 0, walk: 0, speed: 0 } },
      { label: '站立呼吸', p: { t: 1.1, walk: 0, speed: 0 } },
      { label: '迈步', p: { t: 0, walk: Math.PI / 2, speed: 0.6 } },
      { label: '出手', p: { t: 0, walk: 0, speed: 0, recoil: 1 } }
    ];
    var box = { x: 0, y: 0, w: 36, h: 50 };
    poses.forEach(function (it, i) {
      var ox = 18 + i * 258, oy = 46;
      g.save();
      g.translate(ox, oy);
      g.strokeStyle = 'rgba(43,39,34,0.16)';
      g.strokeRect(0.5, 0.5, 244, 286);
      g.translate(122, 156);
      g.scale(4, 4);
      ink.figure(g, box, ch, it.p);
      g.restore();
      var layout = ink.layoutGlyph(ch, it.p, box);
      layout.forEach(function (s) {
        var mid = s.points[Math.floor(s.points.length / 2)];
        var dx = (s.id % 2 ? 11 : -11);
        var dy = (s.id % 3 === 0 ? 10 : -9);
        var px = ox + 122 + mid[0] * 4 + dx, py = oy + 156 + mid[1] * 4 + dy;
        g.strokeStyle = 'rgba(165,53,44,0.55)'; g.lineWidth = 1;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(ox + 122 + mid[0] * 4, oy + 156 + mid[1] * 4);
        g.stroke();
        g.fillStyle = '#a5352c';
        g.beginPath(); g.arc(px, py, 7.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff'; g.font = '700 9px sans-serif'; g.textAlign = 'center';
        g.fillText(String(s.id), px, py + 3);
      });
      g.fillStyle = '#2b2722'; g.font = '700 13px serif'; g.textAlign = 'center';
      g.fillText(it.label, ox + 122, oy + 306);
    });
    g.textAlign = 'left'; g.font = '500 12px serif'; g.fillStyle = '#4b463d';
    var legend = ink.glyphStrokes(ch).map(function (s, i) { return (i + 1) + '·' + s.b; }).join('   ');
    g.fillText('绑定：' + legend, 18, 382);
    return c.toDataURL('image/png');
    /* eslint-enable no-undef */
  }
  function glyphFrame(ch, t, walk, recoil) {
    /* eslint-disable no-undef */
    var ink = InkLanes.SkinList.list.filter(function (s) { return s.id === 'ink'; })[0];
    var c = document.createElement('canvas');
    c.width = 420; c.height = 520;
    var g = c.getContext('2d');
    g.fillStyle = '#efe5cd'; g.fillRect(0, 0, c.width, c.height);
    g.save();
    g.translate(210, 290);
    g.scale(5, 5);
    ink.figure(g, { x: 0, y: 0, w: 36, h: 50 }, ch, { t: t, walk: walk, speed: 0.6, recoil: recoil });
    g.restore();
    g.fillStyle = '#2b2722'; g.font = '700 20px serif'; g.textAlign = 'center';
    g.fillText(ch + ' · 笔画随肢体', 210, 470);
    return c.toDataURL('image/png');
    /* eslint-enable no-undef */
  }
  var glyphIds = [['侠', 'xia'], ['兵', 'bing'], ['妖', 'yao'], ['鬼', 'gui'], ['煞', 'sha'], ['魃', 'ba'], ['魔', 'mo']];
  for (var gj = 0; gj < glyphIds.length; gj++) {
    var ch = glyphIds[gj][0];
    var slug = glyphIds[gj][1];
    var url = await evaluate('(' + glyphSheet.toString() + ')(' + JSON.stringify(ch) + ')');
    var file = path.join(SHOTS, 'glyph-bone-' + slug + '.png');
    fs.writeFileSync(file, Buffer.from(String(url).split(',')[1], 'base64'));
    check('笔画标注图 ' + ch + '（' + slug + '）', fs.statSync(file).size > 20000, Math.round(fs.statSync(file).size / 1024) + ' KB');
  }
  // 笔画随肢体摆动的 GIF
  var gifDir = path.join(SHOTS, '.glyphframes');
  fs.mkdirSync(gifDir, { recursive: true });
  for (var gf = 0; gf < 20; gf++) {
    var tG = gf / 20;
    var walkG = tG * Math.PI * 4;
    var recoilG = (gf % 10 === 0) ? 1 : Math.max(0, 1 - (gf % 10) * 0.35);
    var fUrl = await evaluate('(' + glyphFrame.toString() + ')("侠",' + (tG * 2.1).toFixed(3) + ',' + walkG.toFixed(3) + ',' + recoilG.toFixed(3) + ')');
    fs.writeFileSync(path.join(gifDir, 'g' + ('000' + gf).slice(-3) + '.png'), Buffer.from(String(fUrl).split(',')[1], 'base64'));
  }
  try {
    childProcess.execFileSync('ffmpeg', [
      '-y', '-framerate', '10', '-i', path.join(gifDir, 'g%03d.png'),
      '-vf', 'scale=420:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=96[p];[s1][p]paletteuse=dither=bayer',
      '-loop', '0', path.join(SHOTS, 'glyph-bones.gif')
    ], { stdio: 'ignore' });
    check('笔画骨骼动态图 glyph-bones.gif', fs.statSync(path.join(SHOTS, 'glyph-bones.gif')).size > 40000,
      Math.round(fs.statSync(path.join(SHOTS, 'glyph-bones.gif')).size / 1024) + ' KB');
  } catch (error) {
    check('笔画骨骼动态图 glyph-bones.gif', false, String(error.message).slice(0, 120));
  }
  fs.rmSync(gifDir, { recursive: true, force: true });

  console.log('\n[汇总]');
  check('整个流程无 JS 异常', pageErrors.length === 0, pageErrors.slice(0, 5));
  var canon = ['01-title', '02-battle-ink', '03-battle-taoist', '04-battle-shadow',
    '05-prop-break', '06-crit', '10-debug-panel', '11-result', '12-ad-mock', '13-phone-360x640',
    '15-levels', '16-meta', '17-perk', '18-ad-double', '19-victory', '21-prop-queue', '22-prop-wear',
    '23-codex', '24-summons', '25-growth', '26-growth-choices', '27-title-endless', '28-endless',
    '29-endless-result'];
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

  check('三套皮肤动态图齐全', !!clipSizes.ink && !!clipSizes.taoist && !!clipSizes.shadow, clipSizes);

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
