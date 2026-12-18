;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('../core/config.js'), require('../core/rules.js'), require('../core/maps.js'), require('./art.js')
    );
  } else {
    root.BD = root.BD || {};
    root.BD.World = factory(root.BD.Config, root.BD.Rules, root.BD.Maps, root.BD.Art);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, R, Maps, A) {
  'use strict';

  function create() {
    function drawInkBackdrop(ctx, B, map, cell) {
      // 水墨远山感（程序化，非参考贴图）
      var x0 = B.x - 8, y0 = B.y - 8;
      var bw = map.cols * cell + 16, bh = map.rows * cell + 16;
      var g = ctx.createLinearGradient(0, y0, 0, y0 + bh);
      g.addColorStop(0, '#e5d6b4');
      g.addColorStop(0.55, '#d4c29a');
      g.addColorStop(1, '#cbb889');
      ctx.fillStyle = g;
      ctx.fillRect(x0, y0, bw, bh);
      ctx.globalAlpha = 0.12;
      ctx.fillStyle = '#3a3020';
      for (var i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.ellipse(x0 + bw * (0.15 + i * 0.18), y0 + 36 + (i % 2) * 10, 70, 18, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function drawPathCell(ctx, x, y, cell) {
      ctx.fillStyle = '#7a5a32';
      ctx.fillRect(x + 1, y + 1, cell - 2, cell - 2);
      // 石径块面
      ctx.fillStyle = 'rgba(55,38,18,0.35)';
      ctx.fillRect(x + 3, y + 3, cell / 2 - 4, cell / 2 - 4);
      ctx.fillRect(x + cell / 2 + 1, y + cell / 2 + 1, cell / 2 - 4, cell / 2 - 4);
      ctx.strokeStyle = 'rgba(30,20,10,0.4)';
      ctx.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3);
      // 路缘
      ctx.fillStyle = 'rgba(40,28,16,0.5)';
      ctx.fillRect(x + 1, y + 1, cell - 2, 2);
      ctx.fillRect(x + 1, y + cell - 3, cell - 2, 2);
    }

    function draw(ctx, game) {
      var map = game.map;
      var B = C.LAYOUT.board;
      var cell = B.cell;
      var r, c, code, x, y;

      drawInkBackdrop(ctx, B, map, cell);

      for (r = 0; r < map.rows; r++) {
        for (c = 0; c < map.cols; c++) {
          code = map.tiles[r][c];
          x = B.x + c * cell;
          y = B.y + r * cell;
          if (Maps.isPath(code)) {
            drawPathCell(ctx, x, y, cell);
          } else if (Maps.isBuild(code)) {
            ctx.fillStyle = 'rgba(72,140,72,0.42)';
            ctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);
            ctx.strokeStyle = 'rgba(255,255,255,0.35)';
            ctx.strokeRect(x + 3.5, y + 3.5, cell - 7, cell - 7);
          } else if (Maps.isEmpty(code)) {
            var unlocked = game.unlockedEmpty[R.idx(c, r)];
            ctx.fillStyle = unlocked ? 'rgba(72,130,72,0.3)' : 'rgba(210,198,168,0.4)';
            ctx.fillRect(x + 4, y + 4, cell - 8, cell - 8);
          } else {
            ctx.fillStyle = 'rgba(55,48,40,0.5)';
            ctx.fillRect(x + 5, y + 5, cell - 10, cell - 10);
          }
        }
      }

      // 道路中心折线（强化「可走」）
      var path = map.path;
      if (path.length > 1) {
        ctx.strokeStyle = 'rgba(245,220,150,0.4)';
        ctx.lineWidth = 3;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        for (var p = 0; p < path.length; p++) {
          var pc = R.cellCenter(path[p].col, path[p].row);
          if (p === 0) ctx.moveTo(pc.x, pc.y);
          else ctx.lineTo(pc.x, pc.y);
        }
        ctx.stroke();
      }

      // 阿斗锚点：map.vipCell（Da/Ta，越界则路径端）
      var ev = map.vipCell('enemy');
      var pv = map.vipCell('player');
      var enemyGate = R.cellCenter(ev.col, ev.row);
      var myGate = R.cellCenter(pv.col, pv.row);
      // 越界 Da 画在板外下方
      if (map.Da && (map.Da.y < 0 || map.Da.y >= map.rows)) {
        myGate = { x: B.x + map.Da.x * cell + cell / 2, y: B.y + map.rows * cell + 18 };
      }
      ctx.textAlign = 'center';
      ctx.font = 'bold 12px "Songti SC", serif';
      ctx.fillStyle = '#e74c3c';
      ctx.fillText('对方阿斗♥' + game.enemyHp, enemyGate.x, enemyGate.y - cell * 0.38);
      ctx.fillStyle = '#27ae60';
      ctx.fillText('我方阿斗♥' + game.playerHp, myGate.x, myGate.y + (map.Da && map.Da.y >= map.rows ? 0 : cell * 0.42));
      ctx.font = '11px "Songti SC", serif';
      ctx.textAlign = 'left';
      if (game.buffs && game.buffs.fogT > 0) {
        ctx.fillStyle = 'rgba(20,16,12,' + Math.min(0.55, 0.25 + game.buffs.fogT * 0.08) + ')';
        ctx.fillRect(B.x, B.y, map.cols * cell, map.rows * cell);
      }
      ctx.fillStyle = 'rgba(40,30,20,0.7)';
      ctx.fillText('Ci/Fi/Boss技·士兵仅1_0·先破阿斗负', B.x, B.y + map.rows * cell + 36);

      for (var ui = 0; ui < game.board.length; ui++) {
        var u = game.board[ui];
        if (!u) continue;
        var def = C.UNITS[u.type] || (C.GENERALS && C.GENERALS[u.type]);
        var accent = u.side === 'enemy' ? '#922b21' : (def && def.accent ? def.accent : (u.kind === 'general' ? '#6b4c9a' : '#333'));
        A.glyphTile(ctx, B.x + u.col * cell + 4, B.y + u.row * cell + 4, cell - 8,
          def ? def.glyph : '?', accent, u.level);
      }

      for (var ei = 0; ei < game.enemies.length; ei++) {
        var en = game.enemies[ei];
        // 路上走的「字卒」更接近参考汉字单位感
        ctx.fillStyle = en.owner === 'player' ? '#d5f5e3' : '#fadbd8';
        roundSoft(ctx, en.x - 16, en.y - 16, 32, 32, 6);
        ctx.fill();
        ctx.strokeStyle = en.owner === 'player' ? '#1e8449' : '#922b21';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#2a2218';
        ctx.font = 'bold 16px "Songti SC", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(en.glyph || '卒', en.x, en.y);
        var bw = 28, ratio = Math.max(0, en.hp / en.maxHp);
        ctx.fillStyle = '#222';
        ctx.fillRect(en.x - bw / 2, en.y - 24, bw, 3);
        ctx.fillStyle = '#c44';
        ctx.fillRect(en.x - bw / 2, en.y - 24, bw * ratio, 3);
      }
    }

    function roundSoft(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r);
      ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r);
      ctx.arcTo(x, y, x + w, y, r);
      ctx.closePath();
    }

    return { draw: draw };
  }

  return { create: create };
});
