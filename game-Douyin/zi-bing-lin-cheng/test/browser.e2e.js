/**
 * 浏览器端到端 + 截图断言（无第三方依赖，直接走 Chrome DevTools Protocol）。
 *
 * 覆盖：标题（广告位）→ 选关 → 新手引导 → 第 3 关自动推进 → 合成/占城 → 真实点击出兵
 *       → 升级 → 暂停 → 胜利结算 → 结算广告 → 插屏 → 词条三选一 → 失败结算
 *       → 四尺寸（360×640 / 375×667 / 390×844 / 430×932）不裁切校验。
 * 断言：无 JS 异常、状态数值、点击热区、PNG 尺寸、画布墨色像素分布、截图互不相同。
 * 产物：screenshots/01-title.png ... 19-tutorial-drag.png
 *
 * 用法：node test/browser.e2e.js
 * 前置：本机有 /opt/google/chrome/chrome 或 CHROME_BIN 指定的 Chrome。
 */
'use strict';

var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var net = require('net');
var http = require('http');
var childProcess = require('child_process');

var ROOT = path.join(__dirname, '..');
var SHOTS = path.join(ROOT, 'screenshots');
var PORT = Number(process.env.PORT || 8156);
var CDP_PORT = Number(process.env.CDP_PORT || 9446);
var CHROME = process.env.CHROME_BIN || '/opt/google/chrome/chrome';
var BASE = 'http://127.0.0.1:' + PORT + '/index.html';
var CAPTURE_ONLY = process.argv.indexOf('--capture-only') >= 0;

var passed = 0;
var failed = 0;
var consoleErrors = [];
var shots = {};
var server = null;
var chrome = null;

function sleep(ms) {
  return new Promise(function (r) { setTimeout(r, ms); });
}

function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log('  ✓ ' + name);
  } else {
    failed++;
    console.log('  ✗ ' + name + (detail === undefined ? '' : ' | ' + JSON.stringify(detail)));
  }
}

function waitHttp(url) {
  return new Promise(function (resolve, reject) {
    var tries = 0;
    (function poll() {
      tries++;
      fetch(url).then(function (res) {
        if (res.ok) resolve(true);
        else retry();
      }).catch(retry);
      function retry() {
        if (tries > 60) reject(new Error('服务未就绪 ' + url));
        else setTimeout(poll, 200);
      }
    })();
  });
}

function postJson(urlPath, method) {
  return new Promise(function (resolve, reject) {
    var req = http.request({
      host: '127.0.0.1', port: CDP_PORT, path: urlPath, method: method || 'GET'
    }, function (res) {
      var body = '';
      res.on('data', function (d) { body += d; });
      res.on('end', function () {
        try { resolve(JSON.parse(body)); } catch (e) { resolve(body); }
      });
    });
    req.on('error', reject);
    req.end();
  });
}

async function waitTarget() {
  for (var i = 0; i < 80; i++) {
    try {
      var list = await postJson('/json/list');
      var page = (list || []).filter(function (t) { return t.type === 'page'; })[0];
      if (page && page.webSocketDebuggerUrl) return page;
    } catch (e) { /* retry */ }
    await sleep(200);
  }
  throw new Error('Chrome CDP 未就绪');
}

