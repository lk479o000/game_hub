/* 人机对手：征兵、只布己方 1_1；出怪由波次双边自动（docs/reference） */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'), require('./rules.js'), require('./maps.js'));
  } else {
    root.BD = root.BD || {};
    root.BD.Ai = factory(root.BD.Config, root.BD.Rules, root.BD.Maps);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, R, Maps) {
  'use strict';

  function create(game) {
    var thinkT = 0;

    function freeSlotsFor(piece) {
      var out = [];
      var map = game.map;
      for (var r = 0; r < map.rows; r++) {
        for (var c = 0; c < map.cols; c++) {
          if (game.board[R.idx(c, r)]) continue;
          var probe = { type: piece.type, side: 'enemy' };
          if (!game._canPlace(c, r, probe)) continue;
          out.push({ col: c, row: r, home: map.homeOfCell(c, r) });
        }
      }
      return out;
    }

    function tick(dt) {
      // 对齐参考：pvp / endless 禁用 AICtr
      if (!game || game.mode !== 'solo' || game.phase !== 'battle') return;
      thinkT += dt;
      if (thinkT < C.AI.thinkEvery) return;
      thinkT = 0;
      var rng = game.rng;

      if (rng.chance(C.AI.recruitBias)) game.recruit('enemy');

      if (rng.chance(C.AI.deployBias)) {
        var tray = game.enemyTray;
        var slot = -1;
        for (var i = 0; i < tray.length; i++) if (tray[i]) { slot = i; break; }
        if (slot >= 0) {
          var piece = tray[slot];
          if (piece.type === 'shovel') {
            for (var r = 0; r < game.map.rows; r++) {
              for (var c = 0; c < game.map.cols; c++) {
                if (Maps.isEmpty(game.map.codeAt(c, r)) && !game.unlockedEmpty[R.idx(c, r)]) {
                  if (game.deploy(slot, c, r, 'enemy')) return;
                }
              }
            }
          } else {
            var slots = freeSlotsFor(piece);
            if (slots.length) {
              var pick = rng.pick(slots);
              game.deploy(slot, pick.col, pick.row, 'enemy');
            }
          }
        }
      }
    }

    return { tick: tick };
  }

  return { create: create };
});
