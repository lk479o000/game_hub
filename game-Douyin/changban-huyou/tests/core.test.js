'use strict';
// 抖音/微信开发者工具会把工程根目录下的脚本一起编译，静态的 `node:` 协议引用会让
// 编译期直接失败（Can't resolve 'node:assert', unknown protocol）。这里改成经变量调用，
// 打包器无法静态解析；Node 下行为完全不变（这些文件只在 Node 里跑）。
const nodeRequire = typeof require === 'function' ? require : null;

const test = nodeRequire('node:test');
const assert = nodeRequire('node:assert');
const Config = require('../src/config.js');
const AudioKit = require('../src/audio.js');
const Fx = require('../src/fx.js');
const { GameCore } = require('../src/core.js');

const IDS = Config.UPGRADES.map((u) => u.id);

function sim(core, seconds, input) {
  const step = 1 / 60;
  const frames = Math.round(seconds / step);
  for (let i = 0; i < frames; i++) core.update(step, input || {});
}

function findUpgrade(cat) {
  return Config.UPGRADES.find((u) => u.cat === cat);
}

test('程序化音效生成合法 WAV', () => {
  const bank = AudioKit.buildBank(22050);
  assert.ok(Object.keys(bank).length >= 8);
  const s = bank.slash;
  assert.ok(s.wav.length > 44);
  assert.equal(String.fromCharCode(s.wav[0], s.wav[1], s.wav[2], s.wav[3]), 'RIFF');
  assert.equal(String.fromCharCode(s.wav[8], s.wav[9], s.wav[10], s.wav[11]), 'WAVE');
  const view = new DataView(s.wav.buffer, s.wav.byteOffset, s.wav.byteLength);
  assert.equal(view.getUint16(22, true), 1, 'mono');
  assert.equal(view.getUint32(24, true), 22050, 'sample rate');
  assert.ok(s.base64.startsWith('UklGR'), 'base64 WAV header');
});

test('开局状态与第一波', () => {
  const c = new GameCore({ seed: 7 });
  c.startRun();
  const s = c.getSnapshot();
  assert.equal(s.state, 'battle');
  assert.equal(s.wave, 1);
  assert.equal(s.waveName, Config.WAVES[0].name);
  assert.equal(s.playerHp, Config.PLAYER.maxHp);
  assert.equal(s.adouHearts, Config.ADOU.maxHearts);
  assert.equal(s.adouMax, Config.ADOU.maxHearts);
  sim(c, 2, {});
  assert.ok(c.enemies.length > 0, '2 秒内应有敌人入场');
});

test('移动与战场边界', () => {
  const c = new GameCore({ seed: 9 });
  c.startRun();
  const x0 = c.player.x;
  sim(c, 0.5, { moveX: 1, moveY: 0 });
  assert.ok(c.player.x > x0);
  sim(c, 4, { moveX: 1, moveY: 0 });
  assert.ok(c.player.x <= Config.ARENA.right - c.player.radius + 0.001);
  const y0 = c.player.y;
  sim(c, 0.4, { moveX: 0, moveY: -1 });
  assert.ok(c.player.y < y0);
});

test('自动攻击会击杀近身敌人并得分', () => {
  const c = new GameCore({ seed: 11 });
  c.startRun();
  c.enemies = [];
  const e = c.debugSpawnAt('spear', c.player.x + 70, c.player.y);
  e.spawning = 0;
  const score0 = c.score;
  sim(c, 3, {});
  assert.equal(e.dead, true);
  assert.ok(c.killCount >= 1);
  assert.ok(c.score > score0);
});

test('暴击/伤害数字事件可被消费', () => {
  const c = new GameCore({ seed: 13 });
  c.startRun();
  c.enemies = [];
  c.debugSpawnAt('shield', c.player.x + 60, c.player.y);
  c.player.attackCd = 0;
  c.update(1 / 60, {});
  const events = c.drainEvents();
  assert.ok(events.some((ev) => ev.type === 'slash'));
  assert.ok(events.some((ev) => ev.type === 'damage'));
});

test('突刺：位移、冷却与无敌', () => {
  const c = new GameCore({ seed: 15 });
  c.startRun();
  c.enemies = [];
  const x0 = c.player.x;
  assert.equal(c.useSkill('dash'), true);
  assert.ok(c.player.dashCd > 0);
  assert.ok(c.player.invuln > 0.5);
  assert.equal(c.damagePlayer(50, null), false);
  assert.equal(c.player.hp, Config.PLAYER.maxHp);
  sim(c, 0.3, { moveX: 1 });
  assert.ok(c.player.x > x0, '突刺应产生位移');
  assert.equal(c.useSkill('dash'), false, '冷却中不可再次施放');
});

test('护心镜吸收伤害后破碎', () => {
  const c = new GameCore({ seed: 17 });
  c.startRun();
  c.enemies = [];
  assert.equal(c.useSkill('shield'), true);
  const shield = c.player.shieldHp;
  assert.ok(shield > 0);
  c.damagePlayer(20, null);
  assert.equal(c.player.hp, Config.PLAYER.maxHp);
  assert.ok(c.player.shieldHp < shield);
  c.damagePlayer(999, null);
  assert.equal(c.player.shieldHp, 0);
  assert.ok(c.player.hp < Config.PLAYER.maxHp);
});

test('阿斗受击、无敌帧与失败', () => {
  const c = new GameCore({ seed: 19 });
  c.startRun();
  c.enemies = [];
  c.adou.invuln = 0;
  const hearts = c.adou.hearts;
  assert.equal(c.damageAdou(1, 'test'), true);
  assert.equal(c.adou.hearts, hearts - 1);
  assert.equal(c.damageAdou(1, 'test'), false, '无敌帧内不重复扣命');
  c.adou.invuln = 0;
  c.damageAdou(99, 'test');
  assert.equal(c.state, 'lose');
  assert.equal(c.lastLoseReason, 'adou');
});

test('复活只允许一次并重置当前波', () => {
  const c = new GameCore({ seed: 21 });
  c.startRun();
  c.adou.invuln = 0;
  c.damageAdou(99, 'arrow');
  assert.equal(c.state, 'lose');
  assert.equal(c.revive(), true);
  assert.equal(c.state, 'battle');
  assert.equal(c.reviveUsed, true);
  assert.ok(c.adou.hearts >= 2);
  assert.equal(c.revive(), false);
});

test('暂停冻结模拟', () => {
  const c = new GameCore({ seed: 23 });
  c.startRun();
  const t0 = c.time;
  assert.equal(c.pause(), true);
  sim(c, 1, { moveX: 1 });
  assert.equal(c.time, t0);
  assert.equal(c.resume(), true);
  sim(c, 0.5, {});
  assert.ok(c.time > t0);
});

test('结算三选一：三条成长方向各一张', () => {
  const c = new GameCore({ seed: 25 });
  c.startRun();
  c.debugFinishWave();
  assert.equal(c.state, 'upgrade');
  assert.equal(c.upgradeChoices.length, 3);
  assert.equal(new Set(c.upgradeChoices).size, 3);
  const cats = c.upgradeChoices.map((id) => Config.UPGRADES.find((u) => u.id === id).cat);
  assert.deepEqual(new Set(cats), new Set(['attack', 'defense', 'escort']));
  assert.equal(c.chooseUpgrade('not-exist'), false);
  const id = c.upgradeChoices[0];
  assert.equal(c.chooseUpgrade(id), true);
  assert.equal(c.state, 'battle');
  assert.equal(c.wave, 2);
  assert.ok(c.upgradeChoices.length === 0);
});

