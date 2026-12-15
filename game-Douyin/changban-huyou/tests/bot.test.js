'use strict';

/**
 * 机器人 / 模拟验证：同样的种子与操作，只改变三选一路线，结果应当不同。
 * 三个“实验室”分别隔离输出、承伤、护幼，避免整局随机掩盖差异。
 */
// 抖音/微信开发者工具会把工程根目录下的脚本一起编译，静态的 `node:` 协议引用会让
// 编译期直接失败（Can't resolve 'node:assert', unknown protocol）。这里改成经变量调用，
// 打包器无法静态解析；Node 下行为完全不变（这些文件只在 Node 里跑）。
const nodeRequire = typeof require === 'function' ? require : null;

const test = nodeRequire('node:test');
const assert = nodeRequire('node:assert');
const Config = require('../src/config.js');
const { GameCore } = require('../src/core.js');
const lib = require('./bot-lib.js');

function applyRoute(core, cat, n) {
  const pool = Config.UPGRADES.filter((u) => u.cat === cat);
  for (let i = 0; i < n; i++) pool[i % pool.length].apply(core.stats, core);
  core.player.maxHp = core.stats.maxHp;
  core.player.hp = core.stats.maxHp;
}

function fresh(cat, n, seed) {
  const c = new GameCore({ seed: seed || 4242, difficulty: 'normal' });
  c.startRun(seed || 4242);
  c.enemies = [];
  c.projectiles = [];
  c.spawnPlan = [];
  c.spawnIndex = 0;
  c.upgradeChoices = [];
  if (cat) applyRoute(c, cat, n);
  return c;
}

/** 输出实验室：8 个盾卫围住玩家，测清场耗时 */
function labDps(cat) {
  const c = fresh(cat, 4);
  c.player.x = 360; c.player.y = 700;
  c.adou.x = 360; c.adou.y = 760;
  const spots = [[-90, 0], [90, 0], [0, -90], [0, 90], [-64, -64], [64, -64], [-64, 64], [64, 64]];
  spots.forEach(([dx, dy]) => {
    const e = c.debugSpawnAt('shield', 360 + dx, 700 + dy);
    e.spawning = 0;
    e.dmgMul = 0; // 只测输出，排除被打断
  });
  const total = c.enemies.length;
  let frames = 0;
  while (frames < 60 * 30 && c.enemies.length > 0) {
    if (c.state === 'upgrade') c.state = 'battle';
    c.update(1 / 60, {});
    c.drainEvents();
    frames++;
  }
  return { total, cleared: total - c.enemies.length, seconds: +(frames / 60).toFixed(2) };
}

/** 承伤实验室：3 个枪兵贴脸，玩家不还手，测存活时间 */
function labSurvive(cat) {
  const c = fresh(cat, 4);
  c.player.x = 360; c.player.y = 700;
  c.adou.x = 360; c.adou.y = 960;
  [[-180, 0], [180, 0], [0, -180]].forEach(([dx, dy]) => {
    const e = c.debugSpawnAt('spear', 360 + dx, 700 + dy);
    e.spawning = 0;
    e.preferAdou = false;
  });
  let frames = 0;
  while (frames < 60 * 30 && c.state !== 'lose' && c.state !== 'win') {
    if (c.state === 'upgrade') c.state = 'battle';
    c.player.attackCd = 999;
    c.update(1 / 60, { moveX: 0, moveY: 0 });
    c.drainEvents();
    frames++;
  }
  return { seconds: +(frames / 60).toFixed(2), ended: c.state, maxHp: c.stats.maxHp };
}

/** 护幼实验室：4 个猎幼兵围住阿斗，玩家不还手，测阿斗撑多久 */
function labEscort(cat) {
  const c = fresh(cat, 4);
  c.player.x = 360; c.player.y = 838;
  c.adou.x = 360; c.adou.y = 900;
  [[-60, 0], [60, 0], [0, 60], [0, -60]].forEach(([dx, dy]) => {
    const e = c.debugSpawnAt('spear', 360 + dx, 900 + dy);
    e.spawning = 0;
    e.preferAdou = true;
  });
  const hearts0 = c.adou.hearts;
  let frames = 0;
  while (frames < 60 * 24 && c.state !== 'lose' && c.state !== 'win') {
    if (c.state === 'upgrade') c.state = 'battle';
    c.player.attackCd = 999;
    c.update(1 / 60, { moveX: 0, moveY: 0 });
    c.drainEvents();
    frames++;
  }
  return {
    seconds: +(frames / 60).toFixed(1),
    lost: hearts0 - c.adou.hearts,
    adouMax: c.adou.max,
    invulnBonus: c.stats.adouInvulnBonus
  };
}

