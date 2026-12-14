'use strict';

const test = require('node:test');
const assert = require('node:assert');
const Config = require('../src/config.js');
const AudioKit = require('../src/audio.js');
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