test('三类强化实际生效', () => {
  const c = new GameCore({ seed: 27 });
  c.startRun();
  const atk = findUpgrade('attack');
  const def = findUpgrade('defense');
  const esc = findUpgrade('escort');

  const dmg0 = c.stats.damageMul;
  atk.apply(c.stats, c);
  assert.ok(c.stats.damageMul > dmg0);

  const hp0 = c.stats.maxHp;
  def.apply(c.stats, c);
  assert.ok(c.stats.maxHp >= hp0);

  const hearts0 = c.adou.max;
  esc.apply(c.stats, c);
  assert.ok(c.adou.max >= hearts0);
});

test('六波配置与难度起伏（非线性递增）', () => {
  assert.ok(Config.WAVES.length >= 5 && Config.WAVES.length <= 8);
  const p = Config.WAVES.map((w, i) => Config.wavePressure(i + 1));
  assert.ok(p[2] > p[1], '第 3 波应高于第 2 波');
  assert.ok(p[3] < p[2], '第 4 波应回落形成喘息');
  assert.ok(p[4] > p[3], '第 5 波重新增压');
  assert.ok(p[5] === Math.max.apply(null, p), '首领波压力最高');
  assert.ok(Config.WAVES[5].boss);
});

test('至少三种敌人与一个首领', () => {
  const types = Object.keys(Config.ENEMIES);
  assert.ok(types.length >= 4);
  assert.ok(Config.ENEMIES.spear && Config.ENEMIES.archer && Config.ENEMIES.shield);
  assert.ok(Config.ENEMIES.boss.hp > Config.ENEMIES.shield.hp * 3);
  const counts = {};
  Config.WAVES.forEach((w) => w.timeline.forEach((g) => { counts[g.type] = (counts[g.type] || 0) + g.count; }));
  assert.ok(counts.spear > 0 && counts.archer > 0 && counts.shield > 0 && counts.boss > 0);
});

test('箭矢可被赵云挡下，也可命中阿斗', () => {
  const c = new GameCore({ seed: 29 });
  c.startRun();
  c.enemies = [];
  c.projectiles = [{
    x: c.player.x, y: c.player.y, vx: 0, vy: 0, damage: 8, life: 1, angle: 0, kind: 'arrow'
  }];
  c.update(1 / 60, {});
  assert.equal(c.player.hp, Config.PLAYER.maxHp - 8);
  assert.equal(c.projectiles.length, 0);
  assert.equal(c.adou.hearts, Config.ADOU.maxHearts);

  c.adou.invuln = 0;
  c.projectiles = [{
    x: c.adou.x, y: c.adou.y, vx: 0, vy: 0, damage: 8, life: 1, angle: 0, kind: 'arrow'
  }];
  c.update(1 / 60, {});
  assert.equal(c.adou.hearts, Config.ADOU.maxHearts - 1);
});

test('首领阶段切换与击杀后胜利', () => {
  const c = new GameCore({ seed: 31 });
  c.startRun();
  c.debugSkipToWave(6);
  c.enemies = [];
  const boss = c.debugSpawnAt('boss', 360, 300);
  boss.spawning = 0;
  c.damageEnemy(boss, boss.maxHp * 0.45, {});
  c.update(1 / 60, {});
  assert.equal(boss.phase, 2);
  c.damageEnemy(boss, boss.hp - boss.maxHp * 0.2, {});
  c.update(1 / 60, {});
  assert.equal(boss.phase, 3);
  c.damageEnemy(boss, 999999, {});
  assert.equal(c.bossDown, true);
  sim(c, 2, {});
  assert.equal(c.state, 'win');
  assert.ok(c.score >= 150);
});

test('固定种子与相同输入下结果可复现', () => {
  function run() {
    const c = new GameCore({ seed: 12345 });
    c.startRun();
    for (let i = 0; i < 600; i++) {
      c.update(1 / 60, {
        moveX: Math.sin(i / 40),
        moveY: Math.cos(i / 55),
        dash: i === 120,
        shield: i === 300
      });
    }
    return c.getSnapshot();
  }
  const a = run();
  const b = run();
  assert.deepEqual(a, b);
});

test('升级池覆盖三条方向且不重复', () => {
  const c = new GameCore({ seed: 37 });
  for (let i = 0; i < 20; i++) {
    const choices = c.buildUpgradeChoices();
    assert.equal(new Set(choices).size, 3);
    assert.ok(choices.every((id) => IDS.indexOf(id) >= 0));
  }
});

/* ---------------- 第二轮：可玩性 / 交互审计相关 ---------------- */

test('每张强化都有收益与代价（不是纯数值叠加）', () => {
  // 每张牌都必须写明收益与代价
  Config.UPGRADES.forEach((u) => {
    assert.ok(u.up && u.up.length > 1, u.id + ' 缺少收益描述');
    assert.ok(u.down && u.down.length > 1, u.id + ' 缺少代价描述');
  });
  // 三条路线各至少 3 张
  ['attack', 'defense', 'escort'].forEach((cat) => {
    assert.ok(Config.UPGRADES.filter((u) => u.cat === cat).length >= 3, cat + ' 路线卡牌不足');
  });
  // 抽查：代价确实生效
  const c = new GameCore({ seed: 41 });
  c.startRun();
  const dragon = Config.UPGRADES.find((u) => u.id === 'dragon');
  const dmg0 = c.stats.damageMul;
  const spd0 = c.stats.attackSpeedMul;
  dragon.apply(c.stats, c);
  assert.ok(c.stats.damageMul > dmg0, '收益应生效');
  assert.ok(c.stats.attackSpeedMul < spd0, '代价应生效');

  const crit = Config.UPGRADES.find((u) => u.id === 'crit');
  const hp0 = c.stats.maxHp;
  crit.apply(c.stats, c);
  assert.ok(c.stats.maxHp < hp0, '破军应降低生命上限');

  const regen = Config.UPGRADES.find((u) => u.id === 'regen');
  const cd0 = c.stats.shieldCdMul;
  regen.apply(c.stats, c);
  assert.ok(c.stats.shieldCdMul > cd0, '回春应延长护盾冷却');
});

test('威喝：拉怪、阿斗短暂无敌、冷却', () => {
  const c = new GameCore({ seed: 43 });
  c.startRun();
  c.enemies = [];
  const a = c.debugSpawnAt('spear', c.adou.x + 40, c.adou.y);
  a.spawning = 0;
  a.preferAdou = true;
  assert.equal(c.targetIsAdou(a), true, '猎幼兵默认锁定阿斗');
  assert.equal(c.useSkill('taunt'), true);
  assert.ok(c.player.tauntCd > 0, '威喝进入冷却');
  assert.ok(c.adou.invuln >= Config.PLAYER.taunt.adouInvuln - 0.001, '阿斗获得短暂无敌');
  assert.equal(c.targetIsAdou(a), false, '威喝期间敌人转向赵云');
  assert.equal(c.useSkill('taunt'), false, '冷却中不可再次施放');
  const ev = c.drainEvents();
  assert.ok(ev.some((e) => e.type === 'taunt'), '应发出威喝事件');
});

test('轻骑：冲锋前有直线预警，冲锋造成位移与伤害', () => {
  const c = new GameCore({ seed: 47 });
  c.startRun();
  c.enemies = [];
  const e = c.debugSpawnAt('charge', c.player.x, c.player.y - 220);
  e.spawning = 0;
  e.chargeCd = 0;
  const x0 = e.x, y0 = e.y;
  let tel = null;
  for (let i = 0; i < 120 && !tel; i++) {
    c.update(1 / 60, {});
    c.drainEvents().forEach((ev) => {
      if (ev.type === 'telegraph' && ev.kind === 'charge') tel = ev;
    });
  }
  assert.ok(tel, '冲锋前应发出直线预警');
  assert.ok(tel.x2 != null && tel.y2 != null, '预警应包含终点，便于画冲锋道');
  assert.equal(e.chargeState, 'windup');
  let moved = 0;
  for (let i = 0; i < 90; i++) {
    c.update(1 / 60, {});
    c.drainEvents();
    moved = Math.max(moved, Math.hypot(e.x - x0, e.y - y0));
  }
  assert.ok(moved > 120, '冲锋应产生明显位移');
});

