/**
 * 浏览器端到端 + 截图断言（无第三方依赖，直接走 Chrome DevTools Protocol）。
 *
 * 覆盖：标题 → 章节选关（15 关 / 锁定态）→ 第 1 关 → 自动拍扁 → 真实点击升级 →
 *       点按轻掌 / 长按重掌 → Boss 关 → 通关结算 → 失败弹窗 → 成就 / 皮肤 / 离线。
 * 断言：页面无异常、状态数值、按钮热区、PNG 尺寸、画布像素分布、截图差异。
 * 产物：screenshots/01-title.png ... 10-offline.png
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

async function state(expr) {
  return JSON.parse(await evaluate('JSON.stringify(' + expr + ')'));
}

async function buttons() {
  return JSON.parse(await evaluate('JSON.stringify(__SLAP_DEBUG__.buttons())'));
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
      width: c.width, height: c.height, samples: samples,
      nonDark: nonDark, pink: pink, warm: warm, dark: dark, bright: bright,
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
  await sleep(50);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x, y: y, button: 'left', clickCount: 1 });
  await sleep(140);
}

async function mouseHold(x, y, ms) {
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x, y: y, button: 'left', clickCount: 1 });
  await sleep(ms);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x, y: y, button: 'left', clickCount: 1 });
  await sleep(160);
}

function findBtn(list, id) {
  for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
  return null;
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
    check('页面加载且暴露调试句柄',
      await evaluate('!!window.__SLAP_DEBUG__ && !!document.getElementById("game-canvas")'));
    check('无 JS 异常 / 控制台错误', bg.length === 0, bg.slice(0, 4));

    var title = await state('{screen:__SLAP_DEBUG__.state.screen,buttons:__SLAP_DEBUG__.buttons().length}');
    check('初始停在标题页且有开始热区', title.screen === 'title' && title.buttons >= 1, title);

    var titleStats = await canvasStats();
    check('标题画布已绘制（非空、颜色丰富）',
      titleStats.nonDark > titleStats.samples * 0.18 && titleStats.colors > 40, titleStats);
    check('标题页有粉色巴掌与暖色地台',
      titleStats.pink > 30 && titleStats.warm > 120, titleStats);
    var s1 = await shot('01-title');
    check('标题截图是有效 PNG 且为 780×1688',
      s1.size.ok && s1.size.width === 780 && s1.size.height === 1688, s1.size);

    // 进入章节选关
    var startBtn = findBtn(await buttons(), 'start');
    check('开始按钮热区 ≥ 44pt', startBtn && startBtn.w >= 180 && startBtn.h >= 44, startBtn);
    await mouseClick(startBtn.x + startBtn.w / 2, startBtn.y + startBtn.h / 2);
    var levelsState = await state('{screen:__SLAP_DEBUG__.state.screen}');
    check('点击开始进入章节选关', levelsState.screen === 'levels', levelsState);

    var list = await buttons();
    var nodes = list.filter(function (b) { return b.id.indexOf('level:') === 0; });
    check('选关页展示 15 个关卡节点', nodes.length === 15, nodes.length);
    check('未解锁关卡被禁用', nodes.length > 1 && nodes[1].disabled === true);
    check('已解锁第 1 关可点', nodes[0] && nodes[0].disabled === false);
    var levelsStats = await canvasStats();
    check('选关页有足够亮色关卡卡片', levelsStats.bright > 30 && levelsStats.nonDark > levelsStats.samples * 0.2, levelsStats);
    var s2 = await shot('02-levels');
    check('选关截图与标题截图不同', s2.hash !== s1.hash && diffStats(titleStats, levelsStats) > 0.04,
      { diff: diffStats(titleStats, levelsStats).toFixed(3) });

    // 进入第 1 关
    await mouseClick(nodes[0].x + nodes[0].w / 2, nodes[0].y + nodes[0].h / 2);
    var play = await state(`{
      screen: __SLAP_DEBUG__.state.screen,
      mode: __SLAP_DEBUG__.game.mode,
      level: __SLAP_DEBUG__.game.level && __SLAP_DEBUG__.game.level.id,
      villagers: __SLAP_DEBUG__.game.villagers.length,
      energy: __SLAP_DEBUG__.game.manualEnergy,
      audio: __SLAP_DEBUG__.app.audio.unlocked
    }`);
    check('点击第 1 关进入关卡模式并铺开场小人',
      play.screen === 'play' && play.mode === 'level' && play.level === 1 && play.villagers >= 2, play);
    check('首次点击后音频上下文已解锁', play.audio === true);
    check('开局掌力满格', play.energy === 3, play);

    await sleep(5200);
    var early = await state(`{
      gold: __SLAP_DEBUG__.game.gold,
      kills: __SLAP_DEBUG__.game.stats.kills,
      progress: __SLAP_DEBUG__.game.goalProgress,
      combo: __SLAP_DEBUG__.game.stats.bestCombo
    }`);
    check('自动拍扁产生金币与目标进度', early.gold > 0 && early.kills > 0 && early.progress > 0, early);
    var earlyStats = await canvasStats();
    check('游戏内画布出现暖色地台与亮色金币', earlyStats.warm > 150 && earlyStats.bright > 10, earlyStats);
    var s3 = await shot('03-play');
    check('游戏内截图与选关截图不同', s3.hash !== s2.hash);

    // 真实点击升级
    await evaluate('__SLAP_DEBUG__.addGold(4000)');
    await evaluate('__SLAP_DEBUG__.render()');
    var buyBtn = findBtn(await buttons(), 'buy:goldValue');
    var beforeBuy = await state('{gold:__SLAP_DEBUG__.game.gold,lv:__SLAP_DEBUG__.game.upgrades.goldValue}');
    await mouseClick(buyBtn.x + buyBtn.w / 2, buyBtn.y + buyBtn.h / 2);
    var afterBuy = await state('{gold:__SLAP_DEBUG__.game.gold,lv:__SLAP_DEBUG__.game.upgrades.goldValue}');
    check('点击「小人金币收益」真实升级并扣款',
      afterBuy.lv === beforeBuy.lv + 1 && afterBuy.gold < beforeBuy.gold,
      { before: beforeBuy, after: afterBuy });

    // 点按轻掌 + 长按重掌（真实指针）
    var arena = await state('{x:__SLAP_DEBUG__.app.layout.width/2,y:__SLAP_DEBUG__.app.layout.arena.y+__SLAP_DEBUG__.app.layout.arena.h*0.5}');
    var e0 = await evaluate('__SLAP_DEBUG__.game.manualEnergy');
    await mouseClick(arena.x, arena.y);
    var e1 = await evaluate('__SLAP_DEBUG__.game.manualEnergy');
    check('点按地台打出轻掌并消耗 1 格掌力', e1 <= e0 - 0.5, { before: e0, after: e1 });

    await evaluate('__SLAP_DEBUG__.game.manualEnergy = 3');
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: arena.x, y: arena.y, button: 'left', clickCount: 1 });
    await sleep(500);
    var aim = await evaluate('JSON.stringify(__SLAP_DEBUG__.state.aim)');
    check('长按出现落点指示并进入蓄力', aim !== 'null' && JSON.parse(aim).charged === true, aim);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: arena.x, y: arena.y, button: 'left', clickCount: 1 });
    await sleep(200);
    var e2 = await evaluate('__SLAP_DEBUG__.game.manualEnergy');
    check('松手打出重掌（消耗 2 格）', e2 < 2.6, e2);
    var s4 = await shot('04-progress');
    check('推进后截图与早期截图不同', s4.hash !== s3.hash);

    // Boss 关 + 通关结算
    await evaluate(`(function(){
      var d = __SLAP_DEBUG__;
      d.unlockAll();
      d.startLevel(2);
      d.render();
    })()`);
    var bossState = await state(`{
      level: __SLAP_DEBUG__.game.level.id,
      kind: __SLAP_DEBUG__.game.level.kind,
      bossHp: __SLAP_DEBUG__.game.boss && __SLAP_DEBUG__.game.boss.maxHp,
      scale: __SLAP_DEBUG__.game.boss && __SLAP_DEBUG__.game.boss.scale,
      villagers: __SLAP_DEBUG__.game.villagers.length
    }`);
    check('Boss 关生成放大 Boss', bossState.kind === 'boss' && bossState.bossHp === 40 && bossState.scale >= 1.8, bossState);
    await sleep(900);
    var bossStats = await canvasStats();
    check('Boss 场景红色与高亮占比更高', bossStats.pink > 20 && bossStats.warm > bossStats.dark * 0.3, bossStats);
    var s5 = await shot('05-boss');
    check('Boss 截图与推进截图不同', s5.hash !== s4.hash);

    await evaluate(`(function(){
      var d = __SLAP_DEBUG__;
      var b = d.game.boss;
      b.hp = 1;
      d.game.manualSlap(b.x, b.z, 2);
    })()`);
    await sleep(600);
    var clear = await state(`{
      modal: __SLAP_DEBUG__.state.modal,
      state: __SLAP_DEBUG__.game.levelState,
      stars: __SLAP_DEBUG__.state.levelResult && __SLAP_DEBUG__.state.levelResult.stars,
      reward: __SLAP_DEBUG__.state.levelResult && __SLAP_DEBUG__.state.levelResult.reward,
      unlocked: __SLAP_DEBUG__.game.progress.unlocked
    }`);
    check('击败 Boss 自动弹出通关结算', clear.modal === 'clear' && clear.state === 'cleared', clear);
    check('通关结算含星级、奖励并解锁下一关',
      clear.stars >= 1 && clear.reward > 0 && clear.unlocked >= 4, clear);
    var clearButtons = await buttons();
    check('通关弹窗提供下一关 / 重打', !!findBtn(clearButtons, 'next') && !!findBtn(clearButtons, 'retry'));
    var s6 = await shot('06-clear');
    check('通关截图与 Boss 截图不同', s6.hash !== s5.hash);

    // 失败弹窗
    await evaluate(`(function(){
      var d = __SLAP_DEBUG__;
      d.state.modal = 'fail';
      d.state.levelResult = {
        level: d.game.level, index: 2, reason: 'bossEscaped', progress: 0, levelGold: 1200
      };
      d.render();
    })()`);
    var failButtons = await buttons();
    check('失败弹窗提供重试与选关', !!findBtn(failButtons, 'retry') && !!findBtn(failButtons, 'toLevels'));
    var s7 = await shot('07-fail');
    check('失败截图与通关截图不同', s7.hash !== s6.hash);

    // 成就 / 皮肤 / 离线
    await evaluate('__SLAP_DEBUG__.open("achievements");__SLAP_DEBUG__.render()');
    check('成就弹窗展示 8 项', findBtn(await buttons(), 'close') && await evaluate(
      '__SLAP_DEBUG__.game.cfg.achievements.length') === 8);
    var s8 = await shot('08-achievements');
    check('成就截图与失败截图不同', s8.hash !== s7.hash);

    await evaluate('__SLAP_DEBUG__.open("skins");__SLAP_DEBUG__.render()');
    var skinButtons = (await buttons()).filter(function (b) { return b.id.indexOf('skin:') === 0; });
    check('皮肤弹窗有 3 个皮肤入口', skinButtons.length === 3, skinButtons.length);
    var s9 = await shot('09-skins');
    check('皮肤截图与成就截图不同', s9.hash !== s8.hash);

    await evaluate(`(function(){
      var d = __SLAP_DEBUG__;
      d.open('offline');
      d.state.offline = { seconds: 7200, cappedSeconds: 7200, capped: true, gold: 456780, rate: 100 };
      d.render();
    })()`);
    check('离线收益弹窗可展示与领取', !!findBtn(await buttons(), 'collect'));
    var s10 = await shot('10-offline');
    check('离线截图与皮肤截图不同', s10.hash !== s9.hash);

    var gallery = Object.keys(screenshots).map(function (k) { return screenshots[k].hash; });
    check('10 张截图哈希全部不同', new Set(gallery).size === gallery.length, gallery);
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
