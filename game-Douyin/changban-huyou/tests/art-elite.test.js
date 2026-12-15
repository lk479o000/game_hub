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