test('难度：敌军强度、阿斗命数与军功倍率不同', () => {
  const easy = new GameCore({ seed: 51, difficulty: 'easy' });
  const normal = new GameCore({ seed: 51, difficulty: 'normal' });
  const hard = new GameCore({ seed: 51, difficulty: 'hard' });
  easy.startRun();
  normal.startRun();
  hard.startRun();
  assert.ok(easy.adou.max > normal.adou.max && normal.adou.max > hard.adou.max, '阿斗命数随难度递减');
  easy.enemies = []; normal.enemies = []; hard.enemies = [];
  const e1 = easy.debugSpawnAt('spear', 300, 300);
  const e2 = normal.debugSpawnAt('spear', 300, 300);
  const e3 = hard.debugSpawnAt('spear', 300, 300);
  assert.ok(e1.maxHp < e2.maxHp && e2.maxHp < e3.maxHp, '敌军血量随难度递增');
  assert.ok(e1.dmgMul < e3.dmgMul, '敌军伤害随难度递增');
  assert.ok(hard.difficulty.scoreMul > easy.difficulty.scoreMul, '高难度军功倍率更高');
});

test('阿斗会躲开贴脸敌人，并进入危险状态', () => {
  const c = new GameCore({ seed: 53 });
  c.startRun();
  c.enemies = [];
  c.adou.x = 360; c.adou.y = 700;
  c.player.x = 360; c.player.y = 620;
  const e = c.debugSpawnAt('shield', 384, 700);
  e.spawning = 0;
  e.preferAdou = false;
  const d0 = Math.hypot(c.adou.x - e.x, c.adou.y - e.y);
  sim(c, 0.5, {});
  const d1 = Math.hypot(c.adou.x - e.x, c.adou.y - e.y);
  assert.ok(d1 > d0, '阿斗应主动拉开距离: ' + d0.toFixed(1) + ' -> ' + d1.toFixed(1));
  assert.equal(c.adouDanger, true, '被贴脸时应进入危险状态');
  assert.equal(e.dead, false);
});

test('结算评级：胜利看时间/命数，失败也有评级', () => {
  const win = new GameCore({ seed: 57 });
  win.startRun();
  win.time = 120;
  win.adou.hearts = win.adou.max;
  win.win();
  const r = win.ratingInfo();
  assert.equal(r.win, true);
  assert.ok(['S', 'A'].indexOf(r.letter) >= 0, '速通满命应拿到高评级: ' + r.letter);

  const slow = new GameCore({ seed: 59 });
  slow.startRun();
  slow.time = 400;
  slow.adou.hearts = 1;
  slow.win();
  assert.ok(['S', 'A'].indexOf(slow.ratingInfo().letter) === -1, '慢且残血不应拿 S/A');

  const lose = new GameCore({ seed: 61 });
  lose.startRun();
  lose.wave = 2;
  lose.adou.hearts = 0;
  lose.lose('adou');
  assert.ok(['S', 'A', 'B', 'C', 'D'].indexOf(lose.ratingInfo().letter) >= 0);

  // 同状态高难度评级更高
  const hard = new GameCore({ seed: 57, difficulty: 'hard' });
  hard.startRun();
  hard.time = 120;
  hard.adou.hearts = hard.adou.max;
  hard.win();
  assert.ok(hard.ratingInfo().points > r.points, '高难度应获得更高评级分');
});

test('波次预告包含敌人构成与数量', () => {
  const comp = Config.waveComposition(3);
  assert.ok(comp.length >= 3);
  const total = comp.reduce((s, x) => s + x.count, 0);
  const raw = Config.WAVES[2].timeline.reduce((s, g) => s + g.count, 0);
  assert.equal(total, raw, '预告数量应与波次配置一致');
  assert.ok(Config.waveComposition(6).some((x) => x.type === 'boss'));
  assert.ok(Config.waveComposition(5).some((x) => x.type === 'charge'), '第 5 波应预告轻骑');
});

test('伤害数字合并与上限、震屏开关生效', () => {
  const fx = new Fx.Fx();
  fx.addDamageFloater(100, 100, 10, false);
  fx.addDamageFloater(104, 102, 12, false);
  assert.equal(fx.floaters.length, 1, '相邻伤害数字应合并');
  assert.equal(fx.floaters[0].amount, 22);
  for (let i = 0; i < 20; i++) fx.addDamageFloater(100 + i * 80, 300 + i * 20, 5, false);
  assert.ok(fx.floaters.length <= 6, '同屏伤害数字应有上限，实际 ' + fx.floaters.length);

  fx.settings.damage = false;
  const before = fx.floaters.length;
  fx.addDamageFloater(600, 600, 5, false);
  assert.equal(fx.floaters.length, before, '关闭伤害数字后不再新增');

  fx.settings.shake = false;
  fx.handle([{ type: 'playerHurt', x: 100, y: 100, amount: 10 }]);
  assert.equal(fx.shake, 0, '关闭震屏后不应产生震屏');
  fx.settings.shake = true;
  fx.handle([{ type: 'playerHurt', x: 100, y: 100, amount: 10 }]);
  assert.ok(fx.shake > 0, '开启震屏后应产生震屏');
});

test('多点触控：摇杆只听第一根手指', () => {
  const Layout = require('../src/layout.js');
  const InputMod = require('../src/input.js');
  const app = {
    renderer: { screenToLogical: (x, y) => ({ x, y }) },
    platform: { isTT: false, onPointer: () => {} },
    core: { state: 'battle' },
    screen: 'battle',
    action: () => {},
    settingsOpen: false
  };
  const input = new InputMod.InputSystem(app);
  input.handleDown(1, 200, 700);
  assert.equal(input.joyId, 1);
  input.onPointer({ type: 'move', id: 1, x: 260, y: 700 });
  const mx = input.move.x;
  assert.ok(mx > 0.5);
  input.handleDown(2, 120, 520); // 第二根手指落在战场
  assert.equal(input.joyId, 1, '第二根手指不应抢走摇杆');
  assert.ok(Math.abs(input.move.x - mx) < 0.001, '摇杆方向不应被重置');
  assert.ok(Layout.L.joystickRadius > 60);
});


/* --------------------------- 棋盘 / 兵营 / 征兵 --------------------------- */

test('兵营：征兵消耗兵符钱，金币不足时失败', () => {
  const c = new GameCore({ seed: 11 });
  c.startRun();
  c.tray = [null, null, null, null];
  const before = c.coins;
  assert.ok(c.recruit(), '金币足够时应能征兵');
  assert.equal(c.coins, before - Config.MERGE.recruitCost);
  assert.ok(c.tray[0], '应补进一张兵符');
  c.coins = 0;
  c.tray = [null, null, null, null];
  assert.equal(c.recruit(), false, '金币不足时征兵失败');
});

test('兵营：同兵种同级才能合成，Lv3 封顶', () => {
  const c = new GameCore({ seed: 12 });
  c.startRun();
  c.tray = [{ kind: 'qiang', level: 1 }, { kind: 'qiang', level: 1 }, { kind: 'dao', level: 1 }, null];
  assert.equal(c.mergeTray(0, 2), false, '不同兵种不能合成');
  assert.ok(c.mergeTray(0, 1), '同兵种同级可以合成');
  assert.equal(c.tray[1].level, 2);
  assert.equal(c.tray[0], null);
  c.tray[0] = { kind: 'qiang', level: 3 };
  c.tray[2] = { kind: 'qiang', level: 3 };
  assert.equal(c.mergeTray(0, 2), false, 'Lv3 已封顶');
});

