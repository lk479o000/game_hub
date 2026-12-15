'use strict';
// 抖音/微信开发者工具会把工程根目录下的脚本一起编译，静态的 `node:` 协议引用会让
// 编译期直接失败；这里经变量调用，Node 下行为不变。
const nodeRequire = typeof require === 'function' ? require : null;

const test = nodeRequire('node:test');
const assert = nodeRequire('node:assert');
const Layout = require('../src/layout.js');
const { InputSystem } = require('../src/input.js');

function speedAt(px, py) {
  const input = new InputSystem({});
  input.joyOrigin = { x: 0, y: 0 };
  input.updateJoystick(px, py || 0);
  return Math.hypot(input.move.x, input.move.y);
}

test('摇杆死区：18px 内不动，越过死区就开始走（不再「推半天人不动」）', () => {
  const dead = Layout.L.joystickRadius * Layout.L.joystickDead;
  assert.ok(dead <= 12.5, `死区应 ≤12.5px（当前 ${dead.toFixed(1)}px）`);
  assert.equal(speedAt(dead - 1), 0, '死区内不动');
  assert.ok(speedAt(dead + 2) > 0, '刚出死区就要有速度');
});

test('摇杆响应：小幅推杆速度抬起来，满程仍然是 1', () => {
  // 30px（约一拇指轻微推动）在旧曲线下只有 0.21，几乎看不出移动
  assert.ok(speedAt(30) >= 0.35, `30px 推杆速度应 ≥0.35: ${speedAt(30).toFixed(2)}`);
  assert.ok(speedAt(45) >= 0.55, `45px 推杆速度应 ≥0.55: ${speedAt(45).toFixed(2)}`);
  assert.ok(Math.abs(speedAt(Layout.L.joystickRadius) - 1) < 1e-6, '满程 = 1');
  // 位移越大速度单调不减
  let prev = -1;
  for (const px of [14, 20, 30, 45, 60, 72]) {
    const v = speedAt(px);
    assert.ok(v >= prev, `速度应单调不减 @${px}px`);
    prev = v;
  }
});

test('摇杆方向：任意角度都按同一曲线缩放，斜向不会比直向快', () => {
  const straight = speedAt(40, 0);
  const diagonal = speedAt(28.28, 28.28);
  assert.ok(Math.abs(straight - diagonal) < 0.02, `同距离直向/斜向速度应一致: ${straight} vs ${diagonal}`);
  const input = new InputSystem({});
  input.joyOrigin = { x: 0, y: 0 };
  input.updateJoystick(0, -40);
  assert.ok(input.move.y < 0 && Math.abs(input.move.x) < 1e-6, '向上推 = y 负方向');
});
