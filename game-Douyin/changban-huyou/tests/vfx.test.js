'use strict';

/**
 * 汉字特效契约与运行时（headless）
 * 验收点直接来自手册第 8 节：0.08s scale≈1.15、0.18s 横向压缩≈0.70 且出箭、
 * 命中抖动 ±3px / 0.10s、6 个水墨粒子、同屏同类上限 20、对象池不增长。
 */
// 抖音/微信开发者工具会把工程根目录下的脚本一起编译，静态的 `node:` 协议引用会让
// 编译期直接失败（Can't resolve 'node:assert', unknown protocol）。这里改成经变量调用，
// 打包器无法静态解析；Node 下行为完全不变（这些文件只在 Node 里跑）。
const nodeRequire = typeof require === 'function' ? require : null;

const test = nodeRequire('node:test');
const assert = nodeRequire('node:assert');
const fs = nodeRequire('node:fs');
const path = nodeRequire('node:path');

const ROOT = path.resolve(__dirname, '..');
const jsonPath = path.join(ROOT, 'spec', 'vfx-contract.json');
const contract = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
const mirror = require(path.join(ROOT, 'spec', 'vfx-contract.js'));
const { GlyphFx } = require(path.join(ROOT, 'src', 'vfx.js'));

const UNITS = ['gong', 'qiang', 'dao', 'qi', 'yun', 'dou'];

function approx(actual, expected, tol, label) {
  assert.ok(Math.abs(actual - expected) <= tol,
    `${label}: 期望 ${expected}±${tol}，实际 ${Number(actual).toFixed(4)}`);
}

function stepTo(fx, target) {
  const dt = 1 / 240;
  while (fx.time < target - 1e-9) {
    fx.update(Math.min(dt, target - fx.time));
  }
}

function freshFx() {
  return new GlyphFx(contract);
}

test('契约 JSON 与浏览器镜像完全一致', () => {
  assert.deepStrictEqual(mirror, contract, 'spec/vfx-contract.js 需由 build-contract 生成且与 JSON 同步');
});

test('契约结构：四层 + 必填字段 + 可配置', () => {
  assert.ok(contract.defaults.maxSameTypeOnScreen === 20);
  for (const key of UNITS.concat(['dun', 'du'])) {
    const unit = contract.units[key];
    assert.ok(unit, `缺少单位 ${key}`);
    for (const state of ['idle', 'selected', 'attack', 'hit', 'death']) {
      const def = unit.states[state];
      assert.ok(def, `${key}.${state} 缺失`);
      assert.equal(def.trigger, state);
      assert.equal(typeof def.totalDuration, 'number');
      assert.ok(def.totalDuration > 0, `${key}.${state} 时长`);
      assert.ok(Array.isArray(def.layers) && def.layers.length > 0, `${key}.${state} 图层`);
      assert.ok(def.performance && typeof def.performance.maxSameTypeOnScreen === 'number');
      assert.equal(def.performance.useObjectPool, true);
      for (const layer of def.layers) {
        assert.ok(['node-tween', 'glyph-deform', 'particle', 'hit-feedback'].includes(layer.type),
          `${key}.${state} 未知图层 ${layer.type}`);
        if (layer.type === 'node-tween') {
          for (const entry of layer.timeline) {
            assert.equal(typeof entry.t, 'number');
            assert.equal(typeof entry.duration, 'number');
          }
        }
      }
    }
  }
  const attack = contract.units.gong.states.attack;
  assert.equal(attack.totalDuration, 0.25);
  const types = attack.layers.map((l) => l.type);
  assert.deepStrictEqual(types, ['node-tween', 'glyph-deform', 'particle', 'hit-feedback'],
    '弓攻击必须包含 node-tween/glyph-deform/particle/hit-feedback 四层');
});

test('弓攻击：0.00 起手未放大', () => {
  const fx = freshFx();
  fx.trigger('gong', 'attack', { key: 'c1', x: 100, y: 100 });
  const s = fx.sample('c1', 'gong');
  assert.equal(s.state, 'attack');
  approx(s.scale, 1.0, 0.001, '0.00 scale');
  approx(s.glyphScaleX, 1.0, 0.001, '0.00 glyphScaleX');
  assert.equal(fx.snapshot().particles.arrow || 0, 0, '0.00 不应有箭');
});