test('兵营：兵符出阵成为友军并能输出（Lv1 可上，Lv2 更强）', () => {
  const c = new GameCore({ seed: 13 });
  c.startRun();
  c.enemies = [];
  c.projectiles = [];
  c.tray = [{ kind: 'qiang', level: 1 }, { kind: 'qiang', level: 2 }, null, null];
  assert.ok(c.deployTray(0), 'Lv1 也能出阵（本轮把门槛从「等级」改成「强度」）');
  assert.equal(c.companions[0].maxHp, Config.COMPANION.hp, 'Lv1 友军是基础血量');
  assert.ok(c.deployTray(1), 'Lv2 可以出阵');
  assert.ok(c.companions[1].maxHp > c.companions[0].maxHp, 'Lv2 比 Lv1 更强');
  assert.equal(c.companions.length, 2, 'Lv1 + Lv2 各出一名');
  assert.equal(c.tray[1], null);
  const e = c.debugSpawnAt('spear', 360, 700);
  e.spawning = 0;
  const hp0 = e.hp;
  sim(c, 3, {});
  assert.ok(e.dead || e.hp < hp0, '友军应能对敌人造成伤害');
});

test('击杀与清波都会产出兵符钱', () => {
  const c = new GameCore({ seed: 14 });
  c.startRun();
  c.enemies = [];
  c.projectiles = [];
  const coins0 = c.coins;
  const e = c.debugSpawnAt('spear', 360, 600);
  e.spawning = 0;
  c.damageEnemy(e, 999, {});
  assert.ok(c.coins > coins0, '击杀应获得兵符钱');
  const coins1 = c.coins;
  c.debugFinishWave();
  assert.ok(c.coins >= coins1 + Config.MERGE.waveBonus, '清波应有额外兵符钱');
});

test('阿斗守在营地，不再跟着赵云跑', () => {
  const c = new GameCore({ seed: 15 });
  c.startRun();
  const camp = Config.ADOU.camp;
  sim(c, 3, { moveX: 1, moveY: 0 });
  assert.ok(c.player.x > camp.x + 120, '赵云应已走远');
  assert.ok(Math.abs(c.adou.x - camp.x) < 40, '阿斗应留在营地横向范围');
  assert.ok(Math.abs(c.adou.y - camp.y) < 70, '阿斗应留在营地行');
});

test('敌人从棋盘上方按列压下来', () => {
  const c = new GameCore({ seed: 16 });
  c.startRun();
  const e = c.spawnEnemy('spear');
  assert.ok(e.y < Config.ARENA.top + 40, '应从上方入场');
  assert.ok(e.x > Config.ARENA.left && e.x < Config.ARENA.right, '应落在棋盘列内');
});

test('神秘商人：金币购买扣费且每局一次，模拟广告免费', () => {
  const c = new GameCore({ seed: 17 });
  c.startRun();
  c.coins = 100;
  c.player.hp = 30;
  assert.ok(c.buyShop('shangyao', false), '金币足够应能购买');
  assert.equal(c.coins, 100 - Config.SHOP[1].price);
  assert.ok(c.player.hp > 30, '伤药应回血');
  assert.equal(c.buyShop('shangyao', false), false, '每局每件一次');
  const coins = c.coins;
  assert.ok(c.buyShop('jinang', true), '模拟广告免费领取');
  assert.equal(c.coins, coins, '模拟广告不扣兵符钱');
});

test('兵营托盘的点击区与征兵/商店不重叠', () => {
  const Layout = require('../src/layout.js');
  assert.equal(Layout.hitTray(93, 967), 0);
  assert.equal(Layout.hitTray(207, 967), 1);
  assert.equal(Layout.hitTray(590, 960), -1, '征兵按钮不应被当成兵符格');
  assert.ok(Layout.inRect(590, 960, Layout.L.recruit));
  assert.ok(Layout.inRect(560, 1082, Layout.L.shop));
});

/* --------------------------- 出阵放置 / 前后排 / 护幼联动 --------------------------- */

function idleCore(seed) {
  const c = new GameCore({ seed: seed });
  c.startRun();
  c.enemies = [];
  c.projectiles = [];
  c.spawnPlan = [{ t: 999, type: 'spear' }];
  c.spawnIndex = 0;
  return c;
}

test('出阵放在指定格：营地/占用/上限都有明确原因（Lv1 不再被拦）', () => {
  const c = idleCore(21);
  c.tray = [{ kind: 'qiang', level: 1 }, { kind: 'qiang', level: 2 }, { kind: 'dao', level: 2 }, null];
  assert.equal(c.placeCheck(0, 1, 2).reason, 'ok', 'Lv1 也能出阵（门槛改成强度而非等级）');
  assert.equal(c.placeCheck(3, 1, 2).reason, 'empty', '空槽不能出阵');
  const camp = c.campCell();
  assert.equal(c.placeCheck(1, camp.col, camp.row).reason, 'camp', '营地格不能放');
  const res = c.placeCompanion(1, 0, 4);
  assert.ok(res.ok);
  assert.equal(res.role, 'guard');
  assert.equal(c.companions[0].col, 0);
  assert.equal(c.companions[0].row, 4);
  assert.equal(c.tray[1], null);
  assert.equal(c.placeCheck(2, 0, 4).reason, 'occupied', '同格不能叠放');
  // 放满 4 名后应提示上限
  assert.ok(c.placeCompanion(2, 2, 2).ok);
  c.tray[1] = { kind: 'dao', level: 2 };
  assert.ok(c.placeCompanion(1, 4, 2).ok);
  c.tray[1] = { kind: 'dao', level: 2 };
  assert.ok(c.placeCompanion(1, 4, 0).ok);
  c.tray[1] = { kind: 'dao', level: 2 };
  assert.equal(c.placeCheck(1, 0, 0).reason, 'max', '超过 4 名应提示上限');
});

test('前后排差异：前排陷阵前压，后排守营贴营', () => {
  const c = idleCore(23);
  c.tray = [{ kind: 'dao', level: 2 }, { kind: 'dao', level: 2 }, null, null];
  assert.ok(c.placeCompanion(0, 2, 0).ok);
  assert.ok(c.placeCompanion(1, 1, 4).ok);
  const van = c.companions[0];
  const guard = c.companions[1];
  assert.equal(van.role, 'van');
  assert.equal(guard.role, 'guard');
  // 只测站位：不让友军射击（避免击退把目标推走），也不让赵云自动攻击
  van.cd = 999;
  guard.cd = 999;
  c.player.attackCd = 999;
  const far = c.debugSpawnAt('spear', 360, 430);
  far.spawning = 0;
  far.speedMul = 0.0001;   // 近似原地（0 会被当作默认值）
  far.dmgMul = 0;
  far.hp = 9999;
  far.maxHp = 9999;
  const near = c.debugSpawnAt('spear', 360, 690);
  near.spawning = 0;
  near.speedMul = 0.0001;
  near.dmgMul = 0;
  near.hp = 9999;
  near.maxHp = 9999;
  sim(c, 3, {});
  assert.ok(van.y > van.homeY + 60, `陷阵应前压到敌人方向: ${van.y.toFixed(0)} vs ${van.homeY.toFixed(0)}`);
  assert.ok(Math.abs(guard.y - guard.homeY) < 45, `守营应留在营前: ${guard.y.toFixed(0)} vs ${guard.homeY.toFixed(0)}`);
});

