/**
 * 浏览器端到端验证 + 截图（无第三方依赖，直接走 Chrome DevTools Protocol）。
 *
 * 前置：预览服务已在 http://127.0.0.1:8123 运行，
 *       Chrome 以 --remote-debugging-port=9222 启动。
 * 用法：node tools/capture-screens.js
 */
'use strict';

var fs = require('fs');
var path = require('path');

var OUT_DIR = path.join(__dirname, '../screenshots');
var URL = process.env.PREVIEW_URL || 'http://127.0.0.1:8123/preview/index.html';
var CDP = process.env.CDP_URL || 'http://127.0.0.1:9222';

var passed = 0;
var failed = 0;

function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

async function waitForEndpoint() {
  for (var i = 0; i < 50; i++) {
    try {
      var res = await fetch(CDP + '/json/list');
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
      }
    };
  });
}

function check(name, condition, detail) {
  if (condition) {
    passed++;
    console.log('  ✓ ' + name);
  } else {
    failed++;
    console.log('  ✗ ' + name + (detail ? ' | ' + JSON.stringify(detail) : ''));
  }
}

async function main() {
  if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR, { recursive: true });

  var target = await waitForEndpoint();
  var client = await connect(target.webSocketDebuggerUrl);
  var send = client.send;

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', {
    width: 480, height: 854, deviceScaleFactor: 2, mobile: true
  });

  async function evaluate(expression) {
    var result = await send('Runtime.evaluate', {
      expression: expression,
      returnByValue: true,
      awaitPromise: true
    });
    if (result.exceptionDetails) {
      throw new Error('页面脚本异常: ' + JSON.stringify(result.exceptionDetails));
    }
    return result.result.value;
  }

  async function screenshot(name) {
    await sleep(220);
    var shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    var file = path.join(OUT_DIR, name);
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    console.log('  · 截图 ' + name);
  }

  async function click(x, y, settle) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x, y: y });
    await send('Input.dispatchMouseEvent', {
      type: 'mousePressed', x: x, y: y, button: 'left', buttons: 1, clickCount: 1
    });
    await sleep(80);
    await send('Input.dispatchMouseEvent', {
      type: 'mouseReleased', x: x, y: y, button: 'left', buttons: 0, clickCount: 1
    });
    await sleep(settle || 300);
  }

  async function drag(fromX, fromY, toX, toY) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: fromX, y: fromY });
    await send('Input.dispatchMouseEvent', {
      type: 'mousePressed', x: fromX, y: fromY, button: 'left', buttons: 1, clickCount: 1
    });
    await sleep(100);
    for (var i = 1; i <= 8; i++) {
      await send('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: fromX + (toX - fromX) * i / 8,
        y: fromY + (toY - fromY) * i / 8,
        button: 'left', buttons: 1
      });
      await sleep(30);
    }
    await send('Input.dispatchMouseEvent', {
      type: 'mouseReleased', x: toX, y: toY, button: 'left', buttons: 0, clickCount: 1
    });
    await sleep(350);
  }

  async function state() {
    return evaluate('window.__QA__.state()');
  }

  console.log('开始浏览器端到端验证…');
  await send('Page.navigate', { url: URL });
  await sleep(1200);
  await evaluate('localStorage.clear(); location.reload();');
  await sleep(1600);

  var s = await state();
  check('启动进入开始页', s.screen === 'start', s);

  await screenshot('01-start.png');

  await click(240, 672, 500);
  s = await state();
  check('点击「玩法说明」进入引导页', s.screen === 'guide', s);
  await screenshot('02-guide.png');

  await click(240, 702, 700);
  s = await state();
  check('引导页开始按钮进入游玩', s.screen === 'playing', s);

  // 买 4 个守夜符
  var cells = [[142, 310], [240, 310], [338, 310], [142, 408]];
  for (var i = 0; i < cells.length; i++) {
    await click(cells[i][0], cells[i][1], 280);
  }
  s = await state();
  check('点击空格购买守夜符（4 个）', s.items.length === 4, s.items);
  check('购买消耗余烬币', s.coins === 2, s.coins);
  await screenshot('03-play-bought.png');

  // 制造一对同种同阶，验证拖拽合成
  await evaluate("window.__QA__.seedPair('spear', 1, [0, 1])");
  await sleep(300);
  await screenshot('04-before-merge.png');
  await drag(142, 310, 240, 310);
  s = await state();
  var merged = s.items.filter(function (item) { return item.index === 1 && item.type === 'spear'; })[0];
  check('拖拽同种同阶完成合成', !!merged && merged.level === 2, s.items);
  check('合成后道具总数减少', s.items.length === 3, s.items);
  await screenshot('05-merged.png');

  // 快进到夜袭中段，截图战斗画面
  var elapsed = 0;
  s = await state();
  while (elapsed < 90) {
    await evaluate('window.__QA__.autoplay(6)');
    elapsed += 6;
    s = await state();
    if (s.screen !== 'playing') break;
    if (s.enemies >= 3 && s.battleState === 'fighting') break;
  }
  check('夜袭中出现敌人', s.enemies > 0, s);
  await screenshot('06-wave.png');

  // 继续推进到第五波附近，验证三类敌人与高阶段符印
  var lateElapsed = 0;
  s = await state();
  while (s.screen === 'playing' && lateElapsed < 200 && !(s.wave >= 5 && s.enemies >= 2)) {
    await evaluate('window.__QA__.autoplay(4)');
    lateElapsed += 4;
    s = await state();
  }
  check('可推进到后段波次', s.wave >= 5 || (s.summary && s.summary.victory), s);
  await screenshot('07-late-wave.png');

  // 继续快进直至通关
  s = await state();
  if (s.screen === 'playing') {
    await evaluate('window.__QA__.autoplay(240)');
    await sleep(300);
  }
  s = await state();
  check('完整模拟可以通关', s.screen === 'result' && s.summary && s.summary.victory === true, s.summary);
  await screenshot('08-victory.png');

  // 返回首页 -> 开始 -> 挂机失败
  await click(330, 603, 500);
  s = await state();
  check('结算页返回首页', s.screen === 'start', s);
  await click(240, 598, 500);
  s = await state();
  check('再次开始进入游玩', s.screen === 'playing', s);
  await evaluate('window.__QA__.idle(150)');
  await sleep(300);
  s = await state();
  check('完全不操作会失败', s.screen === 'result' && s.summary && s.summary.defeat === true, s.summary);
  await screenshot('09-defeat.png');

  // 再来一局
  await click(150, 603, 500);
  s = await state();
  check('「再来一局」重置到新一局', s.screen === 'playing' && s.coins === 28 && s.baseHp === 100 && s.wave === 1 && s.items.length === 0, s);
  await screenshot('10-restart.png');

  // 暂停 / 继续
  await click(350, 102, 300);
  s = await state();
  check('暂停按钮生效', s.paused === true, s);
  await screenshot('11-pause.png');
  await click(240, 401, 300);
  s = await state();
  check('继续按钮恢复游戏', s.paused === false, s);

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  client.close();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(function (error) {
  console.error('验证失败:', error);
  process.exit(1);
});