test('弓攻击：0.08 放大到 1.15 并转朱红', () => {
  const fx = freshFx();
  fx.trigger('gong', 'attack', { key: 'c1', x: 100, y: 100 });
  stepTo(fx, 0.08);
  const s = fx.sample('c1', 'gong');
  approx(s.scale, 1.15, 0.005, '0.08 scale');
  assert.equal((s.color || '').toUpperCase(), '#C0392B', '0.08 应为朱红');
  assert.ok(s.stroke >= 2, '0.08 应有描边');
});

test('弓攻击：0.18 字形横向压缩 0.70 并发射 1 支箭', () => {
  const fx = freshFx();
  fx.trigger('gong', 'attack', { key: 'c1', x: 100, y: 100, targetKey: 'e9', targetX: 300, targetY: 100 });
  stepTo(fx, 0.18);
  const s = fx.sample('c1', 'gong');
  approx(s.glyphScaleX, 0.70, 0.005, '0.18 glyphScaleX');
  const snap = fx.snapshot();
  assert.equal(snap.particles.arrow, 1, '0.18 应有 1 支箭粒子');
  const arrow = fx.particles.find((p) => p.type === 'arrow');
  assert.ok(arrow && arrow.vx > 0, '箭应向右飞');
  approx(arrow.angle, 0, 0.001, '箭朝向目标');
});

test('弓攻击：0.25 回弹完成并清理实例', () => {
  const fx = freshFx();
  fx.trigger('gong', 'attack', { key: 'c1', x: 100, y: 100 });
  stepTo(fx, 0.25);
  const s = fx.sample('c1', 'gong');
  assert.ok(!fx.instanceOf('c1'), '0.25 攻击实例应结束');
  approx(s.glyphScaleX, 1.0, 0.005, '0.25 glyphScaleX 回弹');
  approx(s.scale, 1.0, 0.03, '0.25 scale 回到 idle');
});

test('命中反馈：目标抖动 ±3px / 0.10s，并生成 6 个水墨粒子', () => {
  const fx = freshFx();
  const shakes = [];
  fx.onShake = (n) => shakes.push(n);
  fx.trigger('gong', 'attack', { key: 'c1', x: 100, y: 100, targetKey: 'e9', targetX: 300, targetY: 100 });
  stepTo(fx, 0.18);
  const t = fx.sample('e9', 'qiang');
  assert.ok(t.shaking, '命中后目标应处于抖动');
  const snap = fx.snapshot();
  assert.equal(snap.particles.ink, 6, '命中应生成 6 个水墨粒子');
  assert.equal(snap.feedbacks.length, 1);
  assert.equal(snap.feedbacks[0].duration, 0.10);
  assert.deepStrictEqual(shakes, [3], '命中应触发 3 级震屏');

  let peak = 0;
  const dt = 1 / 240;
  for (let i = 0; i < 24; i++) {
    const s = fx.sample('e9', 'qiang');
    peak = Math.max(peak, Math.abs(s.dx), Math.abs(s.dy));
    fx.update(dt);
  }
  approx(peak, 3, 0.1, '抖动峰值');
  assert.ok(peak <= 3.0001, '抖动不得超过 ±3px');
  stepTo(fx, 0.40);
  assert.ok(!fx.feedbackOf('e9'), '抖动应在 0.10s 后结束');
});

test('同屏同类特效上限 20，超出时回收最旧实例', () => {
  const fx = freshFx();
  for (let i = 0; i < 20; i++) {
    fx.trigger('gong', 'attack', { key: 'c' + i, x: 100 + i, y: 100 });
  }
  assert.equal(fx.countSameType('gong', 'attack'), 20);
  const before = fx.stats.recycled;
  fx.trigger('gong', 'attack', { key: 'c20', x: 400, y: 100 });
  assert.equal(fx.countSameType('gong', 'attack'), 20, '第 21 个不应突破上限');
  assert.ok(fx.stats.recycled > before, '应回收最旧的同类实例');
  assert.ok(fx.instanceOf('c20'), '新特效仍应播放');
});

