'use strict';
// 美术方案 + 精英词缀：都不该改动玩法结构，但必须「看得见」
const nodeRequire = typeof require === 'function' ? require : null;
const test = nodeRequire('node:test');
const assert = nodeRequire('node:assert');
const Config = require('../src/config.js');
const Theme = require('../src/theme.js');
const CoreMod = require('../src/core.js');
const GameCore = CoreMod.GameCore || CoreMod;

test('三套美术方案：色板互不相同，且可切回墨卷', () => {
  // 默认已切到 neon，比较前先回到 ink 取基准
  Theme.apply('ink');
  const base = Config.COLORS.paper;
  const ids = Theme.ids();
  assert.deepEqual(ids, ['ink', 'cel', 'neon']);
  const papers = ids.map((id) => { Theme.apply(id); return Config.COLORS.paper; });
  assert.equal(new Set(papers).size, 3, '三套的纸色必须不同');
  Theme.apply('ink');
  assert.equal(Config.COLORS.paper, base, '切回墨卷要恢复原色板');
});

test('美术方案：同一色值在三套下重映射不同；墨卷保持原样', () => {
  Theme.apply('ink');
  assert.equal(Theme.remap('#f2e6cd'), '#f2e6cd');
  Theme.apply('cel');
  const cel = Theme.remap('#f2e6cd');
  Theme.apply('neon');
  const neon = Theme.remap('#f2e6cd');
  assert.notEqual(cel, neon);
  assert.notEqual(cel, '#f2e6cd');
  Theme.apply('ink');
});

test('美术方案：ctx 代理会拦下 fillStyle / 渐变色', () => {
  Theme.apply('neon');
  const stub = { fillStyle: '', addCalls: [], createLinearGradient() { return { addColorStop: (s, c) => stub.addCalls.push(c) }; } };
  const ctx = Theme.wrapCtx(stub);
  ctx.fillStyle = '#f2e6cd';
  assert.notEqual(stub.fillStyle, '#f2e6cd', 'fillStyle 应被重映射');
  const g = ctx.createLinearGradient(0, 0, 0, 1);
  g.addColorStop(0, '#a3342a');
  assert.notEqual(stub.addCalls[0], '#a3342a', '渐变色也应被重映射');
  Theme.apply('ink');
});

test('精英词缀：第 2 波起按概率出现，改行为不改结构', () => {
  const core = new GameCore({ seed: 7 });
  core.wave = 3;
  core.difficulty = Object.assign({}, core.difficulty, { eliteChance: 1 });
  const e = core.spawnEnemy('spear', null, 300, 300);
  assert.ok(e.elite, '概率为 1 时必须带词缀');
  assert.ok(Config.ELITES[e.elite], '词缀必须在配置表里');
  const def = Config.ELITES[e.elite];
  assert.equal(e.eliteGlyph, def.glyph);
  assert.ok(Math.abs(e.speedMul - (core.difficulty.enemySpeed || 1) * def.speedMul) < 1e-6);
  assert.ok(e.maxHp > 0);
});

test('精英词缀：铁壁有抗性，疾行更快更脆', () => {
  const core = new GameCore({ seed: 11 });
  core.wave = 4;
  core.difficulty = Object.assign({}, core.difficulty, { eliteChance: 1 });
  let iron = null, swift = null;
  for (let i = 0; i < 40 && (!iron || !swift); i++) {
    const e = core.spawnEnemy('spear', null, 300, 300);
    if (e.elite === 'iron' && !iron) iron = e;
    if (e.elite === 'swift' && !swift) swift = e;
  }
  assert.ok(iron && swift, '两种词缀都应出现');
  assert.ok(Config.ELITES.iron.armor > 0 && Config.ELITES.swift.speedMul > 1);
  const plain = core.spawnEnemy('spear', null, 300, 300);
  plain.elite = null;
  const hpBefore = iron.hp, plainBefore = plain.hp;
  core.damageEnemy(iron, 40);
  core.damageEnemy(plain, 40);
  assert.ok(hpBefore - iron.hp < plainBefore - plain.hp, '铁壁挨同样的打掉血更少');
});

test('列阵：不同兵种上下左右相邻才成阵，同兵种不算', () => {
  const core = new GameCore({ seed: 3 });
  core.companions = [
    { kind: 'qiang', col: 1, row: 1, x: 0, y: 0 },
    { kind: 'dao', col: 2, row: 1, x: 0, y: 0 },
    { kind: 'dao', col: 3, row: 1, x: 0, y: 0 }
  ];
  core.updateFormations();
  assert.equal(core.companions[0].formation, 1, '枪-刀相邻成阵');
  assert.equal(core.companions[1].formation, 1, '刀同兵种不算阵（只与枪成阵）');
  assert.equal(core.companions[2].formation, 0, '同兵种相邻不计');
  core.companions[2].kind = 'gong';
  core.updateFormations();
  assert.equal(core.companions[1].formation, 2, '一枪一弓夹一队刀，中间的刀成两阵');
});

test('号角兵：半径内敌军被催快，半径外不受影响', () => {
  const core = new GameCore({ seed: 5 });
  core.enemies = [
    { type: 'horn', x: 300, y: 300, def: Config.ENEMIES.horn, dead: false, spawning: 0 },
    { type: 'spear', x: 320, y: 300, def: Config.ENEMIES.spear, dead: false, spawning: 0 },
    { type: 'spear', x: 600, y: 800, def: Config.ENEMIES.spear, dead: false, spawning: 0 }
  ];
  const mul = core.hornAuraMul(core.enemies[1]);
  assert.ok(mul > 1, '近处敌军应被催快');
  assert.equal(core.hornAuraMul(core.enemies[2]), 1, '远处敌军不受影响');
  assert.equal(core.hornAuraMul(core.enemies[0]), 1, '号角自己不吃自己的光环');
});


test('打击美术：每类单位都有独立造型，不会共用一束火花', () => {
  const H = require('../src/hitfx.js');
  const need = ['player', 'qiang', 'dao', 'gong', 'qi', 'spear', 'archer', 'shield', 'charge', 'horn', 'boss', 'banner'];
  for (const k of need) {
    assert.ok(H.STYLES[k], k + ' 必须有独立打击配置');
    assert.ok(H.STYLES[k].shape && H.STYLES[k].color && H.STYLES[k].dur > 0, k + ' 要有形状/颜色/时长');
  }
  const shapes = new Set(need.map((k) => H.STYLES[k].shape));
  assert.ok(shapes.size >= 4, '形状语言至少 4 类，避免全是同一种火花');
  const colors = new Set(need.map((k) => H.STYLES[k].color));
  assert.ok(colors.size >= 8, '颜色要有区分度');
});

test('打击层：出手/命中入队、按寿命回收、重击更重', () => {
  const H = require('../src/hitfx.js');
  const fx = new H.HitFx();
  fx.spawnShot('gong', 0, 0, 100, 0, { rarity: 4 });
  fx.spawnHit('shield', 10, 10, { heavy: true });
  fx.spawnPlayerStrike(0, 0, 0, false);
  assert.equal(fx.items.length, 3);
  assert.ok(fx.shakeOf('boss', true) > fx.shakeOf('boss', false), '重击震屏更强');
  assert.ok(fx.haltOf('player', true) >= 0.05, '重击要有顿帧');
  fx.update(5);
  assert.equal(fx.items.length, 0, '超时自动回收');
});
