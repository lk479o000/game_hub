/*
 * 地图：对齐 docs/reference/02（参考 zyyad tile 编码）
 *  0_0 = 道路
 *  0_1 = 空地（可开垦）
 *  1_0 = 我方士兵格；1_1 = 对方士兵格
 *  2_0 / 2_1 = 各方侧障碍/农民开荒格
 * 阵营按后缀 _0/_1，不是上下半场
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.BD = root.BD || {}; root.BD.Maps = factory(); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // 四图来自 docs/reference/maps.json（含 Da/Aa/Ta/Ia）
  var MAPS = {
    julu: {
      id: 'julu', name: '巨鹿', fa: 0,
      Da: {x: 0, y: 9}, Aa: {x: 0, y: 8},
      Ta: {x: 7, y: 0}, Ia: {x: 7, y: 1},
      Ca: {x: 0, y: 0}, Ea: {x: 7, y: 9},
      Ra: [{x: 0, y: 6}, {x: 4, y: 6}, {x: 4, y: 4}, {x: 8, y: 4}],
      tiles: [
      ['0_1', '0_1', '0_1', '0_1', '0_1', '0_1', '0_0', '0_0', '0_0', '0_0'],
      ['2_1', '2_1', '2_1', '2_1', '2_1', '0_1', '0_0', '2_0', '2_0', '2_0'],
      ['2_1', '2_1', '2_1', '2_1', '2_1', '0_1', '0_0', '1_0', '1_0', '2_0'],
      ['2_1', '1_1', '1_1', '0_1', '0_1', '0_1', '0_0', '1_0', '1_0', '2_0'],
      ['2_1', '1_1', '1_1', '0_1', '0_0', '0_0', '0_0', '1_0', '1_0', '2_0'],
      ['2_1', '1_1', '1_1', '0_1', '0_0', '2_0', '2_0', '2_0', '2_0', '2_0'],
      ['2_1', '2_1', '2_1', '0_1', '0_0', '2_0', '2_0', '2_0', '2_0', '2_0'],
      ['0_1', '0_1', '0_1', '0_1', '0_0', '0_0', '0_0', '0_0', '0_0', '0_0']
      ]
    },
    yunmeng: {
      id: 'yunmeng', name: '云梦泽', fa: 1,
      Da: {x: 0, y: 9}, Aa: {x: 0, y: 8},
      Ta: {x: 7, y: 0}, Ia: {x: 7, y: 1},
      Ca: {x: 0, y: 0}, Ea: {x: 7, y: 9},
      Ra: [{x: 0, y: 5}, {x: 8, y: 5}],
      tiles: [
      ['0_1', '0_1', '0_1', '0_1', '0_1', '2_0', '0_0', '0_0', '0_0', '0_0'],
      ['2_1', '2_1', '2_1', '2_1', '0_1', '2_0', '0_0', '2_0', '2_0', '2_0'],
      ['2_1', '2_1', '2_1', '2_1', '0_1', '2_0', '0_0', '1_0', '1_0', '2_0'],
      ['2_1', '1_1', '1_1', '0_1', '0_1', '2_0', '0_0', '1_0', '1_0', '2_0'],
      ['2_1', '1_1', '1_1', '0_1', '2_1', '0_0', '0_0', '1_0', '1_0', '2_0'],
      ['2_1', '1_1', '1_1', '0_1', '2_1', '0_0', '2_0', '2_0', '2_0', '2_0'],
      ['2_1', '2_1', '2_1', '0_1', '2_1', '0_0', '2_0', '2_0', '2_0', '2_0'],
      ['0_1', '0_1', '0_1', '0_1', '2_1', '0_0', '0_0', '0_0', '0_0', '0_0']
      ]
    },
    hulao: {
      id: 'hulao', name: '虎牢关', fa: 2,
      Da: {x: 0, y: 5}, Aa: {x: 0, y: 6},
      Ta: {x: 7, y: 4}, Ia: {x: 7, y: 3},
      Ca: {x: 0, y: 4}, Ea: {x: 7, y: 5},
      Ra: [{x: 0, y: 5}, {x: 8, y: 5}],
      tiles: [
      ['2_1', '0_1', '0_1', '0_1', '0_1', '0_0', '0_0', '0_0', '0_0', '2_0'],
      ['2_1', '0_1', '2_1', '2_1', '2_1', '2_0', '2_0', '2_0', '0_0', '2_0'],
      ['0_1', '0_1', '2_1', '2_1', '2_1', '2_0', '1_0', '1_0', '0_0', '2_0'],
      ['0_1', '2_1', '1_1', '1_1', '2_1', '2_0', '1_0', '1_0', '0_0', '0_0'],
      ['0_1', '0_1', '1_1', '1_1', '2_1', '2_0', '1_0', '1_0', '2_0', '0_0'],
      ['2_1', '0_1', '1_1', '1_1', '2_1', '2_0', '2_0', '2_0', '0_0', '0_0'],
      ['2_1', '0_1', '2_1', '2_1', '2_1', '2_0', '2_0', '2_0', '0_0', '2_0'],
      ['2_1', '0_1', '0_1', '0_1', '0_1', '0_0', '0_0', '0_0', '0_0', '2_0']
      ]
    },
    chibi: {
      id: 'chibi', name: '赤壁', fa: 3,
      Da: {x: 0, y: 5}, Aa: {x: 0, y: 6},
      Ta: {x: 7, y: 4}, Ia: {x: 7, y: 3},
      Ca: {x: 0, y: 4}, Ea: {x: 7, y: 5},
      Ra: [{x: 0, y: 5}, {x: 8, y: 5}],
      tiles: [
      ['2_1', '0_1', '0_1', '0_1', '0_1', '0_0', '0_0', '0_0', '0_0', '2_0'],
      ['2_1', '0_1', '2_1', '2_1', '2_1', '2_0', '2_0', '2_0', '0_0', '2_0'],
      ['2_1', '0_1', '0_1', '0_1', '0_1', '0_0', '0_0', '0_0', '0_0', '2_0'],
      ['1_1', '1_1', '1_1', '2_1', '0_1', '0_0', '2_0', '1_0', '1_0', '1_0'],
      ['1_1', '1_1', '1_1', '2_1', '0_1', '0_0', '2_0', '1_0', '1_0', '1_0'],
      ['2_1', '0_1', '0_1', '0_1', '0_1', '0_0', '0_0', '0_0', '0_0', '2_0'],
      ['2_1', '0_1', '2_1', '2_1', '2_1', '2_0', '2_0', '2_0', '0_0', '2_0'],
      ['2_1', '0_1', '0_1', '0_1', '0_1', '0_0', '0_0', '0_0', '0_0', '2_0']
      ]
    }
  };

  function isPath(code) { return code === '0_0'; }
  function isBuild(code) { return code === '1_0' || code === '1_1'; }
  function isEmpty(code) { return code === '0_1'; }
  function isBlocked(code) { return code === '2_0' || code === '2_1'; }
  /** 参考：后缀 _0 我方，_1 对方（道路 0_0 / 空地 0_1 另议） */
  function sideOfCode(code) {
    if (!code || code.indexOf('_') < 0) return null;
    var suf = code.split('_')[1];
    if (code === '0_0' || code === '0_1') return null;
    if (suf === '0') return 'player';
    if (suf === '1') return 'enemy';
    return null;
  }
  function soldierCodeFor(side) { return side === 'enemy' ? '1_1' : '1_0'; }
  function farmCodesFor(side) {
    return side === 'enemy' ? ['1_1', '2_1'] : ['1_0', '2_0'];
  }

  /** 从顶边最右道路格走到路径尽头，得到有序路点 [{row,col}, ...] */
  function buildPath(tiles) {
    var rows = tiles.length, cols = tiles[0].length;
    var start = null;
    var c, r;
    for (c = cols - 1; c >= 0; c--) {
      if (isPath(tiles[0][c])) { start = { row: 0, col: c }; break; }
    }
    if (!start) {
      for (r = 0; r < rows; r++) for (c = 0; c < cols; c++) {
        if (isPath(tiles[r][c])) { start = { row: r, col: c }; break; }
      }
    }
    if (!start) return [];

    var visited = {};
    var key = function (rr, cc) { return rr + ',' + cc; };
    var path = [];
    var cur = start;
    var dirs = [[0, 1], [0, -1], [1, 0], [-1, 0]];
    while (cur) {
      path.push({ row: cur.row, col: cur.col });
      visited[key(cur.row, cur.col)] = true;
      var next = null;
      // 优先向下 / 沿未访问道路
      var prefer = [[1, 0], [0, -1], [0, 1], [-1, 0]];
      for (var i = 0; i < prefer.length; i++) {
        var nr = cur.row + prefer[i][0], nc = cur.col + prefer[i][1];
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        if (!isPath(tiles[nr][nc])) continue;
        if (visited[key(nr, nc)]) continue;
        next = { row: nr, col: nc };
        break;
      }
      cur = next;
    }
    return path;
  }

  function compile(mapDef) {
    var tiles = mapDef.tiles;
    var rows = tiles.length, cols = tiles[0].length;
    var pathDown = buildPath(tiles); // 顶→底：攻打下方玩家幼主
    var pathUp = pathDown.slice().reverse(); // 底→顶：攻打上方敌方幼主
    var midRow = Math.floor(rows / 2);
    var buildable = [];
    var r, c, code;
    for (r = 0; r < rows; r++) {
      for (c = 0; c < cols; c++) {
        code = tiles[r][c];
        if (isBuild(code) || isEmpty(code) || isBlocked(code)) {
          buildable.push({
            row: r, col: c, code: code, needDig: isEmpty(code),
            home: sideOfCode(code)
          });
        }
      }
    }
    return {
      id: mapDef.id,
      name: mapDef.name,
      fa: mapDef.fa,
      Da: mapDef.Da || null,
      Aa: mapDef.Aa || null,
      Ta: mapDef.Ta || null,
      Ia: mapDef.Ia || null,
      Ca: mapDef.Ca || null,
      Ea: mapDef.Ea || null,
      Ra: mapDef.Ra || null,
      rows: rows,
      /** 展示用阿斗格：优先参考坐标，越界则用路径端点 */
      vipCell: function (side) {
        var p = side === 'enemy' ? (mapDef.Ta || mapDef.Ia) : (mapDef.Da || mapDef.Aa);
        if (p && p.x >= 0 && p.x < cols && p.y >= 0 && p.y < rows) {
          return { col: p.x, row: p.y };
        }
        var path = side === 'enemy' ? pathDown : pathUp;
        if (!path || !path.length) return { col: 0, row: 0 };
        var end = side === 'enemy' ? path[0] : path[path.length - 1];
        return { col: end.col, row: end.row };
      },
      cols: cols,
      tiles: tiles,
      path: pathDown,
      pathDown: pathDown,
      pathUp: pathUp,
      midRow: midRow,
      buildable: buildable,
      codeAt: function (col, row) {
        if (row < 0 || row >= rows || col < 0 || col >= cols) return null;
        return tiles[row][col];
      },
      homeOfCell: function (col, row) {
        return sideOfCode(this.codeAt(col, row));
      },
      /** @deprecated 用 homeOfCell；保留仅兼容旧调用 */
      homeOf: function (row) {
        return row < midRow ? 'enemy' : 'player';
      },
      canBuild: function (col, row, unlockedEmpty) {
        var code = this.codeAt(col, row);
        if (!code || isPath(code)) return false;
        if (isBuild(code)) return true;
        if (isEmpty(code)) return !!unlockedEmpty;
        return false;
      }
    };
  }

  function get(id) {
    var def = MAPS[id] || MAPS.julu;
    return compile(def);
  }

  return {
    MAPS: MAPS,
    get: get,
    compile: compile,
    isPath: isPath,
    isBuild: isBuild,
    isEmpty: isEmpty,
    isBlocked: isBlocked,
    sideOfCode: sideOfCode,
    soldierCodeFor: soldierCodeFor,
    farmCodesFor: farmCodesFor,
    buildPath: buildPath
  };
});
