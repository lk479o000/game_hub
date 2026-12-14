'use strict';

/**
 * 机器人 / 模拟验证：同样的种子与操作，只改变三选一路线，结果应当不同。
 * 三个“实验室”分别隔离输出、承伤、护幼，避免整局随机掩盖差异。
 */

const test = require('node:test');
const assert = require('node:assert');
const Config = require('../src/config.js');
const { GameCore } = require('../src/core.js');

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
  assert.ok(LABS.attack.dps.seconds < base * 0.8,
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

test('三条路线在同一模拟里产生不同结果（整局机器人）', () => {
  function botInput(core) {
    const p = core.player;
    const a = core.adou;
    const enemies = core.enemies.filter((e) => !e.dead && e.spawning <= 0);
    let tx = a.x, ty = a.y + 8;
    let threat = null, td = Infinity;
    let arrow = null, ad = Infinity;
    for (const e of enemies) {
      const d = Math.hypot(e.x - p.x, e.y - p.y);
      if (d < td) { td = d; threat = e; }
    }
    for (const pr of core.projectiles) {
      const d = Math.hypot(a.x - pr.x, a.y - pr.y);
      if (d < 150 && d < ad) { ad = d; arrow = pr; }
    }
    if (arrow) {
      const l = Math.hypot(arrow.vx, arrow.vy) || 1;
      tx = a.x - arrow.vx / l * 34;
      ty = a.y - arrow.vy / l * 34;
    } else if (threat && td < 230) {
      tx = threat.x;
      ty = threat.y;
    }
    let mx = tx - p.x, my = ty - p.y;
    const ml = Math.hypot(mx, my);
    if (ml < 4) { mx = 0; my = 0; } else { mx /= ml; my /= ml; }
    const danger = enemies.filter((e) => Math.hypot(e.x - a.x, e.y - a.y) < 120).length;
    return {
      moveX: mx, moveY: my,
      dash: p.dashCd <= 0 && danger >= 3,
      shield: p.shieldCd <= 0 && (p.hp < 60 || danger >= 4),
      taunt: p.tauntCd <= 0 && (core.adouDanger || danger >= 2)
    };
  }

  function run(seed, cat) {
    const c = new GameCore({ seed, difficulty: 'normal' });
    c.startRun(seed);
    let frames = 0;
    const rng = (() => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
    while (frames < 60 * 60 * 5 && c.state === 'battle') {
      c.update(1 / 60, botInput(c));
      c.drainEvents();
      frames++;
      if (c.state === 'upgrade') {
        const found = c.upgradeChoices.find((id) => Config.UPGRADES.find((u) => u.id === id).cat === cat);
        const pick = found || c.upgradeChoices[Math.floor(rng() * c.upgradeChoices.length)];
        c.chooseUpgrade(pick);
      }
    }
    return { state: c.state, wave: c.wave, score: c.score, hearts: c.adou.hearts, hp: c.player.hp };
  }

  const seeds = [1000, 1037, 1074, 1111, 1148, 1185];
  const rows = {};
  ['attack', 'defense', 'escort'].forEach((cat) => {
    rows[cat] = seeds.map((s) => run(s, cat));
  });
  const avg = (cat, key) => rows[cat].reduce((s, r) => s + r[key], 0) / rows[cat].length;
  // 三条路线在“抵达波数 / 阿斗命数 / 赵云血量”上应产生可区分的结果
  const sig = (cat) => [avg(cat, 'wave').toFixed(1), avg(cat, 'hearts').toFixed(1), avg(cat, 'hp').toFixed(0)].join('/');
  assert.notEqual(sig('attack'), sig('escort'), '进攻与护幼的整局结果不应相同');
  assert.notEqual(sig('attack'), sig('defense'), '进攻与生存的整局结果不应相同');
  assert.notEqual(sig('defense'), sig('escort'), '生存与护幼的整局结果不应相同');
  console.log('整局机器人（6 个种子）平均：',
    JSON.stringify({
      attack: { wave: avg('attack', 'wave').toFixed(1), hearts: avg('attack', 'hearts').toFixed(1), hp: avg('attack', 'hp').toFixed(0) },
      defense: { wave: avg('defense', 'wave').toFixed(1), hearts: avg('defense', 'hearts').toFixed(1), hp: avg('defense', 'hp').toFixed(0) },
      escort: { wave: avg('escort', 'wave').toFixed(1), hearts: avg('escort', 'hearts').toFixed(1), hp: avg('escort', 'hp').toFixed(0) }
    }));
});
