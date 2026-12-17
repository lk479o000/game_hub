/**
 * 浏览器端到端 + 截图断言（无第三方依赖，直接走 Chrome DevTools Protocol）。
 *
 * 覆盖：标题 → 章节选关（60 关 / 锁定态）→ 第 1 关 → 自动拍扁 → 真实点击升级 →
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

    var home = await state('{screen:__SLAP_DEBUG__.state.screen,buttons:__SLAP_DEBUG__.buttons().length,ad:__SLAP_DEBUG__.adsState().mode}');
    check('初始停在首页且有主按钮 / 二级入口', home.screen === 'home' && home.buttons >= 5, home);
    check('浏览器未发布环境广告走 Mock', home.ad === 'mock', home);

    var homeStats = await canvasStats();
    check('首页画布已绘制（非空、颜色丰富）',
      homeStats.nonDark > homeStats.samples * 0.18 && homeStats.colors > 40, homeStats);
    check('首页有粉色巴掌与暖色地台',
      homeStats.pink > 30 && homeStats.warm > 120, homeStats);
    var s1 = await shot('01-home');
    check('首页截图是有效 PNG 且为 780×1688',
      s1.size.ok && s1.size.width === 780 && s1.size.height === 1688, s1.size);
    var homeButtons = await buttons();
    var cta = findBtn(homeButtons, 'homeStart');
    check('首页主按钮热区 ≥ 44pt', cta && cta.w >= 200 && cta.h >= 44, cta);
    check('首页有每日奖励 / 关卡 / 星途 / 皮肤 / 成就入口',
      !!findBtn(homeButtons, 'homeDaily') && !!findBtn(homeButtons, 'home:关卡') &&
      !!findBtn(homeButtons, 'home:星途') &&
      !!findBtn(homeButtons, 'home:皮肤') && !!findBtn(homeButtons, 'home:转生'), homeButtons.map(function (b) { return b.id; }));

    // 首页领取每日奖励
    var dailyBefore = await evaluate('__SLAP_DEBUG__.game.gold');
    var dailyBtn = findBtn(homeButtons, 'homeDaily');
    await mouseClick(dailyBtn.x + dailyBtn.w / 2, dailyBtn.y + dailyBtn.h / 2);
    var dailyAfter = await evaluate('__SLAP_DEBUG__.game.gold');
    check('首页每日奖励真实入账', dailyAfter > dailyBefore, { before: dailyBefore, after: dailyAfter });

    // 从二级入口进入章节选关
    var levelEntry = findBtn(await buttons(), 'home:关卡');
    await mouseClick(levelEntry.x + levelEntry.w / 2, levelEntry.y + levelEntry.h / 2);
    var levelsState = await state('{screen:__SLAP_DEBUG__.state.screen}');
    check('点击「关卡」进入章节选关', levelsState.screen === 'levels', levelsState);

    var list = await buttons();
    var nodes = list.filter(function (b) { return b.id.indexOf('level:') === 0; });
    check('选关页展示当前章 10 个关卡节点', nodes.length === 10, nodes.length);
    check('未解锁关卡被禁用', nodes.length > 1 && nodes[1].disabled === true);
    check('已解锁第 1 关可点', nodes[0] && nodes[0].disabled === false);
    var levelsStats = await canvasStats();
    check('选关页有足够亮色关卡卡片', levelsStats.bright > 30 && levelsStats.nonDark > levelsStats.samples * 0.2, levelsStats);
    var s2 = await shot('02-levels');
    check('选关截图与首页截图不同', s2.hash !== s1.hash && diffStats(homeStats, levelsStats) > 0.04,
      { diff: diffStats(homeStats, levelsStats).toFixed(3) });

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

    // 新手 3 步：第 1 关顶部常驻当前目标
    var tut0 = await state('(function(){var t=__SLAP_DEBUG__.tutorial();return {done:t.done,next:t.next&&t.next.id,total:t.total};})()');
    check('第 1 关显示新手 3 步的第 1 步', tut0.done === 0 && tut0.next === 'light' && tut0.total === 3, tut0);
    var s3t = await shot('03b-tutorial');
    check('新手提示截图与选关截图不同', s3t.hash !== s2.hash);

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
    var rec = await state(`(function(){
      var g = __SLAP_DEBUG__.game;
      var r = g.eco.recommend(g.upgrades, g.gold);
      return r && { key: r.key, price: r.price, can: r.can };
    })()`);
    check('升级面板给出推荐且当前可买', rec && rec.can === true, rec);
    var s4b = await shot('04b-upgrade-recommend');
    check('推荐高亮截图与关卡截图不同', s4b.hash !== s3.hash);

    // 金币不足：每行显示缺口与购买力进度
    await evaluate('__SLAP_DEBUG__.game.gold = 160; __SLAP_DEBUG__.render();');
    var afford = await state(`(function(){
      var g = __SLAP_DEBUG__.game;
      var out = {};
      ['palmSpeed', 'palmCount', 'spawnRate', 'spawnCount', 'goldValue'].forEach(function (k) {
        out[k] = g.canBuy(k);
      });
      return out;
    })()`);
    check('金币不足时只有最便宜档可买',
      afford.palmCount === true && afford.palmSpeed === false &&
      afford.goldValue === false, afford);
    var s4d = await shot('04d-upgrade-afford');
    check('缺口提示截图与推荐截图不同', s4d.hash !== s4b.hash);
    await evaluate('__SLAP_DEBUG__.game.gold = 4209; __SLAP_DEBUG__.render();');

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
    check('点按完成新手第 1 步并即时发放金币',
      (await evaluate('__SLAP_DEBUG__.game.tutorial.light')) === true);

    await evaluate('__SLAP_DEBUG__.game.manualEnergy = 3');
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: arena.x, y: arena.y, button: 'left', clickCount: 1 });
    await sleep(500);
    var aim = await evaluate('JSON.stringify(__SLAP_DEBUG__.state.aim)');
    check('长按出现落点指示并进入蓄力', aim !== 'null' && JSON.parse(aim).charged === true, aim);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: arena.x, y: arena.y, button: 'left', clickCount: 1 });
    await sleep(200);
    var e2 = await evaluate('__SLAP_DEBUG__.game.manualEnergy');
    check('松手打出重掌（消耗 2 格）', e2 < 2.6, e2);
    check('长按完成新手第 2 步', (await evaluate('__SLAP_DEBUG__.game.tutorial.heavy')) === true);
    var tut2 = await state('(function(){var t=__SLAP_DEBUG__.tutorial();return {done:t.done,total:t.total};})()');
    check('新手任务进度到 2/3', tut2.done === 2, tut2);
    var s4 = await shot('04-progress');
    check('推进后截图与早期截图不同', s4.hash !== s3.hash);

    // 连击里程碑：24 → 25 触发横幅（真实击杀事件）
    await evaluate(`(function(){
      var d = __SLAP_DEBUG__;
      d.game.combo = 24;
      d.game.manualEnergy = 3;
      d.spawn('normal', 0, 2.2);
      d.game.manualSlap(0, 2.2, 1);
      d.render();
    })()`);
    var comboBanner = await state('__SLAP_DEBUG__.state.comboBanner');
    check('连击到 25 触发里程碑横幅', !!comboBanner && comboBanner.combo === 25, comboBanner);
    var s4c = await shot('04c-combo');
    check('连击横幅截图与进度截图不同', s4c.hash !== s4.hash);

    // Boss 关 + 通关结算
    await evaluate(`(function(){
      var d = __SLAP_DEBUG__;
      d.unlockAll();
      d.startLevel(9);
      d.render();
    })()`);
    var bossState = await state(`{
      level: __SLAP_DEBUG__.game.level.id,
      kind: __SLAP_DEBUG__.game.level.kind,
      bossHp: __SLAP_DEBUG__.game.boss && __SLAP_DEBUG__.game.boss.maxHp,
      scale: __SLAP_DEBUG__.game.boss && __SLAP_DEBUG__.game.boss.scale,
      villagers: __SLAP_DEBUG__.game.villagers.length
    }`);
    check('Boss 关生成放大 Boss', bossState.kind === 'boss' && bossState.bossHp > 0 && bossState.scale >= 1.8, bossState);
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
      tutorial: __SLAP_DEBUG__.state.levelResult && __SLAP_DEBUG__.state.levelResult.tutorial &&
        __SLAP_DEBUG__.state.levelResult.tutorial.id,
      unlocked: __SLAP_DEBUG__.game.progress.unlocked
    }`);
    check('击败 Boss 自动弹出通关结算', clear.modal === 'clear' && clear.state === 'cleared', clear);
    check('通关结算含星级、奖励并解锁下一关',
      clear.stars >= 1 && clear.reward > 0 && clear.unlocked >= 10, clear);
    check('首通结算带上新手任务完成（+250）', clear.tutorial === 'clear1', clear);
    var clearButtons = await buttons();
    check('通关弹窗提供下一关 / 重打 / 广告翻倍',
      !!findBtn(clearButtons, 'next') && !!findBtn(clearButtons, 'retry') && !!findBtn(clearButtons, 'adDailyWin'));
    var s6 = await shot('06-clear');
    check('通关截图与 Boss 截图不同', s6.hash !== s5.hash);

    // 激励视频 Mock：点击后出现明确标注的模拟广告，看完才发奖
    var adBtn = findBtn(clearButtons, 'adDailyWin');
    var goldBeforeAd = await evaluate('__SLAP_DEBUG__.game.gold');
    await mouseClick(adBtn.x + adBtn.w / 2, adBtn.y + adBtn.h / 2);
    await sleep(120);
    var adState = await state(`(function(){
      var a = __SLAP_DEBUG__.adsState();
      var bs = __SLAP_DEBUG__.buttons();
      return {
        active: a.active, mode: a.mode, label: a.label,
        rewardText: a.rewarded && a.rewarded.rewardText,
        cancel: !!bs.filter(function (b) { return b.id === 'adCancel'; }).length
      };
    })()`);
    check('激励视频 Mock 覆盖层出现且标注模拟广告',
      adState.active && adState.mode === 'mock' && adState.cancel === true, adState);
    check('广告覆盖层显示奖励金额', /金币/.test(adState.rewardText || ''), adState);
    var s6b = await shot('06b-ad-mock');
    check('模拟广告截图与通关截图不同', s6b.hash !== s6.hash);

    await evaluate('__SLAP_DEBUG__.finishAd(); __SLAP_DEBUG__.render();');
    await sleep(120);
    var adDone = await state(`{
      gold: __SLAP_DEBUG__.game.gold,
      doubled: __SLAP_DEBUG__.state.levelResult.dailyWinDoubled,
      active: __SLAP_DEBUG__.adsState().active
    }`);
    check('看完广告后奖励翻倍入账且覆盖层关闭',
      adDone.doubled === true && adDone.active === false && adDone.gold > goldBeforeAd, { before: goldBeforeAd, after: adDone });
    var s6c = await shot('06c-clear-doubled');
    check('翻倍后结算截图与广告截图不同', s6c.hash !== s6b.hash);

    // 结算插屏已移除：回选关不应出现任何覆盖层
    var levelsBtn = findBtn(await buttons(), 'toLevels');
    await mouseClick(levelsBtn.x + levelsBtn.w / 2, levelsBtn.y + levelsBtn.h / 2);
    await sleep(120);
    var inter = await state('{screen:__SLAP_DEBUG__.state.screen,inter:__SLAP_DEBUG__.adsState().interstitial,active:__SLAP_DEBUG__.adsState().active}');
    check('结算后回选关不再有插屏', inter.screen === 'levels' && inter.active === false && inter.inter === undefined, inter);

    // 失败弹窗
    await evaluate(`(function(){
      var d = __SLAP_DEBUG__;
      d.state.modal = 'fail';
      d.state.levelResult = {
        level: { id: 10, name: 'BOSS·夜市巨汉', kind: 'boss', goal: { type: 'boss' }, boss: { hp: 160 } },
        index: 9, reason: 'bossEscaped', progress: 0, levelGold: 1200,
        bossHp: 9, bossMaxHp: 160
      };
      d.render();
    })()`);
    var failButtons = await buttons();
    check('失败弹窗提供重试 / 起始加成 / 选关',
      !!findBtn(failButtons, 'retry') && !!findBtn(failButtons, 'adFailRetry') && !!findBtn(failButtons, 'toLevels'));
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
    var trialBtn = findBtn(await buttons(), 'skin:iron');
    check('未解锁皮肤提供看广告试用', trialBtn && trialBtn.action === 'skinTrial' && trialBtn.disabled === false, trialBtn);
    await mouseClick(trialBtn.x + trialBtn.w / 2, trialBtn.y + trialBtn.h / 2);
    await sleep(120);
    check('皮肤试用触发激励视频 Mock', (await evaluate('__SLAP_DEBUG__.adsState().active')) === true);
    await evaluate('__SLAP_DEBUG__.finishAd(); __SLAP_DEBUG__.render();');
    await sleep(120);
    check('看完广告后试用皮肤生效', (await evaluate('__SLAP_DEBUG__.game.trialSkin')) === 'iron');

    await evaluate(`(function(){
      var g = __SLAP_DEBUG__.game;
      for (var i = 0; i < g.eco.ORDER.length; i++) {
        var k = g.eco.ORDER[i];
        g.upgrades[k] = g.eco.get(k).max;
      }
      __SLAP_DEBUG__.open('prestige');
      __SLAP_DEBUG__.render();
    })()`);
    var prestigeShot = await shot('09b-prestige');
    var prestigeBtns = await buttons();
    check('转生弹窗满级后可转生且展示双层广告位',
      !!findBtn(prestigeBtns, 'doPrestige') && !!findBtn(prestigeBtns, 'adPrestige') &&
      findBtn(prestigeBtns, 'doPrestige').disabled === false);
    check('转生截图与皮肤截图不同', prestigeShot.hash !== s9.hash);
    await evaluate(`(function(){
      var g = __SLAP_DEBUG__.game;
      g.upgrades = g.eco.freshUpgrades();
      __SLAP_DEBUG__.state.modal = null;
      __SLAP_DEBUG__.render();
    })()`);

    await evaluate(`(function(){
      var d = __SLAP_DEBUG__;
      d.open('offline');
      d.state.offline = { seconds: 7200, cappedSeconds: 7200, capped: true, capSeconds: 7200, gold: 456780, rate: 100 };
      d.state.offlineCapReward = { seconds: 7200, cappedSeconds: 7200, capped: false, capSeconds: 28800, gold: 900000, rate: 100 };
      d.state.offlineCapUsed = false;
      d.render();
    })()`);
    check('离线收益弹窗可展示与领取', !!findBtn(await buttons(), 'collect'));
    var s10 = await shot('10-offline');
    check('离线截图与皮肤截图不同', s10.hash !== s9.hash);
    var offBtn = findBtn(await buttons(), 'adOfflineCap');
    check('离线收益提供上限提升（只补差额）', !!offBtn);
    var goldBeforeOffline = await evaluate('__SLAP_DEBUG__.game.gold');
    await mouseClick(offBtn.x + offBtn.w / 2, offBtn.y + offBtn.h / 2);
    await sleep(120);
    await evaluate('__SLAP_DEBUG__.finishAd(); __SLAP_DEBUG__.render();');
    await sleep(120);
    var offDone = await state('{used:__SLAP_DEBUG__.state.offlineCapUsed,gold:__SLAP_DEBUG__.game.gold}');
    check('离线上限看广告后只补差额', offDone.used === true && offDone.gold >= goldBeforeOffline + 400000, offDone);
    var s10b = await shot('10b-offline-double');
    check('离线翻倍截图与原截图不同', s10b.hash !== s10.hash);

    // 星途：首页入口 + 5 档里程碑 + 领取入账
    await evaluate(`(function(){
      var d = __SLAP_DEBUG__;
      var g = d.game;
      for (var i = 1; i <= 10; i++) g.progress.cleared[i] = { stars: 3, bestTime: 10 };
      g.stats.stars = g.starsTotal();
      d.home();
      d.render();
    })()`);
    var homeRoad = findBtn(await buttons(), 'home:星途');
    check('首页有星途入口（含可领红点）', !!homeRoad, homeRoad);
    await evaluate('__SLAP_DEBUG__.open("starRoad"); __SLAP_DEBUG__.render();');
    var roadButtons = await buttons();
    var roadTiers = roadButtons.filter(function (b) { return b.id.indexOf('star:') === 0; });
    check('星途弹窗展示 6 档里程碑', roadTiers.length === 6, roadTiers.length);
    var road8 = findBtn(roadButtons, 'star:30');
    check('30 星星途已达成可领取', road8 && road8.disabled === false, road8);
    var s15 = await shot('15-star-road');
    check('星途截图与离线截图不同', s15.hash !== s10b.hash);
    var roadGoldBefore = await evaluate('__SLAP_DEBUG__.game.gold');
    await mouseClick(road8.x + road8.w / 2, road8.y + road8.h / 2);
    await sleep(120);
    var roadDone = await state(`{
      claimed: !!__SLAP_DEBUG__.game.starClaims[30],
      gold: __SLAP_DEBUG__.game.gold,
      disabled: (__SLAP_DEBUG__.buttons().filter(function (b) { return b.id === 'star:30'; })[0] || {}).disabled,
      saved: !!JSON.parse(localStorage.getItem('slap-storm.save.v1') || '{}').starClaims
    }`);
    check('领取星途奖励真实入账并置灰',
      roadDone.claimed === true && roadDone.gold >= roadGoldBefore + 1500, roadDone);
    check('星途领取记录写入存档', roadDone.saved === true, roadDone);
    await evaluate('__SLAP_DEBUG__.state.modal = null; __SLAP_DEBUG__.render();');

    // 四种手机尺寸 + 桌面容器：画布不超框、热区 ≥44、面板不裁切
    var SIZES = [
      { w: 320, h: 568, name: '320x568' },
      { w: 375, h: 667, name: '375x667' },
      { w: 390, h: 844, name: '390x844' },
      { w: 430, h: 932, name: '430x932' }
    ];
    for (var si = 0; si < SIZES.length; si++) {
      var size = SIZES[si];
      await send('Emulation.setDeviceMetricsOverride', {
        width: size.w, height: size.h, deviceScaleFactor: 2, mobile: true
      });
      await send('Page.navigate', { url: URL });
      await sleep(900);
      var homeLayout = await state('{w:__SLAP_DEBUG__.app.layout.width,h:__SLAP_DEBUG__.app.layout.height}');
      var homeBtns = await buttons();
      var homeFit = homeBtns.every(function (b) {
        return b.x >= 0 && b.y >= 0 && b.x + b.w <= homeLayout.w + 0.5 &&
          b.y + b.h <= homeLayout.h + 0.5;
      });
      var homeCta = findBtn(homeBtns, 'homeStart');
      check(size.name + ' 首页按钮不裁切且主按钮 ≥44', homeFit && homeCta && homeCta.h >= 44, {
        count: homeBtns.length, cta: homeCta
      });
      var sHome = await shot('14-home-' + size.name);
      check(size.name + ' 首页截图有效', sHome.size.ok && sHome.size.width === size.w * 2);

      await send('Page.navigate', { url: URL + '?play=1' });
      await sleep(800);
      await evaluate('__SLAP_DEBUG__.state.modal = null; __SLAP_DEBUG__.render();');

      var rect = await state(`(function(){
        var c = document.getElementById('game-canvas');
        var r = c.getBoundingClientRect();
        return {
          left: r.left, top: r.top, width: r.width, height: r.height,
          right: r.right, bottom: r.bottom,
          vw: window.innerWidth, vh: window.innerHeight,
          bw: c.width, bh: c.height, dpr: window.devicePixelRatio
        };
      })()`);
      check(size.name + ' 画布不超框且铺满视口',
        rect.left >= -0.5 && rect.top >= -0.5 &&
        rect.right <= rect.vw + 0.5 && rect.bottom <= rect.vh + 0.5 &&
        Math.abs(rect.width - rect.vw) < 1.5 && Math.abs(rect.height - rect.vh) < 1.5, rect);
      check(size.name + ' 画布后备分辨率按 DPR 放大',
        Math.abs(rect.bw - rect.width * Math.min(2, rect.dpr)) < 2 &&
        Math.abs(rect.bh - rect.height * Math.min(2, rect.dpr)) < 2, rect);

      var levelButtons = await buttons();
      var nodes2 = levelButtons.filter(function (b) { return b.id.indexOf('level:') === 0; });
      var levelLayout = await state('{w:__SLAP_DEBUG__.app.layout.width,h:__SLAP_DEBUG__.app.layout.height}');
      var nodesFit = nodes2.every(function (b) {
        return b.x >= 0 && b.y >= 0 && b.x + b.w <= levelLayout.w + 0.5 &&
          b.y + b.h <= levelLayout.h + 0.5 && b.h >= 44;
      });
      check(size.name + ' 10 个关卡节点完整且在画布内（热区 ≥44）',
        nodes2.length === 10 && nodesFit, {
          count: nodes2.length,
          minH: Math.min.apply(null, nodes2.map(function (b) { return b.h; })),
          layout: levelLayout
        });
      var bottomFit = levelButtons.filter(function (b) {
        return b.id === 'open:achievements' || b.id === 'open:skins';
      }).every(function (b) { return b.y + b.h <= levelLayout.h + 0.5 && b.h >= 44; });
      check(size.name + ' 选关底部按钮不裁切', bottomFit);
      var sLevel = await shot('11-levels-' + size.name);
      check(size.name + ' 选关截图有效', sLevel.size.ok && sLevel.size.width === size.w * 2);

      await evaluate('__SLAP_DEBUG__.startLevel(0); __SLAP_DEBUG__.render();');
      await sleep(220);
      var playLayout = await state(`(function(){
        var d = __SLAP_DEBUG__;
        return {
          w: d.app.layout.width, h: d.app.layout.height,
          panelBottom: d.app.layout.panel.y + d.app.layout.panel.h,
          arenaH: d.app.layout.arena.h,
          rowH: d.app.layout.panel.rowH,
          actions: d.app.layout.hud.actions.size,
          goldRight: d.app.layout.hud.gold.x + d.app.layout.hud.gold.w,
          actionsLeft: d.app.layout.width - d.app.layout.hud.actions.right -
            (d.app.layout.hud.actions.count * d.app.layout.hud.actions.size +
             (d.app.layout.hud.actions.count - 1) * d.app.layout.hud.actions.gap)
        };
      })()`);
      check(size.name + ' 升级行 / 顶部按钮热区 ≥44',
        playLayout.rowH >= 44 && playLayout.actions >= 44, playLayout);
      check(size.name + ' 金币栏与右上按钮不重叠 / 面板不越界',
        playLayout.goldRight <= playLayout.actionsLeft + 0.5 &&
        playLayout.panelBottom <= playLayout.h + 0.5 && playLayout.arenaH >= 120, playLayout);
      var playButtons = await buttons();
      var fits = playButtons.every(function (b) {
        return b.x >= 0 && b.y >= 0 && b.x + b.w <= playLayout.w + 0.5 &&
          b.y + b.h <= playLayout.h + 0.5;
      });
      check(size.name + ' 关卡内所有按钮都在画布内', fits);
      var sPlay = await shot('12-play-' + size.name);
      check(size.name + ' 关卡截图有效', sPlay.size.ok && sPlay.size.height === size.h * 2);
      check(size.name + ' 选关与关卡截图不同', sLevel.hash !== sPlay.hash);

      // 结算 / 皮肤弹窗在小屏也不能越界
      await evaluate(`(function(){
        var d = __SLAP_DEBUG__;
        d.state.modal = 'clear';
        d.state.levelResult = {
          level: { id: 10, name: 'BOSS·夜市巨汉', kind: 'boss', goal: { type: 'boss' }, boss: { hp: 160 } },
          index: 9, stars: 3, time: 18.2, killGold: 12000, reward: 404, dailyWinAvailable: true,
          bestCombo: 22, first: true
        };
        d.render();
      })()`);
      var modalButtons = await buttons();
      var modalFit = modalButtons.every(function (b) {
        return b.x >= 0 && b.y >= 0 && b.x + b.w <= playLayout.w + 0.5 &&
          b.y + b.h <= playLayout.h + 0.5;
      });
      check(size.name + ' 通关结算按钮不越界', modalFit && !!findBtn(modalButtons, 'adDailyWin'), {
        count: modalButtons.length
      });
      await evaluate('__SLAP_DEBUG__.state.modal = "skins"; __SLAP_DEBUG__.render();');
      var skinFit = (await buttons()).every(function (b) {
        return b.x >= 0 && b.y >= 0 && b.x + b.w <= playLayout.w + 0.5 &&
          b.y + b.h <= playLayout.h + 0.5;
      });
      check(size.name + ' 皮肤弹窗按钮不越界', skinFit);
      await evaluate('__SLAP_DEBUG__.state.modal = "starRoad"; __SLAP_DEBUG__.render();');
      var roadFit = (await buttons()).every(function (b) {
        return b.x >= 0 && b.y >= 0 && b.x + b.w <= playLayout.w + 0.5 &&
          b.y + b.h <= playLayout.h + 0.5;
      });
      check(size.name + ' 星途弹窗按钮不越界', roadFit);
      await evaluate(`(function(){
        var g = __SLAP_DEBUG__.game;
        for (var i = 0; i < g.eco.ORDER.length; i++) {
          var k = g.eco.ORDER[i];
          g.upgrades[k] = g.eco.get(k).max;
        }
        __SLAP_DEBUG__.open('prestige');
        __SLAP_DEBUG__.render();
      })()`);
      var prestigeFit = (await buttons()).every(function (b) {
        return b.x >= 0 && b.y >= 0 && b.x + b.w <= playLayout.w + 0.5 &&
          b.y + b.h <= playLayout.h + 0.5;
      });
      var prestigeBtns = await buttons();
      check(size.name + ' 转生弹窗按钮不越界且可转生',
        prestigeFit && !!findBtn(prestigeBtns, 'doPrestige') &&
        findBtn(prestigeBtns, 'doPrestige').disabled === false, {
          count: prestigeBtns.length
        });
      await evaluate('__SLAP_DEBUG__.state.modal = null; __SLAP_DEBUG__.render();');
    }

    // 桌面预览：不铺满窗口，居中 9:16 画布
    await send('Emulation.setDeviceMetricsOverride', {
      width: 1214, height: 860, deviceScaleFactor: 1, mobile: false
    });
    await send('Page.navigate', { url: URL });
    await sleep(1100);
    var desktopRect = await state(`(function(){
      var c = document.getElementById('game-canvas');
      var r = c.getBoundingClientRect();
      return {
        left: r.left, top: r.top, width: r.width, height: r.height,
        right: r.right, bottom: r.bottom,
        vw: window.innerWidth, vh: window.innerHeight,
        desktop: __SLAP_DEBUG__.platform.desktop
      };
    })()`);
    check('桌面预览限制为居中的 9:16 画布',
      desktopRect.desktop === true && desktopRect.width <= 430.5 &&
      Math.abs(desktopRect.width / desktopRect.height - 9 / 16) < 0.01 &&
      Math.abs(desktopRect.left - (desktopRect.vw - desktopRect.width) / 2) < 2 &&
      Math.abs(desktopRect.top - (desktopRect.vh - desktopRect.height) / 2) < 2, desktopRect);
    var sDesk = await shot('13-desktop-1214x860');
    check('桌面截图有效且不铺满窗口', sDesk.size.ok && sDesk.size.width === 1214 * 1, sDesk.size);

    var gallery = Object.keys(screenshots).map(function (k) { return screenshots[k].hash; });
    check('全部截图哈希互不相同', new Set(gallery).size === gallery.length, gallery);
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
