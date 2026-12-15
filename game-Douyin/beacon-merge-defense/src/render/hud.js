/* HUD：顶部状态、手牌托盘、征兵/技能/广告、三条升级、波次进度、横幅 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../core/config.js'), require('./art.js'));
  else { root.BMD = root.BMD || {}; root.BMD.Hud = factory(root.BMD.Config, root.BMD.Art); }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, A) {
  'use strict';

  var L = C.LAYOUT;
  var P = A.P;

  function createHud() {
    var rects = {};

    function buttonBase(ctx, x, y, w, h, opts) {
      opts = opts || {};
      ctx.save();
      if (opts.pressed) ctx.globalAlpha = 0.82;
      if (opts.glow) {
        ctx.shadowColor = opts.glow;
        ctx.shadowBlur = 14;
      }
      A.roundRect(ctx, x, y, w, h, opts.r === undefined ? 10 : opts.r);
      var g = ctx.createLinearGradient(x, y, x, y + h);
      g.addColorStop(0, opts.top || '#6b4626');
      g.addColorStop(1, opts.bottom || '#3d2612');
      ctx.fillStyle = g;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = opts.border || 'rgba(240,220,180,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }

    // 顶部
    function drawTop(ctx, game, touch) {
      var top = 20;
      // 暂停：审计发现原热区 62x58 设计px（360pt 宽机型上约 31x29pt），低于 44pt 推荐值，已放大
      rects.pause = { x: 16, y: top - 8, w: 96, h: 88 };
      buttonBase(ctx, 16, top - 8, 96, 88, { pressed: touch.pause, r: 10 });
      ctx.fillStyle = 'rgba(250,240,214,0.92)';
      ctx.fillRect(52, top + 17, 10, 28);
      ctx.fillRect(70, top + 17, 10, 28);

      // 馒头（局内货币）
      rects.gold = { x: 124, y: top + 2, w: 158, h: 54 };
      A.roundRect(ctx, 124, top + 2, 158, 54, 12);
      ctx.fillStyle = 'rgba(43,33,24,0.8)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(240,220,180,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // 馒头图标
      var bx = 152, by = top + 29;
      var bg = ctx.createRadialGradient(bx - 4, by - 5, 2, bx, by, 18);
      bg.addColorStop(0, '#fffdf4');
      bg.addColorStop(1, '#d9c9a6');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.ellipse(bx, by, 17, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,95,60,0.5)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(bx - 6, by - 6);
      ctx.lineTo(bx + 4, by + 2);
      ctx.stroke();
      A.text(ctx, String(game.gold), 182, by + 1, 28, '#f7ecd2', { align: 'left' });

      // 波次
      A.text(ctx, '第 ' + game.wave.id + ' 波', 372, top + 22, 28, '#3b2a1a', { weight: '700' });
      A.text(ctx, game.wave.title + '  ·  ' + game.wave.id + '/' + C.WAVES.length, 372, top + 50, 15, 'rgba(59,42,26,0.75)');
      // 进度条
      var prog = game.waveProgress();
      var pct = prog.total ? prog.spawned / prog.total : 0;
      var pw = 180;
      ctx.fillStyle = 'rgba(43,33,24,0.18)';
      ctx.fillRect(372 - pw / 2, top + 66, pw, 6);
      ctx.fillStyle = P.seal;
      ctx.fillRect(372 - pw / 2, top + 66, pw * Math.min(1, pct), 6);

      // 命条（阿斗）
      var hearts = game.baseHp, maxH = game.baseMax;
      A.text(ctx, '阿斗', 500, top + 12, 15, 'rgba(59,42,26,0.85)', { align: 'left' });
      for (var i = 0; i < maxH; i++) {
        var hx2 = 508 + (i % 5) * 25;
        var hy2 = top + 38 + Math.floor(i / 5) * 22;
        ctx.beginPath();
        ctx.arc(hx2, hy2, 7.5, 0, Math.PI * 2);
        ctx.fillStyle = i < hearts ? '#c0392b' : 'rgba(43,33,24,0.18)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(43,33,24,0.4)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      rects.hearts = { x: 492, y: top, w: 220, h: 78 };
    }

    // 手牌托盘
    function drawTray(ctx, game, drag, touch) {
      var T = L.tray;
      // 营帐
      ctx.save();
      A.roundRect(ctx, 16, T.y - 2, 100, T.h + 4, 8);
      ctx.fillStyle = 'rgba(43,33,24,0.8)';
      ctx.fill();
      ctx.restore();
      // 帐顶
      ctx.save();
      ctx.fillStyle = P.seal;
      ctx.beginPath();
      ctx.moveTo(20, T.y + 26);
      ctx.lineTo(66, T.y + 6);
      ctx.lineTo(112, T.y + 26);
      ctx.closePath();
      ctx.fill();
      A.text(ctx, '营', 66, T.y + 46, 30, '#f7ecd2');
      A.text(ctx, '手牌', 66, T.y + 76, 12, 'rgba(247,236,210,0.7)', { weight: '400' });
      ctx.restore();

      rects.tray = [];
      for (var i = 0; i < T.count; i++) {
        var x = T.x + i * (T.slot + T.gap);
        var y = T.y;
        var p = game.tray[i];
        var dragging = drag && drag.active && drag.fromTray === i;
        rects.tray.push({ index: i, x: x, y: y, w: T.slot, h: T.h });
        // 稀有度直接落在牌面上：底色 + 描边 + 左上角「白/绿/蓝/橙」，
        // 汉字棋子没有立绘可换，这是唯一能在手牌托盘里一眼分档的地方。
        var rar = (p && p.kind === 'unit') ? C.RARITY[p.rarity || 0] : null;
        ctx.save();
        if (dragging) ctx.globalAlpha = 0.35;
        A.roundRect(ctx, x, y, T.slot, T.h, 8);
        ctx.fillStyle = p ? (rar ? rar.tile : 'rgba(250,241,219,0.98)') : 'rgba(255,249,233,0.2)';
        ctx.fill();
        ctx.strokeStyle = p ? (rar ? rar.color : 'rgba(43,33,24,0.42)') : 'rgba(43,33,24,0.2)';
        ctx.lineWidth = p ? (rar && p.rarity > 0 ? 2.8 : 2) : 1.5;
        if (!p) ctx.setLineDash([6, 5]);
        ctx.stroke();
        ctx.setLineDash([]);

        if (p) {
          var glyph, sub = '', subColor = P.seal;
          if (p.kind === 'unit') {
            glyph = C.UNITS[p.type].glyph;
            // 手牌上直接写职责：玩家在抽到牌的瞬间就知道它站哪、打什么
            var roleDef = C.ROLES[C.UNITS[p.type].role];
            sub = C.LEVELS.names[p.level - 1] + (roleDef ? '·' + roleDef.name : '');
            subColor = p.level >= 3 ? P.seal : 'rgba(43,33,24,0.6)';
          } else if (p.kind === 'shovel') {
            glyph = '铲'; sub = '开一格'; subColor = P.jade;
          } else {
            glyph = C.FRAGMENTS[p.frag].glyph; sub = '武将字牌'; subColor = '#8a6420';
          }
          A.text(ctx, glyph, x + T.slot / 2, y + 36, 40, P.ink, { stroke: 'rgba(255,250,235,0.7)', strokeWidth: 3 });
          A.text(ctx, sub, x + T.slot / 2, y + 70, 12, subColor, { weight: '400' });
          if (rar && p.rarity > 0) {
            A.text(ctx, rar.name, x + 12, y + 12, 11, rar.color, { weight: '700' });
            ctx.fillStyle = rar.color;
            ctx.fillRect(x + 7, y + T.h - 5, T.slot - 14, 2.6);
          }
          if (p.kind === 'unit' && p.level > 1) {
            ctx.beginPath();
            ctx.fillStyle = P.seal;
            ctx.arc(x + T.slot - 16, y + 16, 11, 0, Math.PI * 2);
            ctx.fill();
            A.text(ctx, String(p.level), x + T.slot - 16, y + 17, 14, '#fff3dc');
          }
        } else {
          A.text(ctx, '空', x + T.slot / 2, y + T.h / 2, 22, 'rgba(240,230,205,0.4)', { weight: '400' });
        }
        ctx.restore();
      }
    }

    // 征兵 / 技能 / 广告
    function drawActions(ctx, game, touch) {
      var Ac = L.action;
      var cost = game.recruitCost();
      var can = game.gold >= cost && game.freeSlot() >= 0;
      rects.recruit = { x: Ac.recruit.x, y: Ac.recruit.y, w: Ac.recruit.w, h: Ac.recruit.h };
      buttonBase(ctx, Ac.recruit.x, Ac.recruit.y, Ac.recruit.w, Ac.recruit.h, {
        pressed: touch.recruit,
        top: can ? '#8d5a2c' : '#5a5147',
        bottom: can ? '#4c2c12' : '#3a342c',
        border: can ? 'rgba(255,226,170,0.65)' : 'rgba(200,190,170,0.25)',
        r: 14
      });
      A.text(ctx, '征 兵', Ac.recruit.x + Ac.recruit.w / 2, Ac.recruit.y + 38, 34, can ? '#ffe9bd' : 'rgba(235,225,205,0.55)', {
        stroke: 'rgba(40,22,8,0.6)', strokeWidth: 4
      });
      // 费用
      ctx.beginPath();
      ctx.fillStyle = 'rgba(255,250,235,0.9)';
      ctx.ellipse(Ac.recruit.x + Ac.recruit.w / 2 - 22, Ac.recruit.y + 74, 12, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      A.text(ctx, String(cost), Ac.recruit.x + Ac.recruit.w / 2 + 6, Ac.recruit.y + 75, 20, can ? '#ffe9bd' : 'rgba(235,225,205,0.5)');

      // 技能
      var s = Ac.skill;
      rects.skill = { x: s.x - s.r, y: s.y - s.r, w: s.r * 2, h: s.r * 2, cx: s.x, cy: s.y, r: s.r };
      var ready = game.skillCd <= 0;
      ctx.save();
      if (touch.skill) ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      var sg = ctx.createRadialGradient(s.x - 7, s.y - 9, 4, s.x, s.y, s.r);
      sg.addColorStop(0, ready ? '#d8603a' : '#5b5148');
      sg.addColorStop(1, ready ? '#8b2c1d' : '#3b352d');
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.strokeStyle = ready ? 'rgba(255,224,170,0.8)' : 'rgba(220,205,180,0.3)';
      ctx.lineWidth = 3;
      ctx.stroke();
      A.text(ctx, '火', s.x, s.y - 4, 40, ready ? '#ffe9bd' : 'rgba(235,225,205,0.55)');
      A.text(ctx, '烽火', s.x, s.y + 28, 13, ready ? 'rgba(255,233,189,0.9)' : 'rgba(235,225,205,0.45)');
      if (!ready) {
        var k = 1 - game.skillCd / C.SKILL.cd;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r - 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
        ctx.strokeStyle = 'rgba(255,200,120,0.85)';
        ctx.lineWidth = 5;
        ctx.stroke();
        A.text(ctx, Math.ceil(game.skillCd) + 's', s.x, s.y + s.r + 12, 14, 'rgba(59,42,26,0.8)');
      }
      ctx.restore();

      // Mock 广告补给
      var ad = Ac.ad;
      rects.ad = { x: ad.x - ad.r, y: ad.y - ad.r, w: ad.r * 2, h: ad.r * 2, cx: ad.x, cy: ad.y, r: ad.r };
      ctx.save();
      if (touch.ad) ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(ad.x, ad.y, ad.r, 0, Math.PI * 2);
      ctx.fillStyle = game.adSupplyUsed ? 'rgba(70,62,52,0.75)' : 'rgba(63,111,90,0.92)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(230,245,220,0.4)';
      ctx.lineWidth = 2;
      ctx.stroke();
      A.text(ctx, game.adSupplyUsed ? '已领' : '补给', ad.x, ad.y - 6, 17, '#eef7e6');
      A.text(ctx, 'Mock', ad.x, ad.y + 18, 11, 'rgba(238,247,230,0.75)', { weight: '400' });
      ctx.restore();
    }

    // 三条升级
    function drawUpgrades(ctx, game, touch) {
      var U = L.upgrades;
      var total = C.UPGRADES.length * U.w + (C.UPGRADES.length - 1) * U.gap;
      var startX = (C.VIEW.w - total) / 2;
      rects.upgrades = [];
      C.UPGRADES.forEach(function (def, i) {
        var x = startX + i * (U.w + U.gap);
        var y = U.y;
        var lv = game.passive[def.key] || 0;
        var maxed = lv >= def.max;
        var cost = maxed ? 0 : def.cost[lv];
        var canBuy = !maxed && game.merit >= cost;
        rects.upgrades.push({ key: def.key, x: x, y: y, w: U.w, h: U.h });

        ctx.save();
        if (touch.upgrade === def.key) ctx.globalAlpha = 0.85;
        A.roundRect(ctx, x, y, U.w, U.h, 10);
        var g = ctx.createLinearGradient(x, y, x, y + U.h);
        g.addColorStop(0, maxed ? 'rgba(120,104,78,0.9)' : 'rgba(246,236,212,0.95)');
        g.addColorStop(1, maxed ? 'rgba(84,72,54,0.9)' : 'rgba(224,208,174,0.95)');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = canBuy ? 'rgba(168,52,42,0.8)' : 'rgba(43,33,24,0.35)';
        ctx.lineWidth = canBuy ? 2.5 : 1.5;
        ctx.stroke();

        A.text(ctx, def.glyph, x + 34, y + 40, 34, maxed ? '#e8dcc0' : P.ink);
        A.text(ctx, def.name, x + 64, y + 26, 19, maxed ? '#f0e5cc' : P.ink, { align: 'left' });
        A.text(ctx, def.desc, x + 64, y + 48, 11, maxed ? 'rgba(240,229,204,0.7)' : 'rgba(43,33,24,0.62)', { align: 'left', weight: '400' });
        // 等级点
        for (var k = 0; k < def.max; k++) {
          ctx.beginPath();
          ctx.arc(x + 18 + k * 13, y + U.h - 15, 4.2, 0, Math.PI * 2);
          ctx.fillStyle = k < lv ? P.seal : 'rgba(43,33,24,0.22)';
          ctx.fill();
        }
        // 军功花费
        if (!maxed) {
          A.roundRect(ctx, x + U.w - 52, y + U.h - 30, 44, 22, 6);
          ctx.fillStyle = canBuy ? 'rgba(168,52,42,0.9)' : 'rgba(43,33,24,0.3)';
          ctx.fill();
          A.text(ctx, cost + '功', x + U.w - 30, y + U.h - 19, 13, '#fff1d6');
        } else {
          A.text(ctx, '已满', x + U.w - 30, y + U.h - 18, 13, '#f0e5cc');
        }
        ctx.restore();
      });
    }

    // 底部：波次点 / 军功 / 分数 / 提示
    function drawFooter(ctx, game, hint) {
      var F = L.footer;
      var n = C.WAVES.length;
      var gap = 22;
      var startX = (C.VIEW.w - (n - 1) * gap) / 2;
      for (var i = 0; i < n; i++) {
        var x = startX + i * gap;
        var done = i < game.wavesCleared;
        var cur = i === game.waveIndex;
        ctx.beginPath();
        ctx.arc(x, F.y + 14, cur ? 7 : 5, 0, Math.PI * 2);
        ctx.fillStyle = done ? P.jade : (cur ? P.seal : 'rgba(43,33,24,0.24)');
        ctx.fill();
        if (cur) {
          ctx.strokeStyle = 'rgba(168,52,42,0.5)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(x, F.y + 14, 11, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      A.text(ctx, '军功 ' + game.merit, 92, F.y + 16, 16, '#6b4b1f');
      A.text(ctx, '分数 ' + game.score, C.VIEW.w - 92, F.y + 16, 16, '#6b4a1f');

      var tip = hint || game.wave.tip;
      if (tip) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        A.roundRect(ctx, 150, F.y + 36, 420, 38, 8);
        ctx.fillStyle = 'rgba(43,33,24,0.12)';
        ctx.fill();
        A.text(ctx, tip, 360, F.y + 55, 15, '#4a3520', { weight: '400' });
        ctx.restore();
      }
      A.text(ctx, '单指拖动布阵 · 双指点击暂停', 360, F.y + 94, 13, 'rgba(60,42,26,0.55)', { weight: '400' });
    }

    function drawBanner(ctx, banner, time) {
      if (!banner) return;
      var k = 1 - banner.life / banner.maxLife;
      var slide = k < 0.18 ? (k / 0.18) : 1;
      var fade = banner.life < 0.4 ? banner.life / 0.4 : 1;
      ctx.save();
      ctx.globalAlpha = fade;
      var bw = 420, bh = 96;
      var x = 360 - bw / 2;
      var y = 300 - (1 - slide) * 40;
      ctx.translate(360, y + bh / 2);
      ctx.scale(0.9 + slide * 0.1, 0.9 + slide * 0.1);
      ctx.translate(-360, -(y + bh / 2));
      // 墨带
      ctx.beginPath();
      ctx.moveTo(x - 10, y + 12);
      ctx.quadraticCurveTo(360, y - 12, x + bw + 10, y + 12);
      ctx.lineTo(x + bw + 10, y + bh - 12);
      ctx.quadraticCurveTo(360, y + bh + 12, x - 10, y + bh - 12);
      ctx.closePath();
      ctx.fillStyle = 'rgba(43,33,24,0.82)';
      ctx.fill();
      A.text(ctx, banner.text, 360, y + bh / 2 - 8, 40, '#ffe9bd', { stroke: 'rgba(30,16,8,0.7)', strokeWidth: 5 });
      if (banner.sub) A.text(ctx, banner.sub, 360, y + bh / 2 + 30, 16, 'rgba(255,233,189,0.8)', { weight: '400' });
      ctx.restore();
    }

    function drawHint(ctx, hint) {
      if (!hint) return;
      ctx.save();
      ctx.globalAlpha = Math.min(1, hint.t * 2);
      var w = Math.max(220, A.measure(ctx, hint.text, 16) + 48);
      A.roundRect(ctx, 360 - w / 2, 742, w, 40, 20);
      ctx.fillStyle = 'rgba(168,52,42,0.92)';
      ctx.fill();
      A.text(ctx, hint.text, 360, 763, 16, '#fff4e0', { weight: '400' });
      ctx.restore();
    }

    return {
      drawTop: drawTop, drawTray: drawTray, drawActions: drawActions,
      drawUpgrades: drawUpgrades, drawFooter: drawFooter, drawBanner: drawBanner,
      drawHint: drawHint, rects: rects, buttonBase: buttonBase
    };
  }

  return { create: createHud };
});
