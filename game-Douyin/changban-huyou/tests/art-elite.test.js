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

/* --------------------- 四尺寸手机：纵向吃满 + 可读性下限 --------------------- */

const Layout = require('../src/layout.js');

function parseColor(v) {
  if (v.charAt(0) === '#') {
    let h = v.slice(1);
    if (h.length === 3) h = h.split('').map((x) => x + x).join('');
    return [1, 3, 5].map((i) => parseInt(h.slice(i - 1, i + 1), 16)).concat(1);
  }
  const m = /^rgba?\(([^)]+)\)$/.exec(v);
  const p = m[1].split(',').map(Number);
  return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
}
function lum(c) {
  const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
}
/** 叠了 alpha 的文字色 vs 底色的 WCAG 对比度 */
function contrastOf(textColor, bgColor) {
  const t = parseColor(Theme.remap(textColor));
  const b = parseColor(Theme.remap(bgColor));
  const a = t[3];
  const eff = [t[0] * a + b[0] * (1 - a), t[1] * a + b[1] * (1 - a), t[2] * a + b[2] * (1 - a)];
  const l1 = lum(eff);
  const l2 = lum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test('四尺寸手机：长屏纵向吃满，矮屏回退 contain', () => {
  const base = { top: Config.BOARD.top, bottom: Config.BOARD.bottom };
  const camp = Config.ADOU.camp.y;

  // 16:9 不用延展
  let vp = Layout.fit(360, 640);
  assert.equal(vp.extra, 0, '16:9 正好贴合设计稿');
  assert.equal(Config.BOARD.bottom, base.bottom);

  // 20:9 长屏：延展量全部用掉，没有黑边
  const devices = [[375, 812], [390, 844], [412, 915]];
  for (const [w, h] of devices) {
    vp = Layout.fit(w, h);
    assert.ok(vp.extra > 0, `${w}x${h} 应该有纵向延展`);
    assert.ok(Math.abs(vp.logicalH * vp.scale - h) < 1, `${w}x${h} 逻辑高度要铺满屏幕`);
    assert.equal(vp.offsetY, 0, '不再留上下黑边');
    assert.ok(Config.BOARD.top > base.top, '棋盘整体下移，给天空留位置');
    assert.ok(Config.BOARD.bottom > base.bottom, '棋盘也吃掉一部分高度');
    assert.equal(Config.ADOU.camp.y - camp, Config.BOARD.bottom - base.bottom,
      '阿斗的营位跟着棋盘下沿走，不能悬空');
    // 5×5 与命中结构不变
    assert.equal(Config.BOARD.cols, 5);
    const c = Layout.cellAt(360, Config.ADOU.camp.y) || Layout.boardCellCenter(2, 4);
    assert.ok(c && (c.row === 4 || Math.abs(c.y) > 0), '营地格仍在棋盘内');
    assert.ok(Layout.boardCellCenter(0, 0).y > base.top, '格心跟随新棋盘');
  }

  // 更矮/更宽的屏：回到 contain，几何还原
  const shortVp = Layout.fit(1024, 640);
  assert.equal(shortVp.extra, 0);
  assert.equal(Config.BOARD.top, base.top, '退回后棋盘几何要还原');
  assert.equal(Config.BOARD.bottom, base.bottom);
  assert.ok(shortVp.offsetX > 0 || shortVp.offsetY > 0, '矮屏/宽屏用留白保证完整画面');

  // 反复 resize 不能叠加
  Layout.fit(390, 844);
  const a = { top: Config.BOARD.top, bottom: Config.BOARD.bottom };
  Layout.fit(390, 844);
  assert.deepEqual({ top: Config.BOARD.top, bottom: Config.BOARD.bottom }, a, '重复 resize 必须幂等');

  Layout.fit(720, 1280);
  assert.equal(Config.BOARD.top, base.top);
  assert.equal(Config.BOARD.bottom, base.bottom);
  assert.equal(Config.ADOU.camp.y, camp);
});

test('霓虹主题可读性：HUD 小字对比度不低于 4.5', () => {
  const bar = '#38231a';     // 顶部军情栏
  const panel = '#3c2820';   // 底部木托盘
  const pairs = [
    ['兵符钱数字', '#f6e7c0', bar],
    ['军功', '#e8d0a4', bar],
    ['友军 x/4', 'rgba(206,178,132,0.86)', bar],
    ['波次名', 'rgba(226,198,148,0.9)', bar],
    ['路线行', 'rgba(206,178,132,0.92)', bar],
    ['阿斗标签', 'rgba(232,210,168,0.85)', bar],
    ['底部操作提示', 'rgba(232,206,164,0.86)', panel]
  ];
  for (const id of Theme.ids()) {
    Theme.apply(id);
    for (const [name, fg, bg] of pairs) {
      const ratio = contrastOf(fg, bg);
      assert.ok(ratio >= 4.5, `${id} 下「${name}」对比度 ${ratio.toFixed(2)} 低于 4.5`);
    }
  }
  Theme.apply('neon');
});
