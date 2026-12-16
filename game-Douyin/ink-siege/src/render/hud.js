/**
 * 战斗 HUD：多势力城池计分、倒计时、墨条、3 张手牌、队列、暂停/重整、选中提示。
 * 几何布局同时供绘制与点击命中使用，保证「看到的」和「点到的」一致。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pen.js'), require('./units.js'), require('./field.js'), require('../core/config.js'));
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Hud = factory(root.InkSiege.Pen, root.InkSiege.Units, root.InkSiege.Field, root.InkSiege.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Pen, Units, Field, Config) {
  'use strict';

  var RULE = Config.RULE;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function fcolor(fid) { return Config.FACTION_COLORS[fid] || '#1e1a17'; }

  function buildLayout(w, h, safeTop, safeBottom, level, map, cam) {
    var lay = Field.layout(w, h, safeTop, safeBottom, map, cam);
    var bar = lay.bar;
    var topY = Math.max(26, safeTop || 0) + 27;
    var pauseR = clamp(bar.h * 0.2, 15, 20);
    var refreshR = pauseR + 2;
    var pause = { x: 28, y: bar.y + bar.h * 0.56, r: pauseR };
    var refresh = { x: w - 30, y: bar.y + bar.h * 0.54, r: refreshR };
    var areaX = pause.x + pauseR + 12;
    var areaR = refresh.x - refreshR - 12;
    var gap = Math.max(5, (areaR - areaX) * 0.035);
    // 手牌：卡片高度按屏高 15% 封顶（旧版底部纸带占 17% 屏高，压缩到 12.5%）
    var cardH = Math.min(bar.h - 22, h * 0.15);
    var cardW = clamp(cardH * 0.84, 50, 96);
    cardW = Math.min(cardW, (areaR - areaX - gap * 2) / 3);
    var cardsY = bar.y + bar.h - cardH - 5;
    var cards = [];
    for (var i = 0; i < 3; i++) {
      cards.push({ x: areaX + (cardW + gap) * i, y: cardsY, w: cardW, h: cardH });
    }
    return {
      w: w, h: h,
      field: lay,
      bar: bar,
      top: topY,
      timer: { x: w / 2, y: topY - 10 },
      score: { x: w / 2, y: topY + 12 },
      our: { x: 38, y: topY, r: 22 },
      fear: { x: w - 52, y: topY, r: 6 },
      cards: cards,
      pause: pause,
      refresh: refresh,
      ink: { x: areaX, y: bar.y + 6, w: Math.max(60, areaR - areaX), h: 7 },
      queue: { x: pause.x, y: bar.y + 8, r: 3.2, gap: 10 },
      selectText: { x: w / 2, y: bar.y - 18 },
      tutorial: { x: 8, y: lay.field.y + 6, w: 104, h: 24 },
      level: level
    };
  }

  function hit(lay, x, y) {
    if (Math.abs(x - lay.pause.x) < lay.pause.r + 10 && Math.abs(y - lay.pause.y) < lay.pause.r + 14) {
      return { type: 'pause' };
    }
    if (Math.abs(x - lay.refresh.x) < lay.refresh.r + 10 && Math.abs(y - lay.refresh.y) < lay.refresh.r + 14) {
      return { type: 'refresh' };
    }
    for (var i = 0; i < lay.cards.length; i++) {
      var c = lay.cards[i];
      if (x >= c.x - 6 && x <= c.x + c.w + 6 && y >= c.y - 8 && y <= c.y + c.h + 10) {
        return { type: 'card', index: i };
      }
    }
    if (Field.inField(lay.field, x, y) && y < lay.bar.y - 2) return { type: 'field' };
    return null;
  }

  function factionChip(ctx, opts) {
    var x = opts.x, y = opts.y, r = opts.r;
    var color = fcolor(opts.id);
    ctx.save();
    // 底
    ctx.fillStyle = '#efe9dc';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    // 墨饼
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r - 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    Pen.text(ctx, opts.short || '', x, y + 0.5, r * 0.9, '#f5ecda', 'center', 'middle', 'bold');
    if (opts.sub) Pen.text(ctx, opts.sub, x, y + r + 11, 10, color, 'center', 'middle', 'bold', true);
  }

  function circularButton(ctx, opts) {
    var x = opts.x, y = opts.y, r = opts.r;
    ctx.save();
    ctx.globalAlpha = opts.dim ? 0.45 : 1;
    ctx.fillStyle = opts.fill || '#efe7d6';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = opts.color || '#2b2620';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.globalAlpha *= 0.35;
    ctx.beginPath();
    ctx.arc(x, y, r - 3.5, 0, Math.PI * 2);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = opts.dim ? 0.45 : 1;
    ctx.strokeStyle = opts.color || '#2b2620';
    ctx.fillStyle = opts.color || '#2b2620';
    if (opts.icon === 'pause') {
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x - 4, y - 7);
      ctx.lineTo(x - 4, y + 7);
      ctx.moveTo(x + 4, y - 7);
      ctx.lineTo(x + 4, y + 7);
      ctx.stroke();
    } else if (opts.icon === 'refresh') {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 8, -0.4, Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 6, y - 9);
      ctx.lineTo(x + 11, y - 4);
      ctx.lineTo(x + 4, y - 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  function announce(ctx, lay, ann) {
    if (!ann) return;
    var k = ann.age / ann.life;
    var alpha = k < 0.15 ? k / 0.15 : (k > 0.75 ? (1 - k) / 0.25 : 1);
    var y = lay.field.field.y + 62 + (1 - alpha) * -8;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    var w = Math.min(lay.w * 0.72, 270);
    Pen.inkBanner(ctx, lay.w / 2 - w / 2, y - 18, w, 36, 'ann' + ann.text, 0.86);
    Pen.text(ctx, ann.text, lay.w / 2, y + 1, 17, '#f3e9d6', 'center', 'middle', 'bold');
    if (ann.sub) Pen.text(ctx, ann.sub, lay.w / 2, y + 27, 11, '#4a4238', 'center', 'middle', 'bold', true);
    ctx.restore();
  }

  function render(ctx, sim, lay, opts) {
    opts = opts || {};
    var bar = lay.bar;
    var me = sim.factions[0];

    // 底部纸带
    ctx.save();
    var g = ctx.createLinearGradient(0, bar.y, 0, bar.y + bar.h);
    g.addColorStop(0, 'rgba(240,232,216,0.96)');
    g.addColorStop(1, 'rgba(222,212,193,0.98)');
    ctx.fillStyle = g;
    ctx.fillRect(0, bar.y, bar.w, bar.h);
    ctx.strokeStyle = 'rgba(44,37,30,0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, bar.y + 0.5);
    ctx.lineTo(bar.w, bar.y + 0.5);
    ctx.stroke();
    ctx.restore();

    // 手牌（3 张，用掉一张补一张）
    var handDefs = sim.handDefs(0);
    for (var i = 0; i < 3; i++) {
      var c = lay.cards[i];
      var def = handDefs[i];
      if (!def) {
        ctx.save();
        ctx.strokeStyle = 'rgba(60,52,42,0.35)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(c.x, c.y, c.w, c.h);
        ctx.restore();
        continue;
      }
      var affordable = me.ink + 1e-6 >= def.cost;
      var dragging = opts.dragging && opts.dragging.index === i;
      Units.card(ctx, {
        card: def, x: c.x, y: c.y, w: c.w, h: c.h,
        dim: dragging ? 0.55 : (affordable ? 0 : 0.42),
        selected: opts.selectedIndex === i
      });
      if (!affordable) {
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = '#2b2620';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(c.x + 6, c.y + c.h - 6);
        ctx.lineTo(c.x + c.w - 6, c.y + 6);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 墨条
    var ink = lay.ink;
    Pen.text(ctx, '墨', ink.x - 9, ink.y + ink.h / 2, 11, '#2b2620', 'center', 'middle', 'bold');
    ctx.save();
    ctx.fillStyle = 'rgba(40,34,28,0.18)';
    ctx.fillRect(ink.x, ink.y, ink.w, ink.h);
    var ratio = me.ink / me.maxInk;
    var ig = ctx.createLinearGradient(ink.x, 0, ink.x + ink.w, 0);
    ig.addColorStop(0, '#23201c');
    ig.addColorStop(1, '#4c463c');
    ctx.fillStyle = ig;
    ctx.fillRect(ink.x, ink.y, ink.w * ratio, ink.h);
    ctx.globalAlpha = 0.5;
    ctx.strokeStyle = '#efe7d6';
    ctx.lineWidth = 1;
    for (var t = 1; t < 10; t++) {
      var tx = ink.x + ink.w * t / 10;
      ctx.beginPath();
      ctx.moveTo(tx, ink.y + 1);
      ctx.lineTo(tx, ink.y + ink.h - 1);
      ctx.stroke();
    }
    ctx.restore();
    Pen.text(ctx, me.ink.toFixed(1), ink.x + ink.w + 12, ink.y + ink.h / 2, 11, '#2b2620', 'left', 'middle', 'bold', true);

    // 队列
    for (var q = 0; q < RULE.queueMax; q++) {
      var qx = lay.queue.x + (q - (RULE.queueMax - 1) / 2) * lay.queue.gap;
      var filled = q < me.queue.length;
      ctx.save();
      ctx.globalAlpha = filled ? 0.9 : 0.3;
      ctx.fillStyle = filled ? '#2f6f8f' : '#7d7466';
      ctx.beginPath();
      ctx.arc(qx, lay.queue.y + 2, lay.queue.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    circularButton(ctx, { x: lay.pause.x, y: lay.pause.y, r: lay.pause.r, icon: 'pause' });
    circularButton(ctx, {
      x: lay.refresh.x, y: lay.refresh.y, r: lay.refresh.r, icon: 'refresh',
      dim: me.ink < RULE.refreshCost
    });

    // 顶部：我方城池数 + 敌势
    factionChip(ctx, { x: lay.our.x, y: lay.our.y, r: lay.our.r, id: 0, short: '我', sub: '城 ' + me.cityCount });
    var ai = [];
    for (var f = 1; f < sim.factions.length; f++) ai.push(sim.factions[f]);
    var ax = lay.w - 24;
    for (var a = 0; a < ai.length; a++) {
      var fac = ai[a];
      ctx.save();
      ctx.globalAlpha = fac.alive ? 1 : 0.3;
      ctx.fillStyle = fcolor(fac.id);
      ctx.beginPath();
      ctx.arc(ax, lay.our.y - 4, lay.fear.r + 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      Pen.text(ctx, String(fac.cityCount), ax, lay.our.y + 11, 10, '#3b352d', 'center', 'middle', 'bold', true);
      ax -= (lay.fear.r * 2 + 14);
    }

    // 倒计时
    var left = Math.max(0, sim.duration - sim.t);
    var mm = Math.floor(left / 60);
    var ss = Math.floor(left % 60);
    Pen.text(ctx, mm + ':' + (ss < 10 ? '0' + ss : ss), lay.timer.x, lay.timer.y, 20, '#2b2620', 'center', 'middle', 'bold', true);
    Pen.text(ctx, sim.map.name + ' · ' + sim.players + ' 人', lay.score.x, lay.score.y, 10, '#4a4238', 'center', 'middle', 'bold', true);

    // 决战提示 + 结算规则预告（最后 60 秒起明确写出时间到按什么判）
    if (sim.finalPhase) {
      Pen.text(ctx, '决战', lay.timer.x, lay.timer.y - 20, 9, '#a5352c', 'center', 'middle', 'bold', true);
    }
    if (left <= 60) {
      ctx.save();
      ctx.globalAlpha = 0.92;
      var rw = Math.min(lay.w * 0.62, 214);
      Pen.inkBanner(ctx, lay.w / 2 - rw / 2, lay.score.y + 7, rw, 15, 'verdict', 0.72);
      Pen.text(ctx, '时间到：城数 → 人口 → 破城', lay.w / 2, lay.score.y + 14.5, 9, '#f3e9d6', 'center', 'middle', 'bold', true);
      ctx.restore();
    }

    // 视野缩略图：放大过的密图才有，提示「拖空地移视野」
    var view = lay.field.cam;
    if (view && view.pannable && view.bbox) {
      var bb = view.bbox;
      var mw = 46, mh = 46 * ((bb.y1 - bb.y0 + 20) / Math.max(1, bb.x1 - bb.x0 + 20));
      mh = clamp(mh, 26, 58);
      var mx = lay.field.field.x + lay.field.field.w - mw - 8;
      var my = lay.field.field.y + 8;
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = '#efe7d6';
      ctx.fillRect(mx, my, mw, mh);
      ctx.strokeStyle = '#2b2620';
      ctx.lineWidth = 1;
      ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);
      var kx = mw / Math.max(1, bb.x1 - bb.x0 + 20);
      var ky = mh / Math.max(1, bb.y1 - bb.y0 + 20);
      var vx = mx + 10 * kx + (view.cx - view.viewW / 2 - (bb.x0 - 10)) * kx;
      var vy = my + 10 * ky + (view.cy - view.viewH / 2 - (bb.y0 - 10)) * ky;
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#a5352c';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(vx, vy, clamp(view.viewW * kx, 6, mw), clamp(view.viewH * ky, 6, mh));
      ctx.restore();
      Pen.text(ctx, '拖空地移视野', mx + mw / 2, my + mh + 9, 8, 'rgba(74,66,56,0.8)', 'center', 'middle', 'bold', true);
    }

    // 选中提示
    if (opts.selectedCount) {
      ctx.save();
      var sw = Math.min(lay.w * 0.5, 200);
      ctx.globalAlpha = 0.9;
      Pen.text(ctx, '已选 ' + opts.selectedCount + ' 兵 · 点地面下令', lay.selectText.x, lay.selectText.y, 10, '#2f6f8f', 'center', 'middle', 'bold', true);
      void sw;
      ctx.restore();
    }

    // 新手关标签：贴在战场左上角（引导条从它右侧起排，避免叠字）
    if (lay.level && lay.level.tutorial) {
      var tut = lay.tutorial;
      ctx.save();
      ctx.globalAlpha = 0.9;
      Pen.inkBanner(ctx, tut.x, tut.y, tut.w, tut.h, 'tut' + lay.level.id, 0.85);
      Pen.text(ctx, lay.level.name, tut.x + tut.w / 2, tut.y + tut.h / 2 + 1, 11, '#f3e9d6', 'center', 'middle', 'bold', true);
      ctx.restore();
    }

    if (opts.announce) announce(ctx, lay, opts.announce);

    // 拖拽卡
    if (opts.dragging && opts.dragging.card) {
      var dc = opts.dragging.card;
      var dw = 74, dh = 104;
      ctx.save();
      ctx.globalAlpha = 0.9;
      Units.card(ctx, { card: dc, x: opts.dragging.x - dw / 2, y: opts.dragging.y - dh - 18, w: dw, h: dh });
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = '#2b2620';
      ctx.beginPath();
      ctx.moveTo(opts.dragging.x, opts.dragging.y - 12);
      ctx.lineTo(opts.dragging.x, opts.dragging.y);
      ctx.stroke();
      ctx.restore();
    }
  }

  return { buildLayout: buildLayout, hit: hit, render: render, factionChip: factionChip, circularButton: circularButton };
}));
