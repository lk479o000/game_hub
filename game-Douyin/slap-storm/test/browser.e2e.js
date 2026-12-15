/**
 * 浏览器端到端 + 截图断言（无第三方依赖，直接走 Chrome DevTools Protocol）。
 *
 * 覆盖：标题 → 点击开始 → 开场小人 → 自动拍扁生金币 → 实际点击升级 →
 *       高密度六掌 → 巴掌冲击帧 → 成就 / 皮肤 / 离线弹窗。
 * 断言：页面无异常、状态数值、按钮热区、PNG 尺寸、画布像素分布、截图差异。
 * 产物：screenshots/01-title.png ... 07-offline.png
 *
 * 用法：node test/browser.e2e.js
 * 前置：本机有 /opt/google/chrome/chrome 或 CHROME_BIN 指定的 Chrome。
 */
'use strict';

var fs = require('fs');
var path = require('path');
var crypto = require('crypto');
var childProcess = require('child_process');

var ROOT = path.join(__dirname, '..');
var SHOTS = path.join(ROOT, 'screenshots');
var PORT = Number(process.env.PORT || 8141);
var CDP_PORT = Number(process.env.CDP_PORT || 9444);
var CHROME = process.env.CHROME_BIN || '/opt/google/chrome/chrome';
var URL = process.env.PREVIEW_URL || ('http://127.0.0.1:' + PORT + '/index.html');

var passed = 0;
var failed = 0;
var bg = [];
var send = null;
var screenshots = {};
var stats = {};

function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function check(name, condition, detail) {
  if (condition) {
    passed++;
    console.log('  ✓ ' + name);
  } else {
    failed++;
    console.log('  ✗ ' + name + (detail === undefined ? '' : ' | ' + JSON.stringify(detail)));
  }
}

async function waitHttp(url) {
  for (var i = 0; i < 60; i++) {
    try {
      var res = await fetch(url);
      if (res.ok) return true;
    } catch (error) { /* retry */ }
    await sleep(200);
  }
  throw new Error('预览服务未就绪：' + url);
}

async function waitCdp() {
  for (var i = 0; i < 80; i++) {
    try {
      var res = await fetch('http://127.0.0.1:' + CDP_PORT + '/json/list');
      var list = await res.json();
      var page = list.filter(function (t) { return t.type === 'page'; })[0];
      if (page) return page;
    } catch (error) { /* retry */ }
    await sleep(200);
  }
  throw new Error('Chrome CDP 未就绪');
}

function connect(wsUrl) {
  return new Promise(function (resolve, reject) {
    var socket = new WebSocket(wsUrl);
    var nextId = 0;
    var pending = new Map();
    socket.onopen = function () {
      resolve({
        send: function (method, params) {
          return new Promise(function (res, rej) {
            var id = ++nextId;
            pending.set(id, { resolve: res, reject: rej, method: method });
            socket.send(JSON.stringify({ id: id, method: method, params: params || {} }));
          });
        },
        close: function () { socket.close(); }
      });
    };
    socket.onerror = function (event) { reject(event); };
    socket.onmessage = function (event) {
      var msg = JSON.parse(event.data);
      if (msg.id && pending.has(msg.id)) {
        var item = pending.get(msg.id);
        pending.delete(msg.id);
        if (msg.error) item.reject(new Error(item.method + ': ' + JSON.stringify(msg.error)));
        else item.resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        bg.push({ type: 'exception', text: msg.params.exceptionDetails.text });
      } else if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        bg.push({ type: 'console', text: msg.params.entry.text });
      }
    };
  });
}

async function evaluate(expression) {
  var result = await send('Runtime.evaluate', {
    expression: expression,
    returnByValue: true,
    awaitPromise: true
  });
  if (result.exceptionDetails) {
    throw new Error('页面执行失败：' + result.exceptionDetails.text + ' ' +
      (result.exceptionDetails.exception && result.exceptionDetails.exception.description || ''));
  }
  return result.result.value;
}

function pngSize(buffer) {
  var signature = buffer.slice(0, 8).toString('hex');
  return {
    ok: signature === '89504e470d0a1a0a',
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
    bytes: buffer.length
  };
}

