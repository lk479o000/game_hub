/**
 * 战斗单位、据点、塔、卡面图形：全部用笔锋/墨团自绘剪影，没有外部贴图。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pen.js'), require('../core/config.js'));
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Units = factory(root.InkSiege.Pen, root.InkSiege.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Pen, Config) {
  'use strict';

  var INK = '#1b1815';
  var RED = '#a5352c';
  var BONE = '#f2e9d6';

  function sideColor(side) { return side === 'red' ? RED : INK; }
  function sideTint(side) { return side === 'red' ? '#c7645a' : '#4a443d'; }

  /**
   * 单个士兵剪影。x,y 为脚底中心，s 为比例（1 ≈ 34px 高）。
   */
  function soldier(ctx, opts) {
    var cls = opts.cls || 'spear';
    var s = opts.size || 1;
    var color = opts.color || INK;
    var t = opts.t || 0;
    var walk = opts.moving ? Math.sin(t * 7 + (opts.bob || 0)) : 0;
    var atk = opts.engaged ? Math.abs(Math.sin(t * 11 + (opts.bob || 0))) : 0;
    var ratio = opts.ratio === undefined ? 1 : opts.ratio;
    var alpha = 0.55 + 0.45 * ratio;
    var scale = (0.72 + 0.28 * ratio) * s;

    ctx.save();
    ctx.translate(opts.x, opts.y);
    // 脚下墨影
    ctx.globalAlpha = 0.18 * alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, 9 * scale, 3.4 * scale, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.scale(scale, scale);

    if (cls === 'cav') {
      // 马身
      ctx.beginPath();
      ctx.ellipse(0, -17, 13, 6.4, 0, 0, Math.PI * 2);
      ctx.fill();
      // 马腿
      ctx.lineWidth = 2.1;
      var legSwing = walk * 2.4;
      ctx.beginPath();
      ctx.moveTo(-8, -14); ctx.lineTo(-10 + legSwing, -2);
      ctx.moveTo(-3, -14); ctx.lineTo(-2 - legSwing, -2);
      ctx.moveTo(5, -14); ctx.lineTo(6 + legSwing, -2);
      ctx.moveTo(9, -14); ctx.lineTo(11 - legSwing, -2);
      ctx.stroke();
      // 马颈与头
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(9, -20);
      ctx.quadraticCurveTo(16, -25, 18, -31);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(19.5, -32, 4.2, 2.6, -0.5, 0, Math.PI * 2);
      ctx.fill();
      // 骑手
      ctx.beginPath();
      ctx.arc(-1, -27, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-1, -24);
      ctx.lineTo(-1, -17);
      ctx.stroke();
      // 长枪
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-8, -20);
      ctx.lineTo(17 + atk * 5, -34 + atk * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(17 + atk * 5, -34 + atk * 1.5);
      ctx.lineTo(13 + atk * 5, -34 + atk * 1.5);
      ctx.lineTo(16 + atk * 5, -29 + atk * 1.5);
      ctx.closePath();
      ctx.fill();
    } else if (cls === 'shield') {
      // 腿
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-2.4, -12); ctx.lineTo(-3.4 + walk * 2, -1);
      ctx.moveTo(2.4, -12); ctx.lineTo(3.4 - walk * 2, -1);
      ctx.stroke();
      // 躯干 + 头盔
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(0, -23);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -26.5, 3.6, 0, Math.PI * 2);
      ctx.fill();
      // 大盾
      ctx.save();
      ctx.translate(4 + atk * 1.6, -18);
      ctx.beginPath();
      ctx.ellipse(0, 0, 6.4, 9.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = alpha * 0.5;
      ctx.strokeStyle = BONE;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 4, 6.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (cls === 'bow') {
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-2.2, -11); ctx.lineTo(-2.8 + walk * 1.6, -1);
      ctx.moveTo(2.2, -11); ctx.lineTo(2.8 - walk * 1.6, -1);
      ctx.stroke();
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(0, -22);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -25.4, 3.2, 0, Math.PI * 2);
      ctx.fill();
      // 弓
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(7, -19, 7.2, -1.25, 1.25);
      ctx.stroke();
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(9.4, -25.6);
      ctx.lineTo(9.4 + atk * 1.2, -19);
      ctx.lineTo(9.4, -12.4);
      ctx.stroke();
      if (atk > 0.2) {
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(6, -19);
        ctx.lineTo(17, -19);
        ctx.stroke();
      }
    } else {
      // 枪兵
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-2.2, -11); ctx.lineTo(-3 + walk * 2, -1);
      ctx.moveTo(2.2, -11); ctx.lineTo(3 - walk * 2, -1);
      ctx.stroke();
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(0, -22.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -25.6, 3.2, 0, Math.PI * 2);
      ctx.fill();
      // 枪
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-6, -14);
      ctx.lineTo(12 + atk * 6, -30 + atk * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12 + atk * 6, -30 + atk * 2);
      ctx.lineTo(9 + atk * 6, -31 + atk * 2);
      ctx.lineTo(11 + atk * 6, -26 + atk * 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    if (ratio < 0.55) {
      // 墨将散：脚下滴墨
      ctx.save();
      ctx.globalAlpha = (1 - ratio) * 0.5;
      ctx.fillStyle = color;
      for (var i = 0; i < 2; i++) {
        var dx = (Pen.rnd(opts.x + i, i) - 0.5) * 12 * s;
        var dy = (1 + Pen.rnd(opts.y + i, i + 3) * 5) * s;
        ctx.beginPath();
        ctx.arc(opts.x + dx, opts.y + dy, (0.8 + Pen.rnd(opts.x, i) * 1.2) * s, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** 塔（卡牌放置的建筑） */
  function tower(ctx, opts) {
    var s = opts.size || 1;
    var color = opts.color || INK;
    var t = opts.t || 0;
    var inkRatio = opts.ratio === undefined ? 1 : opts.ratio;
    ctx.save();
    ctx.translate(opts.x, opts.y);
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(0, 0, 15 * s, 5 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.scale(s * (0.8 + 0.2 * inkRatio), s * (0.8 + 0.2 * inkRatio));
    // 塔身
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(-5.4, -26);
    ctx.lineTo(5.4, -26);
    ctx.lineTo(8, 0);
    ctx.closePath();
    ctx.fill();
    // 塔檐
    for (var i = 0; i < 3; i++) {
      var wy = -10 - i * 7.5;
      ctx.beginPath();
      ctx.moveTo(-11.6 + i, wy);
      ctx.quadraticCurveTo(0, wy - 4.2, 11.6 - i, wy);
      ctx.lineTo(8.4 - i * 0.6, wy + 1.8);
      ctx.lineTo(-8.4 + i * 0.6, wy + 1.8);
      ctx.closePath();
      ctx.fill();
    }
    // 顶旗
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -33);
    ctx.lineTo(0, -42);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -42);
    ctx.lineTo(10, -39.4);
    ctx.lineTo(0, -36.4);
    ctx.closePath();
    ctx.fillStyle = opts.side === 'red' ? '#d05a4c' : '#e9dfc9';
    ctx.fill();
    // 射击闪光
    if (opts.flash > 0) {
      ctx.globalAlpha = opts.flash * 4;
      Pen.inkBlob(ctx, 0, -28, 7 * s, '#fff3d0', 'muzzle', 0.9, 0.2);
    }
    ctx.restore();
    // 血条（墨量）
    if (inkRatio < 0.999) {
      var bw = 24 * s;
      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = 'rgba(30,26,22,0.4)';
      ctx.fillRect(opts.x - bw / 2, opts.y + 5 * s, bw, 2.4);
      ctx.fillStyle = color;
      ctx.fillRect(opts.x - bw / 2, opts.y + 5 * s, bw * inkRatio, 2.4);
      ctx.restore();
    }
  }

  /**
   * 据点：墨团 + 虚线环 + 名称 + 类型角标 + 占领进度弧。
   */
  function node(ctx, opts) {
    var n = opts.node;
    var r = opts.r || 26;
    var t = opts.t || 0;
    var owner = n.owner;
    var color = owner === 'blue' ? INK : (owner === 'red' ? RED : '#7d7466');
    var capColor = n.capSide ? (n.capSide === 'blue' ? INK : RED) : null;

    // 中央要塞的塔影
    if (n.type === 'central') {
      ctx.save();
      ctx.globalAlpha = 0.22;
      tower(ctx, { x: n.x, y: n.y - r * 0.15, size: opts.scale * 1.25, color: owner === 'red' ? RED : '#5a534a', t: t, ratio: 1, side: owner });
      ctx.restore();
    }

    // 外虚线环（呼吸）
    var pulse = 1 + Math.sin(t * 2.2 + n.x * 0.01) * 0.025 + (n.pulse > 0 ? (1 - n.pulse) * 0.35 : 0);
    Pen.dashRing(ctx, n.x, n.y, r * 1.34 * pulse, color, owner === 'neutral' ? [4, 5] : [6, 4], 1.5, 0.55);
    Pen.dashRing(ctx, n.x, n.y, r * 1.62 * pulse, color, [2, 7], 1, 0.22);

    // 墨团本体
    ctx.save();
    if (owner === 'neutral') {
      Pen.inkBlob(ctx, n.x, n.y, r, '#f6efdf', 'node' + n.id, 0.96, 0.12);
      Pen.inkBlob(ctx, n.x, n.y, r * 0.86, '#e6dcc6', 'node2' + n.id, 0.5, 0.16);
    } else {
      Pen.inkBlob(ctx, n.x, n.y, r, color, 'node' + n.id, 0.95, 0.12);
      Pen.inkBlob(ctx, n.x, n.y, r * 0.72, owner === 'red' ? '#7d221b' : '#0f0d0b', 'node2' + n.id, 0.35, 0.2);
    }
    ctx.restore();

    // 名称
    var labelColor = owner === 'neutral' ? '#3b352d' : '#f4ecdb';
    Pen.text(ctx, n.name, n.x, n.y + 0.5, Math.max(10, r * 0.58), labelColor, 'center', 'middle', 'bold');

    // 类型角标
    var type = Config.NODE_TYPES[n.type];
    var tx = n.x + r * 0.78;
    var ty = n.y - r * 0.82;
    ctx.save();
    ctx.globalAlpha = 0.95;
    Pen.inkBlob(ctx, tx, ty, r * 0.34, type.tint, 'tag' + n.id, 0.95, 0.1);
    Pen.text(ctx, type.label, tx, ty + 0.5, Math.max(8, r * 0.4), '#f6eddb', 'center', 'middle', 'bold');
    ctx.restore();

    // 占领进度弧
    if (n.cap > 0.01 && capColor) {
      ctx.save();
      ctx.strokeStyle = capColor;
      ctx.globalAlpha = 0.9;
      ctx.lineWidth = Math.max(2, r * 0.13);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(n.x, n.y, r * 1.18, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * n.cap);
      ctx.stroke();
      ctx.restore();
    }

    // 据点加成小字
    if (owner !== 'neutral' && opts.showBuff) {
      var buffTxt = n.buff.atk ? ('攻 +' + Math.round(n.buff.atk * 100) + '%')
        : n.buff.def ? ('守 +' + Math.round(n.buff.def * 100) + '%')
          : n.buff.ink ? ('墨 +' + n.buff.ink.toFixed(2) + '/s')
            : n.buff.speed ? ('行 +' + Math.round(n.buff.speed * 100) + '%')
              : n.buff.regen ? ('医 +' + n.buff.regen.toFixed(2) + '/s')
                : n.buff.arrow ? ('弩 ' + n.buff.arrow.toFixed(1))
                  : '';
      if (buffTxt) Pen.text(ctx, buffTxt, n.x, n.y + r * 1.5, Math.max(8, r * 0.36), color, 'center', 'middle', 'bold');
    }
  }

  /** 卡面图标（兵种/塔/技）。 */
  function cardIcon(ctx, art, x, y, s, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = color || INK;
    ctx.strokeStyle = color || INK;
    ctx.lineCap = 'round';
    if (art === 'spear' || art === 'cav' || art === 'shield' || art === 'bow') {
      soldier(ctx, {
        cls: art, x: 0, y: 14, size: 1.42, color: color || INK, t: 0.6, moving: true, engaged: true, ratio: 1
      });
    } else if (art === 'arrowTower' || art === 'musketTower') {
      tower(ctx, { x: 0, y: 16, size: 1.05, color: color || INK, t: 0, ratio: 1, side: 'blue' });
      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = color || INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(12, -18);
      ctx.lineTo(20, -26);
      ctx.moveTo(20, -26);
      ctx.lineTo(17, -25);
      ctx.moveTo(20, -26);
      ctx.lineTo(19, -22);
      ctx.stroke();
      ctx.restore();
    } else if (art === 'militia' || art === 'scout') {
      soldier(ctx, {
        cls: art === 'scout' ? 'cav' : 'spear',
        x: 0, y: 14, size: art === 'scout' ? 1.18 : 1.26,
        color: color || INK, t: 0.6, moving: true, engaged: true, ratio: 0.72
      });
    } else if (art === 'catapult') {
      // 投石车：车架 + 抛臂 + 石头
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-16, 12);
      ctx.lineTo(14, 12);
      ctx.moveTo(-12, 12);
      ctx.lineTo(-12, 2);
      ctx.moveTo(10, 12);
      ctx.lineTo(10, 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-12, 15, 4.2, 0, Math.PI * 2);
      ctx.arc(10, 15, 4.2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10, 4);
      ctx.lineTo(12, -12);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(12, -12);
      ctx.lineTo(20, -6);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(20, -8, 4.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (art === 'fire') {
      // 火焰三笔
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 20);
      ctx.quadraticCurveTo(-16, 6, -2, -16);
      ctx.quadraticCurveTo(2, -4, 6, -12);
      ctx.quadraticCurveTo(18, 4, 0, 20);
      ctx.stroke();
      ctx.globalAlpha = 0.4;
      ctx.beginPath();
      ctx.ellipse(0, 16, 12, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (art === 'snare') {
      // 绊马索：绳圈 + 木桩
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 2, 13, 0.2, Math.PI * 1.85);
      ctx.stroke();
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-14, 16);
      ctx.lineTo(-6, 10);
      ctx.moveTo(14, 16);
      ctx.lineTo(6, 10);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-2, -2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (art === 'wall') {
      // 城墙垛口
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-18, 16);
      ctx.lineTo(18, 16);
      ctx.stroke();
      for (var bw = -18; bw < 18; bw += 9) {
        ctx.strokeRect(bw, 0, 7, 10);
      }
      ctx.globalAlpha = 0.35;
      ctx.fillRect(-18, 11, 36, 4);
    } else if (art === 'conscript') {
      // 征兵令：卷轴 + 印
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-13, -14, 26, 28);
      ctx.beginPath();
      ctx.moveTo(-8, -6);
      ctx.lineTo(8, -6);
      ctx.moveTo(-8, 0);
      ctx.lineTo(8, 0);
      ctx.moveTo(-8, 6);
      ctx.lineTo(4, 6);
      ctx.stroke();
      ctx.fillStyle = '#b8453a';
      ctx.fillRect(6, 4, 7, 7);
    } else if (art === 'rain') {
      // 云与雨
      ctx.beginPath();
      ctx.ellipse(-2, -12, 13, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      for (var i = 0; i < 5; i++) {
        var rx = -12 + i * 6;
        ctx.beginPath();
        ctx.moveTo(rx, -2 + (i % 2) * 2);
        ctx.lineTo(rx - 3, 10 + (i % 2) * 3);
        ctx.stroke();
      }
      Pen.inkBlob(ctx, 0, 18, 9, color || INK, 'rainCard', 0.5, 0.3);
    } else if (art === 'drum') {
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 15, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, 12, 4.4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(-18, 0);
      ctx.moveTo(12, 0);
      ctx.lineTo(18, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-12, 0);
      ctx.lineTo(-16, -8);
      ctx.moveTo(12, 0);
      ctx.lineTo(16, -8);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** 兵牌（HUD 与收藏页共用）。 */
  function card(ctx, opts) {
    var cardDef = opts.card;
    var x = opts.x, y = opts.y, w = opts.w, h = opts.h;
    var cat = Config.CARD_CAT[cardDef.cat];
    var dim = opts.dim || 0;
    var small = w < 52;
    ctx.save();
    // 卡纸
    ctx.shadowColor = 'rgba(30,24,18,0.28)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = '#f4ecda';
    ctx.fillRect(x, y, w, h);
    ctx.shadowColor = 'transparent';
    // 顶部分类色带
    ctx.fillStyle = cat.tint;
    ctx.fillRect(x, y, w, h * 0.24);
    ctx.save();
    ctx.globalAlpha = 0.18;
    for (var i = 0; i < 6; i++) {
      Pen.inkBlob(ctx, x + Pen.rnd('ct' + cardDef.id, i) * w, y + h * 0.12, w * 0.18, '#ffffff', 'cat' + cardDef.id + i, 1, 0.4);
    }
    ctx.restore();
    // 边框
    ctx.strokeStyle = cat.deep;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    // 图标
    cardIcon(ctx, cardDef.art, x + w / 2, y + h * (small ? 0.46 : 0.52), Math.min(w, h) / (small ? 64 : 54), cat.deep);
    // 名称
    Pen.text(ctx, cardDef.name, x + w / 2, y + h * (small ? 0.84 : 0.79), Math.max(8, w * (small ? 0.22 : 0.19)), cat.deep, 'center', 'middle', 'bold');
    if (!small) {
      Pen.text(ctx, cardDef.brief, x + w / 2, y + h * 0.9, Math.max(7, w * 0.115), 'rgba(52,44,36,0.7)', 'center', 'middle', 'normal', true);
      // 类型标签
      Pen.text(ctx, cat.label, x + w * 0.16, y + h * 0.12, Math.max(8, w * 0.13), '#f7efdd', 'center', 'middle', 'bold', true);
    }
    // 墨耗
    var cx = x + w * (small ? 0.78 : 0.82), cy = y + h * (small ? 0.14 : 0.12);
    ctx.fillStyle = '#1c1916';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(7, w * (small ? 0.16 : 0.14)), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4ecdb';
    ctx.beginPath();
    ctx.moveTo(cx, cy - Math.max(4.2, w * 0.075));
    ctx.quadraticCurveTo(cx + Math.max(3.2, w * 0.055), cy + 0.5, cx, cy + Math.max(3.8, w * 0.065));
    ctx.quadraticCurveTo(cx - Math.max(3.2, w * 0.055), cy + 0.5, cx, cy - Math.max(4.2, w * 0.075));
    ctx.fill();
    Pen.text(ctx, String(cardDef.cost), cx, cy + 0.5, Math.max(7, w * (small ? 0.15 : 0.13)), '#f4ecdb', 'center', 'middle', 'bold', true);
    if (dim > 0) {
      ctx.globalAlpha = dim;
      ctx.fillStyle = '#2b2620';
      ctx.fillRect(x, y, w, h);
      ctx.globalAlpha = 1;
    }
    if (opts.selected) {
      ctx.strokeStyle = '#f0d089';
      ctx.lineWidth = 3;
      ctx.strokeRect(x - 2, y - 2, w + 4, h + 4);
    }
    ctx.restore();
  }

  function hpBar(ctx, x, y, w, ratio, color, bg) {
    ctx.save();
    ctx.fillStyle = bg || 'rgba(30,25,20,0.35)';
    ctx.fillRect(x, y, w, 4);
    ctx.fillStyle = color || INK;
    ctx.fillRect(x, y, Math.max(0, Math.min(1, ratio)) * w, 4);
    ctx.restore();
  }

  return {
    soldier: soldier,
    tower: tower,
    node: node,
    cardIcon: cardIcon,
    card: card,
    hpBar: hpBar,
    sideColor: sideColor,
    sideTint: sideTint,
    INK: INK,
    RED: RED
  };
}));
