;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../core/config.js'), require('../core/rules.js'), require('./art.js'));
  } else {
    root.BD = root.BD || {};
    root.BD.Hud = factory(root.BD.Config, root.BD.Rules, root.BD.Art);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, R, A) {
  'use strict';

  function create() {
    function draw(ctx, game, meta, extra) {
      extra = extra || {};
      var W = C.VIEW.w;
      var H = C.VIEW.h;
      var hudH = C.LAYOUT.hud.h;

      // —— 顶栏（贴顶，参考：暂停 / 资源 / 波次）——
      ctx.fillStyle = 'rgba(36,26,16,0.82)';
      ctx.fillRect(0, 0, W, hudH);

      var pz = C.LAYOUT.action.pause;
      ctx.beginPath();
      ctx.arc(pz.x, pz.y, pz.r, 0, Math.PI * 2);
      ctx.fillStyle = '#5a4030';
      ctx.fill();
      ctx.strokeStyle = A.P.gold;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#f5ead2';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Ⅱ', pz.x, pz.y);

      ctx.fillStyle = '#f5ead2';
      ctx.font = 'bold 22px "Songti SC", serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('馒头 ' + Math.floor(game.gold), 96, 36);
      ctx.font = '15px "Songti SC", serif';
      ctx.fillStyle = '#7dcea0';
      ctx.fillText('我 ♥' + game.playerHp + '/' + game.playerMax, 96, 68);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#f5ead2';
      ctx.font = 'bold 24px "Songti SC", serif';
      var mapName = (game.map && game.map.name) || '';
      ctx.fillText(mapName + ' · 守塔对战', W / 2, 36);
      ctx.font = '14px "Songti SC", serif';
      ctx.fillStyle = 'rgba(245,234,210,0.8)';
      ctx.fillText((game.mode === 'pvp' ? '联机' : '人机') + ' · 先失守者负' + (game.wave ? (' ·' + game.wave.id + '波') : ''), W / 2, 66);

      ctx.textAlign = 'right';
      ctx.font = '15px "Songti SC", serif';
      ctx.fillStyle = '#e74c3c';
      ctx.fillText('敌 ♥' + game.enemyHp + '/' + game.enemyMax, W - 16, 36);
      ctx.fillStyle = 'rgba(245,234,210,0.75)';
      ctx.fillText('击破 ' + game.kills, W - 16, 66);
      if (extra.roomCode) {
        ctx.font = '12px "Songti SC", serif';
        ctx.fillText('房' + extra.roomCode, W - 16, 88);
      }

      // —— 底栏背景：从棋盘下方一直铺到屏幕底（消除留白）——
      var panelY = C.LAYOUT.panelFrom != null ? C.LAYOUT.panelFrom : (C.LAYOUT.tray.y - 16);
      ctx.fillStyle = 'rgba(42,30,20,0.90)';
      ctx.fillRect(0, panelY, W, H - panelY);
      ctx.strokeStyle = 'rgba(196,163,90,0.35)';
      ctx.beginPath();
      ctx.moveTo(0, panelY + 0.5);
      ctx.lineTo(W, panelY + 0.5);
      ctx.stroke();

      // 营帐（参考左侧「营」）
      var camp = C.LAYOUT.tray.camp;
      var T = C.LAYOUT.tray;
      if (camp) {
        A.roundRect(ctx, camp.x, T.y, camp.w, T.h, 10);
        ctx.fillStyle = '#6a4a28';
        ctx.fill();
        ctx.fillStyle = '#f5ead2';
        ctx.font = 'bold 28px "Songti SC", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('营', camp.x + camp.w / 2, T.y + T.h / 2 - 10);
        ctx.font = '11px "Songti SC", serif';
        ctx.fillText('回收', camp.x + camp.w / 2, T.y + T.h / 2 + 14);
      }

      // 征召栏
      for (var i = 0; i < T.count; i++) {
        var x = T.x + i * (T.slot + T.gap);
        var y = T.y;
        A.roundRect(ctx, x, y, T.slot, T.h, 10);
        ctx.fillStyle = extra.selectedTray === i ? 'rgba(168,52,42,0.35)' : 'rgba(245,234,210,0.12)';
        ctx.fill();
        ctx.strokeStyle = extra.selectedTray === i ? A.P.cinnabar : 'rgba(245,234,210,0.35)';
        ctx.lineWidth = extra.selectedTray === i ? 3 : 1.5;
        ctx.stroke();
        var p = game.tray[i];
        if (p) {
          var def = C.UNITS[p.type] || (C.GENERALS && C.GENERALS[p.type]);
          var glyph = def ? def.glyph : '?';
          var accent = def && def.accent ? def.accent : (p.kind === 'general' ? '#6b4c9a' : '#333');
          A.glyphTile(ctx, x + 8, y + 8, T.slot - 16, glyph, accent, p.level);
        }
      }

      // 征召主按钮（贴底大按钮，拇指区）
      var cost = R.recruitCostRef(game.recruitCount);
      var ar = C.LAYOUT.action.recruit;
      var empty = 0;
      for (var ti = 0; ti < T.count; ti++) if (!game.tray[ti]) empty++;
      A.sealBtn(ctx, ar.x, ar.y, ar.w, ar.h, '征兵 ' + cost + (empty ? (' ·补' + empty) : ''), game.gold >= cost && empty > 0);

      // 道具
      var act = game.props.active || [];
      for (var a = 0; a < act.length; a++) {
        var key = act[a];
        var pr = C.PROPS[key];
        var cx = a === 0 ? C.LAYOUT.action.prop0.x : C.LAYOUT.action.prop1.x;
        var cy = C.LAYOUT.action.prop0.y;
        var r = C.LAYOUT.action.prop0.r;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = (game.props.uses[key] > 0) ? A.P.sky : '#555';
        ctx.fill();
        ctx.strokeStyle = A.P.gold;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 22px "Songti SC", serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(pr ? pr.glyph : '?', cx, cy);
      }

      if (game.hint) {
        ctx.fillStyle = A.P.cinnabar;
        ctx.font = '20px "Songti SC", serif';
        ctx.textAlign = 'center';
        ctx.fillText(game.hint, W / 2, panelY - 18);
      }

      return {
        recruit: ar,
        prop0: { cx: C.LAYOUT.action.prop0.x, cy: C.LAYOUT.action.prop0.y, r: C.LAYOUT.action.prop0.r, key: act[0] },
        prop1: { cx: C.LAYOUT.action.prop1.x, cy: C.LAYOUT.action.prop1.y, r: C.LAYOUT.action.prop1.r, key: act[1] },
        pause: { cx: pz.x, cy: pz.y, r: pz.r },
        tray: T
      };
    }

    return { draw: draw };
  }

  return { create: create };
});
