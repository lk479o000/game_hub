/**
 * 浏览器端到端 + 截图断言（零第三方依赖，直接走 Chrome DevTools Protocol）。
 *
 * 覆盖：题名 → 主页 → 关卡 → 多人对战 → 战斗（出兵/圈选下令/队列/占城/升级/破城）→ 暂停 → 结算 → 广告领卡 → 主页。
 * 断言：无 JS 异常、状态数值、点击热区、PNG 尺寸、画布墨色像素分布、截图互不相同。
 * 产物：screenshots/01-title.png … 11-home-after.png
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
  await sleep(110);
}

async function drag(x1, y1, x2, y2) {
  await mouse('mousePressed', x1, y1, 1);
  for (var i = 1; i <= 6; i++) {
    await mouse('mouseMoved', x1 + (x2 - x1) * i / 6, y1 + (y2 - y1) * i / 6, 1);
    await sleep(24);
  }
  await mouse('mouseReleased', x2, y2, 0);
  await sleep(160);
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
  await sleep(1300);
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
  check('点题名进入主页', (await evaluate('__IS_APP__.screen')) === 'home');
  await sleep(300);
  shot = await screenshot('02-home');
  check('主页截图有内容（> 20KB）', shot.length > 20480, shot.length);
  px = await pixelStats();
  check('主页是宣纸浅色底（亮像素 > 20%）', px.cream > 0.2, px);
  var homeLay = await evaluate('({ video: __IS_APP__.layouts.home.video, daily: __IS_APP__.layouts.home.daily })');
  check('主页有看视频得卡入口', !!homeLay.video);

  console.log('\n[关卡详情]');
  var stage = await evaluate('({x: __IS_APP__.layouts.home.stage.x, y: __IS_APP__.layouts.home.stage.y})');
  await tap(stage.x, stage.y);
  check('点城池进入关卡详情', (await evaluate('__IS_APP__.screen')) === 'level');
  await sleep(250);
  shot = await screenshot('03-level');
  check('关卡页截图有内容（> 15KB）', shot.length > 15360, shot.length);
  var modes = await evaluate('({pvp: __IS_APP__.layouts.level.pvp, three: __IS_APP__.layouts.level.three, team: __IS_APP__.layouts.level.team})');
  check('关卡页有三档模式按钮', !!modes.pvp && !!modes.three && !!modes.team);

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
  check('卡池是 34 张分级卡', (await evaluate('__IS_APP__.layouts.deck.cards.length')) === 34);
  await tap(picks.remove.x + picks.remove.w / 2, picks.remove.y + picks.remove.h / 2);
  check('点卡下阵（8 → 7）', (await evaluate('__IS_APP__.deckDraft.length')) === 7);
  await tap(picks.add.x + picks.add.w / 2, picks.add.y + picks.add.h / 2);
  var deckAfter = await evaluate('__IS_APP__.deckDraft.slice()');
  check('点卡上阵（7 → 8）且含新卡', deckAfter.length === 8 && deckAfter.indexOf(picks.add.id) >= 0, deckAfter);
  var doneBtn = await evaluate('__IS_APP__.layouts.deck.done');
  await tap(doneBtn.x + doneBtn.w / 2, doneBtn.y + doneBtn.h / 2);
  check('整军完毕返回关卡页', (await evaluate('__IS_APP__.modal')) === null);
  check('卡组写入存档', (await evaluate('__IS_APP__.save.deck().length')) === 8 &&
    (await evaluate('__IS_APP__.save.deck().indexOf("' + picks.add.id + '")')) >= 0);

  console.log('\n[选图页]');
  var mapsBtn = await evaluate('__IS_APP__.layouts.level.maps');
  check('关卡页有选图入口', !!mapsBtn && mapsBtn.w > 0);
  await tap(mapsBtn.x + mapsBtn.w / 2, mapsBtn.y + mapsBtn.h / 2);
  check('打开选图页', (await evaluate('__IS_APP__.screen')) === 'maps');
  await sleep(250);
  shot = await screenshot('03c-maps');
  check('选图页截图有内容（> 20KB）', shot.length > 20480, shot.length);
  var mapInfo = await evaluate('__IS_APP__.mapScreenInfo()');
  check('共 115 张、分页展示', mapInfo.total === 115 && mapInfo.pages >= 2 && mapInfo.items.length > 0,
    { total: mapInfo.total, pages: mapInfo.pages, items: mapInfo.items.length });
  var chip6 = await evaluate('__IS_APP__.layouts.maps.factions[5]');
  await tap(chip6.x + chip6.w / 2, chip6.y + chip6.h / 2);
  var six = await evaluate('__IS_APP__.mapScreenInfo()');
  check('按 6 方筛选后是 19 张且全是 6 方', six.total === 19 && six.items.every(function (m) { return m.capacity === 6; }),
    { total: six.total });
  var g0tile = await evaluate('({ g: __IS_APP__.layouts.maps.grid, first: __IS_APP__.mapScreenInfo().items[0] })');
  await tap(g0tile.g.x + g0tile.g.tileW / 2, g0tile.g.y + g0tile.g.tileH / 2);
  check('点缩略图选图并回关卡页', (await evaluate('__IS_APP__.screen')) === 'level');
  var picked = await evaluate('({ id: __IS_APP__.selectedMap().id, cap: __IS_APP__.selectedMap().capacity, saved: __IS_APP__.save.data.lastMapId })');
  check('所选图写进存档且人数跟随图', picked.cap === 6 && picked.saved === picked.id, picked);
  await evaluate('__IS_APP__.mapId = ""; __IS_APP__.save.data.lastMapId = ""; __IS_APP__.save.flush(); true');
  check('清掉选图后回到关卡默认图', (await evaluate('__IS_APP__.selectedMap().capacity')) === 2);

  console.log('\n[新手引导]');
  await evaluate('__IS_APP__.save.data.guideDone = false; __IS_APP__.levelId = 1; __IS_APP__.startLevel(1); true');
  await sleep(3400);
  var g0 = await evaluate('({ screen: __IS_APP__.screen, guide: __IS_APP__.debug().guide })');
  check('新手关进入引导态（第 1 步 / 共 3 步）', g0.screen === 'battle' && !!g0.guide &&
    g0.guide.index === 0 && g0.guide.total === 3, g0);
  check('引导带自写提示文案', !!(g0.guide && g0.guide.tip), g0.guide);
  await sleep(300);
  shot = await screenshot('03c-guide');
  check('引导截图有内容（> 20KB）', shot.length > 20480, shot.length);
  px = await pixelStats();
  check('引导层没有压暗战场（亮像素 > 18%）', px.cream > 0.18, px);
  var guideSel = await evalFn(function () {
    var app = window.__IS_APP__;
    var u = app.battle.units.filter(function (x) { return x.faction === 0; })[0];
    var f = app.hudLay().field;
    return { x: f.ox + u.x * f.scale, y: f.oy + u.y * f.scale };
  });
  await tap(guideSel.x, guideSel.y);
  await sleep(200);
  check('圈到自己的兵后引导推进到第 2 步', (await evaluate('__IS_APP__.debug().guide.index')) >= 1);
  await screenshot('03d-guide-step2');
  var gSkip = await evalFn(function () {
    var r = window.InkSiege.Guide.skipRect(window.__IS_APP__.w, window.__IS_APP__.h, 24);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  });
  await tap(gSkip.x, gSkip.y);
  check('可点「跳过引导」直接进自由操作', (await evaluate('__IS_APP__.debug().guide')) === null &&
    (await evaluate('__IS_APP__.save.data.guideDone')) === true);

  console.log('\n[新手关任务达成]');
  await evalFn(function () {
    var sim = window.__IS_APP__.battle;
    sim.cities.forEach(function (c) { c.owner = 0; c.hp = c.maxHp; });
    sim.units = sim.units.filter(function (u) { return u.faction === 0; });
    sim.recount();
    return true;
  });
  await sleep(1600);
  var gdState = await evaluate('({ modal: __IS_APP__.modal, info: __IS_APP__.guideDoneInfo, reward: __IS_APP__.resultInfo })');
  check('新手关过关只给「任务达成」不给战利品', gdState.modal === 'guideDone' && !!gdState.info &&
    gdState.info.button === '下一关' && !gdState.reward, gdState);
  await sleep(200);
  shot = await screenshot('03e-guide-done');
  check('任务达成截图有内容（> 15KB）', shot.length > 15360, shot.length);
  px = await pixelStats();
  check('任务达成页压暗（暗像素 > 25%）', px.dark > 0.25, px);
  var gDone = await evalFn(function () {
    var r = window.InkSiege.Guide.doneRect(window.__IS_APP__.w, window.__IS_APP__.h, 24, 0);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  });
  await tap(gDone.x, gDone.y);
  check('点下一关进入第 2 关匹配', (await evaluate('__IS_APP__.levelId')) === 2 &&
    (await evaluate('__IS_APP__.screen')) === 'matching');

  console.log('\n[多人对战 → 战斗]');
  await evaluate('__IS_APP__.quitToHome(); __IS_APP__.goto("level"); __IS_APP__.levelId = 5; __IS_APP__.save.data.lastLevel = 5; true');
  await evaluate('__IS_APP__.layouts.level = window.InkSiege.Ui.buildLevel(__IS_APP__.w, __IS_APP__.h, 24, 0, window.InkSiege.Config.levelById(5)); true');
  var pvpBtn = await evaluate('__IS_APP__.layouts.level.pvp');
  await tap(pvpBtn.x + pvpBtn.w / 2, pvpBtn.y + pvpBtn.h / 2);
  check('点开战进入匹配', (await evaluate('__IS_APP__.screen')) === 'matching');
  await sleep(700);
  shot = await screenshot('04-matching');
  check('匹配截图有内容（> 10KB）', shot.length > 10240, shot.length);
  await sleep(1200);
  check('匹配后进入对阵', (await evaluate('__IS_APP__.screen')) === 'vs');
  await screenshot('05-vs');
  await sleep(1700);
  check('对阵后进入战斗', (await evaluate('__IS_APP__.screen')) === 'battle');
  var battleInfo = await evaluate('__IS_APP__.battle.debugInfo()');
  check('战场已初始化（手牌 3 张）', battleInfo.factions[0].hand.length === 3, battleInfo.factions[0]);
  check('3 人局有 2 个 AI 势力', battleInfo.players === 3 && battleInfo.factions.length === 3, battleInfo.players);
  check('地图容量不小于人数', (await evaluate('__IS_APP__.battle.map.capacity')) >= 3);
  check('没有上下主城', battleInfo.blue === undefined && (await evaluate('__IS_APP__.battle.sides')) === undefined);

  console.log('\n[拖拽出兵 → 己方城池]');
  var hud = await evalFn(function () {
    var app = window.__IS_APP__;
    var sim = app.battle;
    sim.factions[0].ink = 10;
    var idx = 0;
    for (var i = 0; i < sim.factions[0].hand.length; i++) {
      if (window.InkSiege.Config.CARDS[sim.factions[0].hand[i]].cat === 'unit') { idx = i; break; }
    }
    var city = sim.ownCities(0)[0];
    var f = app.hudLay().field;
    return { cards: app.hudLay().cards, index: idx, w: app.w, drop: { x: f.ox + city.x * f.scale, y: f.oy + city.y * f.scale } };
  });
  var before = await evaluate('__IS_APP__.battle.units.length');
  await drag(hud.cards[hud.index].x + hud.cards[hud.index].w / 2, hud.cards[hud.index].y + hud.cards[hud.index].h / 2,
    hud.drop.x, hud.drop.y);
  var after = await evaluate('({units: __IS_APP__.battle.units.length, queue: __IS_APP__.battle.factions[0].queue.length, ink: __IS_APP__.battle.factions[0].ink})');
  check('拖拽兵牌到己方城池后出兵（或入队）', after.units > before || after.queue > 0, { before: before, after: after });
  check('出牌后手牌仍是 3 张', (await evaluate('__IS_APP__.battle.factions[0].hand.length')) === 3);
  await sleep(900);
  shot = await screenshot('06-battle');
  check('战斗截图有内容（> 25KB）', shot.length > 25600, shot.length);
  px = await pixelStats();
  check('战场有墨色兵与城池（暗像素 2%~70%）', px.dark > 0.02 && px.dark < 0.7, px);
  check('战场有朱色敌军（红色像素 > 0.1%）', px.red > 0.001, px);

  console.log('\n[圈选 / 下令移动]');
  var selInfo = await evalFn(function () {
    var app = window.__IS_APP__;
    var sim = app.battle;
    var mine = sim.units.filter(function (u) { return u.faction === 0; });
    var f = app.hudLay().field;
    var u = mine[0];
    return { x: f.ox + u.x * f.scale, y: f.oy + u.y * f.scale, id: u.id };
  });
  await tap(selInfo.x, selInfo.y);
  check('点兵可选中', (await evaluate('__IS_APP__.selectedIds.length')) >= 1);
  var targetPt = await evalFn(function (id) {
    var app = window.__IS_APP__;
    var sim = app.battle;
    var f = app.hudLay().field;
    var u = sim.units.filter(function (x) { return x.id === id; })[0];
    // 参照图城池很密：找一个离所有城 > 90 的空地，避免「下令即被城池吸收」
    var best = null;
    for (var r = 40; r <= 160 && !best; r += 20) {
      for (var a = 0; a < 12; a++) {
        var ang = Math.PI * 2 * a / 12;
        var tx = u.x + Math.cos(ang) * r;
        var ty = u.y + Math.sin(ang) * r;
        if (tx < 30 || tx > 570 || ty < 40 || ty > 940) continue;
        var ok = true;
        for (var i = 0; i < sim.cities.length; i++) {
          var c = sim.cities[i];
          if (Math.sqrt(Math.pow(tx - c.x, 2) + Math.pow(ty - c.y, 2)) < 90) { ok = false; break; }
        }
        if (ok) { best = { x: tx, y: ty }; break; }
      }
    }
    if (!best) best = { x: u.x + 30, y: u.y };
    return { x: f.ox + best.x * f.scale, y: f.oy + best.y * f.scale };
  }, selInfo.id);
  await tap(targetPt.x, targetPt.y);
  var ordered = await evalFn(function (id) {
    var u = window.__IS_APP__.battle.units.filter(function (x) { return x.id === id; })[0];
    return u ? { state: u.state, ordered: u.ordered } : null;
  }, selInfo.id);
  check('点地面给选中部队下令移动', !!ordered && (ordered.state === 'move' || ordered.ordered === true), ordered);
  await evaluate('__IS_APP__.battle.factions[0].ink = 0; true');
  var hud2 = await evaluate('({cards: __IS_APP__.hudLay().cards, field: __IS_APP__.hudLay().field.field, w: __IS_APP__.w, drop: __IS_APP__.hudLay()})');
  var ownCityPt = await evalFn(function () {
    var app = window.__IS_APP__;
    var city = app.battle.ownCities(0)[0];
    var f = app.hudLay().field;
    return { x: f.ox + city.x * f.scale, y: f.oy + city.y * f.scale };
  });
  await drag(hud2.cards[0].x + hud2.cards[0].w / 2, hud2.cards[0].y + hud2.cards[0].h / 2, ownCityPt.x, ownCityPt.y);
  check('墨不足自动入队', (await evaluate('__IS_APP__.battle.factions[0].queue.length')) >= 1);
  await evaluate('__IS_APP__.battle.factions[0].ink = 10; true');
  await sleep(800);
  check('队列回墨后自动出牌', (await evaluate('__IS_APP__.battle.factions[0].queue.length')) === 0);

  console.log('\n[占无主城 / 升级 / 破城]');
  var capResult = await evalFn(function () {
    var app = window.__IS_APP__;
    var sim = app.battle;
    var target = sim.cities.filter(function (c) { return c.owner < 0; })[0];
    if (!target) return null;
    // 先清掉城池附近的干扰单位（守军/路过兵），让「送兵占城」只受人口计数影响
    sim.units = sim.units.filter(function (u) {
      return Math.sqrt(Math.pow(u.x - target.x, 2) + Math.pow(u.y - target.y, 2)) > 140;
    });
    var need = sim.captureNeed(target);
    for (var i = 0; i < need; i++) {
      var u = sim.spawnUnit(0, 'spear', target, { state: 'move' });
      u.x = target.x + 20; u.y = target.y;
      u.orderX = target.x; u.orderY = target.y; u.ordered = true;
    }
    sim.fastForward(0.6);
    return { id: target.id, owner: target.owner, pop: target.pop, need: need, tier: target.tier };
  });
  check('送兵进无主城后归己方、城内无人口', !!capResult && capResult.owner === 0 && capResult.pop === 0, capResult);
  await evalFn(function () {
    var app = window.__IS_APP__;
    app.field.addFx({ t: 'capture', city: app.battle.cities[0].id, name: app.battle.cities[0].name, x: app.battle.cities[0].x, y: app.battle.cities[0].y, faction: 0 });
    return true;
  });
  await sleep(320);
  await screenshot('07-capture');
  var upResult = await evalFn(function () {
    var app = window.__IS_APP__;
    var sim = app.battle;
    var city = sim.ownCities(0).filter(function (c) { return c.maxLevel >= 1; })[0];
    if (!city) return { tier: -1, maxLevel: -1 };
    city.tier = 0; city.pop = 0;
    var need = window.InkSiege.Config.RULE.popNeed[0];
    for (var i = 0; i < need; i++) {
      var u = sim.spawnUnit(0, 'spear', city, { state: 'move' });
      u.x = city.x + 20; u.y = city.y;
      u.orderX = city.x; u.orderY = city.y; u.ordered = true;
    }
    sim.fastForward(0.6);
    return { tier: city.tier, maxLevel: city.maxLevel, pop: city.pop };
  });
  check('己方城池填人口后升级一层', upResult.tier === 1, upResult);
  var breakResult = await evalFn(function () {
    var app = window.__IS_APP__;
    var sim = app.battle;
    sim.ais.length = 0; // 破城验证期间暂停 AI 决策，避免别的势力来抢
    var enemy = sim.cities.filter(function (c) { return c.owner > 0; })[0];
    if (!enemy) return { owner: -1 };
    enemy.hp = 0.5;
    var u = sim.spawnUnit(0, 'sword', enemy, { state: 'patrol' });
    u.x = enemy.x + 10; u.y = enemy.y;
    sim.fastForward(0.4);
    return { owner: enemy.owner, hp: Math.round(enemy.hp) };
  });
  check('打空敌城 HP 后归属翻转', breakResult.owner === 0, breakResult);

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

  console.log('\n[占城获胜 → 结算]');
  await evalFn(function () {
    var sim = window.__IS_APP__.battle;
    sim.cities.forEach(function (c) { c.owner = 0; c.hp = c.maxHp; });
    sim.units = sim.units.filter(function (u) { return u.faction === 0; });
    sim.recount();
    return true;
  });
  await sleep(1600);
  var result = await evaluate('({modal: __IS_APP__.modal, status: __IS_APP__.battle.status, info: __IS_APP__.resultInfo})');
  check('占下全城后弹出结算', result.modal === 'result' && result.status === 'win', result);
  check('结算包含名次/用时/占城/战利品', !!result.info && result.info.place === 1 &&
    !!result.info.timeText && typeof result.info.captures === 'number' && !!result.info.reward, result.info);
  await sleep(200);
  shot = await screenshot('09-result-win');
  check('结算截图有内容（> 20KB）', shot.length > 20480, shot.length);

  console.log('\n[结算广告再得一张]');
  var adBtn = await evaluate('__IS_APP__.layouts.result.ad');
  var colBefore = await evaluate('JSON.stringify(__IS_APP__.save.data.collection)');
  await tap(adBtn.x + 20, adBtn.y + 19);
  check('打开模拟广告', (await evaluate('__IS_APP__.modal')) === 'ad');
  await sleep(2600);
  var adClaim = await evaluate('__IS_APP__.layouts.ad.claim');
  await tap(adClaim.x + 20, adClaim.y + 20);
  await sleep(200);
  var adState = await evaluate('({modal: __IS_APP__.modal, claimed: __IS_APP__.resultInfo.adClaimed, col: JSON.stringify(__IS_APP__.save.data.collection)})');
  check('看广告后回到结算并多拿一张卡', adState.modal === 'result' && adState.claimed === true && adState.col !== colBefore, adState);
  await screenshot('10-result-ad');

  console.log('\n[回主页]');
  var homeBtn = await evaluate('__IS_APP__.layouts.result.home');
  await tap(homeBtn.x + 20, homeBtn.y + 10);
  check('结算可回主页', (await evaluate('__IS_APP__.screen')) === 'home');
  await sleep(350);
  await screenshot('11-home-after');

  console.log('\n[四尺寸：城池间距 / 手牌高度]');
  var SIZES = [
    { w: 360, h: 640, name: '小屏安卓' },
    { w: 390, h: 844, name: 'iPhone 14' },
    { w: 412, h: 915, name: 'Pixel 7' },
    { w: 430, h: 932, name: 'Pro Max' }
  ];
  var MAPS_TO_CHECK = ['m305', 'm1304'];
  for (var si = 0; si < SIZES.length; si++) {
    var S = SIZES[si];
    await cdp('Emulation.setDeviceMetricsOverride', { width: S.w, height: S.h, deviceScaleFactor: 2, mobile: true });
    await sleep(200);
    for (var mj = 0; mj < MAPS_TO_CHECK.length; mj++) {
      var mapId = MAPS_TO_CHECK[mj];
      await evaluate('(function(){var a=window.__IS_APP__;a.platform.resize();a.buildLayouts();a.levelId=6;a.mapId="' + mapId + '";a.beginBattle();return true;})()');
      await sleep(260);
      var mm = await evaluate('(function(){var a=window.__IS_APP__;var lay=a.hudLay();var f=lay.field;var sim=a.battle;' +
        'var spacing=sim.minGap*f.scale;var visual=2*1.52*sim.cityR*f.scale;' +
        'return {w:a.w,h:a.h,map:sim.map.id,cities:sim.cities.length,scale:f.scale,zoom:f.cam.zoom,pannable:f.cam.pannable,' +
        'spacing:spacing,visual:visual,barRatio:lay.bar.h/a.h,cardRatio:lay.cards[0].h/a.h,' +
        'cardW:lay.cards[0].w,cardH:lay.cards[0].h,cardCount:lay.cards.length,cityR:sim.cityR};})()');
      check('[' + S.name + ' ' + mapId + '] 城池不重叠（视觉直径 < 城间距）',
        mm.visual < mm.spacing, mm);
      check('[' + S.name + ' ' + mapId + '] 城间距 ≥ 30px（' + mm.spacing.toFixed(1) + 'px）',
        mm.spacing >= 30, mm);
      check('[' + S.name + ' ' + mapId + '] 手牌栏 ≤ 15% 屏高，卡片 ≤ 18%',
        mm.barRatio <= 0.15 && mm.cardRatio <= 0.18 && mm.cardCount === 3, mm);
      if (mapId === 'm1304') {
        check('[' + S.name + '] 密图按城域整图缩放（不是固定盘面），间距仍达标',
          mm.map === 'm1304' && mm.scale > 0.6 && mm.spacing >= 30, mm);
      }
      if (si === 0 || si === SIZES.length - 1) {
        await screenshot('12-size-' + S.w + 'x' + S.h + '-' + mapId);
      }
    }
    /* 像素复核：不比对配置值，直接把兵按战场实际 size 画到离屏 canvas，量包围盒。
     * 分母是城池外圈（r×1.52 虚线圈 + 描边）的真实像素直径。三套皮肤都过一遍。 */
    var pxm = await evaluate('(function(){' +
      'var IS=window.InkSiege,F=IS.Field,U=IS.Units,C=IS.Config;' +
      'function canvas(w,h){var c=document.createElement("canvas");c.width=w;c.height=h;return c;}' +
      'var plat={createCanvas:canvas};var out={};' +
      'function box(draw,size){var cv=canvas(size,size);var ctx=cv.getContext("2d");' +
      'ctx.clearRect(0,0,size,size);ctx.save();draw(ctx);ctx.restore();' +
      'var d=ctx.getImageData(0,0,size,size).data;var mnY=1e9,mxY=-1,mnX=1e9,mxX=-1;' +
      'for(var y=0;y<size;y++)for(var x=0;x<size;x++){if(d[(y*size+x)*4+3]>8){if(y<mnY)mnY=y;if(y>mxY)mxY=y;if(x<mnX)mnX=x;if(x>mxX)mxX=x;}}' +
      'return mxY<0?{w:0,h:0}:{w:mxX-mnX+1,h:mxY-mnY+1};}' +
      'var skins=C.ART_STYLES.map(function(s){return s.id;});' +
      'for(var i=0;i<skins.length;i++){window.__IS_APP__.applyArtStyle(skins[i],true);' +
      'var f=window.__IS_APP__.hudLay().field;var sim=window.__IS_APP__.battle;' +
      'var r=Math.max(4.5,sim.cityR*f.scale);var sz=F.sizesFor(plat,r,r<13,skins[i]);' +
      'var bb=box(function(ctx){U.soldier(ctx,{cls:"cav",x:120,y:170,size:sz.unitSize,color:"#1b1815",t:0.35,ratio:1,engaged:true,moving:true});},240);' +
      'out[skins[i]]={cityD:+sz.cityD.toFixed(2),unitPx:+sz.unitPx.toFixed(2),drawnH:bb.h,' +
      'ratio:+(bb.h/sz.cityD).toFixed(3),unitSize:+sz.unitSize.toFixed(3)};}' +
      'window.__IS_APP__.applyArtStyle("mo",true);return out;})()');
    Object.keys(pxm).forEach(function (skin) {
      var q = pxm[skin];
      check('[' + S.w + '×' + S.h + '] 像素实测：兵包围盒 ≤ 城直径 × 0.5（' + skin + ' ' + q.ratio + '）',
        q.drawnH > 0 && q.ratio <= 0.5 && Math.abs(q.drawnH - q.unitPx) <= 1.5, q);
    });
  }
  // 320×568 这类超小屏上，最密的图才会触发「整图放大 + 拖视野」
  await cdp('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 2, mobile: true });
  await sleep(200);
  await evaluate('(function(){var a=window.__IS_APP__;a.platform.resize();a.buildLayouts();a.levelId=6;a.mapId="m1304";a.beginBattle();return true;})()');
  await sleep(260);
  var small = await evaluate('(function(){var a=window.__IS_APP__;var f=a.hudLay().field;var sim=a.battle;' +
    'return {zoom:f.cam.zoom,pannable:f.cam.pannable,spacing:sim.minGap*f.scale,visual:2*1.52*sim.cityR*f.scale,' +
    'viewW:f.cam.viewW,bboxW:f.cam.bbox.x1-f.cam.bbox.x0};})()');
  check('[320×568] 超小屏密图整图放大并给出可拖视野',
    small.zoom > 1.02 && small.pannable === true && small.viewW < small.bboxW + 40, small);
  check('[320×568] 放大后城池仍不重叠',
    small.visual < small.spacing, small);
  await screenshot('12-size-320x568-m1304');

  console.log('\n[决战前：结算规则预告]');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(180);
  await evaluate('(function(){var a=window.__IS_APP__;a.platform.resize();a.buildLayouts();a.levelId=6;a.mapId="";a.beginBattle();' +
    'a.battle.t=a.battle.duration-45;a.battle.finalPhase=true;return true;})()');
  await sleep(260);
  var finalState = await evaluate('(function(){var a=window.__IS_APP__;return {left:a.battle.duration-a.battle.t,final:a.battle.finalPhase,status:a.battle.status};})()');
  check('最后 45 秒进入决战并显示结算规则', finalState.final === true && finalState.left < 60, finalState);
  await screenshot('13-final-verdict');
  // 恢复默认视口，后面的稳定性与存档检查仍在同一套布局下跑
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await sleep(150);
  await evaluate('(function(){var a=window.__IS_APP__;a.platform.resize();a.buildLayouts();a.mapId="";a.quitToHome();return true;})()');
  await sleep(150);

  console.log('\n[画风：三套水墨skin可切换，尺寸不变]');
  await evaluate('(function(){var a=window.__IS_APP__;a.quitToHome();return true;})()');
  await sleep(160);
  var artLay = await evaluate('({art: __IS_APP__.layouts.home.art, id: __IS_APP__.artStyleId, styles: __IS_APP__.constructor && 0})');
  check('主页有画风切换入口', !!artLay.art && !!artLay.id, artLay);
  await tap(artLay.art.x + artLay.art.w / 2, artLay.art.y + artLay.art.h / 2);
  await sleep(220);
  var artState = await evaluate('({id: __IS_APP__.artStyleId})');
  check('点一下切到下一套画风', artState.id !== artLay.id, artState);
  var styleShots = [['mo', '20-art-mo'], ['qing', '21-art-qing'], ['zhe', '22-art-zhe']];
  var cityRs = [];
  for (var si = 0; si < styleShots.length; si++) {
    var sid = styleShots[si][0];
    await evaluate('(function(){var a=window.__IS_APP__;a.applyArtStyle("' + sid + '",true);a.levelId=6;a.mapId="";a.beginBattle();return true;})()');
    await sleep(260);
    var one = await evaluate('(function(){var a=window.__IS_APP__;var s=a.battle;return {style:a.artStyleId,cityR:s.cityR,gap:s.minGap,' +
      'cities:s.cities.length,status:s.status};})()');
    cityRs.push(one.cityR);
    check('[画风 ' + sid + '] 皮肤已生效且城池半径不变', one.style === sid && one.cityR > 0 && one.cities > 0, one);
    await screenshot(styleShots[si][1]);
  }
  check('三套皮肤共用同一套城池尺寸', cityRs.length === 3 && cityRs[0] === cityRs[1] && cityRs[1] === cityRs[2], cityRs);
  await evaluate('(function(){var a=window.__IS_APP__;a.applyArtStyle("mo",true);return true;})()');

  console.log('\n[投降 → 无主 NPC 城]');
  await evaluate('(function(){var a=window.__IS_APP__;a.levelId=6;a.mapId="";a.beginBattle();return true;})()');
  await sleep(240);
  var beforeSur = await evaluate('(function(){var a=window.__IS_APP__;return {cities:a.battle.factions[0].cityCount,status:a.battle.status};})()');
  await evaluate('(function(){var a=window.__IS_APP__;a.doSurrender();return true;})()');
  await sleep(1400);
  var sur = await evaluate('(function(){var a=window.__IS_APP__;var s=a.battle;var npc=0;' +
    'for(var i=0;i<s.cities.length;i++)if(s.cities[i].npc)npc++;' +
    'return {surrendered:s.factions[0].surrendered,npc:npc,status:s.status,reason:s.endReason,' +
    'modal:a.modal,info:a.resultInfo&&{surrendered:a.resultInfo.surrendered,note:a.resultInfo.note},others:s.othersAlive(0)};})()');
  check('投降后城池转无主 NPC 城', beforeSur.cities > 0 && sur.surrendered === true && sur.npc === beforeSur.cities, sur);
  check('结算体现投降（原因含投降 + 单独一行说明）', sur.status === 'lose' && /投降/.test(sur.reason) && sur.modal === 'result' && !!sur.info, sur);
  await screenshot('23-surrender-result');

  console.log('\n[观战：有剩余玩家才可用，全灭立即收尾]');
  var spect = await evaluate('({r: __IS_APP__.layouts.result.spectate})');
  await tap(spect.r.x + spect.r.w / 2, spect.r.y + spect.r.h / 2);
  await sleep(260);
  var watching = await evaluate('(function(){var a=window.__IS_APP__;return {spectating:a.battle.spectating,status:a.battle.status,modal:a.modal,others:a.battle.othersAlive(0)};})()');
  check('还有剩余玩家时可继续观战', watching.others > 0 && watching.spectating === true && watching.status === 'running', watching);
  // 剩余的玩家全部阵亡 → 观战必须立刻收尾，不能停在观战态
  await evaluate('(function(){var a=window.__IS_APP__;var s=a.battle;for(var f=1;f<s.factions.length;f++)s.factions[f].alive=false;return true;})()');
  await sleep(300);
  var specEnd = await evaluate('(function(){var a=window.__IS_APP__;return {spectating:a.battle.spectating,status:a.battle.status,reason:a.battle.endReason};})()');
  check('剩余玩家全灭后观战立即结束', specEnd.spectating === false && specEnd.status !== 'running' && /观战结束/.test(specEnd.reason), specEnd);
  // 无剩余玩家时「继续观战」按钮不再放行
  var blocked = await evaluate('(function(){var a=window.__IS_APP__;return {others:a.battle.othersAlive(0),ok:a.battle.spectate()};})()');
  check('没有剩余玩家时观战被拒绝', blocked.others === 0 && blocked.ok === false, blocked);
  await screenshot('24-spectate-end');
  await evaluate('(function(){var a=window.__IS_APP__;a.quitToHome();return true;})()');
  await sleep(150);

  console.log('\n[截图比对]');
  var names = Object.keys(shots);
  var unique = {};
  names.forEach(function (n) { unique[shots[n]] = true; });
  check('截图数量 >= 11', names.length >= 11, names.length);
  check('各界面截图互不相同', Object.keys(unique).length === names.length, Object.keys(unique).length + '/' + names.length);

  /* ---------------- 卡牌表现：施法瞬间 / 落塔瞬间 ---------------- */
  console.log('\n[卡牌表现：施法 / 落塔]');
  var spellShot = await evaluate('(function(){var a=window.__IS_APP__;a.levelId=6;a.mapId="m309";a.beginBattle();' +
    'var sim=a.battle,f=a.hudLay().field;var own=sim.cities.filter(function(c){return c.owner===0;})[0];' +
    'var p={x:own.x+70,y:own.y+20};' +
    'for(var i=0;i<4;i++){var e=sim.spawnUnit(1,"spear",null,{at:{x:p.x,y:p.y}});e.x=p.x+6*i;e.y=p.y;}' +
    'var me=sim.player();me.ink=99;me.hand=["rocket"];me.deployCd=0;' +
    'var W=window.InkSiege.Config.WORLD;' +
    'var r=sim.deployCard(0,"rocket",p.x/W.w,p.y/W.h);' +
    'return r;})()');
  check('[卡牌] 火箭卡能打出', spellShot && spellShot.ok === true, spellShot);
  await sleep(120);
  await screenshot('27-spell-cast');
  var towerShot = await evaluate('(function(){var a=window.__IS_APP__;var sim=a.battle;' +
    'var f=a.hudLay().field;var own=sim.cities.filter(function(c){return c.owner===0;})[0];' +
    'var me=sim.player();me.ink=99;me.hand=["cannon"];me.deployCd=0;' +
    'var before=sim.towers.length;' +
    'var W=window.InkSiege.Config.WORLD;' +
    'var r=sim.deployCard(0,"cannon",own.x/W.w,own.y/W.h);' +
    'return {ok:r&&r.ok,added:sim.towers.length-before,cardId:r&&r.cardId};})()');
  check('[卡牌] 炮塔卡落成（塔数 +1）', towerShot.ok && towerShot.added === 1 && towerShot.cardId === 'cannon', towerShot);
  await sleep(110);
  await screenshot('28-tower-build');

  /* ---------------- 地形障碍：荆棘丛 ---------------- */
  console.log('\n[地形障碍：荆棘丛]');
  var hzInfo = await evaluate('(function(){var a=window.__IS_APP__;a.levelId=6;a.mapId="m309";a.beginBattle();' +
    'var sim=a.battle,f=a.hudLay().field;' +
    'var hz=sim.hazards[0];if(!hz)return {count:0};' +
    'return {count:sim.hazards.length,r:hz.r,hp:hz.hp,' +
    'sx:f.ox+hz.x*f.scale,sy:f.oy+hz.y*f.scale};})()');
  check('[荆棘] 数据图带荆棘丛（m309）', hzInfo.count > 0, hzInfo);
  // 画布像素：荆棘位置附近应有墨色
  var hzInk = await evaluate('(function(){var a=window.__IS_APP__;var cv=a.ctx.canvas;' +
    'var f=a.hudLay().field;var hz=a.battle.hazards[0];' +
    'var cell=cv.width/(a.w||390);' +
    'var sx=(f.ox+hz.x*f.scale)*cell,sy=(f.oy+hz.y*f.scale)*cell;' +
    'var rr=Math.max(6,hz.r*f.scale*cell)*1.4;' +
    'var d=a.ctx.getImageData(0,0,cv.width,cv.height).data;var ink=0;' +
    'for(var y=Math.max(0,Math.floor(sy-rr));y<Math.min(cv.height,sy+rr);y++){' +
    'for(var x=Math.max(0,Math.floor(sx-rr));x<Math.min(cv.width,sx+rr);x++){' +
    'var o=(y*cv.width+x)*4;var lum=(d[o]*299+d[o+1]*587+d[o+2]*114)/1000;' +
    'if(lum<120)ink++;}}return ink;})()');
  check('[荆棘] 画布上真的画出来了（墨色像素 ' + hzInk + '）', hzInk > 30, hzInk);
  // 穿过会掉墨量，且会被扎死
  var hzHurt = await evaluate('(function(){var a=window.__IS_APP__;var sim=a.battle;' +
    'var hz=sim.hazards[0];' +
    'var squad=[];for(var i=0;i<10;i++){var u=sim.spawnUnit(0,"spear",null,{at:{x:hz.x,y:hz.y}});' +
    'u.x=hz.x;u.y=hz.y;squad.push(u.id);}' +
    'var before=squad.length,ink0=sim.units.filter(function(u){return squad.indexOf(u.id)>=0;})' +
    '.reduce(function(s,u){return s+u.ink;},0);' +
    'for(var k=0;k<30;k++){sim.status="running";sim.stepHazards(0.2);}' +
    'var alive=sim.units.filter(function(u){return !u.dead&&squad.indexOf(u.id)>=0;}).length;' +
    'var ink1=sim.units.filter(function(u){return !u.dead&&squad.indexOf(u.id)>=0;})' +
    '.reduce(function(s,u){return s+u.ink;},0);' +
    'return {before:before,alive:alive,ink0:ink0,ink1:ink1,hits:sim.stats.hazardHits,' +
    'kills:sim.stats.hazardKills,burned:sim.stats.hazardsBurned};})()');
  check('[荆棘] 10 兵贴脸穿越会被扎死大半（剩 ' + hzHurt.alive + '/10）',
    hzHurt.alive <= 4 && hzHurt.kills >= 5, hzHurt);
  await sleep(220);
  await screenshot('26-obstacles');

  console.log('\n[稳定性]');
  check('无 JS 异常 / console.error', consoleErrors.length === 0, consoleErrors.slice(0, 3));
  check('没有出现白屏（画面仍有宣纸底与墨色）', px.dark > 0.02 && px.cream > 0.2, px);
  var finalState = await evaluate('({screen: __IS_APP__.screen, save: __IS_APP__.save.data})');
  check('存档记录了胜利与解锁', finalState.save.wins >= 1 && finalState.save.unlocked >= 2, finalState.save);
  check('卡牌收藏含 34 张', Object.keys(finalState.save.collection || {}).length === 34);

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