async function shot(name) {
  var result = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
  var buffer = Buffer.from(result.data, 'base64');
  var file = path.join(SHOTS, name + '.png');
  fs.writeFileSync(file, buffer);
  screenshots[name] = {
    file: file,
    size: pngSize(buffer),
    hash: crypto.createHash('sha256').update(buffer).digest('hex').slice(0, 16)
  };
  return screenshots[name];
}

async function canvasStats() {
  return evaluate(`(function () {
    var c = document.getElementById('game-canvas');
    var ctx = c.getContext('2d');
    var data = ctx.getImageData(0, 0, c.width, c.height).data;
    var pink = 0, warm = 0, dark = 0, bright = 0, nonDark = 0, samples = 0;
    var colors = {};
    var step = 8;
    for (var y = 0; y < c.height; y += step) {
      for (var x = 0; x < c.width; x += step) {
        var i = (y * c.width + x) * 4;
        var r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
        samples++;
        if (a < 20) continue;
        if (r + g + b > 45) nonDark++;
        if (r > 190 && b > 135 && g < 205 && r > g) pink++;
        if (r > 85 && g > 40 && b < 115 && r > b) warm++;
        if (r < 38 && g < 34 && b < 58) dark++;
        if (r > 214 && g > 178 && b > 120) bright++;
        colors[(r >> 5) + ',' + (g >> 5) + ',' + (b >> 5)] = 1;
      }
    }
    return {
      width: c.width,
      height: c.height,
      samples: samples,
      nonDark: nonDark,
      pink: pink,
      warm: warm,
      dark: dark,
      bright: bright,
      colors: Object.keys(colors).length
    };
  })()`);
}

function diffStats(a, b) {
  if (!a || !b) return 0;
  var keys = ['nonDark', 'pink', 'warm', 'dark', 'bright'];
  var total = 0;
  for (var i = 0; i < keys.length; i++) {
    total += Math.abs(a[keys[i]] - b[keys[i]]) / Math.max(1, a[keys[i]] + b[keys[i]]);
  }
  return total / keys.length;
}

async function mouseClick(x, y) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x, y: y, button: 'left', clickCount: 1 });
  await sleep(40);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x, y: y, button: 'left', clickCount: 1 });
  await sleep(120);
}