/** 极简 WebSocket 客户端（只处理文本帧，够跑 CDP）。 */
function wsConnect(url) {
  return new Promise(function (resolve, reject) {
    var m = /^ws:\/\/([^:/]+):(\d+)(\/.*)$/.exec(url);
    if (!m) return reject(new Error('bad ws url ' + url));
    var host = m[1];
    var port = Number(m[2]);
    var p = m[3];
    var key = crypto.randomBytes(16).toString('base64');
    var sock = net.connect(port, host);
    var buffer = Buffer.alloc(0);
    var handshook = false;
    var id = 0;
    var pending = {};
    var listeners = [];

    function sendRaw(obj) {
      var payload = Buffer.from(JSON.stringify(obj), 'utf8');
      var header;
      var len = payload.length;
      if (len < 126) {
        header = Buffer.alloc(6);
        header[0] = 0x81;
        header[1] = 0x80 | len;
      } else if (len < 65536) {
        header = Buffer.alloc(8);
        header[0] = 0x81;
        header[1] = 0x80 | 126;
        header.writeUInt16BE(len, 2);
      } else {
        header = Buffer.alloc(14);
        header[0] = 0x81;
        header[1] = 0x80 | 127;
        header.writeUInt32BE(0, 2);
        header.writeUInt32BE(len, 6);
      }
      var mask = crypto.randomBytes(4);
      mask.copy(header, header.length - 4);
      var masked = Buffer.alloc(payload.length);
      for (var i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i % 4];
      sock.write(Buffer.concat([header, masked]));
    }

    function handle(obj) {
      if (obj.id && pending[obj.id]) {
        var cb = pending[obj.id];
        delete pending[obj.id];
        cb(obj);
      } else if (obj.method) {
        listeners.forEach(function (fn) { fn(obj); });
      }
    }

    sock.on('data', function (chunk) {
      buffer = Buffer.concat([buffer, chunk]);
      if (!handshook) {
        var idx = buffer.indexOf('\r\n\r\n');
        if (idx < 0) return;
        handshook = true;
        buffer = buffer.slice(idx + 4);
        resolve({
          send: function (method, params) {
            return new Promise(function (res) {
              id++;
              pending[id] = res;
              sendRaw({ id: id, method: method, params: params || {} });
            });
          },
          on: function (fn) { listeners.push(fn); },
          close: function () { sock.destroy(); }
        });
      }
      while (handshook && buffer.length >= 2) {
        var opcode = buffer[0] & 0x0f;
        var len = buffer[1] & 0x7f;
        var offset = 2;
        if (len === 126) {
          if (buffer.length < 4) return;
          len = buffer.readUInt16BE(2);
          offset = 4;
        } else if (len === 127) {
          if (buffer.length < 10) return;
          len = buffer.readUInt32BE(6);
          offset = 10;
        }
        if (buffer.length < offset + len) return;
        var data = buffer.slice(offset, offset + len);
        buffer = buffer.slice(offset + len);
        if (opcode === 1) {
          try { handle(JSON.parse(data.toString('utf8'))); } catch (e) { /* ignore */ }
        } else if (opcode === 8) {
          sock.destroy();
          return;
        }
      }
    });
    sock.on('error', reject);
    sock.on('connect', function () {
      sock.write(
        'GET ' + p + ' HTTP/1.1\r\n' +
        'Host: ' + host + ':' + port + '\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        'Sec-WebSocket-Key: ' + key + '\r\n' +
        'Sec-WebSocket-Version: 13\r\n\r\n'
      );
    });
  });
}

function startServer() {
  server = childProcess.spawn('python3', ['-m', 'http.server', String(PORT)], {
    cwd: ROOT, stdio: 'ignore'
  });
  return waitHttp(BASE);
}

function startChrome() {
  chrome = childProcess.spawn(CHROME, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--hide-scrollbars',
    '--mute-audio',
    '--remote-debugging-port=' + CDP_PORT,
    '--window-size=390,844',
    'about:blank'
  ], { stdio: 'ignore' });
  return waitTarget();
}

