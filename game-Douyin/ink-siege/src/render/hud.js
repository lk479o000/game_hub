/**
 * 战斗 HUD：双方主将墨环、倒计时、据点比分、墨条、手牌、队列、暂停/重整。
 * 几何布局同时供绘制与点击命中使用，保证“看到的”和“点到的”一致。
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

  function buildLayout(w, h, safeTop, safeBottom, level) {
    var lay = Field.layout(w, h, safeTop, safeBottom);
    var bar = lay.bar;
    var topY = Math.max(26, safeTop || 0) + 27;
    var pauseR = clamp(bar.h * 0.19, 17, 24);
    var refreshR = pauseR + 2;
    var pause = { x: 30, y: bar.y + bar.h * 0.55, r: pauseR };
    var refresh = { x: w - 34, y: bar.y + bar.h * 0.52, r: refreshR };
    var areaX = pause.x + pauseR + 14;
    var areaR = refresh.x - refreshR - 14;
    var gap = Math.max(6, (areaR - areaX) * 0.03);
    var cardW = Math.min(96, (areaR - areaX - gap * 2) / 3);
    var cardH = Math.min(bar.h - 30, cardW * 1.4);
    var cardsY = bar.y + bar.h - cardH - 8;
    var cards = [];
    for (var i = 0; i < 3; i++) {
      cards.push({ x: areaX + (cardW + gap) * i, y: cardsY, w: cardW, h: cardH });
    }
    return {
      w: w, h: h,
      field: lay,
      bar: bar,
      top: topY,
      our: { x: 38, y: topY, r: 24 },
      enemy: { x: w - 38, y: topY, r: 24 },
      timer: { x: w / 2, y: topY - 9 },
      score: { x: w / 2, y: topY + 13 },
      cards: cards,
      pause: pause,
      refresh: refresh,
      ink: { x: areaX, y: bar.y + 9, w: Math.max(60, areaR - areaX), h: 8 },
      queue: { x: pause.x, y: bar.y + 8, r: 3.4, gap: 11 },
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

  function avatar(ctx, opts) {
    var side = opts.side;
    var x = opts.x, y = opts.y, r = opts.r;
    var ratio = opts.ratio;
    var color = side === 'red' ? Units.RED : '#241f1b';
    ctx.save();
    // 外墨环（血量）
    ctx.strokeStyle = 'rgba(35,30,25,0.22)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, r + 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, r + 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.02, ratio));
    ctx.stroke();
    // 头像底
    ctx.fillStyle = side === 'red' ? '#efe4d2' : '#efe9dc';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,34,28,0.6)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 剪影：头盔 + 脸 + 肩线
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.52, y + r * 0.58);
    ctx.quadraticCurveTo(x, y - r * 0.02, x + r * 0.52, y + r * 0.58);
    ctx.quadraticCurveTo(x, y + r * 0.3, x - r * 0.52, y + r * 0.58);
    ctx.fill();
    ctx.fillStyle = '#ecdfc6';
    ctx.beginPath();
    ctx.ellipse(x, y - r * 0.1, r * 0.25, r * 0.29, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y - r * 0.22, r * 0.34, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(x - r * 0.4, y - r * 0.26, r * 0.8, r * 0.08);
    // 盔缨
    ctx.strokeStyle = side === 'red' ? '#d05a4c' : '#c8a45c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y - r * 0.56);
    ctx.quadraticCurveTo(x + r * 0.12, y - r * 0.9, x + r * 0.36, y - r * 0.82);
    ctx.stroke();
    // 阶层小字
    Pen.text(ctx, opts.tag || '', x, y + r + 12, 10, color, 'center', 'middle', 'bold', true);
    ctx.restore();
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
    } else if (opts.icon === 'sound') {
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 3);
      ctx.lineTo(x - 3, y - 3);
      ctx.lineTo(x + 2, y - 8);
      ctx.lineTo(x + 2, y + 8);
      ctx.lineTo(x - 3, y + 3);
      ctx.lineTo(x - 7, y + 3);
      ctx.closePath();
      ctx.fill();
      if (!opts.muted) {
        ctx.beginPath();
        ctx.arc(x + 3, y, 6, -0.9, 0.9);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function announce(ctx, lay, ann) {
    if (!ann) return;
    var k = ann.age / ann.life;
    var alpha = k < 0.15 ? k / 0.15 : (k > 0.75 ? (1 - k) / 0.25 : 1);
    var y = lay.field.field.y + 64 + (1 - alpha) * -8;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    var w = Math.min(lay.w * 0.7, 260);
    Pen.inkBanner(ctx, lay.w / 2 - w / 2, y - 18, w, 36, 'ann' + ann.text, 0.86);
    Pen.text(ctx, ann.text, lay.w / 2, y + 1, 17, '#f3e9d6', 'center', 'middle', 'bold');
    if (ann.sub) Pen.text(ctx, ann.sub, lay.w / 2, y + 27, 11, '#4a4238', 'center', 'middle', 'bold', true);
    ctx.restore();
  }

  function render(ctx, sim, lay, opts) {
    opts = opts || {};
    var bar = lay.bar;
    var blue = sim.sides.blue, red = sim.sides.red;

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

    // 手牌
    for (var i = 0; i < 3; i++) {
      var c = lay.cards[i];
      var cardId = blue.hand[i];
      if (!cardId) {
        ctx.save();
        ctx.strokeStyle = 'rgba(60,52,42,0.35)';
        ctx.setLineDash([5, 5]);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(c.x, c.y, c.w, c.h);
        ctx.restore();
        continue;
      }
      var card = Config.CARDS[cardId];
      var affordable = blue.ink + 1e-6 >= card.cost;
      var dragging = opts.dragging && opts.dragging.index === i;
      Units.card(ctx, {
        card: card, x: c.x, y: c.y, w: c.w, h: c.h,
        dim: dragging ? 0.55 : (affordable ? 0 : 0.42),
        selected: opts.selectedIndex === i
      });
      if (!affordable) {
        // 墨不足：卡上画一条墨线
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

    // 据点加成带（同类型取最高；不同类型并列）
    var chips = [];
    var bf = blue.buffs;
    if (bf.atk > 1.001) chips.push(['攻', '+' + Math.round((bf.atk - 1) * 100) + '%', '#a5352c']);
    if (bf.def > 1.001) chips.push(['守', '+' + Math.round((bf.def - 1) * 100) + '%', '#2c5459']);
    if (bf.inkBonus > 0.001) chips.push(['粮', '+' + bf.inkBonus.toFixed(2), '#8a6a24']);
    if (bf.speed > 1.001) chips.push(['驿', '+' + Math.round((bf.speed - 1) * 100) + '%', '#4a6b3a']);
    if (bf.regen > 0.001) chips.push(['医', '+' + bf.regen.toFixed(2), '#7a5a3a']);
    var archCount = 0;
    for (var na = 0; na < sim.nodes.length; na++) {
      if (sim.nodes[na].type === 'archery' && sim.nodes[na].owner === 'blue') archCount++;
    }
    if (archCount > 0) chips.push(['弩', '×' + archCount, '#5b4a6e']);
    if (chips.length) {
      ctx.save();
      var cxp = lay.w - 10;
      for (var ci2 = chips.length - 1; ci2 >= 0; ci2--) {
        var txt = chips[ci2][0] + chips[ci2][1];
        ctx.font = 'bold 9px "Songti SC","Noto Serif CJK SC",serif';
        var tw2 = ctx.measureText(txt).width;
        cxp -= tw2 + 10;
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = chips[ci2][2];
        ctx.fillRect(cxp, bar.y - 16, 4, 9);
        Pen.text(ctx, txt, cxp + 7, bar.y - 12, 9, 'rgba(38,32,26,0.92)', 'left', 'middle', 'bold', true);
        cxp -= 6;
      }
      ctx.restore();
    }

    // 墨条
    var ink = lay.ink;
    Pen.text(ctx, '墨', ink.x - 9, ink.y + ink.h / 2, 11, '#2b2620', 'center', 'middle', 'bold');
    ctx.save();
    ctx.fillStyle = 'rgba(40,34,28,0.18)';
    ctx.fillRect(ink.x, ink.y, ink.w, ink.h);
    var ratio = blue.ink / blue.maxInk;
    var ig = ctx.createLinearGradient(ink.x, 0, ink.x + ink.w, 0);
    ig.addColorStop(0, '#23201c');
    ig.addColorStop(1, '#4c463c');
    ctx.fillStyle = ig;
    ctx.fillRect(ink.x, ink.y, ink.w * ratio, ink.h);
    // 分段刻度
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
    Pen.text(ctx, blue.ink.toFixed(1), ink.x + ink.w + 12, ink.y + ink.h / 2, 11, '#2b2620', 'left', 'middle', 'bold', true);

    // 队列
    for (var q = 0; q < RULE.queueMax; q++) {
      var qx = lay.queue.x + (q - (RULE.queueMax - 1) / 2) * lay.queue.gap;
      var filled = q < blue.queue.length;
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
      dim: blue.ink < RULE.refreshCost
    });

    // 顶部：双方主将
    avatar(ctx, { x: lay.our.x, y: lay.our.y, r: lay.our.r, side: 'blue', ratio: blue.coreHp / blue.coreMax, tag: '我' });
    avatar(ctx, { x: lay.enemy.x, y: lay.enemy.y, r: lay.enemy.r, side: 'red', ratio: red.coreHp / red.coreMax, tag: '敌' });

    // 倒计时
    var left = Math.max(0, sim.duration - sim.t);
    var mm = Math.floor(left / 60);
    var ss = Math.floor(left % 60);
    Pen.text(ctx, mm + ':' + (ss < 10 ? '0' + ss : ss), lay.timer.x, lay.timer.y, 20, '#2b2620', 'center', 'middle', 'bold', true);
    // 据点比分
    ctx.save();
    var scoreTxt = '据点 ' + blue.nodeCount + ' : ' + red.nodeCount;
    ctx.globalAlpha = 0.95;
    Pen.text(ctx, scoreTxt, lay.score.x, lay.score.y, 11, '#4a4238', 'center', 'middle', 'bold', true);
    ctx.restore();

    // 兵阶
    var rankNames = ['新兵', '老兵', '锐士', '精锐'];
    var rankTxt = rankNames[Math.min(rankNames.length - 1, sim.rank() - 1)];
    Pen.text(ctx, rankTxt, lay.timer.x, lay.timer.y + 17, 9, '#7d6a4a', 'center', 'middle', 'bold', true);

    // 新手关标签
    if (lay.level && lay.level.tutorial) {
      ctx.save();
      ctx.globalAlpha = 0.9;
      Pen.inkBanner(ctx, 8, Math.max(20, opts.safeTop || 0) + 6, 104, 26, 'tut' + lay.level.id, 0.85);
      Pen.text(ctx, lay.level.name, 60, Math.max(20, opts.safeTop || 0) + 19, 11, '#f3e9d6', 'center', 'middle', 'bold', true);
      ctx.restore();
    }

    // 播报
    if (opts.announce) announce(ctx, lay, opts.announce);

    // 拖拽卡（跟随手指）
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

  return { buildLayout: buildLayout, hit: hit, render: render, avatar: avatar, circularButton: circularButton };
}));
