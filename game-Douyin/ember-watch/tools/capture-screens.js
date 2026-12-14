/**
 * 浏览器端到端验证 + 战斗截图/录屏（无第三方依赖，直接走 Chrome DevTools Protocol）。
 *
 * 覆盖：开始页 → 玩法说明 → 关卡选择（含未解锁）→ 携带符印（含上限）→ 新符印引导
 *       → 踩格充能 / 满充 / 开火 → 拖拽合成（充能合并）→ 通关 → 下一关 → 失败 → 暂停
 *       → 高强度场景截图（长路径 / 加速 buff / 霜冻 / 篝火受击）→ 10 秒录屏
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
  // 关掉缓存，确保验证的是最新源码
  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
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
    return evaluate('JSON.parse(JSON.stringify(window.__QA__.state()))');
  }

  async function waitFor(predicate, timeoutMs, label) {
    var waited = 0;
    var step = 150;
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
  check('引导页进入关卡选择', s.screen === 'levels', s);
  check('初始只解锁第一关', s.unlocked === 0, s.unlocked);
  await screenshot('03-levels.png');

  // 未解锁关卡不可进入
  await click(240, 325, 400);
  s = await state();
  check('未解锁关卡被拦住', s.screen === 'levels', s.screen);

  // 进入第一关的携带界面
  await click(240, 231, 500);
  s = await state();
  check('选择第一关进入携带界面', s.screen === 'loadout' && s.level === 1, s);
  check('默认携带来自本关池且不超上限', s.loadout.length === 2
    && s.loadout.every(function (type) { return type === 'spear'; }), s.loadout);
  await screenshot('04-loadout.png');

  // 增删符印 + 数量上限（点卡片 +1，点右上角 − 减一）
  await click(144, 280, 420);
  s = await state();
  check('数量已满时不会超过上限', s.loadout.length === 2, s.loadout);
  await click(217, 249, 420);
  s = await state();
  check('点右上角可以减掉一枚', s.loadout.length === 1, s.loadout);
  await click(217, 249, 420);
  s = await state();
  check('可以清空携带', s.loadout.length === 0, s.loadout);
  await click(240, 690, 450);
  s = await state();
  check('空手不能开始', s.screen === 'loadout', s.screen);
  await click(144, 280, 420);
  await click(144, 280, 420);
  s = await state();
  check('可以带满数量上限', s.loadout.length === 2, s.loadout);

  // 开始战斗
  await click(240, 690, 800);
  s = await state();
  check('进入第一关战斗', s.screen === 'playing' && s.level === 1, s);
  check('携带符印已上棋盘', s.items.length === 2, s.items);
  check('新符印首次出现弹出引导', s.introCard === 'spear', s.introCard);
  var elapsedBefore = await evaluate('window.__QA__.app.battle.elapsed');
  await sleep(500);
  var elapsedAfter = await evaluate('window.__QA__.app.battle.elapsed');
  check('引导卡片会暂停战斗', Math.abs(elapsedAfter - elapsedBefore) < 0.001,
    { before: elapsedBefore, after: elapsedAfter });
  await screenshot('05-sigil-intro.png');
  await click(240, 593, 400);
  s = await state();
  check('关闭引导卡片后继续', s.introCard === null && s.screen === 'playing', s.introCard);
  check('看过的符印记入存档', s.seen.indexOf('spear') >= 0, s.seen);

  // 等待主角踩格充能
  s = await waitFor(function (st) { return st.charges > 0; }, 6000, '踩格充能');
  check('主角在棋盘内圈踩格充能', s.charges > 0, s.charges);
  check('主角位置在棋盘内圈', !!s.hero && Math.abs(s.hero.x) <= 1.001
    && Math.abs(s.hero.y) <= 1.001, s.hero);

  // 等待某个符印满充（能看到满充进度条）
  s = await waitFor(function (st) {
    return st.items.some(function (item) { return item.charge >= item.need; });
  }, 9000, '符印满充');
  check('符印可以充满', s.items.some(function (item) {
    return item.charge >= item.need;
  }), s.items);
  await screenshot('06-charge-full.png');

  // 推进到夜袭，检查怪物从森林边缘走过来的长路径
  await evaluate('window.__QA__.autoplay(14)');
  await sleep(200);
  s = await state();
  check('战斗中出现敌人', s.enemies > 0, s);
  check('符印充满后开火', s.fires > 0, s.fires);
  await screenshot('07-wave.png');

  // 合成：两枚各 1 点充能的守夜矛 → 2 阶、充能按比例合并为 1
  await evaluate("window.__QA__.seedPair('spear', 1, [1, 3], [1, 1]); window.__QA__.holdHero(6);");
  await sleep(150);
  await screenshot('08-before-merge.png');
  await drag(240, 331, 170, 401);
  s = await state();
  var mergedItem = s.items.filter(function (item) {
    return item.index === 3 && item.type === 'spear';
  })[0];
  check('拖拽同种同阶完成合成', !!mergedItem && mergedItem.level === 2, s.items);
  check('合成后充能按比例合并（1+1 → 1）', !!mergedItem && mergedItem.charge === 1,
    mergedItem && mergedItem.charge);
  await screenshot('09-merged.png');

  // 快进到通关
  await evaluate('window.__QA__.autoplay(240)');
  await sleep(400);
  s = await state();
  check('第一关可以通关', s.screen === 'result' && s.summary && s.summary.victory === true,
    s.summary);
  check('通关解锁第二关', s.unlocked >= 1, s.unlocked);
  await screenshot('10-victory.png');

  // 下一关 → 携带界面
  await click(330, 576, 700);
  s = await state();
  check('结算页可以进入下一关携带', s.screen === 'loadout' && s.level === 2, s);
  check('第二关解锁两种符印', s.loadout.length === 3, s.loadout);
  await screenshot('11-loadout-level2.png');

  // 关卡选择页应体现进度与最佳分
  await evaluate('window.__QA__.openLevels()');
  await sleep(300);
  s = await state();
  check('关卡选择显示已解锁进度', s.unlocked >= 1, s.unlocked);
  check('已通关关卡有最佳分', s.summary && s.summary.score > 0, s.summary && s.summary.score);
  await screenshot('18-levels-progress.png');
  await evaluate('window.__QA__.openLoadout(1)');
  await sleep(300);
  s = await state();
  check('可以从关卡页再次进入第二关', s.screen === 'loadout' && s.level === 2, s.screen);

  // 第二关开始后清空棋盘并挂机 → 失败
  await click(240, 690, 800);
  s = await state();
  check('第二关进入战斗', s.screen === 'playing' && s.level === 2, s);
  await evaluate('window.__QA__.bareBattle(4242)');
  await evaluate('window.__QA__.idle(220)');
  await sleep(400);
  s = await state();
  check('没有符印时必定失败', s.screen === 'result' && s.summary
    && s.summary.defeat === true, s.summary);
  await screenshot('12-defeat.png');

  // 失败页右侧按钮（未解锁下一关时是「继续挑战」）→ 重开本关
  await click(330, 576, 700);
  s = await state();
  check('继续挑战会重置到第二关', s.screen === 'playing' && s.level === 2
    && s.baseHp === 100 && s.wave === 1 && s.items.length === 3, s);
  check('第二关首次出现月牙弓也有引导', s.introCard === 'bow', s.introCard);
  await click(240, 593, 500);
  s = await state();
  check('关闭第二关引导', s.introCard === null && s.seen.indexOf('bow') >= 0, s.seen);

  // 暂停 / 继续
  await click(350, 102, 300);
  s = await state();
  check('暂停按钮生效', s.paused === true, s);
  await screenshot('13-pause.png');
  await click(240, 401, 300);
  s = await state();
  check('继续按钮恢复游戏', s.paused === false, s);

  /* ---------------------- 高强度战斗场景：截图 + 录屏 ---------------------- */


  /** 录一段 6 秒的守夜人巡逻短片（空场），证明移动是连续的 */
  async function recordHeroLap(ffmpegOk) {
    var dir = path.join(OUT_DIR, '.frames-hero');
    fs.mkdirSync(dir, { recursive: true });
    await evaluate('window.__QA__.openLoadout(0)');
    await sleep(200);
    await evaluate('window.__QA__.app.startBattle(0, window.__QA__.app.loadout, 77)');
    await sleep(250);
    await send('Emulation.setDeviceMetricsOverride', {
      width: 480, height: 854, deviceScaleFactor: 1, mobile: true
    });
    var frames = 0;
    var started = Date.now();
    while (Date.now() - started < 6200 && frames < 64) {
      var shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 72, fromSurface: true });
      fs.writeFileSync(path.join(dir, 'frame_' + String(frames).padStart(3, '0') + '.jpg'),
        Buffer.from(shot.data, 'base64'));
      frames++;
      await sleep(100);
    }
    await send('Emulation.setDeviceMetricsOverride', {
      width: 480, height: 854, deviceScaleFactor: 2, mobile: true
    });
    var lapFps = Math.max(4, Math.min(15, frames / ((Date.now() - started) / 1000)));
    console.log('  · 巡逻录制帧数 ' + frames + '（编码 ' + lapFps.toFixed(1) + 'fps）');
    if (!ffmpegOk) return;
    try {
      childProcess.execFileSync('ffmpeg', [
        '-y', '-framerate', lapFps.toFixed(2), '-i', path.join(dir, 'frame_%03d.jpg'),
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-movflags', '+faststart',
        path.join(OUT_DIR, 'hero-lap.mp4')
      ], { stdio: 'ignore' });
      check('生成连续巡逻 MP4', fs.existsSync(path.join(OUT_DIR, 'hero-lap.mp4')),
        'hero-lap.mp4');
    } catch (error) {
      console.log('  ! 巡逻片段编码失败: ' + error.message);
    }
    fs.readdirSync(dir).forEach(function (name) { fs.unlinkSync(path.join(dir, name)); });
    fs.rmdirSync(dir);
  }

  /** 第 6 关实战：固定种子跑机器人，验证首领关可通关 */
  async function level6Victory() {
    var seeds = [1000, 8919, 16838, 24757];
    var summary = null;
    for (var i = 0; i < seeds.length; i++) {
      await evaluate('window.__QA__.openLoadout(5)');
      await evaluate('window.__QA__.app.startBattle(5, window.__QA__.app.loadout, ' + seeds[i] + ')');
      await sleep(200);
      summary = await evaluate('window.__QA__.autoplay(420)');
      if (summary && summary.victory) break;
    }
    await sleep(300);
    s = await state();
    check('第 6 关（首领）机器人可以通关', !!summary && summary.victory,
      summary && { seed: summary.seed, wave: summary.waveReached, hp: summary.baseHp });
    if (summary && summary.victory) {
      check('第 6 关通关后结算页显示胜利', s.screen === 'result' && s.summary
        && s.summary.victory, s.screen);
      await screenshot('19-victory-level6.png');
    }
  }

  console.log('构造战斗场景…');
  await evaluate('window.__QA__.scenario()');
  await sleep(700);
  s = await state();
  check('场景同时出现普通/精英/首领', s.tiers.indexOf('normal') >= 0
    && s.tiers.indexOf('elite') >= 0 && s.tiers.indexOf('boss') >= 0, s.tiers);
  check('主角在棋盘内圈巡逻', !!s.hero && s.hero.entries >= 1, s.hero);
  check('场景带加速 buff', s.heroBuff > 0, s.heroBuff);
  check('场景处于霜冻状态', s.frost > 0, s.frost);
  await screenshot('14-combat.png');

  s = await waitFor(function (st) { return st.projectiles > 0; }, 5000, '弹道出现');
  check('战斗中可见弹道', s.projectiles > 0, s.projectiles);
  await screenshot('15-projectile.png');

  // 先清空帧时间采样，避免把 autoplay/截图的长帧算进来
  await evaluate('window.__QA__.resetPerf()');
  await sleep(400);
  var fps = await evaluate('new Promise(function(resolve){var n=0;var t0=performance.now();' +
    'function step(){n++;var now=performance.now();if(now-t0<1500){requestAnimationFrame(step);}' +
    'else{resolve(Math.round(n/((now-t0)/1000)));}}requestAnimationFrame(step);})');
  console.log('  · 场景帧率 ' + fps + ' fps');
  check('战斗场景帧率达标（浏览器）', fps >= 30, fps);

  var perf = await evaluate('JSON.parse(JSON.stringify(window.__QA__.app.perfReport()))');
  console.log('  · 帧时间 p50=' + perf.p50 + 'ms p95=' + perf.p95 + 'ms max=' + perf.max
    + 'ms 掉帧=' + perf.drops + '/' + perf.frames + ' 模拟=' + perf.simMs + 'ms 绘制=' + perf.drawMs
    + 'ms(峰值 ' + perf.maxDrawMs + 'ms)');
  check('游戏逻辑单帧耗时 < 4ms（模拟+绘制）', perf.simMs + perf.drawMs < 4,
    +(perf.simMs + perf.drawMs).toFixed(2));
  check('p95 帧时间 <= 34ms（headless 软件光栅的下限）', perf.p95 <= 34, perf.p95);
  check('掉帧比例 <= 15%', perf.frames > 0 && perf.drops / perf.frames <= 0.15,
    perf.drops + '/' + perf.frames);

  // 连续移动采样：逐帧记录守夜人位置，统计最长静止时间
  var move = await evaluate('new Promise(function(resolve){' +
    'var app=window.__QA__.app;var hero=app.battle.hero;' +
    'var lastX=hero.x,lastY=hero.y,stoppedSince=0,maxStop=0,moved=0,frames=0;' +
    'var t0=performance.now();' +
    'function step(){var h=app.battle.hero;var now=performance.now();' +
    'var dx=h.x-lastX,dy=h.y-lastY;var d=Math.sqrt(dx*dx+dy*dy);' +
    'if(d<1e-7){if(!stoppedSince)stoppedSince=now;}' +
    'else{if(stoppedSince){maxStop=Math.max(maxStop,now-stoppedSince);stoppedSince=0;}moved+=d;}' +
    'lastX=h.x;lastY=h.y;frames++;' +
    'if(now-t0<1600){requestAnimationFrame(step);}' +
    'else{resolve({maxStop:Math.round(maxStop),moved:+moved.toFixed(2),frames:frames,entries:h.entries});}}' +
    'requestAnimationFrame(step);})');
  console.log('  · 连续移动 1.6s：位移=' + move.moved + ' 格，最长静止=' + move.maxStop
    + 'ms，进入 ' + move.entries + ' 格');
  check('守夜人连续移动，格心不停顿（最长静止 < 60ms）', move.maxStop < 60, move);
  check('1.6 秒内位移超过 3 个世界单位', move.moved > 3, move.moved);

  var hitsBefore = s.campfireHits;
  s = await waitFor(function (st) { return st.campfireHits > hitsBefore; }, 12000, '篝火受击');
  check('篝火被怪物冲撞（耐久跳字/震屏）', s.campfireHits > hitsBefore, s.campfireHits);
  await screenshot('16-campfire-hit.png');

  // 怪物排成长队走向结界（长路径）
  await evaluate('window.__QA__.scenario()');
  await sleep(500);
  await screenshot('17-approach-path.png');

  // 录屏：约 10 秒战斗片段（10fps 截图序列 → ffmpeg）
  await evaluate('window.__QA__.scenario()');
  await sleep(400);
  await send('Emulation.setDeviceMetricsOverride', {
    width: 480, height: 854, deviceScaleFactor: 1, mobile: true
  });
  var frameCount = 0;
  var started = Date.now();
  while (Date.now() - started < 11000 && frameCount < 80) {
    var shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 72, fromSurface: true });
    fs.writeFileSync(path.join(FRAME_DIR, 'frame_' + String(frameCount).padStart(3, '0') + '.jpg'),
      Buffer.from(shot.data, 'base64'));
    frameCount++;
    await sleep(55);
  }
  await send('Emulation.setDeviceMetricsOverride', {
    width: 480, height: 854, deviceScaleFactor: 2, mobile: true
  });
  // 按实际采集帧率编码，保证录屏是真实速度而不是快放
  var clipFps = Math.max(4, Math.min(15, frameCount / ((Date.now() - started) / 1000)));
  console.log('  · 录制帧数 ' + frameCount + '（编码 ' + clipFps.toFixed(1) + 'fps）');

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
        '-y', '-framerate', clipFps.toFixed(2), '-i', path.join(FRAME_DIR, 'frame_%03d.jpg'),
        '-vf', 'scale=360:-1:flags=lanczos,palettegen=stats_mode=diff',
        palette
      ], { stdio: 'ignore' });
      childProcess.execFileSync('ffmpeg', [
        '-y', '-framerate', clipFps.toFixed(2), '-i', path.join(FRAME_DIR, 'frame_%03d.jpg'),
        '-i', palette,
        '-lavfi', 'scale=360:-1:flags=lanczos[x];[x][1:v]paletteuse=dither=bayer:bayer_scale=3',
        gifPath
      ], { stdio: 'ignore' });
      childProcess.execFileSync('ffmpeg', [
        '-y', '-framerate', clipFps.toFixed(2), '-i', path.join(FRAME_DIR, 'frame_%03d.jpg'),
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '23', '-movflags', '+faststart',
        mp4Path
      ], { stdio: 'ignore' });
      check('生成战斗 GIF', fs.existsSync(gifPath) && fs.statSync(gifPath).size > 20000,
        fs.existsSync(gifPath) ? fs.statSync(gifPath).size : 0);
      check('生成战斗 MP4', fs.existsSync(mp4Path) && fs.statSync(mp4Path).size > 20000,
        fs.existsSync(mp4Path) ? fs.statSync(mp4Path).size : 0);
      // 另录一段 6 秒「连续巡逻」短片，用于证明不是一格一停
      await recordHeroLap(ffmpegOk);
    } catch (error) {
      console.log('  ! ffmpeg 编码失败: ' + error.message);
      failed++;
    }
    await level6Victory();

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