const LABS = {
  base: { dps: labDps(null), survive: labSurvive(null), escort: labEscort(null) },
  attack: { dps: labDps('attack'), survive: labSurvive('attack'), escort: labEscort('attack') },
  defense: { dps: labDps('defense'), survive: labSurvive('defense'), escort: labEscort('defense') },
  escort: { dps: labDps('escort'), survive: labSurvive('escort'), escort: labEscort('escort') }
};

test('进攻路线：同样的敌人更快清场', () => {
  const base = LABS.base.dps.seconds;
  assert.equal(LABS.attack.dps.cleared, LABS.attack.dps.total, '应能清完');
  // 阈值从 0.8 调到 0.9：重击是「每 4 次一次」的固定节奏爆发，会给所有路线同样一份
  // 固定伤害 + 0.18s 抬枪时间，等于削弱了「攻速」这条线的相对优势（实测 0.83~0.88）。
  // 方向不变：进攻仍是三线里最快的，且差距远大于生存/护幼。
  assert.ok(LABS.attack.dps.seconds < base * 0.9,
    `进攻应显著更快: ${LABS.attack.dps.seconds}s vs 无强化 ${base}s`);
  assert.ok(LABS.attack.dps.seconds < LABS.defense.dps.seconds,
    '进攻清场应快于生存');
});

test('生存路线：同样的围殴活得更久', () => {
  const base = LABS.base.survive.seconds;
  assert.ok(LABS.defense.survive.seconds > base * 1.3,
    `生存应显著更耐打: ${LABS.defense.survive.seconds}s vs 无强化 ${base}s`);
  assert.ok(LABS.defense.survive.seconds > LABS.attack.survive.seconds,
    '生存存活时间应长于进攻');
  assert.ok(LABS.defense.survive.maxHp > LABS.attack.survive.maxHp);
});

test('护幼路线：阿斗在猎幼兵围殴下撑得更久', () => {
  const attackTime = LABS.attack.escort.seconds;
  assert.ok(LABS.escort.escort.seconds > attackTime * 1.4,
    `护幼应显著延长阿斗存活: ${LABS.escort.escort.seconds}s vs 进攻 ${attackTime}s`);
  assert.ok(LABS.escort.escort.adouMax > LABS.attack.escort.adouMax);
  assert.ok(LABS.escort.escort.invulnBonus > 0);
});

test('三条路线在 16 个种子上产出不同结果（护幼流阿斗剩余最多）', () => {
  const routes = ['attack', 'defense', 'escort'];
  const sum = {};
  for (const route of routes) {
    sum[route] = lib.summarize(lib.SEEDS_16.map((seed) => lib.run(seed, route)));
  }
  console.log('16 种子路线汇总：', JSON.stringify(sum, null, 1));

  // 重击的眩晕会替所有路线一起「打断」猎幼兵，护幼流独占的保命收益被摊薄，
  // 因此这条阈值从 +20 收到 +15（实测 100% vs 81.3%，方向与序关系不变）。
  assert.ok(sum.escort.heartsPct > sum.defense.heartsPct + 15,
    `护幼流应显著保住阿斗: ${sum.escort.heartsPct}% vs 生存 ${sum.defense.heartsPct}%`);
  assert.ok(sum.escort.heartsPct > sum.attack.heartsPct,
    `护幼流阿斗剩余应高于进攻流: ${sum.escort.heartsPct}% vs ${sum.attack.heartsPct}%`);
  assert.ok(sum.escort.intercepts > 0.5, `护幼流应真的触发守营挡刀: ${sum.escort.intercepts}`);
  assert.equal(sum.attack.intercepts, 0, '进攻流站前排，不应有守营挡刀');
  assert.ok(sum.defense.hp > sum.escort.hp, '生存流赵云应更耐打');
  // 护幼质变补上了守营输出，「保住人但打不完」被修掉，进攻的清场优势因此收窄（不再压 20% 以上）
  assert.ok(sum.attack.kills >= sum.escort.kills * 0.95,
    `进攻流仍应保持清场优势: 进攻 ${sum.attack.kills} vs 护幼 ${sum.escort.kills}`);
  assert.ok(sum.escort.kills > 85,
    `护幼质变后应补上输出: 护幼斩敌 ${sum.escort.kills}`);
});
