/**
 * 浏览器端到端 + 截图断言（零第三方依赖，直接走 Chrome DevTools Protocol）。
 *
 * 覆盖：题名 → 主页 → 关卡 → 两军对战 → 战斗（拖拽出兵/占点/墨效）→ 暂停 → 结算 → 主页。
 * 断言：无 JS 异常、状态数值、点击热区、PNG 尺寸、画布墨色像素分布、截图互不相同。
 * 产物：screenshots/01-title.png … 09-home-after.png
 *
 * 用法：node test/browser.e2e.js
 * 前置：本机有 /opt/google/chrome/chrome 或 CHROME_BIN 指定的 Chrome。
 */
'use strict';

var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var http = require('http');
var childProcess = require('child_process');

var ROOT = path.join(__dirname, '..');
var SHOTS = path.join(ROOT, 'screenshots');
var PORT = Number(process.env.PORT || 8158);
var CDP_PORT = Number(process.env.CDP_PORT || 9448);
var CHROME = process.env.CHROME_BIN || '/opt/google/chrome/chrome';
var BASE = 'http://127.0.0.1:' + PORT + '/index.html';
var CAPTURE_ONLY = process.argv.indexOf('--capture-only') >= 0;

var passed = 0, failed = 0;
var consoleErrors = [];
var shots = {};
var server = null;
var chrome = null;
var ws = null;
var msgId = 0;
var pending = {};

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

function check(name, cond, detail) {
  if (cond) { passed++; console.log('  ✓ ' + name); }
  else { failed++; console.log('  ✗ ' + name + (detail === undefined ? '' : ' | ' + JSON.stringify(detail))); }
}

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
    if (tries > 50) throw new Error('服务未就绪');
    return sleep(120).then(function () { return waitHttp(url, tries + 1); });
  }).catch(function () {
    if (tries > 50) throw new Error('服务未就绪 ' + url);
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
    '--user-data-dir=/tmp/ink-siege-chrome-' + process.pid,
    '--autoplay-policy=no-user-gesture-required',
    'about:blank'
  ];
  chrome = childProcess.spawn(CHROME, args, { stdio: 'ignore' });
  return waitHttp('http://127.0.0.1:' + CDP_PORT + '/json/version', 0);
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
    if (!target) throw new Error('没有可用的 page target');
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
          return;
        }
        if (msg.method === 'Runtime.exceptionThrown') {
          var d = msg.params.exceptionDetails;
          consoleErrors.push(d.exception ? d.exception.description : d.text);
        } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
          consoleErrors.push(msg.params.args.map(function (a) { return a.value || a.description; }).join(' '));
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

/** 在页面里执行一个函数（自动序列化），避免手写表达式字符串。 */
function evalFn(fn, arg) {
  var src = '(' + fn.toString() + ')(' + (arg === undefined ? '' : JSON.stringify(arg)) + ')';
  return evaluate(src);
}

function screenshot(name) {
  return cdp('Page.captureScreenshot', { format: 'png' }).then(function (r) {
    var buf = Buffer.from(r.data, 'base64');
    fs.writeFileSync(path.join(SHOTS, name + '.png'), buf);
    shots[name] = crypto.createHash('md5').update(buf).digest('hex');
    return buf;
  });
}

function mouse(type, x, y, buttons) {
  return cdp('Input.dispatchMouseEvent', {
    type: type, x: x, y: y, button: type === 'mouseMoved' ? 'none' : 'left',
    buttons: buttons === undefined ? 1 : buttons, clickCount: type === 'mouseMoved' ? 0 : 1
  });
}

async function tap(x, y) {
  await mouse('mousePressed', x, y, 1);
  await sleep(40);
  await mouse('mouseReleased', x, y, 0);
  await sleep(90);
}

async function drag(x1, y1, x2, y2) {
  await mouse('mousePressed', x1, y1, 1);
  for (var i = 1; i <= 6; i++) {
    await mouse('mouseMoved', x1 + (x2 - x1) * i / 6, y1 + (y2 - y1) * i / 6, 1);
    await sleep(24);
  }
  await mouse('mouseReleased', x2, y2, 0);
  await sleep(120);
}