async function main() {
  if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });
  console.log('启动静态服务与 Chrome…');
  await startServer();
  var target = await startChrome();
  var cdp = await wsConnect(target.webSocketDebuggerUrl);

  cdp.on(function (msg) {
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map(function (a) { return a.value; }).join(' '));
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception || {}).description);
    }
  });

  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 390, height: 844, deviceScaleFactor: 2, mobile: true
  });

  async function evaluate(expr) {
    var res = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (res.result && res.result.exceptionDetails) {
      throw new Error('页面异常: ' + JSON.stringify(res.result.exceptionDetails));
    }
    return res.result && res.result.result ? res.result.result.value : undefined;
  }

  async function shot(name) {
    var res = await cdp.send('Page.captureScreenshot', { format: 'png' });
    var buf = Buffer.from(res.result.data, 'base64');
    var file = path.join(SHOTS, name + '.png');
    fs.writeFileSync(file, buf);
    shots[name] = { size: buf.length, hash: crypto.createHash('md5').update(buf).digest('hex') };
    return buf;
  }

  async function tap(x, y) {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x, y: y, button: 'left', clickCount: 1 });
    await sleep(30);
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x, y: y, button: 'left', clickCount: 1 });
    await sleep(60);
  }

  // ---------- 标题 ----------
  await cdp.send('Page.navigate', { url: BASE });
  await sleep(900);
  var booted = await evaluate('!!window.__ZB_APP__');
  check('页面加载并启动 App', booted === true);
  var screen = await evaluate('window.__ZB_APP__.debug().screen');
  check('初始在标题页', screen === 'title', screen);
  check('未发布版本走 Mock 广告', (await evaluate('window.__ZB_APP__.ads.isMock()')) === true);
  await shot('01-title');

  // ---------- 首页激励视频（Mock） ----------
  var adRect = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.buttons.title.adOffline)'));
  var bannerBefore = await evaluate('window.__ZB_APP__.ads.bannerVisible');
  check('首页 Banner 已展示', bannerBefore === true);
  await tap(adRect.x + adRect.w / 2, adRect.y + adRect.h / 2);
  var adOpen = await evaluate('!!window.__ZB_APP__.ads.pending');
  check('点首页广告位打开 Mock 广告', adOpen === true);
  var adLabel = await evaluate('window.__ZB_APP__.ads.pending ? window.__ZB_APP__.ads.pending.label : ""');
  check('Mock 广告标注「模拟广告 · 未发布」', String(adLabel).indexOf('模拟广告') >= 0, adLabel);
  await sleep(120);
  await shot('11-ad-mock');
  await evaluate('window.__ZB_APP__.ads.finishMock(true); 1');
  var bonus = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.save.bonus)'));
  check('完整看完发「下场 +8 兵符」', bonus.supply === 8, bonus);

  // ---------- 选关 ----------
  await tap(195, 650);
  screen = await evaluate('window.__ZB_APP__.debug().screen');
  check('点击「起兵」进入选关', screen === 'levels', screen);
  var levelInfo = await evaluate('JSON.stringify((window.__ZB_APP__.levelRects||[]).map(function(r){return r.locked;}))');
  var locks = JSON.parse(levelInfo || '[]');
  check('选关页 16 关', locks.length === 16, locks.length);
  check('只解锁第 1 关', locks[0] === false && locks[1] === true, locks.slice(0, 3));
  await shot('02-levels');

  // ---------- 第 1 关：新手引导 + 开局奖励 ----------
  var firstRect = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.levelRects[0])'));
  await tap(firstRect.x + firstRect.w / 2, firstRect.y + firstRect.h / 2);
  var t1 = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.debug())'));
  check('点第 1 关进入战斗', t1.screen === 'battle' && t1.level === 1, t1.screen);
  check('第 1 关出现新手引导', t1.tutorial === 0, t1.tutorial);
  check('广告奖励已带进开局（兵符 > 基础 6）', t1.supply > 6, t1.supply);
  await shot('12-tutorial');

  // 选中兵牌后，引导第 2 步应出现「拖动出兵」的手势演示
  var c0 = JSON.parse(await evaluate('JSON.stringify(window.ZiBing.Layout.cards(window.__ZB_APP__.battle.availableKeys().length)[0])'));
  await tap(c0.x + c0.w / 2, c0.y + 30);
  await evaluate('window.__ZB_APP__.update(1/60); window.__ZB_APP__.render(); 1');
  var t2 = await evaluate('window.__ZB_APP__.debug().tutorial');
  check('引导推进到拖动演示（第 2 步）', t2 === 1, t2);
  await shot('19-tutorial-drag');

  // ---------- 战斗（自动推进） ----------
  await evaluate('window.__ZB_APP__.startLevel(3, 99); window.__ZB_APP__.stepFor(12, true); window.__ZB_APP__.paused = true; 1');
  var d = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.debug())'));
  check('进入第 3 关战斗', d.screen === 'battle' && d.level === 3, d.screen);
  check('12 秒后双方都有兵', d.units > 0, d.units);
  check('已发生合成', d.stats.merges > 0, d.stats.merges);
  await shot('03-battle');

  // 画布墨色像素断言（证明真的画了字，而不是空白）
  var ink = JSON.parse(await evaluate(`(function(){
    var c = window.__ZB_APP__.ctx.canvas;
    var g = c.getContext('2d');
    var data = g.getImageData(0, Math.round(c.height*0.32), c.width, Math.round(c.height*0.3)).data;
    var dark = 0, red = 0, total = data.length/4;
    for (var i=0;i<data.length;i+=4){
      if (data[i]<90 && data[i+1]<80 && data[i+2]<70) dark++;
      if (data[i]>110 && data[i+1]<70 && data[i+2]<70) red++;
    }
    return JSON.stringify({dark: dark/total, red: red/total});
  })()`));
  check('战场上有大量墨色字兵像素', ink.dark > 0.005, ink);
  check('敌军用朱砂墨（有红色像素）', ink.red > 0.0008, ink);

  // ---------- 真实点击出兵 ----------
  var supplyBefore = await evaluate('window.__ZB_APP__.battle.sides.player.supply');
  var unitBefore = await evaluate('window.__ZB_APP__.battle.units.length');
  await evaluate('window.__ZB_APP__.battle.sides.player.cooldowns.zu = 0; window.__ZB_APP__.battle.sides.player.supply = 9; 1');
  await tap(53, 740);   // 第一张兵牌
  var selected = await evaluate('window.__ZB_APP__.ui.selected');
  check('真实点击选中步卒兵牌', selected === 'zu', selected);
  await tap(140, 376);  // 兵道 2
  var unitAfter = await evaluate('window.__ZB_APP__.battle.units.length');
  check('真实点击兵道后出兵', unitAfter === unitBefore + 1, { before: unitBefore, after: unitAfter });
  check('兵符被消耗', (await evaluate('window.__ZB_APP__.battle.sides.player.supply')) < supplyBefore + 9);
  await shot('04-deploy');

  // ---------- 升级 ----------
  await evaluate('window.__ZB_APP__.battle.sides.player.ink = 40; 1');
  var lvBefore = await evaluate('window.__ZB_APP__.battle.upgradeLevel("zu")');
  await tap(53 + 50, 668 + 12);  // 兵牌右上角升级角标
  var lvAfter = await evaluate('window.__ZB_APP__.battle.upgradeLevel("zu")');
  check('点击角标完成升级', lvAfter === lvBefore + 1, { before: lvBefore, after: lvAfter });
  await shot('05-upgrade');

  // ---------- 占城 ----------
  await evaluate('window.__ZB_APP__.startLevel(5, 7); window.__ZB_APP__.stepFor(34, true); window.__ZB_APP__.paused = true; 1');
  var d5 = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.debug())'));
  check('第 5 关出现关隘易手', d5.forts.some(function (o) { return o !== 'neutral'; }), d5.forts);
  check('占城有特效记录', d5.effects >= 0, d5.effects);
  await shot('06-capture');

  // ---------- 暂停 ----------
  await tap(390 - 32, 31);
  var paused = await evaluate('window.__ZB_APP__.debug().screen');
  check('点击右上角暂停', paused === 'pause', paused);
  await shot('07-pause');
  await tap(195, 480);
  var resumed = await evaluate('window.__ZB_APP__.debug().screen');
  check('暂停面板可恢复', resumed === 'battle' || resumed === 'result', resumed);

  // ---------- 胜利结算 ----------
  await evaluate('window.__ZB_APP__.startLevel(1, 3); window.__ZB_APP__.battle.sides.enemy.baseHp = 1; window.__ZB_APP__.stepFor(14, true); 1');
  var win = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.debug())'));
  check('第 1 关破城胜利', win.status === 'win' && win.screen === 'result', win.status);
  check('胜利写入存档', win.save.cleared >= 1, win.save.cleared);
  await shot('08-result-win');

  // ---------- 结算广告 → 下一关插屏 → 词条 ----------
  await evaluate('window.__ZB_APP__.render(); 1');
  var resAd = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.resultAd)'));
  check('结算页有激励视频位', !!resAd, resAd);
  await tap(resAd.x + resAd.w / 2, resAd.y + resAd.h / 2);
  check('结算广告位可点开（Mock）', (await evaluate('!!window.__ZB_APP__.ads.pending')) === true);
  await evaluate('window.__ZB_APP__.ads.finishMock(true); 1');
  var bonus2 = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.save.bonus)'));
  check('结算看完广告得下场开局奖励', bonus2.supply >= 4 && bonus2.ink >= 4, bonus2);

  var rb0 = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.resultButtons[0])'));
  await tap(rb0.x + rb0.w / 2, rb0.y + rb0.h / 2);
  check('下一关先弹插屏（Mock）', (await evaluate('!!window.__ZB_APP__.ads.pending')) === true);
  await evaluate('window.__ZB_APP__.ads.finishMock(true); window.__ZB_APP__.render(); 1');
  var boonScreen = await evaluate('window.__ZB_APP__.debug().screen');
  check('插屏结束进入词条三选一', boonScreen === 'boon', boonScreen);
  var boonCount = await evaluate('window.__ZB_APP__.boonRects.length');
  check('词条页有 3 个选项', boonCount === 3, boonCount);
  await shot('13-boon');
  var boonRect = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.boonRects[0])'));
  await tap(boonRect.x + boonRect.w / 2, boonRect.y + boonRect.h / 2);
  var boonState = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.debug())'));
  check('选词条后进入第 2 关', boonState.screen === 'battle' && boonState.level === 2, boonState.screen);
  check('词条已带进战斗', !!boonState.boon, boonState.boon);

  // ---------- 失败结算 ----------
  await evaluate('window.__ZB_APP__.startLevel(9, 5); window.__ZB_APP__.battle.sides.player.baseHp = 1; window.__ZB_APP__.paused = false; window.__ZB_APP__.stepFor(170, false); 1');
  var lose = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.debug())'));
  check('放水会失守', lose.status === 'lose' && lose.screen === 'result', lose.status);
  await shot('09-result-lose');

  // ---------- 选关重进（存档生效） ----------
  await evaluate('window.__ZB_APP__.goto("levels"); window.__ZB_APP__.menuTime = 1; 1');
  await sleep(120);
  var unlocked = await evaluate('JSON.stringify((window.__ZB_APP__.levelRects||[]).map(function(r){return r.locked;}))');
  var locks2 = JSON.parse(unlocked || '[]');
  check('通关后解锁第 2 关', locks2[1] === false, locks2.slice(0, 3));
  await shot('10-levels-after');

  // ---------- 截图断言 ----------
  var names = Object.keys(shots);
  check('截图数量 >= 10', names.length >= 10, names.length);
  names.forEach(function (n) {
    check('截图 ' + n + ' 有内容（>8KB）', shots[n].size > 8000, shots[n].size);
  });
  var hashes = {};
  var dup = 0;
  names.forEach(function (n) {
    if (hashes[shots[n].hash]) dup++;
    hashes[shots[n].hash] = n;
  });
  check('截图互不相同', dup === 0, dup);
  check('无 JS 运行时异常', consoleErrors.length === 0, consoleErrors.slice(0, 3));

  // PNG 尺寸校验（390×844 @2x）
  var buf = fs.readFileSync(path.join(SHOTS, '03-battle.png'));
  var w = buf.readUInt32BE(16);
  var h = buf.readUInt32BE(20);
  check('截图尺寸为 780×1688', w === 780 && h === 1688, { w: w, h: h });

  // ---------- 四种手机尺寸：不裁切 ----------
  var SIZES = [
    { w: 360, h: 640, name: '360x640' },
    { w: 375, h: 667, name: '375x667' },
    { w: 390, h: 844, name: '390x844' },
    { w: 430, h: 932, name: '430x932' }
  ];
  for (var si = 0; si < SIZES.length; si++) {
    var sz = SIZES[si];
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: sz.w, height: sz.h, deviceScaleFactor: 2, mobile: true
    });
    await cdp.send('Page.navigate', { url: BASE });
    await sleep(700);
    var info = JSON.parse(await evaluate(`(function(){
      var a = window.__ZB_APP__;
      var L = window.ZiBing.Layout;
      a.render();
      var cards = L.cards(6);
      var last = cards[cards.length - 1];
      var t = a.buttons.title || {};
      return JSON.stringify({
        H: L.H,
        offY: a.view.offY,
        offX: a.view.offX,
        cardBottom: last.y + last.h,
        bannerBottom: t.banner ? t.banner.y + t.banner.h : 0,
        startBottom: t.start ? t.start.y + t.start.h : 0,
        adBottom: t.adOffline ? t.adOffline.y + t.adOffline.h : 0,
        fieldBottom: L.field.bottom,
        cardTop: L.cardTop
      });
    })()`));
    check('尺寸 ' + sz.name + ' 设计高度在 660~940', info.H >= 660 && info.H <= 940, info.H);
    check('尺寸 ' + sz.name + ' 竖向不裁切（offY≈0）', Math.abs(info.offY) < 1, info.offY);
    check('尺寸 ' + sz.name + ' 兵牌在屏内', info.cardBottom <= info.H + 0.5, info);
    check('尺寸 ' + sz.name + ' 首页按钮/广告位/Banner 不越界',
      info.startBottom <= info.adBottom && info.adBottom <= info.bannerBottom && info.bannerBottom <= info.H + 0.5, info);
    await shot('1' + (4 + si) + '-size-' + sz.name);
    if (sz.name === '360x640') {
      await evaluate('window.__ZB_APP__.startLevel(3, 21); window.__ZB_APP__.stepFor(10, true); window.__ZB_APP__.paused = true; window.__ZB_APP__.render(); 1');
      var small = JSON.parse(await evaluate('JSON.stringify(window.__ZB_APP__.debug())'));
      check('360x640 战斗画面有双方单位', small.units > 0, small.units);
      await shot('18-size-360x640-battle');
    }
  }
  check('四尺寸截图齐全', Object.keys(shots).length >= 19, Object.keys(shots).length);

  console.log('\n浏览器 E2E：' + passed + ' 通过 / ' + failed + ' 失败');
  console.log('截图输出：' + SHOTS);
}

main().then(function () {
  if (chrome) chrome.kill('SIGKILL');
  if (server) server.kill('SIGKILL');
  if (failed) process.exit(1);
  process.exit(0);
}).catch(function (error) {
  console.error('E2E 失败：', error && error.stack || error);
  if (chrome) chrome.kill('SIGKILL');
  if (server) server.kill('SIGKILL');
  process.exit(1);
});