test('对象池：反复触发不增长粒子数组，池有上限', () => {
  const fx = freshFx();
  const dt = 1 / 120;
  let peakParticles = 0;
  for (let round = 0; round < 60; round++) {
    for (let i = 0; i < 6; i++) {
      fx.trigger('gong', 'attack', { key: 'k' + i, x: 100, y: 100, targetKey: 'e' + i, targetX: 300, targetY: 100 });
    }
    for (let s = 0; s < 30; s++) {
      fx.update(dt);
      peakParticles = Math.max(peakParticles, fx.particles.length);
    }
  }
  stepTo(fx, fx.time + 1);
  assert.equal(fx.particles.length, 0, '所有粒子应被回收');
  assert.ok(fx.pool.ink.length <= 64 && fx.pool.arrow.length <= 24, '池容量受契约约束');
  assert.ok(fx.stats.pooledReuse > 0, '应复用池对象');
  assert.ok(peakParticles < 400, `同屏粒子峰值应受控，实际 ${peakParticles}`);
});

test('逻辑层不硬编码时间：改契约参数即可改变表现', () => {
  const clone = JSON.parse(JSON.stringify(contract));
  clone.units.gong.states.attack.layers[0].timeline[0].scale = 1.4;
  clone.units.gong.states.attack.layers[0].timeline[1].glyphScaleX = 0.5;
  const fx = new GlyphFx(clone);
  fx.trigger('gong', 'attack', { key: 'c1', x: 100, y: 100 });
  stepTo(fx, 0.08);
  approx(fx.sample('c1', 'gong').scale, 1.4, 0.005, '契约覆盖后的 scale');
  stepTo(fx, 0.18);
  approx(fx.sample('c1', 'gong').glyphScaleX, 0.5, 0.005, '契约覆盖后的 glyphScaleX');
});

test('六个单位都能消费同一套状态机', () => {
  for (const key of UNITS) {
    const fx = freshFx();
    for (const state of ['idle', 'selected', 'attack', 'hit', 'death']) {
      const inst = fx.trigger(key, state, { key: 'u:' + key + ':' + state, x: 200, y: 200 });
      assert.ok(inst, `${key}.${state} 应可触发`);
    }
    fx.update(0.06);
    const s = fx.sample('u:' + key + ':attack', key);
    assert.equal(s.state, 'attack', `${key} 攻击状态可读`);
  }
});

test('事件绑定表把战斗事件翻译成触发，不硬编码单位', () => {
  const fx = freshFx();
  const n = fx.handleEvents([
    { type: 'companionShot', cid: 7, kind: 'gong', x: 120, y: 300, tx: 300, ty: 300 },
    { type: 'damage', eid: 42, enemyType: 'spear', x: 300, y: 300, amount: 12 },
    { type: 'enemyDeath', eid: 43, enemyType: 'archer', x: 320, y: 300 },
    { type: 'arrow', eid: 44, enemyType: 'archer', x: 200, y: 200, angle: 1.2 },
    { type: 'slash', x: 200, y: 260, angle: 0.2 },
    { type: 'playerHurt', x: 200, y: 260, amount: 6 },
    { type: 'adouHurt', x: 360, y: 846, hearts: 2 }
  ]);
  assert.equal(n, 7, '七个事件都应命中绑定');
  assert.ok(fx.instanceOf('c7'), '友军弓应触发 c<id> 攻击');
  assert.ok(fx.instanceOf('e42'), '受击敌人应触发 e<id> hit');
  assert.ok(fx.instanceOf('e43'), '死亡敌人应触发 e<id> death');
  assert.ok(fx.instanceOf('e44'), '敌弓手射箭应触发 e<id> attack');
  assert.ok(fx.instanceOf('player'), '赵云挥枪应触发 player 攻击');
  assert.ok(fx.instanceOf('adou'), '阿斗受创应触发 adou hit');
  assert.equal(fx.instanceOf('c7').def.unit, '弓');
});

test('idle 呼吸不占用同类特效上限', () => {
  const fx = freshFx();
  const idle = contract.units.gong.states.idle;
  assert.equal(idle.countsAsEffect, false);
  for (let i = 0; i < 30; i++) fx.trigger('gong', 'attack', { key: 'x' + i, x: 10, y: 10 });
  const s = fx.sample('never-used-key', 'gong');
  assert.equal(s.state, 'idle');
  assert.ok(s.scale >= 0.99 && s.scale <= 1.03, 'idle 缩放应在呼吸区间');
  assert.equal(fx.countSameType('gong', 'attack'), 20);
});