function pixelStats() {
  return evalFn(function () {
    var c = document.getElementById('game-canvas');
    var g = c.getContext('2d');
    var w = c.width, h = c.height;
    var data = g.getImageData(0, 0, w, h).data;
    var dark = 0, red = 0, cream = 0, total = 0;
    var hash = 0;
    for (var i = 0; i < data.length; i += 4 * 37) {
      var r = data[i], gg = data[i + 1], b = data[i + 2];
      total++;
      var lum = (r * 0.299 + gg * 0.587 + b * 0.114);
      if (lum < 70) dark++;
      else if (lum > 200) cream++;
      if (r > 110 && r > gg * 1.45 && r > b * 1.45) red++;
      hash = (hash * 31 + r + gg * 3 + b * 7) % 1000000007;
    }
    return { w: w, h: h, dark: dark / total, red: red / total, cream: cream / total, hash: hash, total: total };
  });
}

(async function main() {
  if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
  console.log('\n[启动环境]');
  await startServer();
  console.log('  · 静态服务 http://127.0.0.1:' + PORT);
  try {
    await launchChrome();
    await connect();
  } catch (e) {
    console.log('  ✗ 无法启动 Chrome：' + e.message);
    process.exit(1);
  }
  await cdp('Runtime.enable');
  await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Page.navigate', { url: BASE });
  await sleep(1200);
  await evaluate('window.__IS_APP__ && window.__IS_APP__.screen');
  console.log('  · 页面已加载');

  console.log('\n[题名页]');
  var st = await evaluate('({ screen: __IS_APP__.screen, w: __IS_APP__.w, h: __IS_APP__.h })');
  check('初始为题名页', st.screen === 'title', st);
  check('画布按设备尺寸初始化', st.w === 390 && st.h === 844, st);
  var shot = await screenshot('01-title');
  check('题名截图有内容（> 15KB）', shot.length > 15360, shot.length);
  var px = await pixelStats();
  check('题名页是深色纸面（暗像素 > 25%）', px.dark > 0.25, px);
  check('题名页有红印章/红墨（红色像素 > 0.05%）', px.red > 0.0005, px);

  console.log('\n[主页]');
  var startPos = await evaluate('({x: __IS_APP__.layouts.title.start.x, y: __IS_APP__.layouts.title.start.y})');
  await tap(startPos.x, startPos.y);
  var homeState = await evaluate('({ screen: __IS_APP__.screen })');
  check('点题名进入主页', homeState.screen === 'home', homeState);
  await sleep(300);
  shot = await screenshot('02-home');
  check('主页截图有内容（> 20KB）', shot.length > 20480, shot.length);
  px = await pixelStats();
  check('主页是宣纸浅色底（亮像素 > 20%）', px.cream > 0.2, px);

  console.log('\n[关卡详情]');
  var stage = await evaluate('({x: __IS_APP__.layouts.home.stage.x, y: __IS_APP__.layouts.home.stage.y})');
  await tap(stage.x, stage.y);
  check('点据点进入关卡详情', (await evaluate('__IS_APP__.screen')) === 'level');
  await sleep(250);
  shot = await screenshot('03-level');
  check('关卡页截图有内容（> 15KB）', shot.length > 15360, shot.length);
  var modes = await evaluate('({pvp: __IS_APP__.layouts.level.pvp, three: __IS_APP__.layouts.level.three})');
  check('关卡页有三档模式按钮', !!modes.pvp && !!modes.three);

  console.log('\n[出征卡组]');
  var deckBtn = await evaluate('__IS_APP__.layouts.level.deck');
  await tap(deckBtn.x + deckBtn.w / 2, deckBtn.y + deckBtn.h / 2);
  check('打开出征卡组', (await evaluate('__IS_APP__.modal')) === 'deck');
  await sleep(250);
  shot = await screenshot('03b-deck');
  check('卡组页截图有内容（> 15KB）', shot.length > 15360, shot.length);
  var picks = await evalFn(function () {
    var app = window.__IS_APP__;
    var deck = app.save.deck();
    var cards = app.layouts.deck.cards;
    var out = { remove: null, add: null };
    cards.forEach(function (c) {
      if (!out.remove && deck.indexOf(c.id) >= 0 && window.InkSiege.Config.CARDS[c.id].cat !== 'unit') out.remove = c;
    });
    cards.forEach(function (c) {
      if (!out.add && deck.indexOf(c.id) < 0) out.add = c;
    });
    return out;
  });
  await tap(picks.remove.x + picks.remove.w / 2, picks.remove.y + picks.remove.h / 2);
  check('点卡下阵（8 → 7）', (await evaluate('__IS_APP__.deckDraft.length')) === 7);
  await tap(picks.add.x + picks.add.w / 2, picks.add.y + picks.add.h / 2);
  var deckAfter = await evaluate('__IS_APP__.deckDraft.slice()');
  check('点卡上阵（7 → 8）且含新卡', deckAfter.length === 8 && deckAfter.indexOf(picks.add.id) >= 0, deckAfter);
  var doneBtn = await evaluate('__IS_APP__.layouts.deck.done');
  await tap(doneBtn.x + doneBtn.w / 2, doneBtn.y + doneBtn.h / 2);
  check('整军完毕返回关卡页', (await evaluate('__IS_APP__.modal')) === null);
  check('卡组写入存档', (await evaluate('__IS_APP__.save.deck().length')) === 8 && (await evaluate('__IS_APP__.save.deck().indexOf("' + picks.add.id + '")')) >= 0);

  console.log('\n[两军对战 → 战斗]');
  await evaluate('__IS_APP__.levelId = 5; __IS_APP__.save.data.lastLevel = 5; true');
  await tap(modes.pvp.x + modes.pvp.w / 2, modes.pvp.y + modes.pvp.h / 2);
  check('点两军对战进入匹配', (await evaluate('__IS_APP__.screen')) === 'matching');
  await sleep(700);
  shot = await screenshot('04-matching');
  check('匹配截图有内容（> 10KB）', shot.length > 10240, shot.length);
  await sleep(1200);
  check('匹配后进入两军对战展示', (await evaluate('__IS_APP__.screen')) === 'vs');
  await screenshot('05-vs');
  await sleep(1700);
  check('对阵后进入战斗', (await evaluate('__IS_APP__.screen')) === 'battle');
  var battleInfo = await evaluate('__IS_APP__.battle.debugInfo()');
  check('战场已初始化（手牌 3 张）', battleInfo.blue.hand.length === 3, battleInfo.blue);
  check('AI 与我方同墨（无数值特权）', battleInfo.blue.ink === battleInfo.red.ink, battleInfo);

  console.log('\n[拖拽出兵]');
  var hud = await evalFn(function () {
    var app = window.__IS_APP__;
    var sim = app.battle;
    sim.sides.blue.ink = 10;
    var idx = 0;
    for (var i = 0; i < sim.sides.blue.hand.length; i++) {
      if (window.InkSiege.Config.CARDS[sim.sides.blue.hand[i]].cat === 'unit') { idx = i; break; }
    }
    return { cards: app.hudLay().cards, field: app.hudLay().field.field, w: app.w, index: idx };
  });
  var before = await evaluate('__IS_APP__.battle.units.length');
  await drag(hud.cards[hud.index].x + hud.cards[hud.index].w / 2, hud.cards[hud.index].y + hud.cards[hud.index].h / 2,
    hud.w / 2, hud.field.y + hud.field.h * 0.66);
  var after = await evaluate('({units: __IS_APP__.battle.units.length, queue: __IS_APP__.battle.sides.blue.queue.length, ink: __IS_APP__.battle.sides.blue.ink})');
  check('拖拽兵牌后出兵（或入队）', after.units > before || after.queue > 0, { before: before, after: after });
  await sleep(900);
  shot = await screenshot('06-battle');
  check('战斗截图有内容（> 25KB）', shot.length > 25600, shot.length);
  px = await pixelStats();
  check('战场有墨色兵与据点（暗像素 3%~70%）', px.dark > 0.03 && px.dark < 0.7, px);
  check('战场有红墨敌军（红色像素 > 0.1%）', px.red > 0.001, px);

  console.log('\n[三路 / 队列 / 决战]');
  var firstLane = await evalFn(function () {
    var list = window.__IS_APP__.battle.units.filter(function (u) { return u.side === 'blue'; });
    return list.length ? list[list.length - 1].lane : null;
  });
  check('出兵按落点分路（左/中/右）', firstLane === 'center' || firstLane === 'left' || firstLane === 'right', firstLane);
  await evalFn(function () { window.__IS_APP__.battle.sides.blue.ink = 0; return true; });
  var hud2 = await evaluate('({cards: __IS_APP__.hudLay().cards, field: __IS_APP__.hudLay().field.field, w: __IS_APP__.w})');
  await drag(hud2.cards[0].x + hud2.cards[0].w / 2, hud2.cards[0].y + hud2.cards[0].h / 2,
    hud2.w * 0.2, hud2.field.y + hud2.field.h * 0.6);
  var queued = await evaluate('({q: __IS_APP__.battle.sides.blue.queue.length})');
  check('墨不足自动入队', queued.q >= 1, queued);
  await evalFn(function () { window.__IS_APP__.battle.sides.blue.ink = 10; return true; });
  await sleep(700);
  check('队列回墨后自动出牌', (await evaluate('__IS_APP__.battle.sides.blue.queue.length')) === 0);
  var leftLane = await evalFn(function () {
    var list = window.__IS_APP__.battle.units.filter(function (u) {
      return u.side === 'blue' && u.lane === 'left';
    });
    return list.length;
  });
  check('左路落点派出左路兵', leftLane >= 1, leftLane);
  await evalFn(function () {
    var s = window.__IS_APP__.battle;
    s.t = s.duration - 29;
    return true;
  });
  await sleep(220);
  check('最后 30 秒进入决战', (await evaluate('__IS_APP__.lastPhase')) === 'final');

  console.log('\n[占点 / 墨相消]');
  await evalFn(function () {
    var app = window.__IS_APP__;
    var sim = app.battle;
    var node = sim.nodes[4];
    sim.spawnSquad('blue', { cls: 'shield', count: 4 }, node.x, node.y);
    sim.units.forEach(function (u) {
      if (u.side === 'neutral') { u.ink = 0; u.dead = true; }
      if (u.side === 'blue') {
        u.x = node.x; u.y = node.y;
        u.tx = node.x; u.ty = node.y;
        u.phase = 'assault'; u.target = node.id;
      }
    });
    sim.fastForward(4.5);
    return true;
  });
  var owned = await evaluate('__IS_APP__.battle.nodes.filter(function(n){return n.owner==="blue"}).length');
  check('站桩后可占领据点', owned >= 1, owned);
  var fxCount = await evaluate('__IS_APP__.field.particles.length');
  check('墨相消/占领有粒子特效', fxCount > 0, fxCount);
  await sleep(300);
  await screenshot('07-capture');

  console.log('\n[技卡协同]');
  await evalFn(function () {
    var app = window.__IS_APP__;
    var sim = app.battle;
    var x = 300, y = 430;
    for (var i = 0; i < 3; i++) {
      sim.units.push({
        id: 900000 + i, side: 'red', cls: 'shield', ink: 6, maxInk: 6,
        x: x + (i - 1) * 14, y: y + 8, tx: x, ty: y,
        phase: 'assault', target: 'core', speed: 0, range: 24,
        engaged: false, flash: 0, bob: 0, wet: 0, slow: 0, defT: 0
      });
    }
    sim.spawnZone('blue', window.InkSiege.Config.CARDS.ink_rain, x, y);
    sim.fastForward(0.5);
    sim.spawnZone('blue', window.InkSiege.Config.CARDS.fire_oil, x, y);
    return true;
  });
  await sleep(260);
  var combo = await evaluate('({n: __IS_APP__.battle.stats.combos, last: __IS_APP__.lastCombo})');
  check('墨雨 + 火计触发「蒸腾」', combo.n >= 1, combo);
  check('蒸腾有播报', combo.last === '蒸腾', combo.last);

  console.log('\n[暂停]');
  var pauseBtn = await evaluate('__IS_APP__.hudLay().pause');
  await tap(pauseBtn.x, pauseBtn.y);
  check('打开中军帐', (await evaluate('__IS_APP__.modal')) === 'pause');
  await sleep(250);
  shot = await screenshot('08-pause');
  check('暂停截图有内容（> 20KB）', shot.length > 20480, shot.length);
  var resume = await evaluate('__IS_APP__.layouts.pause.resume');
  await tap(resume.x + 20, resume.y + 20);
  check('可继续战斗', (await evaluate('__IS_APP__.modal')) === null);

  console.log('\n[结算]');
  await evalFn(function () {
    var app = window.__IS_APP__;
    var sim = app.battle;
    sim.sides.red.coreHp = 1;
    var core = sim.sides.red.core;
    sim.units.push({
      id: 999999, side: 'blue', cls: 'shield', ink: 5, maxInk: 5,
      x: core.x, y: core.y + 8, tx: core.x, ty: core.y + 8,
      phase: 'assault', target: 'core', speed: 0, range: 24,
      engaged: false, flash: 0, bob: 0, buffT: 0
    });
    return true;
  });
  await sleep(1400);
  var result = await evaluate('({modal: __IS_APP__.modal, status: __IS_APP__.battle.status, info: __IS_APP__.resultInfo})');
  check('破城后弹出结算', result.modal === 'result' && result.status === 'win', result);
  check('结算包含用时/占点/歼敌', !!result.info && !!result.info.timeText && typeof result.info.captures === 'number', result.info);
  await sleep(200);
  shot = await screenshot('09-result-win');
  check('结算截图有内容（> 20KB）', shot.length > 20480, shot.length);

  console.log('\n[回主页]');
  var homeBtn = await evaluate('__IS_APP__.layouts.result.home');
  await tap(homeBtn.x + 20, homeBtn.y + 10);
  check('结算可回主页', (await evaluate('__IS_APP__.screen')) === 'home');
  await sleep(350);
  await screenshot('10-home-after');

  console.log('\n[截图比对]');
  var names = Object.keys(shots);
  var unique = {};
  names.forEach(function (n) { unique[shots[n]] = true; });
  check('截图数量 >= 9', names.length >= 9, names.length);
  check('各界面截图互不相同', Object.keys(unique).length === names.length, Object.keys(unique).length + '/' + names.length);

  console.log('\n[稳定性]');
  check('无 JS 异常 / console.error', consoleErrors.length === 0, consoleErrors.slice(0, 3));
  check('没有出现白屏（战斗后画布仍有墨色）', px.dark > 0.05, px);
  var finalState = await evaluate('({screen: __IS_APP__.screen, save: __IS_APP__.save.data})');
  check('存档记录了胜利与解锁', finalState.save.wins >= 1 && finalState.save.unlocked >= 2, finalState.save);

  console.log('\n────────────────────────');
  console.log('通过 ' + passed + ' 项，失败 ' + failed + ' 项');
  console.log('截图目录：' + SHOTS);
  try { ws.close(); } catch (e) { /* ignore */ }
  if (chrome) chrome.kill('SIGKILL');
  if (server) server.close();
  process.exit(failed > 0 ? 1 : 0);
})().catch(function (e) {
  console.error('\nE2E 失败：', e && e.stack || e);
  try { ws.close(); } catch (err) { /* ignore */ }
  if (chrome) chrome.kill('SIGKILL');
  if (server) server.close();
  process.exit(1);
});

void CAPTURE_ONLY;