test('守营挡刀：需要护幼牌解锁，代受后进入硬直', () => {
  const c = idleCore(25);
  c.tray = [{ kind: 'dao', level: 2 }, null, null, null];
  assert.ok(c.placeCompanion(0, 1, 4).ok);
  const hearts0 = c.adou.hearts;
  c.adou.invuln = 0;
  // 没有护幼牌：只能挨打
  c.damageAdou(1, 'spear');
  assert.equal(c.adou.hearts, hearts0 - 1);
  assert.equal(c.interceptCount, 0);

  Config.UPGRADES.find((u) => u.id === 'ward').apply(c.stats, c);
  assert.equal(c.stats.guardEnabled, true);
  c.adou.invuln = 0;
  c.companions[0].interceptCd = 0;
  c.companions[0].stagger = 0;
  const guard = c.companions[0];
  const before = c.adou.hearts;
  const evs = [];
  c.damageAdou(1, 'spear');
  evs.push(...c.drainEvents());
  assert.equal(c.adou.hearts, before, '护幼牌在身，守营友军代受');
  assert.equal(c.interceptCount, 1);
  const ev = evs.find((e) => e.type === 'adouGuard');
  assert.ok(ev && ev.cid === guard.id, '应发出 adouGuard 事件');
  assert.ok(guard.stagger > 0, '代受后应进入踉跄');
  assert.ok(guard.interceptCd > 0, '代受进入冷却');

  // 硬直期间不能再挡
  c.adou.invuln = 0;
  c.damageAdou(1, 'spear');
  assert.equal(c.adou.hearts, before - 1);
});

test('威喝联动：营地守军齐射，守营友军立刻开火', () => {
  const c = idleCore(27);
  c.tray = [{ kind: 'dao', level: 2 }, null, null, null];
  assert.ok(c.placeCompanion(0, 1, 4).ok);
  c.stats.campVolley = 2;
  c.player.x = 360;
  c.player.y = 780;
  [[300, 760], [420, 760], [360, 700]].forEach(([x, y]) => {
    const e = c.debugSpawnAt('spear', x, y);
    e.spawning = 0;
    e.speedMul = 0;
  });
  c.player.tauntCd = 0;
  c.companions[0].cd = 5;
  assert.ok(c.useSkill('taunt'));
  const evs = c.drainEvents();
  const volley = evs.find((e) => e.type === 'campVolley');
  assert.ok(volley && volley.arrows === 2, `营地守军应按护幼牌齐射: ${JSON.stringify(volley)}`);
  const taunt = evs.find((e) => e.type === 'taunt');
  assert.ok(taunt.volley >= 1 && taunt.guards === 1, JSON.stringify(taunt));
  assert.equal(c.companions[0].cd, 0, '守营友军应被下令立刻开火');
});

test('威震：光环内的猎幼兵不再扑向阿斗', () => {
  const c = idleCore(29);
  const hunter = c.debugSpawnAt('spear', c.adou.x + 40, c.adou.y - 30);
  hunter.spawning = 0;
  hunter.preferAdou = true;
  assert.equal(c.targetIsAdou(hunter), true);
  Config.UPGRADES.find((u) => u.id === 'awe').apply(c.stats, c);
  assert.equal(c.stats.adouAuraBreak, true);
  assert.equal(c.targetIsAdou(hunter), false, '威震光环内应改追赵云');
});

test('出阵格命中：逻辑坐标与格子可互相换算', () => {
  const Layout = require('../src/layout.js');
  for (const col of [0, 2, 4]) {
    for (const row of [0, 2, 4]) {
      const center = Layout.boardCellCenter(col, row);
      const cell = Layout.cellAt(center.x, center.y);
      assert.deepEqual(cell, { col: col, row: row });
      const r = Layout.boardCellRect(col, row);
      assert.ok(Layout.inRect(center.x, center.y, r));
    }
  }
  assert.equal(Layout.cellAt(10, 10), null, '棋盘外应返回 null');
});

/* --------------------------- 换位 / 友军血量 --------------------------- */

test('换位：扣兵符钱、进入冷却，冷却中不能再换', () => {
  const c = idleCore(41);
  c.tray = [{ kind: 'dao', level: 2 }, null, null, null];
  assert.ok(c.placeCompanion(0, 1, 4).ok);
  const cid = c.companions[0].id;
  c.coins = 10;
  const res = c.moveCompanion(cid, 3, 2);
  assert.ok(res.ok);
  assert.equal(c.coins, 10 - Config.COMPANION.move.cost);
  assert.equal(c.companions[0].col, 3);
  assert.equal(c.companions[0].row, 2);
  assert.equal(c.companions[0].role, 'mid', '换到中军行应变成游骑');
  assert.ok(c.companionMoveCd > 0, '换位后进入冷却');
  assert.equal(c.moveCheck(cid, 0, 2).reason, 'cooldown');

  c.companionMoveCd = 0;
  const camp = c.campCell();
  assert.equal(c.moveCheck(cid, camp.col, camp.row).reason, 'camp');
  assert.equal(c.moveCheck(cid, 3, 2).reason, 'same');
  c.coins = 1;
  assert.equal(c.moveCheck(cid, 0, 2).reason, 'coins');
  // 钱不够时不会真的移动
  assert.equal(c.moveCompanion(cid, 0, 2).ok, false);
  assert.equal(c.companions[0].col, 3);
});

test('友军血量：受击掉血、0 血溃散并空出格子', () => {
  const c = idleCore(43);
  c.tray = [{ kind: 'dao', level: 2 }, null, null, null];
  assert.ok(c.placeCompanion(0, 1, 4).ok);
  const comp = c.companions[0];
  assert.equal(comp.maxHp, Config.COMPANION.hp + Config.COMPANION.hpPerLevel);
  assert.equal(comp.hp, comp.maxHp);

  const evs = [];
  c.damageCompanion(comp, 40, null);
  evs.push(...c.drainEvents());
  assert.equal(comp.hp, comp.maxHp - 40);
  assert.ok(evs.some((e) => e.type === 'companionHurt' && e.hp === comp.maxHp - 40));

  comp.hitFlash = 0;
  c.damageCompanion(comp, 999, null);
  evs.length = 0;
  evs.push(...c.drainEvents());
  assert.ok(comp.down > 0, '0 血进入溃散');
  assert.ok(evs.some((e) => e.type === 'companionDown'));
  assert.equal(c.companionDeaths, 1);
  // 溃散倒计时结束后离场，格子可以再用
  sim(c, 1, {});
  assert.equal(c.companions.length, 0);
  c.tray[1] = { kind: 'dao', level: 2 };
  assert.ok(c.placeCompanion(1, 1, 4).ok, '空出的格子可以再出阵');
});

test('近战敌人贴身会咬友军，血条不是摆设', () => {
  const c = idleCore(45);
  c.tray = [{ kind: 'dao', level: 2 }, null, null, null];
  assert.ok(c.placeCompanion(0, 2, 2).ok);
  const comp = c.companions[0];
  const e = c.debugSpawnAt('spear', comp.x + 8, comp.y);
  e.spawning = 0;
  e.contactCd = 0;
  const hp0 = comp.hp;
  c.update(1 / 60, {});
  assert.ok(comp.hp < hp0, `贴身应掉血: ${comp.hp} vs ${hp0}`);
  assert.ok(comp.hitFlash > 0, '受击应有短促闪烁');
});

