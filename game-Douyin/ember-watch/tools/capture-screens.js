/**
 * 浏览器端到端验证 + 战斗截图/录屏（无第三方依赖，直接走 Chrome DevTools Protocol）。
 *
 * 前置：预览服务已在 http://127.0.0.1:8123 运行，
 *       Chrome 以 --remote-debugging-port=9222 启动。
 * 用法：node tools/capture-screens.js
 */
'use strict';

var fs = require('fs');
var path = require('path');
var childProcess = require('child_process');

var OUT_DIR = path.join(__dirname, '../screenshots');
var FRAME_DIR = path.join(OUT_DIR, '.frames');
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
  if (!fs.existsSync(FRAME_DIR)) fs.mkdirSync(FRAME_DIR, { recursive: true });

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

  async function screenshot(name, format, quality) {
    await sleep(60);
    var shot = await send('Page.captureScreenshot', {
      format: format || 'png',
      quality: quality,
      fromSurface: true
    });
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

  async function waitFor(predicate, timeoutMs, label) {
    var waited = 0;
    var step = 200;
    while (waited < timeoutMs) {
      var s = await state();
      if (predicate(s)) return s;
      await sleep(step);
      waited += step;
    }
    console.log('  ! 等待超时: ' + (label || ''));
    return state();
  }

  console.log('开始浏览器端到端验证…');
  await send('Page.navigate', { url: URL });
  await sleep(1200);
  await evaluate('localStorage.clear(); location.reload();');
  await sleep(1800);

  var s = await state();
  check('启动进入开始页', s.screen === 'start', s);
  await screenshot('01-start.png');

  // 音频：等待 WAV 预加载完成
  var audio = { loaded: 0, total: 0 };
  for (var attempt = 0; attempt < 30; attempt++) {
    audio = await evaluate('(function(){var b=window.__EMBER__.adapter.sound.backend;' +
      'return {loaded:Object.keys(b.buffers||{}).length,' +
      'total:window.EmberWatch.AudioManifest.files.length};})()');
    if (audio.total > 0 && audio.loaded >= audio.total) break;
    await sleep(200);
  }
  check('全部 WAV 音效可被浏览器解码', audio.loaded === audio.total && audio.total > 0, audio);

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

  // 继续推进到后段波次，验证多档怪物与高阶段符印
  var lateElapsed = 0;
  s = await state();
  while (s.screen === 'playing' && lateElapsed < 220 && !(s.wave >= 5 && s.enemies >= 2)) {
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

  /* ---------------------- 高强度战斗场景：截图 + 录屏 ---------------------- */

  console.log('构造战斗场景…');
  await evaluate('window.__QA__.scenario()');
  await sleep(900);
  s = await state();
  check('战斗场景包含普通/精英/首领', s.tiers.indexOf('normal') >= 0
    && s.tiers.indexOf('elite') >= 0 && s.tiers.indexOf('boss') >= 0, s.tiers);
  check('主角已在外圈巡逻', !!s.hero && s.hero.entries >= 1, s.hero);
  await screenshot('12-combat.png');

  s = await waitFor(function (st) { return st.projectiles > 0; }, 4000, '弹道出现');
  check('战斗中可见弹道', s.projectiles > 0, s.projectiles);
  await screenshot('13-projectile.png');

  var fps = await evaluate('new Promise(function(resolve){var n=0;var t0=performance.now();' +
    'function step(){n++;var now=performance.now();if(now-t0<1500){requestAnimationFrame(step);}' +
    'else{resolve(Math.round(n/((now-t0)/1000)));}}requestAnimationFrame(step);})');
  console.log('  · 场景帧率 ' + fps + ' fps');
  check('战斗场景帧率达标（浏览器）', fps >= 30, fps);

  var hitsBefore = s.campfireHits;
  s = await waitFor(function (st) { return st.campfireHits > hitsBefore; }, 9000, '篝火受击');
  check('篝火被怪物冲撞（耐久跳字/震屏）', s.campfireHits > hitsBefore, s.campfireHits);
  await screenshot('14-campfire-hit.png');

  s = await waitFor(function (st) { return st.hero && st.hero.reaction === 'monster'; },
    12000, '主角靠近怪物');
  check('主角进入怪物相邻格触发反应', !!s.hero && s.hero.reaction === 'monster', s.hero);
  await screenshot('15-hero-reaction.png');

  // 录屏：约 9 秒战斗片段（10fps 截图序列 → ffmpeg）
  await evaluate('window.__QA__.scenario()');
  await sleep(400);
  await send('Emulation.setDeviceMetricsOverride', {
    width: 480, height: 854, deviceScaleFactor: 1, mobile: true
  });
  var frameCount = 0;
  var started = Date.now();
  while (Date.now() - started < 14800 && frameCount < 100) {
    var shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 72, fromSurface: true });
    fs.writeFileSync(path.join(FRAME_DIR, 'frame_' + String(frameCount).padStart(3, '0') + '.jpg'),
      Buffer.from(shot.data, 'base64'));
    frameCount++;
    await sleep(55);
  }
  await send('Emulation.setDeviceMetricsOverride', {
    width: 480, height: 854, deviceScaleFactor: 2, mobile: true
  });
  console.log('  · 录制帧数 ' + frameCount);

  var ffmpegOk = false;
  try {
    childProcess.execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    ffmpegOk = true;
  } catch (error) {
    ffmpegOk = false;
  }
  if (ffmpegOk) {
    var gifPath = path.join(OUT_DIR, 'combat-clip.gif');
    var mp4Path = path.join(OUT_DIR, 'combat-clip.mp4');
    var palette = path.join(FRAME_DIR, 'palette.png');
    try {
      childProcess.execFileSync('ffmpeg', [
        '-y', '-framerate', '10', '-i', path.join(FRAME_DIR, 'frame_%03d.jpg'),
        '-vf', 'fps=10,scale=360:-1:flags=lanczos,palettegen=stats_mode=diff',
        palette
      ], { stdio: 'ignore' });
      childProcess.execFileSync('ffmpeg', [
        '-y', '-framerate', '10', '-i', path.join(FRAME_DIR, 'frame_%03d.jpg'),
        '-i', palette,
        '-lavfi', 'fps=10,scale=360:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3',
        gifPath
      ], { stdio: 'ignore' });
      childProcess.execFileSync('ffmpeg', [
        '-y', '-framerate', '10', '-i', path.join(FRAME_DIR, 'frame_%03d.jpg'),
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-movflags', '+faststart',
        mp4Path
      ], { stdio: 'ignore' });
      check('生成战斗 GIF', fs.existsSync(gifPath) && fs.statSync(gifPath).size > 20000,
        fs.existsSync(gifPath) ? fs.statSync(gifPath).size : 0);
      check('生成战斗 MP4', fs.existsSync(mp4Path) && fs.statSync(mp4Path).size > 20000,
        fs.existsSync(mp4Path) ? fs.statSync(mp4Path).size : 0);
    } catch (error) {
      console.log('  ! ffmpeg 编码失败: ' + error.message);
      failed++;
    }
    // 清理中间帧
    fs.readdirSync(FRAME_DIR).forEach(function (name) {
      fs.unlinkSync(path.join(FRAME_DIR, name));
    });
    fs.rmdirSync(FRAME_DIR);
  } else {
    console.log('  ! 未找到 ffmpeg，跳过录屏编码');
  }

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  client.close();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(function (error) {
  console.error('验证失败:', error);
  process.exit(1);
});