async function main() {
  if (!fs.existsSync(SHOTS)) fs.mkdirSync(SHOTS, { recursive: true });

  var server = childProcess.spawn('python3', ['-m', 'http.server', String(PORT)], {
    cwd: ROOT,
    stdio: 'ignore'
  });
  var profile = '/tmp/slap-storm-e2e-' + process.pid;
  var chrome = childProcess.spawn(CHROME, [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--hide-scrollbars',
    '--window-size=390,844',
    '--remote-debugging-port=' + CDP_PORT,
    '--user-data-dir=' + profile,
    'about:blank'
  ], { stdio: 'ignore' });

  function cleanup() {
    try { chrome.kill('SIGKILL'); } catch (error) { /* ignore */ }
    try { server.kill('SIGKILL'); } catch (error) { /* ignore */ }
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (error) { /* ignore */ }
  }

  try {
    await waitHttp(URL);
    var page = await waitCdp();
    var client = await connect(page.webSocketDebuggerUrl);
    send = client.send;
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await send('Emulation.setDeviceMetricsOverride', {
      width: 390, height: 844, deviceScaleFactor: 2, mobile: true
    });
    await send('Page.navigate', { url: URL });
    await sleep(1600);

    console.log('\n浏览器 E2E + 截图断言');
    check('页面加载且暴露调试句柄', await evaluate('!!window.__SLAP_DEBUG__ && !!document.getElementById("game-canvas")'));
    check('无 JS 异常 / 控制台错误', bg.length === 0, bg.slice(0, 4));

    var titleState = await evaluate('JSON.stringify({screen:__SLAP_DEBUG__.state.screen, buttons:__SLAP_DEBUG__.buttons().length})');
    var ts = JSON.parse(titleState);
    check('初始停在标题页且有开始热区', ts.screen === 'title' && ts.buttons >= 1, ts);

    var titleStats = await canvasStats();
    stats.title = titleStats;
    check('标题画布已绘制（非空、颜色丰富）',
      titleStats.nonDark > titleStats.samples * 0.18 && titleStats.colors > 40, titleStats);
    check('标题页有粉色巴掌与暖色地台',
      titleStats.pink > 30 && titleStats.warm > 120 && titleStats.dark > 120, titleStats);

    var s1 = await shot('01-title');
    check('标题截图是有效 PNG 且为 780×1688',
      s1.size.ok && s1.size.width === 780 && s1.size.height === 1688, s1.size);

    var startBtn = JSON.parse(await evaluate(`(function(){
      var b = __SLAP_DEBUG__.buttons().filter(function(x){return x.id==='start';})[0];
      return JSON.stringify(b || null);
    })()`));
    check('开始按钮热区 ≥ 44pt', startBtn && startBtn.w >= 180 && startBtn.h >= 44, startBtn);
    await mouseClick(startBtn.x + startBtn.w / 2, startBtn.y + startBtn.h / 2);

    var afterStart = JSON.parse(await evaluate(`JSON.stringify({
      screen: __SLAP_DEBUG__.state.screen,
      modal: __SLAP_DEBUG__.state.modal,
      villagers: __SLAP_DEBUG__.game.villagers.length,
      palms: __SLAP_DEBUG__.game.palms.length
    })`));
    check('点击开始进入游戏并铺开场小人', afterStart.screen === 'play' && afterStart.villagers >= 4, afterStart);
    check('初始 1 只巴掌', afterStart.palms === 1, afterStart);

    await sleep(5200);
    var early = JSON.parse(await evaluate(`JSON.stringify({
      gold: __SLAP_DEBUG__.game.gold,
      kills: __SLAP_DEBUG__.game.stats.kills,
      combo: __SLAP_DEBUG__.game.stats.bestCombo,
      villagers: __SLAP_DEBUG__.game.villagers.length
    })`));
    check('自动拍扁产生金币与人头', early.gold > 0 && early.kills > 0, early);
    var earlyStats = await canvasStats();
    stats.early = earlyStats;
    check('游戏内画布出现暖色地台与亮色金币', earlyStats.warm > 150 && earlyStats.bright > 10, earlyStats);
    var s2 = await shot('02-play-early');
    check('游戏内截图与标题截图不同', s2.hash !== s1.hash && diffStats(titleStats, earlyStats) > 0.05,
      { title: s1.hash, play: s2.hash, diff: diffStats(titleStats, earlyStats).toFixed(3) });

    // 真实点击一次升级按钮
    await evaluate('__SLAP_DEBUG__.addGold(2000)');
    await evaluate('__SLAP_DEBUG__.render()');
    var buyBtn = JSON.parse(await evaluate(`(function(){
      var b = __SLAP_DEBUG__.buttons().filter(function(x){return x.id==='buy:goldValue';})[0];
      return JSON.stringify(b || null);
    })()`));
    var beforeBuy = JSON.parse(await evaluate('JSON.stringify({gold:__SLAP_DEBUG__.game.gold,lv:__SLAP_DEBUG__.game.upgrades.goldValue})'));
    await mouseClick(buyBtn.x + buyBtn.w / 2, buyBtn.y + buyBtn.h / 2);
    var afterBuy = JSON.parse(await evaluate('JSON.stringify({gold:__SLAP_DEBUG__.game.gold,lv:__SLAP_DEBUG__.game.upgrades.goldValue})'));
    check('点击「小人金币收益」真实升级并扣款',
      afterBuy.lv === beforeBuy.lv + 1 && afterBuy.gold < beforeBuy.gold,
      { before: beforeBuy, after: afterBuy });

    // 高密度：六掌 + 六只一批 + 高刷新
    await evaluate(`(function(){
      var d = __SLAP_DEBUG__;
      d.addGold(300000);
      ['palmSpeed','palmCount','spawnRate','spawnCount','goldValue'].forEach(function(k){
        for (var i = 0; i < 7; i++) d.buy(k);
      });
      d.step(14);
      d.render();
    })()`);
    var rich = JSON.parse(await evaluate(`JSON.stringify({
      palms: __SLAP_DEBUG__.game.palms.length,
      batch: __SLAP_DEBUG__.game.spawnBatch(),
      villagers: __SLAP_DEBUG__.game.villagers.length,
      kills: __SLAP_DEBUG__.game.stats.kills,
      gold: __SLAP_DEBUG__.game.gold
    })`));
    check('六只巴掌同时工作', rich.palms === 6, rich);
    check('刷新数量升级到 6 只一批', rich.batch >= 6, rich);
    check('高密度场景有足够小人', rich.villagers >= 3, rich);
    var richStats = await canvasStats();
    stats.rich = richStats;
    check('高密度画面粉色巴掌占比显著增加', richStats.pink > earlyStats.pink * 1.4, {
      early: earlyStats.pink, rich: richStats.pink
    });
    var s3 = await shot('03-palm-wall');
    check('高密度截图与早期截图不同', s3.hash !== s2.hash);

    // 捕捉冲击帧
    var impactFound = false;
    for (var i = 0; i < 420; i++) {
      var value = await evaluate(`(function(){
        var d = __SLAP_DEBUG__;
        var p = d.game.palms.filter(function(x){ return x.active && x.t > x.anim * 0.56 && x.t < x.anim * 0.72; })[0];
        if (p) { d.render(); return p.t / p.anim; }
        d.step(1 / 60); d.render(); return null;
      })()`);
      if (value !== null) {
        impactFound = true;
        break;
      }
    }
    check('能捕捉到巴掌冲击帧', impactFound);
    var s4 = await shot('04-impact');
    check('冲击帧截图与高密度截图不同', s4.hash !== s3.hash);
    var impactPixels = await evaluate(`(function(){
      var c = document.getElementById('game-canvas');
      var d = c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      var bright = 0;
      for (var i = 0; i < d.length; i += 4 * 17) {
        if (d[i] > 225 && d[i+1] > 195 && d[i+2] > 140) bright++;
      }
      return bright;
    })()`);
    check('冲击帧存在高亮火花 / 金币像素', impactPixels > 20, impactPixels);

    await evaluate('__SLAP_DEBUG__.open("achievements")');
    await evaluate('__SLAP_DEBUG__.render()');
    check('成就弹窗可打开', await evaluate('__SLAP_DEBUG__.state.modal === "achievements"'));
    var s5 = await shot('05-achievements');
    check('成就截图与冲击截图不同', s5.hash !== s4.hash);

    await evaluate('__SLAP_DEBUG__.open("skins")');
    await evaluate('__SLAP_DEBUG__.render()');
    var skinButtons = await evaluate('__SLAP_DEBUG__.buttons().filter(function(b){return b.id.indexOf("skin:")===0;}).length');
    check('皮肤弹窗有 3 个皮肤入口', skinButtons === 3, skinButtons);
    var s6 = await shot('06-skins');
    check('皮肤截图与成就截图不同', s6.hash !== s5.hash);

    await evaluate(`(function(){
      var d = __SLAP_DEBUG__;
      d.open('offline');
      d.state.offline = { seconds: 7200, cappedSeconds: 7200, capped: true, gold: 456780, rate: 100 };
      d.render();
    })()`);
    var collect = await evaluate('!!__SLAP_DEBUG__.buttons().filter(function(b){return b.id==="collect";}).length');
    check('离线收益弹窗可展示与领取', collect === true);
    var s7 = await shot('07-offline');
    check('离线截图与皮肤截图不同', s7.hash !== s6.hash);

    var gallery = Object.keys(screenshots).map(function (k) { return screenshots[k].hash; });
    check('7 张截图哈希全部不同', new Set(gallery).size === gallery.length, gallery);

    check('运行期间无 JS 异常 / 控制台错误', bg.length === 0, bg.slice(0, 5));

    console.log('\n截图产物：');
    Object.keys(screenshots).forEach(function (k) {
      var s = screenshots[k];
      console.log('  · ' + path.basename(s.file) + '  ' + s.size.width + '×' + s.size.height + '  ' +
        (s.size.bytes / 1024).toFixed(0) + 'KB  sha=' + s.hash);
    });
    console.log('\n浏览器 E2E：' + passed + ' 通过 / ' + failed + ' 失败');
    client.close();
  } finally {
    cleanup();
  }
  if (failed) process.exit(1);
}

main().catch(function (error) {
  console.error(error);
  process.exit(1);
});