test('normal 用出怪构成与节奏加压，而不是加敌人血量', () => {
  const easy = Config.getDifficulty('easy');
  const normal = Config.getDifficulty('normal');
  const hard = Config.getDifficulty('hard');
  assert.equal(normal.enemyHp, 1, '标准难度不加血量');
  // 中段（W3–W5）正常必须比简单更密，且三波都有追加
  for (const idx of [2, 3, 4]) {
    const n = Config.expandWave(Config.WAVES[idx], normal).length;
    const e = Config.expandWave(Config.WAVES[idx], easy).length;
    assert.ok(n > e, `标准第 ${idx + 1} 波应比简单更密: ${n} vs ${e}`);
  }
  // 困难在 W6 的追加量更高，保证「W6 仍是最终考验」
  const w6n = Config.expandWave(Config.WAVES[5], normal).length;
  const w6h = Config.expandWave(Config.WAVES[5], hard).length;
  assert.ok(w6h > w6n, `困难第 6 波应比标准更密: ${w6h} vs ${w6n}`);
  // 正常中段必须加入「必定猎幼」的组，逼玩家守营
  const midHunters = Config.expandWave(Config.WAVES[2], normal).filter((x) => x.hunter);
  assert.ok(midHunters.length >= 3, `第 3 波应有猎幼小队: ${midHunters.length}`);
  assert.ok(normal.hunterChance > easy.hunterChance, '标准猎幼兵比例更高');
  assert.ok(hard.hunterChance > normal.hunterChance);
  const compN = Config.waveComposition(5, normal);
  const compE = Config.waveComposition(5, easy);
  const npc = compN.reduce((s, x) => s + x.count, 0);
  const epc = compE.reduce((s, x) => s + x.count, 0);
  assert.ok(npc > epc, '预告面板应按难度显示追加构成');
  // 简单难度不应被误伤：没有追加组、节奏倍率仍是 1
  assert.equal(easy.gapMul, 1);
  assert.equal(Config.expandWave(Config.WAVES[2], easy).filter((x) => x.hunter).length, 0);
});

/* ------------------------- 路线质变（收尾质变） ------------------------- */

function forcePick(core, cat) {
  const up = findUpgrade(cat);
  core.state = 'upgrade';
  core.upgradeChoices = [up.id];
  return core.chooseUpgrade(up.id);
}

test('同一条线选满 3 张触发质变，且每局每条线只触发一次', () => {
  const c = new GameCore({ seed: 33 });
  c.startRun();
  forcePick(c, 'escort');
  forcePick(c, 'escort');
  assert.equal(c.evolutions.escort, false, '两张还不质变');
  assert.deepEqual(c.evolutionProgress('escort'), {
    need: 3, count: 2, done: false, name: '长坂令', title: '护幼 · 长坂令'
  });
  c.events.length = 0;
  forcePick(c, 'escort');
  assert.equal(c.evolutions.escort, true);
  const evo = c.events.filter((e) => e.type === 'evolution');
  assert.equal(evo.length, 1, '质变应广播一次');
  assert.equal(evo[0].title, '护幼 · 长坂令');
  // 护幼质变：营地双箭 + 更快开火
  assert.equal(c.stats.campArrows, 2);
  assert.ok(c.stats.campFireMul < 0.7, `营地射速倍率 ${c.stats.campFireMul}`);
  assert.ok(c.stats.companionFireMul < 0.7, `友军射速倍率 ${c.stats.companionFireMul}`);
  const arrowsBefore = c.stats.campArrows;
  forcePick(c, 'escort');
  assert.equal(c.stats.campArrows, arrowsBefore, '已质变后不再叠加');
});

test('破阵质变给横扫加溅射，铁壁质变给护盾加冲击波', () => {
  const c = new GameCore({ seed: 35 });
  c.startRun();
  forcePick(c, 'attack');
  forcePick(c, 'attack');
  forcePick(c, 'attack');
  assert.equal(c.evolutions.attack, true);
  assert.ok(c.stats.splashMul > 0 && c.stats.splashRadius > 0);
  // 溅射：中心敌人挨打，旁边 40px 的敌人也掉血，80px 外的没事
  c.enemies = [];
  const mid = c.debugSpawnAt('spear', 360, 600);
  const near = c.debugSpawnAt('spear', 396, 600);
  const far = c.debugSpawnAt('spear', 460, 600);
  const hpNear = near.hp;
  const hpFar = far.hp;
  c.splashDamage(mid, 20, c.stats.splashRadius);
  assert.ok(near.hp < hpNear, '溅射应打到旁边的人');
  assert.equal(far.hp, hpFar, '80px 外不该被溅射');

  const d = new GameCore({ seed: 36 });
  d.startRun();
  forcePick(d, 'defense');
  forcePick(d, 'defense');
  forcePick(d, 'defense');
  assert.equal(d.evolutions.defense, true);
  assert.ok(d.stats.shieldBurst && d.stats.shieldBurst.damage > 0);
  d.enemies = [];
  const foe = d.debugSpawnAt('spear', d.player.x + 40, d.player.y);
  const hpFoe = foe.hp;
  d.player.shieldHp = 8;
  d.player.invuln = 0;
  d.damagePlayer(30, null);
  assert.ok(foe.hp < hpFoe, '护盾碎裂的冲击波应伤到贴身敌人');
});

/* ------------------------- 首领阶段读招 ------------------------- */

test('首领阶段切换：亮相暂停 + 阶段出招表解锁 + 横幅播报', () => {
  const c = new GameCore({ seed: 41 });
  c.startRun();
  c.debugSkipToWave(6);
  const boss = c.spawnEnemy('boss');
  boss.spawning = 0;
  assert.equal(boss.phase, 1);
  const p1 = Config.ENEMIES.boss.phasePatterns[1];
  const p2 = Config.ENEMIES.boss.phasePatterns[2];
  const p3 = Config.ENEMIES.boss.phasePatterns[3];
  assert.deepEqual(p1, ['sweep', 'volley', 'charge'], '一阶段保留三招，不削弱开局首领');
  assert.ok(p2.filter((k) => k === 'charge').length >= 2, '二阶段更多冲锋');
  assert.ok(p3.indexOf('charge') === 0, '三阶段以冲锋起手');
  assert.ok(Config.ENEMIES.boss.phaseCdMul[3] < Config.ENEMIES.boss.phaseCdMul[1], '阶段越高出招越密');

  // 打到 55% → 进二阶段：横幅 + 暂停
  c.events.length = 0;
  boss.hp = boss.maxHp * 0.55;
  c.update(0.016, {});
  assert.equal(boss.phase, 2);
  assert.ok(boss.phaseStop > 0, '阶段切换应有亮相暂停');
  assert.ok(c.bossBanner > 0 && /第 2 阶段/.test(c.bossBannerText), c.bossBannerText);
  assert.equal(c.events.filter((e) => e.type === 'bossPhase').length, 1);
  // 暂停期间不移动、不出招
  const x0 = boss.x;
  const y0 = boss.y;
  for (let i = 0; i < 12; i++) c.update(0.016, {});
  assert.equal(boss.x, x0, '亮相期间首领不动');
  assert.equal(boss.y, y0, '亮相期间首领不动');
  // 暂停结束后继续追人
  for (let i = 0; i < 40; i++) c.update(0.016, {});
  assert.ok(Math.abs(boss.x - x0) + Math.abs(boss.y - y0) > 1, '亮相结束后恢复行动');
});

/* ---------------- 本轮：动作状态机 / 重击 / 眩晕 / 稀有度 ---------------- */

function battle(seed) {
  const c = new GameCore({ seed: seed || 909 });
  c.startRun(seed || 909);
  c.enemies = [];
  c.projectiles = [];
  c.spawnPlan = [{ t: 999, type: 'spear' }];
  c.spawnIndex = 0;
  c.player.x = 360; c.player.y = 700;
  return c;
}

