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

// 模式：牌堆张数可配置，且不影响同种子复现
var cfg = require('../src/config/gameConfig');
var ai = require('../src/engine/ai');
var blitz = rules.createMatch(2, 99, { deckSize: 12 });
assert.strictEqual(blitz.deckSize, 12, 'blitz match should record deckSize');
assert.strictEqual(blitz.players[0].deck.length, 12, 'blitz deck should be sliced to 12');
assert.strictEqual(blitz.players[1].deck.length, 12, 'every player should share the same deck size');
assert.strictEqual(rules.expectedTotalCards(2, 12), 24, 'expectedTotalCards should accept deckSize');

// 难度曲线：模式基础强度 + 熟练度（每 5 局 +1，封顶 3）
assert.strictEqual(cfg.aiLevelFor('classic', 0), 1);
assert.strictEqual(cfg.aiLevelFor('classic', 5), 2);
assert.strictEqual(cfg.aiLevelFor('classic', 50), 3);
assert.strictEqual(cfg.aiLevelFor('expert', 0), 2, 'expert starts at standard, ramps to pressure');
assert.strictEqual(cfg.aiLevelFor('expert', 5), 3);
assert.strictEqual(cfg.calcStarReward(9, 2, 2), Math.round((10 + 3 + 4) * 2), 'mode multiplier should scale reward');

// AI 分级：都能给出合法落点，且同状态同等级结果确定
[1, 2, 3].forEach(function (level) {
  var m = rules.createMatch(3, 20261206);
  var guard = 0;
  while (!m.ended && m.players[m.turn].isHuman && guard < 60) {
    rules.autoPlayStep(m, function (s, p) {
      return ai.chooseAiMove(s, p, 3);
    });
    guard += 1;
  }
  if (!m.ended && !m.players[m.turn].isHuman) {
    var probeA = rules.cloneMatch(m);
    var probeB = rules.cloneMatch(m);
    var moveA = ai.chooseAiMove(probeA, probeA.turn, level);
    var moveB = ai.chooseAiMove(probeB, probeB.turn, level);
    assert.ok(moveA, 'AI level ' + level + ' should find a move');
    assert.deepStrictEqual(moveA, moveB, 'AI level ' + level + ' should be deterministic');
    assert.ok(rules.applyPlacement(probeA, moveA), 'AI level ' + level + ' move should be legal');
  }
});

console.log('[engine] PASS');
