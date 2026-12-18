;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'), require('./maps.js'));
  } else {
    root.BD = root.BD || {};
    root.BD.Rules = factory(root.BD.Config, root.BD.Maps);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, Maps) {
  'use strict';

  var B = C.LAYOUT.board;

  function idx(col, row) { return row * B.cols + col; }
  function colOf(i) { return i % B.cols; }
  function rowOf(i) { return Math.floor(i / B.cols); }

  function cellCenter(col, row) {
    return {
      x: B.x + col * B.cell + B.cell / 2,
      y: B.y + row * B.cell + B.cell / 2
    };
  }

  function recruitCost(recruitCount, wavesCleared) {
    return Math.max(
      C.ECON.recruitMin,
      C.ECON.recruitBase + C.ECON.recruitStep * recruitCount - 3 * wavesCleared
    );
  }

  function maxLevelOf(piece) {
    if (!piece) return 5;
    if (piece.kind === 'general' || (C.GENERALS && C.GENERALS[piece.type])) {
      var g = C.GENERALS[piece.type];
      return (g && g.maxLevel) || 3;
    }
    return (C.UNITS[piece.type] && C.UNITS[piece.type].maxLevel) || 5;
  }

  function canMerge(a, b) {
    if (!a || !b) return false;
    if (a.type !== b.type) return false;
    if (a.level !== b.level) return false;
    var ka = a.kind || 'unit', kb = b.kind || 'unit';
    if (ka !== kb) return false;
    if (ka !== 'unit' && ka !== 'general') return false;
    return a.level < maxLevelOf(a);
  }

  function unitStats(piece, buffs) {
    buffs = buffs || {};
    var base = C.UNITS[piece.type] || (C.GENERALS && C.GENERALS[piece.type]);
    if (!base) return null;
    var lv = piece.level || 1;
    var dmgMul = Math.pow(2.1, lv - 1);
    var hpMul = Math.pow(1.85, lv - 1);
    var rateMul = 1 + 0.1 * (lv - 1);
    var atkBuff = buffs.atkMult || 1;
    var rangeAdd = buffs.rangeAdd || 0;
    return {
      dmg: base.dmg * dmgMul * atkBuff,
      rate: base.rate * rateMul,
      range: (base.range || 0) + rangeAdd,
      hp: Math.round(base.hp * hpMul),
      role: base.role,
      shield: base.shield || 0,
      pierce: base.pierce || null,
      knock: base.knock || 0,
      goldEvery: base.goldEvery ? base.goldEvery / Math.pow(2, lv - 1) : 0,
      goldAmount: base.goldAmount || 0
    };
  }

  function scoreRun(g) {
    var t = g.elapsed || 0;
    var s = (360 - Math.min(360, t)) * 2
      + (g.wavesCleared || 0) * 280
      + (g.playerHp || 0) * 120
      + (g.kills || 0) * 8
      + (g.gold || 0) * 0.5;
    if (!g.won) s *= 0.55;
    return Math.round(s);
  }

  function ratingOf(score) {
    if (score >= C.RATING.S) return 'S';
    if (score >= C.RATING.A) return 'A';
    if (score >= C.RATING.B) return 'B';
    return 'C';
  }

  function neighbors4(col, row) {
    var out = [];
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (var i = 0; i < dirs.length; i++) {
      var c = col + dirs[i][0], r = row + dirs[i][1];
      if (c >= 0 && c < B.cols && r >= 0 && r < B.rows) out.push({ col: c, row: r });
    }
    return out;
  }

  /** 空地开垦：仅 0_1，且邻接已开垦/可建格 */
  function digUnlock(map, unlockedEmpty, col, row) {
    var code = map.codeAt(col, row);
    if (!Maps.isEmpty(code)) return false;
    var i = idx(col, row);
    if (unlockedEmpty[i]) return false;
    var ns = neighbors4(col, row);
    for (var k = 0; k < ns.length; k++) {
      var n = ns[k];
      var nc = map.codeAt(n.col, n.row);
      var ni = idx(n.col, n.row);
      if (Maps.isBuild(nc) || unlockedEmpty[ni] || Maps.isPath(nc)) {
        unlockedEmpty[i] = true;
        return true;
      }
    }
    return false;
  }

  /**
   * 放置校验 —— 对齐 reference/03（zyyad g8）
   * 返回 { ok, reason }
   */
  function canPlacePiece(side, pieceType, code) {
    if (!code) return { ok: false, reason: '士兵不能放到该格子' };
    var isFarm = pieceType === 'farm';
    if (isFarm) {
      if (side === 'player') {
        if (code === '0_0') return { ok: false, reason: '农民不能放到路上' };
        if (code !== '1_0' && code !== '2_0') return { ok: false, reason: '农民不能放到对方区域' };
        return { ok: true };
      }
      if (code === '0_1') return { ok: false, reason: '农民不能放到路上' };
      if (code !== '1_1' && code !== '2_1') return { ok: false, reason: '农民不能放到对方区域' };
      return { ok: true };
    }
    // 士兵：仅己方 1_0 / 对方 1_1
    var need = Maps.soldierCodeFor(side);
    if (code !== need) return { ok: false, reason: '士兵不能放到该格子' };
    return { ok: true };
  }

  /** 征召价：对齐参考成功后 +2 的台阶（start + 2*count） */
  function recruitCostRef(recruitCount) {
    return C.ECON.recruitBase + 2 * (recruitCount || 0);
  }

  return {
    idx: idx, colOf: colOf, rowOf: rowOf,
    cellCenter: cellCenter, recruitCost: recruitCost,
    recruitCostRef: recruitCostRef,
    maxLevelOf: maxLevelOf,
    canMerge: canMerge, unitStats: unitStats,
    scoreRun: scoreRun, ratingOf: ratingOf,
    neighbors4: neighbors4, digUnlock: digUnlock,
    canPlacePiece: canPlacePiece,
    Maps: Maps
  };
});
