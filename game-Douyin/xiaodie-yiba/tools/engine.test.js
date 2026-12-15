/** 引擎回归：跑旧版 selftest（15 局完整对局 + 单独放置），并校验同种子可复现 */
'use strict';

var assert = require('assert');

console.log('[engine] selftest: 15 matches + free placement ...');
require('../src/engine/selftest.js');

var rules = require('../src/engine/rules');
var cards = require('../src/engine/cards');

var a = rules.createMatch(3, 20261206);
var b = rules.createMatch(3, 20261206);
assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), 'same seed must produce identical match');

var second = rules.computeScores(rules.createMatch(2, 7));
assert.strictEqual(second.length, 2, 'two-player match should have two scores');

var player = a.players[a.turn];
assert.strictEqual(player.deck.length, 18, 'deck size should be 18');
var topCard = cards.getPileCard(player, 'top');
assert.ok(topCard && topCard.id, 'top pile card should exist');

console.log('[engine] PASS');
