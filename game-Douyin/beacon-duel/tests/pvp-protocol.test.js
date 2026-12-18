'use strict';

var assert = require('assert');
var Pvp = require('../src/net/pvp.js');

var pass = 0, fail = 0;
function test(name, fn) {
  try { fn(); pass++; process.stdout.write('  ✓ ' + name + '\n'); }
  catch (e) { fail++; process.stdout.write('  ✗ ' + name + ' → ' + e.message + '\n'); }
}

process.stdout.write('\n[烽火对垒] PvP 协议单测\n');

test('encode/decode create', function () {
  var msg = { t: 'create', key: 'abc' };
  var s = Pvp.encode(msg);
  var o = Pvp.decode(s);
  assert.strictEqual(o.t, 'create');
  assert.strictEqual(o.key, 'abc');
});

test('encode op spawn/mirror', function () {
  var spawn = { t: 'op', d: { k: 'spawn', kind: 'foot', col: 3 } };
  var mirror = { t: 'op', d: { k: 'mirror', units: [{ col: 1, row: 6, type: 'blade', level: 2 }] } };
  assert.strictEqual(Pvp.decode(Pvp.encode(spawn)).d.k, 'spawn');
  assert.strictEqual(Pvp.decode(Pvp.encode(mirror)).d.units[0].type, 'blade');
});

test('client factory 初始状态', function () {
  var c = Pvp.create({ key: 't1', url: 'ws://127.0.0.1:9/pvp' });
  assert.strictEqual(c.state.connected, false);
  assert.strictEqual(c.state.roomReady, false);
  assert.ok(typeof c.createRoom === 'function');
  assert.ok(typeof c.joinRoom === 'function');
  assert.ok(typeof c.quickMatch === 'function');
  c.close();
});

process.stdout.write('\n结果: ' + pass + ' passed, ' + fail + ' failed\n');
process.exit(fail ? 1 : 0);