test('移动状态机：走 / 跑 / 转身 / 攻击 / 重击 都是独立状态且能切回来', () => {
  const c = battle();
  const p = c.player;
  assert.equal(p.motion, 'idle');
  sim(c, 0.2, { moveX: 1, moveY: 0 });
  assert.equal(p.motion, 'walk', '默速移动 = 走');
  // 加速 → 跑
  c.stats.moveMul = 1.3;
  sim(c, 0.3, { moveX: 1, moveY: 0 });
  assert.equal(p.motion, 'run', '加速后 = 跑');
  // 反向 → 转身（姿势立刻切，不插值）
  sim(c, 1 / 60, { moveX: -1, moveY: 0 });
  assert.equal(p.motion, 'turn', '朝向差 > 109° 播转身');
  assert.ok(p.motionT < Config.MOTION.turnTime);
  // 转身两步走完自动回走
  sim(c, Config.MOTION.turnTime + 0.05, { moveX: -1, moveY: 0 });
  assert.notEqual(p.motion, 'turn', '转身不应卡住');
  // 停下 → 待机
  sim(c, 0.5, {});
  assert.equal(p.motion, 'idle');
});

test('重击：每 4 次抬枪一次，落点更大、带顿帧与眩晕', () => {
  const c = battle();
  const p = c.player;
  const e = c.debugSpawnAt('spear', 360, 620);
  e.spawning = 0;
  e.hp = e.maxHp = 9999;
  e.def = Object.assign({}, e.def, { speed: 0 });
  const heavyEvents = [];
  const slashEvents = [];
  const stunEvents = [];
  for (let i = 0; i < 60 * 8; i++) {
    c.update(1 / 60, {});
    c.drainEvents().forEach((ev) => {
      if (ev.type === 'heavyWindup') heavyEvents.push(ev);
      if (ev.type === 'heavySlash') slashEvents.push(ev);
      if (ev.type === 'stun') stunEvents.push(ev);
    });
  }
  assert.ok(slashEvents.length >= 1, `8 秒内至少一次重击，实际 ${slashEvents.length}`);
  const h = Config.PLAYER.attack.heavy;
  assert.equal(heavyEvents.length, slashEvents.length, '读招与落点一一对应');
  assert.ok(slashEvents[0].arc > Config.PLAYER.attack.arc, '重击扇面更宽');
  assert.ok(slashEvents[0].range > Config.PLAYER.attack.range, '重击射程更远');
  assert.ok(slashEvents[0].stunned >= 1, '重击应打出眩晕');
  assert.ok(stunEvents.length >= 1 && stunEvents[0].duration > 0, '眩晕有可读时长');
  // 眩晕期间敌人不动
  assert.ok(c.applyStun(e, h.stun));
  const x0 = e.x, y0 = e.y;
  for (let i = 0; i < 20; i++) c.update(1 / 60, {});
  assert.equal(e.x, x0, '眩晕期间不移动');
  assert.equal(e.y, y0, '眩晕期间不移动');
});

test('眩晕可打断盾卫盾击读招；首领只吃短硬直、不吃打断', () => {
  const c = battle(1234);
  const shield = c.debugSpawnAt('shield', 360, 640);
  shield.spawning = 0;
  shield.windup = shield.def.slam.windup;
  assert.ok(c.applyStun(shield, 1.2), '盾卫可被眩晕');
  assert.equal(shield.windup, 0, '读招被打断');
  assert.ok(shield.stun > 0 && shield.stun < 1.2, '重甲只吃部分眩晕');

  const boss = c.debugSpawnAt('boss', 360, 300);
  boss.spawning = 0;
  boss.phaseStop = 1;
  assert.equal(c.applyStun(boss, 2), false, '亮相期间免疫控制');
  boss.phaseStop = 0;
  assert.ok(c.applyStun(boss, 2));
  assert.ok(boss.stun <= Config.PLAYER.attack.heavy.bossStun, '首领取硬直而非完全眩晕');
});

test('稀有度：白绿蓝橙红彩 六档，出阵加军功、伤害更高、合成取较高档', () => {
  const tiers = Config.RARITY.tiers;
  assert.equal(tiers.length, 6);
  assert.deepEqual(tiers.map((t) => t.short), ['白', '绿', '蓝', '橙', '红', '彩']);
  for (let i = 1; i < tiers.length; i++) {
    assert.ok(tiers[i].stat > tiers[i - 1].stat, '品阶越高伤害越高');
    assert.ok(tiers[i].score > tiers[i - 1].score, '品阶越高军功越高');
  }
  // 掉落权重随波次上移：高阶概率递增
  const high = (w) => w[4] + w[5];
  assert.ok(high(Config.RARITY.weights[6]) > high(Config.RARITY.weights[1]), '后期更容易出高阶');

  const c = battle();
  c.coins = 999;
  c.tray = [null, null, null, null];
  c.addTile('dao');
  c.tray[0].level = 2;
  c.tray[0].rarity = 4;
  const score0 = c.score;
  const ok = c.placeCompanion(0, 2, 3);
  assert.ok(ok.ok);
  assert.equal(c.companions[0].rarity, 4);
  assert.equal(c.score, score0 + tiers[4].score, '出阵即加军功');
  assert.ok(c.companions[0].maxHp > Config.COMPANION.hp, '高阶血量略高');

  // 合成取较高稀有度，但不额外升阶
  c.tray = [{ kind: 'dao', level: 1, rarity: 1 }, { kind: 'dao', level: 1, rarity: 3 }, null, null];
  assert.ok(c.mergeTray(0, 1));
  assert.equal(c.tray[1].rarity, 3, '合成取较高档');
  assert.equal(c.tray[1].level, 2, '合成只升等级');
});

/* ---------------- 本轮：督战旗（中段→首领的可读压力） ---------------- */

test('督战旗：W4 起立旗、W6 两面，旗在时圈内敌军伤害更高', () => {
  const c = new GameCore({ seed: 5150 });
  c.startRun(5150);
  assert.equal(c.banners.length, 0, 'W1 不立旗');
  c.debugSkipToWave(3);
  assert.equal(c.banners.length, 0, 'W3 仍不立旗');
  c.debugSkipToWave(4);
  assert.equal(c.banners.length, 1, 'W4 立 1 面');
  c.debugSkipToWave(6);
  assert.equal(c.banners.length, 2, 'W6 立 2 面');
  assert.ok(c.bannerAlive());

  const B = Config.BANNER;
  const near = c.debugSpawnAt('spear', c.banners[0].x, c.banners[0].y + 40);
  near.spawning = 0;
  const far = c.debugSpawnAt('spear', c.banners[0].x, c.adou.y - 40);
  far.spawning = 0;
  c.update(1 / 60, {});
  assert.equal(near.dmgMul, B.dmgMul, '圈内伤害加成');
  assert.equal(far.dmgMul, 1, '圈外不加成');
});

test('督战旗：齐射会先亮读招再发箭，破旗后停火并加军功', () => {
  const c = new GameCore({ seed: 77 });
  c.startRun(77);
  c.debugSkipToWave(4);
  const b = c.banners[0];
  const p = c.player;
  p.x = b.x; p.y = b.y + 300;
  const events = { aim: 0, volley: 0, break: 0 };
  let arrows = 0;
  for (let i = 0; i < 60 * 8; i++) {
    c.update(1 / 60, {});
    c.drainEvents().forEach((ev) => {
      if (ev.type === 'bannerAim') events.aim++;
      if (ev.type === 'bannerVolley') events.volley++;
      if (ev.type === 'bannerBreak') events.break++;
    });
  }
  arrows = c.projectiles.filter((pr) => pr.kind === 'banner').length;
  assert.ok(events.aim >= 1, '至少一次读招');
  assert.equal(events.aim, events.volley, '每次读招对应一次齐射');
  assert.ok(arrows >= 1 || events.volley >= 1, '确实发出了旗箭');

  // 破旗：军功、停火
  const score0 = c.score;
  c.damageBanner(b, 99999, {});
  assert.ok(b.dead);
  assert.equal(c.score, score0 + Config.BANNER.score, '破旗加军功');
  assert.equal(c.bannerAlive(), false);
  const volleys0 = events.volley;
  for (let i = 0; i < 60 * 6; i++) {
    c.update(1 / 60, {});
    c.drainEvents().forEach((ev) => { if (ev.type === 'bannerVolley') events.volley++; });
  }
  assert.equal(events.volley, volleys0, '破旗后不再齐射');
});

