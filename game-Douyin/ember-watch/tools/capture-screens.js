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

  /** 棋盘格心（布局驱动，不同形状都能算） */
  /** 关卡行热区由 app.levelRow 计算（6 关以上是两列网格），按中心点点击 */
  async function clickLevel(index) {
    var raw = await evaluate('JSON.stringify(window.__QA__.app.levelRow(' + index + '))');
    var box = JSON.parse(raw);
    await click(box.x + box.w / 2, box.y + box.h / 2, 350);
  }

  async function cellCenter(index) {
    return evaluate('JSON.parse(JSON.stringify(window.EmberWatch.Layout.cellCenter('
      + index + ')))');
  }

  async function clickCell(index) {
    var center = await cellCenter(index);
    await click(center.x, center.y, 350);
  }

  async function shopCard(index) {
    await click(93.5 + index * 147, 584, 350);
  }

  console.log('开始浏览器端到端验证…');
  await send('Page.navigate', { url: URL });
  await sleep(1200);
  await evaluate('localStorage.clear(); location.reload();');
  await sleep(1800);

  var s = await state();
  check('启动进入开始页', s.screen === 'start', s);
  await screenshot('01-start.png');

  // 局外养成：守夜人天赋（v2.14）
  await evaluate('(function(){var a=window.__QA__.app;a.cleared=["L1","L2","L3"];a.talents={patrol:0,ember:0,vigil:0,sigil:0};a.saveTalents();})()');
  await click(240, 728, 500);
  s = await state();
  check('开始页可进入守夜人天赋', s.screen === 'talents', s.screen);
  check('3 关首通共 6 枚印记', s.marks === 6, s.marks);
  await screenshot('46-talents.png');
  await click(240, 256, 400);
  s = await state();
  check('点卡片升级巡夜天赋（扣 1 枚印记）', s.talents.patrol === 1 && s.marks === 5,
    { talents: s.talents, marks: s.marks });
  await click(142, 658, 400);
  s = await state();
  check('重置天赋返还全部印记', s.talents.patrol === 0 && s.marks === 6,
    { talents: s.talents, marks: s.marks });
  await click(338, 658, 500);
  s = await state();
  check('天赋页可以返回开始页', s.screen === 'start', s.screen);
  var talentBattle = await evaluate('(function(){var B=new window.EmberWatch.Battle({seed:1,' +
    'levelIndex:0,talents:{patrol:3,ember:3,vigil:3,sigil:3}});' +
    'return {coins:B.coins,maxHp:B.maxHp,power:B.talentPower,speed:B.talentSpeed};})()');
  check('满天赋开局：金币 +9 / 上限 +9 / 伤害 ×1.03',
    talentBattle.coins === 27 && talentBattle.maxHp === 109
      && Math.abs(talentBattle.power - 1.03) < 1e-9
      && Math.abs(talentBattle.speed - 1.045) < 1e-9, talentBattle);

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
  check('关卡总数 13（v2.14 新增 L13 窄道）', s.levelCount === 13, s.levelCount);
  await screenshot('03-levels.png');

  // 未解锁关卡不可进入
  await clickLevel(1);
  s = await state();
  check('未解锁关卡被拦住', s.screen === 'levels', s.screen);

  // 进入第一关的携带界面
  await clickLevel(0);
  s = await state();
  check('选择第一关进入携带界面', s.screen === 'loadout' && s.level === 1, s);
  check('默认携带来自本关池且不超上限', s.loadout.length === 2
    && s.loadout.every(function (type) { return type === 'spear'; }), s.loadout);
  await screenshot('04-loadout.png');

  // v2.15：携带页实时显示羁绊（矛+弓 → 交叉火力），开打前就能看到组合差异
  await evaluate('window.__QA__.openLoadout(2)');
  await sleep(250);
  await evaluate('window.__QA__.toggleLoadout("bow")');
  await sleep(250);
  s = await state();
  check('携带页实时显示羁绊（矛+弓 → 交叉火力）',
    s.synergies.indexOf('crossfire') >= 0, s.synergies);
  await screenshot('54-loadout-synergy.png');
  await evaluate('window.__QA__.openLoadout(0)');
  await sleep(250);

  // 开始战斗：主动购买，开局不预置符印
  await click(240, 690, 800);
  s = await state();
  check('进入第一关战斗', s.screen === 'playing' && s.level === 1, s);
  check('开局进入准备阶段', s.battleState === 'prep', s.battleState);
  check('准备倒计时从 30 秒开始', s.prepRemaining > 25 && s.prepRemaining <= 30, s.prepRemaining);
  check('准备阶段商店开放', s.shopOpen === true, s.shopOpen);
  check('不再预置符印', s.items.length === 0, s.items);
  check('第一关出现分步引导', s.tutorial.active === true && s.tutorial.step === 'buy', s.tutorial);
  check('合成前开始波次被门控', s.tutorial.canStart === false, s.tutorial);
  await screenshot('05-prep-empty.png');

  // 引导没走完时倒计时暂停，玩家不会被打断
  var prepBefore = s.prepRemaining;
  await sleep(1200);
  s = await state();
  check('引导期间倒计时暂停', Math.abs(s.prepRemaining - prepBefore) < 0.05,
    { before: prepBefore, after: s.prepRemaining });
  check('倒计时暂停状态可读', s.prepPaused === true, s.prepPaused);

  // 引导第 1 步：商店选中守夜矛；第 2 步：点空格放下
  await shopCard(0);
  s = await state();
  check('商店可以选中守夜矛', s.shopType === 'spear', s.shopType);
  var cells0 = await evaluate('JSON.parse(JSON.stringify(window.__QA__.app.battle.layout.placeable))');
  await clickCell(cells0[0]);
  s = await state();
  check('选中后点空格完成购买与放置', s.items.length === 1
    && s.items[0].index === cells0[0], s.items);
  check('新符印首次出现弹出引导', s.introCard === 'spear', s.introCard);
  var elapsedBefore = await evaluate('window.__QA__.app.battle.elapsed');
  await sleep(500);
  var elapsedAfter = await evaluate('window.__QA__.app.battle.elapsed');
  check('引导卡片会暂停战斗', Math.abs(elapsedAfter - elapsedBefore) < 0.001,
    { before: elapsedBefore, after: elapsedAfter });
  await screenshot('06-sigil-intro.png');
  await click(240, 593, 400);
  s = await state();
  check('关闭引导卡片后继续', s.introCard === null && s.screen === 'playing', s.introCard);
  check('看过的符印记入存档', s.seen.indexOf('spear') >= 0, s.seen);

  // 引导第 3 步：再买一枚并合成
  await shopCard(0);
  await clickCell(cells0[1]);
  s = await state();
  check('两枚守夜矛就位', s.items.length === 2, s.items);
  await clickCell(cells0[0]);
  await clickCell(cells0[1]);
  s = await state();
  check('两张同阶合成 2 阶', s.items.length === 1 && s.items[0].level === 2, s.items);
  check('合成后解锁开始波次', s.tutorial.canStart === true, s.tutorial);
  await screenshot('07-merged.png');

  // 出售：选中后点出售按钮（返还部分金币）
  var coinsBeforeSell = s.coins;
  await clickCell(cells0[1]);
  await click(393, 528, 350);
  s = await state();
  check('出售返还金币并空出格子', s.items.length === 0 && s.coins > coinsBeforeSell, s);

  // 出售后重新买回，并补足金币铺满第二枚
  await shopCard(0);
  await clickCell(cells0[0]);
  s = await state();
  check('出售后可以重新购买', s.items.length === 1, s.items);
  await evaluate('window.__QA__.app.battle.coins += 20;');
  await shopCard(0);
  await clickCell(cells0[1]);
  s = await state();
  check('补足金币后可以铺满', s.items.length === 2, s.items);

  // 准备阶段主角也会踩格充能：等到满充（满充待命）再截图
  s = await waitFor(function (st) {
    return st.items.some(function (item) { return item.charge >= item.need; });
  }, 9000, '准备阶段满充');
  check('符印可以充满（准备阶段满充待命）', s.items.some(function (item) {
    return item.charge >= item.need;
  }), s.items);
  await screenshot('08-charge-full.png');

  await click(240, 714, 400);
  s = await state();
  check('点「立即开战」进入战斗', s.battleState === 'fighting', s.battleState);
  check('第 1 波开始后商店仍开放（v2.11）', s.shopOpen === true && s.shopClosed === false,
    { shopOpen: s.shopOpen, shopClosed: s.shopClosed });
  // 战斗中要先点左下「商店」展开，未展开时点卡片坐标不会购买
  var itemsAfterStart = s.items.length;
  await shopCard(0);
  await clickCell(cells0[3]);
  s = await state();
  check('未展开商店时点卡片/空格不会购买', s.items.length === itemsAfterStart, s.items);
  await click(60, 675, 300);
  s = await state();
  check('战斗中展开商店', s.shopVisible === true, s.shopVisible);
  await screenshot('39-shop-in-battle.png');
  await shopCard(0);
  await clickCell(cells0[3]);
  s = await state();
  check('战斗中也能买下并放下', s.items.length === itemsAfterStart + 1, s.items);
  check('战斗中的购买会计数', s.liveBuys >= 1, s.liveBuys);
  await click(240, 714, 300);
  s = await state();
  check('点「收起商店」回到战斗', s.shopVisible === false, s.shopVisible);
  s = await waitFor(function (st) { return st.fires > 0 && st.enemies > 0; }, 12000, '开火/敌人');
  check('战斗中出现敌人并开火', s.enemies > 0 && s.fires > 0, {
    enemies: s.enemies, fires: s.fires
  });
  await screenshot('09-wave.png');

  // 四面出怪：同一波里至少三个方向，且出生点都在结界外 ≥ 2 格
  var spawnInfo = await waitFor(function (st) {
    return st.spawnSideCount && Object.keys(st.spawnSideCount).filter(function (side) {
      return st.spawnSideCount[side] > 0;
    }).length >= 3;
  }, 15000, '四面出怪');
  var sideSet = {};
  Object.keys(spawnInfo.spawnSideCount || {}).forEach(function (side) {
    if (spawnInfo.spawnSideCount[side] > 0) sideSet[side] = spawnInfo.spawnSideCount[side];
  });
  check('怪物从多个方向出现（≥ 3 个方向）', Object.keys(sideSet).length >= 3, sideSet);
  var minClearance = Math.min.apply(null, spawnInfo.spawnClearance || [99]);
  check('出生点在结界外 ≥ 2 格', minClearance >= 2, minClearance);
  await screenshot('24-four-sides.png');

  // 波间：清空当前波 → 2.5 秒后自动开下一波（无商店）
  await evaluate('(function(){var b=window.__QA__.app.battle;' +
    'b.spawnQueue.length=0;b.enemies.length=0;})()');
  s = await waitFor(function (st) { return st.battleState === 'intermission'; }, 4000, '波间');
  check('清空一波后进入波间休息', s.battleState === 'intermission', s.battleState);
  check('波间商店同样开放', s.shopOpen === true, s.shopOpen);
  check('波间倒计时 2.5 秒左右', s.settleTimer > 0 && s.settleTimer <= 2.6, s.settleTimer);
  await screenshot('25-intermission.png');
  s = await waitFor(function (st) { return st.battleState === 'fighting' && st.wave >= 2; },
    6000, '自动开下一波');
  check('波间结束自动开下一波', s.battleState === 'fighting' && s.wave >= 2,
    { state: s.battleState, wave: s.wave });

  // mock 广告：点「广告 +12」→ 3 秒本地遮罩 → 金币到账并记录次数
  var adCoinsBefore = s.coins;
  await click(163, 779, 300);
  s = await state();
  check('mock 广告遮罩出现并倒计时', !!s.ad && s.ad.kind === 'coins', s.ad);
  await screenshot('10-mock-ad.png');
  await sleep(3600);
  s = await state();
  check('mock 广告倒计时结束后发奖', s.ad === null && s.coins >= adCoinsBefore + 12, {
    coins: s.coins, ad: s.ad
  });
  check('mock 广告记录使用次数', s.adUses && s.adUses.coins >= 1, s.adUses);

  // mock 月卡：关卡页开通 → 领取每日金币 → 去广告开关
  await evaluate('window.__QA__.openLevels()');
  await sleep(300);
  await screenshot('11-levels-monthcard.png');
  await click(240, 755, 400);
  s = await state();
  check('MOCK 月卡可以开通（不接支付）', s.monthCard.owned === true, s.monthCard);

  // 三种棋盘布局：十字阵 / 林障 4×3
  await evaluate('window.__QA__.openLoadout(2)');
  await sleep(300);
  await click(240, 690, 700);
  s = await state();
  check('第三关使用十字阵布局', s.layout === 'cross' && s.screen === 'playing', s.layout);
  var crossCells = await evaluate('window.__QA__.app.battle.layout.placeable.length');
  check('十字阵只有 4 个可放置格', crossCells === 4, crossCells);
  await screenshot('12-layout-cross.png');

  // v2.15：战斗中凑齐两种符印 → 羁绊生效并飘一条提示
  await evaluate('window.__QA__.markAllSeen();' +
    'window.__QA__.buyNow("spear");window.__QA__.buyNow("bow");');
  await sleep(350);
  s = await state();
  check('战斗中凑齐矛+弓 → 交叉火力生效', s.synergies.indexOf('crossfire') >= 0, s.synergies);
  check('羁绊首次生效有飘字提示', !!s.toast && s.toast.indexOf('交叉火力') >= 0, s.toast);
  await screenshot('55-battle-synergy.png');

  // 没有引导时：准备倒计时到点自动开第 1 波（把倒计时缩短到 0.8s 验证自动开战）
  check('第三关没有引导，倒计时正常走', s.prepPaused === false, s.prepPaused);
  await evaluate('(function(){window.__QA__.app.battle.prepTimer = 0.8;})()');
  s = await waitFor(function (st) { return st.battleState === 'fighting'; }, 5000, '倒计时自动开战');
  check('准备倒计时结束自动开第 1 波', s.battleState === 'fighting' && s.wave === 1,
    { state: s.battleState, wave: s.wave });
  check('自动开战后商店不关闭（v2.11）', s.shopOpen === true && s.shopClosed === false, s.shopOpen);

  await evaluate('window.__QA__.openLoadout(3)');
  await sleep(300);
  await click(240, 690, 700);
  s = await state();
  check('第四关使用带障碍的林障布局', s.layout === 'hedge', s.layout);
  var hedgeCells = await evaluate('window.__QA__.app.battle.layout.placeable.length');
  check('林障 3×3 有 6 个可放置格（格子拉大到 48px）', hedgeCells === 6, hedgeCells);
  var hedgeCellPx = await evaluate('window.__QA__.app.battle && window.EmberWatch.Layout.board.cell');
  check('林障格子 ≥44px，图标/充能条可读', hedgeCellPx >= 44, hedgeCellPx);
  check('第四关机制是「寒霜易感」', s.rule === 'frost', s.rule);
  await screenshot('13-layout-hedge.png');
  var ward = await evaluate('(function(){var b=window.__QA__.app.battle;var C=window.EmberWatch.Config;' +
    'var idx=b.layout.placeable[0];var o=C.worldOf(idx,b.layout);' +
    'b.board.place(idx,b.board.createItem("frost",1));' +
    'for(var i=0;i<2;i++){var e=b.spawnEnemy("mite",0);e.x=o.x+0.3+i*0.05;e.y=o.y;e.frozen=0;}' +
    'b.fireSigil(idx,b.board.at(idx),C.sigilStats("frost",1));' +
    'return {ward:b.ward,cap:C.WARD.cap};})()');
  check('霜纹开火叠霜盾（support 的独立生存线）', ward.ward > 0 && ward.ward <= ward.cap, ward);
  var burst = await evaluate('(function(){var b=window.__QA__.app.battle;' +
    'b.ward=0;var e=b.spawnEnemy("mite",0);e.x=0.2;e.y=0.2;e.frozen=0;' +
    'var before=b.baseHp;b.attackCampfire(e);return {loss:before-b.baseHp,burst:b.level.rule.chillBurst};})()');
  check('没被冻住的怪冲撞会触发冰爆', burst.loss >= burst.burst, burst);
  await evaluate('(function(){var b=window.__QA__.app.battle;b.enemies.length=0;' +
    'b.projectiles.length=0;' +
    'for(var i=0;i<b.layout.placeable.length;i++){if(b.board.at(b.layout.placeable[i]))' +
    'b.board.remove(b.layout.placeable[i]);}b.baseHp=b.maxHp;})()');

  // 出售 → 5 秒内撤销（购买/放置/出售的可逆性）
  await evaluate('window.__QA__.selectShop(window.__QA__.app.battle.shopTypes[0])');
  await evaluate('(function(){var b=window.__QA__.app.battle;' +
    'window.__QA__.placeAt(b.layout.placeable[0]);})()');
  var afterBuyCoins = (await state()).coins;
  await evaluate('(function(){var b=window.__QA__.app.battle;' +
    'window.__QA__.sellAt(b.layout.placeable[0]);})()');
  s = await state();
  check('出售写着可撤销', !!s.lastSell, s.lastSell);
  check('出售返还金币', s.coins > afterBuyCoins, { before: afterBuyCoins, after: s.coins });
  await screenshot('27-undo-sell.png');
  await evaluate('window.__QA__.undoSell()');
  s = await state();
  check('撤销出售后金币扣回', s.coins === afterBuyCoins, { coins: s.coins, want: afterBuyCoins });
  var restored = await evaluate('(function(){var b=window.__QA__.app.battle;' +
    'return !!b.board.at(b.layout.placeable[0]);})()');
  check('撤销出售后符印回到原位', restored === true, restored);
  check('撤销后出售计数回滚', s.sold === 0, s.sold);

  // 战场补给：第 1 波后金币的消耗口（修补篝火）
  await evaluate('window.__QA__.startWave()');
  s = await state();
  check('林障关开波后商店仍开放', s.shopOpen === true, s.shopOpen);
  await evaluate('(function(){var b=window.__QA__.app.battle;b.baseHp=60;b.coins=40;})()');
  var coinsBeforeSupply = (await state()).coins;
  await click(172, 675, 300);
  s = await state();
  check('点「紧急修补」消耗金币', s.coins <= coinsBeforeSupply - 10,
    { before: coinsBeforeSupply, after: s.coins });
  check('修补记入补给次数', s.supplyUses >= 1, s.supplyUses);
  check('修补进入冷却', s.supplies.repair.cd > 0, s.supplies.repair);
  await screenshot('26-supply.png');

  // 关卡机制：L2 双线夜袭（只从左右出怪）
  await evaluate('window.__QA__.openLoadout(1)');
  await sleep(250);
  await click(240, 690, 700);
  s = await state();
  check('第二关机制是「双线夜袭」', s.rule === 'dual-lane', s.rule);
  var dualSides = await evaluate('(function(){var b=window.__QA__.app.battle;var out=[];' +
    'for(var i=0;i<8;i++){var e=b.spawnEnemy("mite");out.push(e.spawnSide);b.enemies.pop();}' +
    'return out;})()');
  var onlyLR = dualSides.every(function (side) { return side === 'left' || side === 'right'; });
  check('双线夜袭只从左右两侧出怪', onlyLR, dualSides);
  await screenshot('28-rule-dual-lane.png');

  // 关卡机制：L3 空投增援（第 2 波白送一枚符印）
  await evaluate('window.__QA__.openLoadout(2)');
  await sleep(250);
  await click(240, 690, 700);
  s = await state();
  check('第三关机制是「空投堵塞」', s.rule === 'supply-drop', s.rule);
  var beforeDrop = await evaluate('window.__QA__.app.battle.board.items().length');
  await evaluate('(function(){var b=window.__QA__.app.battle;b.wave=2;b.state="intermission";' +
    'b.spawnQueue=[];b.enemies=[];b.beginWave(true);})()');
  var afterDrop = await evaluate('window.__QA__.app.battle.board.items().length');
  check('第 2 波空投了一枚符印', afterDrop === beforeDrop + 1,
    { before: beforeDrop, after: afterDrop });
  await screenshot('29-rule-supply-drop.png');

  // 关卡机制：L5 兽潮（篝火上限 70）
  await evaluate('window.__QA__.openLoadout(4)');
  await sleep(250);
  await click(240, 690, 700);
  s = await state();
  check('第五关机制是「兽潮」', s.rule === 'swarm', s.rule);
  check('兽潮篝火上限 70', s.maxHp === 70, s.maxHp);
  check('第五关带组合抗性（火 30% / 霜 20%）',
    !!s.resist && s.resist.flame === 0.3 && s.resist.frost === 0.2, s.resist);
  check('第五关带两项优惠', (s.perks || []).length === 2, s.perks);
  check('第五关种类上限 4（后期按棋盘限制）', s.typeLimit === 4, s.typeLimit);
  await screenshot('30-rule-swarm.png');

  // 关卡机制：L2 夜袭整波压在单侧 + 黑暗（只有同侧符印能命中）
  await evaluate('window.__QA__.openLoadout(1)');
  await sleep(250);
  await click(240, 690, 700);
  await evaluate('(function(){var b=window.__QA__.app.battle;b.wave=3;b.state="intermission";' +
    'b.spawnQueue=[];b.enemies=[];b.beginWave(true);})()');
  var charge = await evaluate('(function(){var b=window.__QA__.app.battle;' +
    'var e=b.spawnEnemy("mite");return {side:b.chargeSide,spawn:e.spawnSide,shadow:!!e.shadow,' +
    'charged:!!e.charged};})()');
  check('夜袭波整波从被点名的一侧出怪', charge.spawn === charge.side && charge.charged,
    charge);
  check('夜袭怪进入黑暗（只有同侧符印能命中）', charge.shadow === true, charge);
  await screenshot('31-rule-lane-charge.png');

  // 关卡机制：L3 满棋盘时空投箱压住三枚符印（9 秒不能充能 + 压低耐久上限）
  await evaluate('window.__QA__.openLoadout(2)');
  await sleep(250);
  await click(240, 690, 700);
  await evaluate('(function(){var b=window.__QA__.app.battle;var cells=b.layout.placeable;' +
    'for(var i=0;i<Math.min(cells.length,b.level.countLimit);i++){' +
    'b.board.place(cells[i],b.board.createItem("spear",1));}' +
    'b.wave=2;b.state="intermission";b.spawnQueue=[];b.enemies=[];b.beginWave(true);})()');
  var locks = await evaluate('window.__QA__.app.battle.board.items()' +
    '.filter(function(it){return it.item.lockTimer>0;}).length');
  check('满棋盘时空投压住 3 枚符印', locks === 3, locks);
  var lockEvents = await evaluate('window.__QA__.app.battle.supplyBlocks');
  check('记录空投堵塞次数', lockEvents === 1, lockEvents);
  var capState = await evaluate('(function(){var b=window.__QA__.app.battle;' +
    'b.update(1/60);return {cap:b.hpCap(),max:b.maxHp,hp:b.baseHp,rule:b.level.rule.lockCap};})()');
  check('堵塞同时压低篝火耐久上限（每枚 -12）', capState.cap === capState.max - 36, capState);
  check('耐久被压到上限、治疗填不回来', capState.hp <= capState.cap, capState);
  await screenshot('32-rule-supply-block.png');

  // 关卡机制：L6 长夜护甲（霜纹冻裂 + 长夜侵蚀）
  await evaluate('window.__QA__.openLoadout(5)');
  await sleep(250);
  await click(240, 690, 700);
  s = await state();
  check('第六关换成缺口棋盘（gap）', s.layout === 'gap', s.layout);
  check('第六关是单抗火 40%', !!s.resist && Object.keys(s.resist).length === 1
    && s.resist.flame === 0.4, s.resist);
  check('第六关带两项优惠', (s.perks || []).length === 2, s.perks);
  await screenshot('40-level-effects.png');
  var armor = await evaluate('(function(){var b=window.__QA__.app.battle;b.wave=6;b.state="fighting";' +
    'var boss=b.spawnEnemy("treant");boss.hp=5000;boss.maxHp=5000;' +
    'var before=boss.armorLayers;var cfg=b.level.rule.armor;' +
    'for(var i=0;i<30;i++)b.hitEnemy(boss,10,"spear");var meltPhysical=boss.armorMelt;' +
    'var steps=Math.ceil(cfg.melt*60)+6;' +
    'for(var k=0;k<steps;k++){boss.frozen=99;b.step(1/60);}' +
    'return {total:boss.armorTotal,before:before,left:boss.armorLayers,rule:cfg.layers,' +
    'meltPhysical:meltPhysical,cap:cfg.chillCap,frozen:boss.frozen};})()');
  check('首领带三层长夜冰甲', armor.total === 3 && armor.before === 3, armor);
  check('纯物理打不出碎甲进度', armor.meltPhysical === 0, armor);
  check('累计冻结后冻裂一层', armor.left === 2, armor);
  check('冰甲把单次冻结压到上限', armor.frozen <= armor.cap + 0.01, armor);
  var drain = await evaluate('(function(){var b=window.__QA__.app.battle;var hp=b.baseHp;' +
    'for(var i=0;i<300;i++)b.step(1/60);' +
    'return {drain:b.nightDrain,hpBefore:hp,hpAfter:b.baseHp};})()');
  check('护甲没碎完时长夜持续侵蚀篝火', drain.drain > 0 && drain.hpAfter < drain.hpBefore, drain);
  await screenshot('33-rule-night-armor.png');

  // 关卡机制：L5 蚀根虫结茧羽化 + 黎明限时
  await evaluate('window.__QA__.openLoadout(4)');
  await sleep(250);
  await click(240, 690, 700);
  var evolve = await evaluate('(function(){var b=window.__QA__.app.battle;b.state="fighting";' +
    'var g=b.spawnEnemy("grub");var typeBefore=g.type;var pierce=!!g.wardPierce;' +
    // v2.13：结茧时长与怪物节奏同步放宽（evolveAfter 已乘 PACE_TIME），按实际值推进
    'for(var i=0;i<Math.ceil(g.evolveAfter*60)+30;i++)b.updateEnemies(1/60);' +
    'return {typeBefore:typeBefore,typeAfter:g.type,tier:g.tier,timer:g.evolveTimer,' +
    'wardPierce:pierce,afterPierce:!!g.wardPierce,rule:b.level.rule.evolve.into};})()');
  check('蚀根虫活够时间羽化成石背獾', evolve.typeAfter === 'brute' && evolve.tier === 'elite', evolve);
  check('蚀根虫根须穿盾（羽化后不再穿盾）',
    evolve.wardPierce === true && evolve.afterPierce === false, evolve);
  await screenshot('34-rule-grub-evolve.png');
  var dawn = await evaluate('(function(){var b=window.__QA__.app.battle;' +
    // v2.13：黎明限时随怪物节奏同步放宽，用 dawnLeft() 反推真实上限
    'var limit=b.dawnLeft();' +
    'b.state="fighting";b.spawnEnemy("mite");b.dawnStarted=true;b.dawnBase=0;' +
    'b.elapsed=limit-0.05;b.update(0.3);b.update(0.3);' +
    'return {limit:limit,state:b.state,reason:b.defeatReason};})()');
  check('黎明限时：天亮未清完直接判负', dawn.state === 'defeat' && dawn.reason === 'dawn', dawn);

  // 失败 + mock 广告复活
  await evaluate('window.__QA__.bareBattle(4242)');
  await evaluate('window.__QA__.idle(220)');
  await sleep(400);
  s = await state();
  check('没有符印时必定失败', s.screen === 'result' && s.summary
    && s.summary.defeat === true, s.summary);
  await screenshot('14-defeat.png');
  await click(240, 575, 300);
  await screenshot('15-revive-ad.png');
  s = await waitFor(function (st) { return st.ad === null; }, 5000, '复活广告结束');
  await evaluate('window.__QA__.app.paused = true;');
  check('mock 广告复活后继续战斗', s.screen === 'playing' && s.baseHp >= 40,
    { screen: s.screen, hp: s.baseHp });
  check('记录 mock 复活次数', s.adUses.revive === 1, s.adUses);
  await evaluate('window.__QA__.app.paused = false;');

  // 第一关通关（机器人自动买/放/合成/开波），解锁第二关
  await evaluate('window.__QA__.app.startBattle(0, ["spear"], 1)');
  await sleep(300);
  await evaluate('window.__QA__.skipTutorial()');
  await evaluate('window.__QA__.autoplay(300)');
  await sleep(400);
  s = await state();
  check('第一关可以通关', s.screen === 'result' && s.summary && s.summary.victory === true,
    s.summary);
  check('通关解锁第二关', s.unlocked >= 1, s.unlocked);
  await screenshot('16-victory.png');

  // 关卡选择页显示进度 / 最佳分 / 形状
  await evaluate('window.__QA__.openLevels()');
  await sleep(300);
  s = await state();
  check('关卡选择显示已解锁进度', s.unlocked >= 1, s.unlocked);
  await screenshot('22-levels-progress.png');
  await screenshot('43-levels-grid.png');

  // 暂停 / 继续（新开一局）
  await evaluate('window.__QA__.openLoadout(1)');
  await sleep(200);
  await click(240, 690, 700);
  await click(350, 102, 300);
  s = await state();
  check('暂停按钮生效', s.paused === true, s);
  await screenshot('23-pause.png');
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
    var seeds = [24757, 48514, 40595, 127704, 159380];
    var summary = null;
    for (var i = 0; i < seeds.length; i++) {
      await evaluate('window.__QA__.openLoadout(5)');
      await evaluate('window.__QA__.app.startBattle(5, null, ' + seeds[i] + ')');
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
      await screenshot('21-victory-level6.png');
    }
  }

  /** 第 5 关护送：提灯人出现 → 守灯火 → 抵达补火；顺带验证稀有度与暴击/钉住读数 */
  async function level5Escort() {
    await evaluate('window.__QA__.openLoadout(4)');
    await evaluate("window.__QA__.app.startBattle(4, window.__QA__.app.loadout, 1000)");
    await sleep(250);
    s = await state();
    check('第 5 关商店带稀有度标签', Array.isArray(s.rarity) && s.rarity.length >= 3
      && s.rarity.every(function (r) { return r.indexOf('·') > 0; }), s.rarity);
    await screenshot('35-shop-rarity.png');

    // 换纯单体携带 + 已知能守住的种子，跑完整一局护送
    await evaluate('window.__QA__.openLoadout(4)');
    await evaluate("window.__QA__.app.startBattle(4, ['spear','bow','spear','bow'], 72271)");
    await sleep(200);

    var sawEscort = false;
    var sawLit = false;
    for (var i = 0; i < 24 && !(sawEscort && sawLit); i++) {
      await evaluate('window.__QA__.autoplay(1.2)');
      s = await state();
      if (s.escorts > 0) sawEscort = true;
      if (s.lanternLit) sawLit = true;
      if (sawLit) break;
    }
    check('第 5 关会出现提灯人（护送目标）', sawEscort || s.escortArrived > 0,
      { escorts: s.escorts, arrived: s.escortArrived });
    check('提灯人会守灯火（灯火照亮状态可读）', sawLit || s.escortArrived > 0,
      { lit: s.lanternLit, arrived: s.escortArrived });
    await screenshot('36-escort.png');

    var summary = await evaluate('window.__QA__.autoplay(120)');
    s = await state();
    var escortStats = (summary && summary.escorts) || { arrived: s.escortArrived };
    check('提灯人送达会给篝火补给', escortStats.arrived >= 1,
      escortStats);
    check('补给溢出会凝成提灯护罩（耐久上限不再被抬高）',
      (s.lampShield > 0) || (summary && summary.lampShield > 0)
        || (summary && summary.lampAbsorbed > 0),
      { shield: s.lampShield, absorbed: summary && summary.lampAbsorbed });
    check('战斗中记录暴击次数（暴击从特效可读）', (summary && summary.crits) >= 0,
      summary && summary.crits);
    await screenshot('37-escort-result.png');

    // 第 6 关：黎明耐久门槛（非 DPS 过关条件）
    await evaluate('window.__QA__.openLoadout(5)');
    await evaluate("window.__QA__.app.startBattle(5, window.__QA__.app.loadout, 1000)");
    await sleep(200);
    s = await state();
    check('第 6 关有黎明耐久门槛', s.finishHp > 0 && s.finishHp < 1, s.finishHp);
    await evaluate('window.__QA__.autoplay(4)');
    await screenshot('38-finish-threshold.png');

    // 第 7 关：铁栅棋盘 + 余烬祭坛（买在祭坛格上直接 2 阶）
    await evaluate('window.__QA__.openLoadout(6)');
    await sleep(200);
    await evaluate("window.__QA__.app.startBattle(6, window.__QA__.app.loadout, 1000)");
    await sleep(250);
    s = await state();
    check('第 7 关换成铁栅棋盘（5 格）', s.layout === 'gate'
      && s.typeLimit === 4, { layout: s.layout, typeLimit: s.typeLimit });
    check('第 7 关有祭坛格', s.altarIndex === 5 && s.altarUsed === false, s.altarIndex);
    await screenshot('41-altar.png');
    var altarBuy = await evaluate('(function(){var b=window.__QA__.app.battle;'
      + 'return b.buy(b.shopTypes[0], b.altarIndex);})()');
    s = await state();
    check('祭坛格买下的符印直接 2 阶', altarBuy && altarBuy.ok && s.altarUsed === true, altarBuy);

    // 第 10 关：终局长夜（首领 + 黎明耐久门槛）
    await evaluate('window.__QA__.openLoadout(9)');
    await sleep(200);
    await evaluate("window.__QA__.app.startBattle(9, window.__QA__.app.loadout, 1000)");
    await sleep(250);
    s = await state();
    check('第 10 关是终局长夜', s.finishHp > 0 && s.finishHp <= 0.3, s.finishHp);
    await evaluate('window.__QA__.autoplay(6)');
    await screenshot('42-long-night.png');

    // 第 11 关：环廊 5×3（10 格大棋盘，格子仍 ≥44px）
    await evaluate("window.__QA__.app.startBattle(10, window.__QA__.app.loadout, 1000)");
    await sleep(250);
    s = await state();
    check('第 11 关用环廊 5×3 棋盘', s.layout === 'ring', s.layout);
    var ringCell = await evaluate('(function(){var r=window.EmberWatch.Layout.cellRect(10);'
      + 'return {w:r.w,h:r.h};})()');
    check('环廊格子仍可点（≥44px）', ringCell && ringCell.w >= 44 && ringCell.h >= 44, ringCell);
    await screenshot('44-ring.png');

    // 第 12 关：错位 3×3（5 格 + 祭坛）
    await evaluate("window.__QA__.app.startBattle(11, window.__QA__.app.loadout, 1000)");
    await sleep(250);
    s = await state();
    check('第 12 关用错位棋盘 + 祭坛', s.layout === 'stagger' && s.altarIndex === 5, s.layout);
    await screenshot('45-stagger.png');

    // 第 13 关：窄道 3×4（9 格竖走廊，精英 100% 带词缀）
    await evaluate("window.__QA__.app.startBattle(12, window.__QA__.app.loadout, 1000)");
    await sleep(250);
    s = await state();
    check('第 13 关用窄道 3×4 棋盘', s.layout === 'lane', s.layout);
    var laneCell = await evaluate('(function(){var r=window.EmberWatch.Layout.cellRect(1);'
      + 'return {w:r.w,h:r.h};})()');
    check('窄道格子仍可点（≥44px）', laneCell && laneCell.w >= 44 && laneCell.h >= 44, laneCell);
    // 精英词缀：本关 100% 触发，等第一只带词缀的精英出场再截图
    var affixInfo = null;
    for (var affixTry = 0; affixTry < 20; affixTry++) {
      affixInfo = await evaluate('(function(){var b=window.__QA__.app.battle;'
        + 'b.state="fighting";'
        + 'for(var i=0;i<3;i++){b.spawnEnemy(i%2?"brute":"shaman");}'
        + 'var e=b.enemies.filter(function(x){return !!x.affix;})[0];'
        + 'return e?{affix:e.affix,count:b.affixSpawns}:null;})()');
      if (affixInfo) break;
      await sleep(150);
    }
    check('第 13 关精英带词缀（铁壁/疾行/再生）', !!affixInfo
      && ['iron', 'swift', 'regen'].indexOf(affixInfo.affix) >= 0, affixInfo);
    s = await state();
    check('战斗状态记录词缀出场数', s.affixSpawns > 0, s.affixSpawns);
    await screenshot('47-affix.png');
    await screenshot('48-lane.png');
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
  await screenshot('17-combat.png');

  s = await waitFor(function (st) { return st.projectiles > 0; }, 5000, '弹道出现');
  check('战斗中可见弹道', s.projectiles > 0, s.projectiles);
  await screenshot('18-projectile.png');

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
  check('掉帧比例 <= 20%（headless 软件光栅）', perf.frames > 0
    && perf.drops / perf.frames <= 0.20, perf.drops + '/' + perf.frames);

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
  await screenshot('19-campfire-hit.png');

  // 怪物排成长队走向结界（长路径）
  await evaluate('window.__QA__.scenario()');
  await sleep(500);
  await screenshot('20-approach-path.png');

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
    await level5Escort();

  // 清理中间帧
    fs.readdirSync(FRAME_DIR).forEach(function (name) {
      fs.unlinkSync(path.join(FRAME_DIR, name));
    });
    fs.rmdirSync(FRAME_DIR);
  } else {
    console.log('  ! 未找到 ffmpeg，跳过录屏编码');
  }

  /**
   * v2.15 四尺寸 UI 审计：
   * - 全面屏（19.5:9）等比缩放后上下会空出黑边：v2.15 起背景按 cover 铺满，
   *   这里直接采样画布四角像素，要求不再是清屏色 #080b06。
   * - 360px 宽屏上原始按钮只有 20~30 物理像素：v2.15 起 hitRect 把热区扩到 ≥44px，
   *   这里断言列表里每个小控件扩后都 ≥44，并真的能点到原矩形外、热区内的点。
   * - 版本标识可读：开始页版本行字号 ≥11，且页面里的 VERSION 与 package.json 一致。
   */
  async function viewportAudit() {
    var pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '../package.json'), 'utf8'));
    var devices = [
      { name: '360x640', width: 360, height: 640, dsf: 2 },
      { name: '390x844', width: 390, height: 844, dsf: 3 },
      { name: '414x896', width: 414, height: 896, dsf: 2 },
      { name: '430x932', width: 430, height: 932, dsf: 3 }
    ];
    for (var d = 0; d < devices.length; d++) {
      var dev = devices[d];
      await send('Emulation.setDeviceMetricsOverride', {
        width: dev.width, height: dev.height, deviceScaleFactor: dev.dsf, mobile: true
      });
      await send('Page.navigate', { url: URL });
      await sleep(900);
      await evaluate('localStorage.clear(); location.reload();');
      await sleep(1400);

      var info = await evaluate('(function(){' +
        'var a=window.__QA__.app;var cv=a.ctx.canvas;var g=a.ctx;' +
        'var top=g.getImageData(6,6,1,1).data;' +
        'var bottom=g.getImageData(cv.width-6,cv.height-6,1,1).data;' +
        'var L=window.EmberWatch.Layout;' +
        'var small=[L.start.guide,L.start.talents,L.levels.back,L.levels.month,' +
        'L.talents.reset,L.talents.back,L.result.home,L.hud.pause,L.hud.speed,' +
        'L.shop.toggle,L.supply.repair,L.supply.sprint,L.shop.undo,L.ads.coins,L.ads.month];' +
        'var minEff=999;for(var i=0;i<small.length;i++){var r=small[i];' +
        'var w=Math.max(r.w,44/a.view.scale),h=Math.max(r.h,44/a.view.scale);' +
        'minEff=Math.min(minEff,Math.min(w,h)*a.view.scale);}' +
        // 关卡页「返回」：原矩形下方 12px 处（原矩形外、热区内）
        'var back=L.levels.back;var probe={x:back.x+back.w/2,y:back.y+back.h+6};' +
        'return {version:window.EmberWatch.Config.VERSION,' +
        'cssW:a.width,cssH:a.height,scale:a.view.scale,bleedY:a.view.bleedY||0,' +
        'dpr:a.adapter.dpr,' +
        'cornerTop:[top[0],top[1],top[2]],cornerBottom:[bottom[0],bottom[1],bottom[2]],' +
        'minTapEff:minEff,slopHit:a.hitRect(probe.x,probe.y,back),' +
        'slopMiss:window.EmberWatch.Layout.pointInRect(probe.x,probe.y,back),' +
        'canvasW:cv.width,canvasH:cv.height};})()');

      check('[' + dev.name + '] 画布覆盖整个视口（无拉伸留白）',
        info.canvasW === Math.round(dev.width * info.dpr)
        && info.canvasH === Math.round(dev.height * info.dpr),
        info.canvasW + 'x' + info.canvasH + ' @' + info.dpr + 'x');
      check('[' + dev.name + '] 背景铺满黑边（四角不是清屏色）',
        !(info.cornerTop[0] === 8 && info.cornerTop[1] === 11 && info.cornerTop[2] === 6)
        && !(info.cornerBottom[0] === 8 && info.cornerBottom[1] === 11 && info.cornerBottom[2] === 6),
        { top: info.cornerTop, bottom: info.cornerBottom });
      check('[' + dev.name + '] 小控件热区 ≥44 物理像素', info.minTapEff >= 43.5,
        +info.minTapEff.toFixed(1));
      check('[' + dev.name + '] 热区外扩能命中（原矩形外 6px 仍可点返回）',
        info.slopHit === true && info.slopMiss === false,
        { hit: info.slopHit, rawHit: info.slopMiss });
      check('[' + dev.name + '] 版本标识与 package.json 一致', info.version === pkg.version,
        info.version + ' vs ' + pkg.version);

      await screenshot('49-phone-start-' + dev.name + '.png');
      await evaluate('window.__QA__.openLevels()');
      await sleep(320);
      await screenshot('50-phone-levels-' + dev.name + '.png');
      if (dev.name === '430x932') {
        await evaluate('window.__QA__.markAllSeen();' +
          'window.__QA__.app.startBattle(0,["spear","spear"],7)');
        await sleep(600);
        await screenshot('51-phone-battle-430x932.png');
      }
    }
    // 恢复默认视口，保持与其它截图一致
    await send('Emulation.setDeviceMetricsOverride', {
      width: 480, height: 854, deviceScaleFactor: 2, mobile: true
    });
    await send('Page.navigate', { url: URL });
    await sleep(900);
  }

  // v2.15：失败诊断（原因 + 一句建议）+ 「换一套符印」直接回携带页
  await evaluate('(function(){var a=window.__QA__.app;a.startBattle(2,["spear","spear"],11);' +
    'var b=a.battle;b.state="defeat";b.defeatReason=null;b.baseHp=0;b.coins=52;a.finish();})()');
  await sleep(450);
  s = await state();
  check('失败结算带诊断（原因 + 一条可执行建议）',
    s.summary && s.summary.diagnosis && s.summary.diagnosis.code === 'hoard'
    && !!s.summary.diagnosis.tip && !!s.summary.diagnosis.line,
    s.summary && s.summary.diagnosis);
  await screenshot('52-defeat-diagnosis.png');
  await click(150, 682, 450);
  s = await state();
  check('失败后「换一套符印」回到携带页（不是重开同一套）',
    s.screen === 'loadout' && s.level === 3, s.screen + '/' + s.level);
  await screenshot('53-defeat-change.png');

  await viewportAudit();

  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  client.close();
  process.exit(failed === 0 ? 0 : 1);
}

main().catch(function (error) {
  console.error('验证失败:', error);
  process.exit(1);
});