test('战鼓调兵：旗在时首领换阶段追加猎幼兵，破旗后不再调兵', () => {
  const c = new GameCore({ seed: 4242 });
  c.startRun(4242);
  c.debugSkipToWave(6);
  const boss = c.enemies.find((e) => e.type === 'boss') || c.debugSpawnAt('boss', 360, 300);
  boss.spawning = 0;
  c.enemies = c.enemies.filter((e) => e.type === 'boss');
  const count0 = c.enemies.length;
  const drumEvents = [];
  boss.hp = boss.maxHp * 0.55; // 跨过 60% 进二阶段
  c.update(1 / 60, {});
  c.drainEvents().forEach((ev) => { if (ev.type === 'bossDrum') drumEvents.push(ev); });
  assert.equal(drumEvents.length, 1, '换阶段擂鼓一次');
  assert.ok(c.enemies.length >= count0 + Config.BANNER.drum.count, '追加一队兵');
  assert.ok(c.enemies.some((e) => e.preferAdou), '追加的是猎幼兵');

  // 破掉所有旗后再换阶段，不应再调兵
  for (const b of c.banners) c.damageBanner(b, 99999, {});
  c.enemies = c.enemies.filter((e) => e.type === 'boss');
  const count1 = c.enemies.length;
  boss.hp = boss.maxHp * 0.2;
  boss.phase = 2;
  c.update(1 / 60, {});
  assert.equal(c.enemies.filter((e) => e.type !== 'boss').length, 0, '破旗后不再调兵');
});

/* -------------------- 失败结算：归因 + 下次这么打 -------------------- */

test('失败建议：赵云死按「真正打穿他的来源」给建议，并写清差多少', () => {
  const c = idleCore(31);
  c.wave = 4;
  c.player.hp = 1;
  c.player.invuln = 0;
  // 箭（无 source）打穿赵云
  c.damagePlayer(50, null);
  assert.equal(c.state, 'lose');
  assert.equal(c.lastLoseReason, 'hp');
  const adv = c.loseAdvice();
  assert.equal(adv.reason, 'hp');
  assert.equal(adv.source, 'arrow');
  assert.equal(adv.title, Config.LOSE_TIPS['hp:arrow'].title);
  assert.ok(adv.tips.length >= 2, '至少两条可执行建议');
  assert.ok(adv.gap.indexOf('第 4 波') === 0, '差距行要写波次: ' + adv.gap);
  assert.ok(adv.gap.indexOf('阿斗还剩') > 0, '差距行要写阿斗还剩几命: ' + adv.gap);
});

test('失败建议：阿斗失守按受创来源给建议，且整局没出阵时优先提这件事', () => {
  const c = idleCore(32);
  c.wave = 6;
  c.adou.hearts = 1;
  c.adou.invuln = 0;
  c.damageAdou(1, 'charge');
  assert.equal(c.state, 'lose');
  assert.equal(c.lastLoseReason, 'adou');
  const adv = c.loseAdvice();
  assert.equal(adv.source, 'charge');
  assert.equal(adv.title, Config.LOSE_TIPS['adou:charge'].title);
  assert.ok(adv.tips[0].indexOf('没出阵') >= 0, '整局零友军应压在最前面: ' + adv.tips[0]);
  assert.ok(adv.tips.length <= 3, '最多三条，避免结算面板放不下');
  assert.ok(adv.gap.indexOf('赵云还剩') > 0, '差距行要写赵云剩多少血: ' + adv.gap);
  assert.ok(adv.gap.indexOf('只差都督一口气') > 0, '第 6 波要提示只差一口气: ' + adv.gap);
});

/* -------------------- 回防号令（掉命后的补救窗口） -------------------- */

test('回防号令：阿斗掉命后移速 +30%、威喝提前 1.5s 好，1.6s 后失效', () => {
  const c = idleCore(33);
  const rf = Config.ADOU.reinforce;
  c.adou.invuln = 0;
  c.player.tauntCd = 5;
  c.damageAdou(1, 'spear');
  assert.ok(c.reinforceT > 0, '应进入回防号令');
  assert.ok(Math.abs(c.player.tauntCd - 3.5) < 1e-6, '威喝冷却立减 1.5s: ' + c.player.tauntCd);

  // 只在「朝阿斗方向赶」时加速：往下走（阿斗在下方）比平时快
  const y0 = c.player.y;
  c.update(1 / 60, { moveX: 0, moveY: 1 });
  const boosted = Math.abs(c.player.y - y0);
  c.reinforceT = 0;
  const y1 = c.player.y;
  c.update(1 / 60, { moveX: 0, moveY: 1 });
  const normal = Math.abs(c.player.y - y1);
  assert.ok(boosted > normal * 1.15, `回防应更快: ${boosted.toFixed(2)} vs ${normal.toFixed(2)}`);

  // 围着营地绕（不朝阿斗）不加速，避免追怪时手感发飘
  c.player.x = c.adou.x - 200;
  c.player.y = c.adou.y;
  c.reinforceT = rf.time;
  const x0 = c.player.x;
  c.update(1 / 60, { moveX: 0, moveY: -1 });
  const sideways = Math.abs(c.player.x - x0);
  c.reinforceT = 0;
  const x1 = c.player.x;
  c.update(1 / 60, { moveX: 0, moveY: -1 });
  const plain = Math.abs(c.player.x - x1);
  assert.ok(Math.abs(sideways - plain) < 1e-6, '绕行不应吃到加速');

  // 1.6s 后自然结束
  sim(c, 2, {});
  assert.equal(c.reinforceT, 0);
});

/* -------------------- 首局新手护航 -------------------- */

function planCount(novice, waveIndex) {
  const c = new GameCore({ seed: 41, novice: novice });
  c.startRun(41);
  if (waveIndex > 1) c.startWave(waveIndex);
  return c.spawnPlan.length;
}

test('首局护航：前三波每 4 个兵少 1 个，第 4 波起与正式难度一致', () => {
  assert.ok(planCount(true, 1) < planCount(false, 1), '第 1 波应更少');
  assert.ok(planCount(true, 2) < planCount(false, 2), '第 2 波应更少');
  assert.ok(planCount(true, 3) < planCount(false, 3), '第 3 波应更少');
  assert.equal(planCount(true, 4), planCount(false, 4), '第 4 波不受影响');
});

test('首局护航：前三波不出猎幼行为，第 4 波恢复', () => {
  const c = new GameCore({ seed: 42, novice: true });
  c.startRun(42);
  for (let i = 0; i < 12; i++) c.spawnEnemy('spear');
  assert.equal(c.enemies.filter((e) => e.preferAdou).length, 0, '第 1 波不应有猎幼兵');
  c.startWave(3);
  for (let i = 0; i < 12; i++) c.spawnEnemy('spear');
  assert.equal(c.enemies.filter((e) => e.preferAdou).length, 0, '第 3 波仍不猎幼');
  c.startWave(4);
  for (let i = 0; i < 24; i++) c.spawnEnemy('spear');
  assert.ok(c.enemies.some((e) => e.preferAdou), '第 4 波恢复猎幼倾向');
});
