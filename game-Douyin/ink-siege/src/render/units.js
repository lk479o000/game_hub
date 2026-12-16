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
  var NEUTRAL = '#7d7466';

  /** 每帧同步一次当前皮肤配色（三套 skin 只换颜色，不动尺寸）。 */
  function pal() {
    var p = Pen.palette ? Pen.palette() : null;
    if (!p) return;
    INK = p.ink || INK;
    RED = p.accent || RED;
    BONE = p.paper || BONE;
    NEUTRAL = p.neutral || NEUTRAL;
  }
  pal();

  function sideColor(side) { return side === 'red' ? RED : INK; }
  function sideTint(side) { return side === 'red' ? '#c7645a' : '#4a443d'; }

  /**
   * 单个士兵剪影。x,y 为脚底中心，s 为比例（1 ≈ 34px 高）。
   */
  function soldier(ctx, opts) {
    pal();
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
    } else if (cls === 'sword') {
      // 剑侠：细长身形 + 斜劈长剑，机动最高
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-2.2, -11); ctx.lineTo(-4 + walk * 2.6, -1);
      ctx.moveTo(2.2, -11); ctx.lineTo(4 - walk * 2.6, -1);
      ctx.stroke();
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(0, -11);
      ctx.lineTo(1 + atk * 1.2, -22.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(1.4, -25.4, 3, 0, Math.PI * 2);
      ctx.fill();
      // 披风
      ctx.globalAlpha = alpha * 0.55;
      ctx.beginPath();
      ctx.moveTo(-1, -21);
      ctx.quadraticCurveTo(-11 - walk * 2, -14, -7, -4);
      ctx.quadraticCurveTo(-3, -10, -1, -14);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = alpha;
      // 长剑
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-5, -13);
      ctx.lineTo(11 + atk * 8, -31 + atk * 3);
      ctx.stroke();
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(-2, -16);
      ctx.lineTo(-7, -10);
      ctx.stroke();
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
    } else if (cls === 'boar') {
      // 野猪：矮壮身 + 獠牙
      ctx.beginPath();
      ctx.ellipse(0, -10, 13, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(13, -13, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = BONE;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(17, -13); ctx.lineTo(21, -18);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, -3); ctx.lineTo(-9, -1);
      ctx.moveTo(4, -3); ctx.lineTo(5, -1);
      ctx.stroke();
    } else if (cls === 'ghost') {
      // 鬼兵：半透明的浮影
      ctx.globalAlpha = alpha * 0.7;
      ctx.beginPath();
      ctx.arc(0, -18, 7, Math.PI, 0);
      ctx.lineTo(7, -3);
      ctx.quadraticCurveTo(3, -8, 0, -3);
      ctx.quadraticCurveTo(-3, -8, -7, -3);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(-2.4, -19, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(2.4, -19, 1.3, 0, Math.PI * 2);
      ctx.fill();
    } else if (cls === 'beast') {
      // 野怪：四足兽
      ctx.beginPath();
      ctx.ellipse(0, -12, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-8, -7); ctx.lineTo(-10, -1);
      ctx.moveTo(-2, -7); ctx.lineTo(-3, -1);
      ctx.moveTo(4, -7); ctx.lineTo(5, -1);
      ctx.moveTo(9, -7); ctx.lineTo(11, -1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(13, -17, 4.6, 0, Math.PI * 2);
      ctx.fill();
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
    pal();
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
   * 城池：墨团 + 层级虚线圈（升级一次一层）+ 名称 + 类型角标 + 人口/驻兵 + 血条。
   * city: { id,name,owner,tier,maxLevel,pop,need,type,hp,maxHp,garrison,cap,pulse,npc,upT }
   * npc = 投降后变成的「无主 NPC 城」；owner<0 且 !npc 才是真正的空城。
   */
  function city(ctx, opts) {
    pal();
    var c = opts.city;
    var r = opts.r || 26;
    var t = opts.t || 0;
    var owner = c.owner;
    var owned = owner !== undefined && owner !== null && owner >= 0;
    var isNpc = !!c.npc && !owned;
    var color = owned ? (owner === 0 ? INK : (Config.FACTION_COLORS[owner] || INK)) : NEUTRAL;
    var type = Config.CITY_TYPES[c.type] || Config.CITY_TYPES.attack;
    var paper = (Pen.palette && Pen.palette().cityFill) || '#f6efdf';
    var paperDeep = (Pen.palette && Pen.palette().cityInner) || '#e6dcc6';

    // 中央大城的塔影
    if (c.type === 'central') {
      ctx.save();
      ctx.globalAlpha = 0.2;
      tower(ctx, { x: c.x, y: c.y - r * 0.2, size: opts.scale * 1.2, color: owned ? color : NEUTRAL, t: t, ratio: 1, side: owner });
      ctx.restore();
    }

    var pulse = 1 + Math.sin(t * 2.2 + c.x * 0.01) * 0.02 + (c.pulse > 0 ? (1 - c.pulse) * 0.3 : 0);
    var tier = c.tier || 0;
    var maxLevel = c.maxLevel || 0;
    var upgrading = owned && tier < maxLevel && c.pop > 0;

    // 层级圈：已达层级实线；只有「正在蓄人口升级」时才画下一层的进行圈（参照 tcu 的条件）
    for (var lv = 0; lv < 4; lv++) {
      var rr = r * 1.2 + lv * 6.5;
      if (lv < tier) {
        Pen.dashRing(ctx, c.x, c.y, rr * pulse, color, [5, 4], 1.6, 0.75);
      } else if (lv === tier && upgrading) {
        var need = c.need || 1;
        var prog = Math.max(0, Math.min(1, (c.pop || 0) / need));
        Pen.dashRing(ctx, c.x, c.y, rr * pulse, color, [2, 7], 1, 0.18);
        // 人口进度：升级圈按比例加粗描一段，满即升（参照的人口条语义）
        ctx.save();
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(1.8, r * 0.1);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(c.x, c.y, rr * pulse, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
        ctx.stroke();
        ctx.restore();
      }
    }
    // 外环：有主城=归属色；NPC 城=灰虚线双环；空城=极淡虚环
    if (isNpc) {
      Pen.dashRing(ctx, c.x, c.y, r * 1.52 * pulse, NEUTRAL, [3, 5], 1.3, 0.5);
      Pen.dashRing(ctx, c.x, c.y, r * 1.68 * pulse, NEUTRAL, [1, 6], 1, 0.32);
    } else {
      Pen.dashRing(ctx, c.x, c.y, r * 1.52 * pulse, color, [2, 7], 1, owned ? 0.16 : 0.1);
    }

    // 墨团本体
    ctx.save();
    if (!owned) {
      Pen.inkBlob(ctx, c.x, c.y, r, paper, 'city' + c.id, 0.96, 0.12);
      Pen.inkBlob(ctx, c.x, c.y, r * 0.86, paperDeep, 'city2' + c.id, 0.5, 0.16);
    } else {
      Pen.inkBlob(ctx, c.x, c.y, r, color, 'city' + c.id, 0.95, 0.12);
      Pen.inkBlob(ctx, c.x, c.y, r * 0.72, '#0f0d0b', 'city2' + c.id, 0.32, 0.2);
    }
    ctx.restore();

    // 名称：密集图（>12 城）只给有主城/可升级城留名字，避免糊成一团
    var dense = !!opts.dense;
    var labelColor = owned ? ((Pen.palette && Pen.palette().grade) || '#f4ecdb') : ((Pen.palette && Pen.palette().label) || '#3b352d');
    // 密集图缩字号但不省略名字：省掉的是类型角标与层级字母，避免糊成一片
    Pen.text(ctx, c.name, c.x, c.y + 0.5, Math.max(9, r * (dense ? 0.46 : 0.58)), labelColor, 'center', 'middle', 'bold');

    // 类型角标（密集图省略）
    if (!dense) {
      var tx = c.x + r * 0.78;
      var ty = c.y - r * 0.82;
      ctx.save();
      ctx.globalAlpha = isNpc ? 0.45 : 0.95;
      Pen.inkBlob(ctx, tx, ty, r * 0.34, type.tint, 'tag' + c.id, 0.95, 0.1);
      Pen.text(ctx, type.label, tx, ty + 0.5, Math.max(8, r * 0.4), '#f6eddb', 'center', 'middle', 'bold');
      ctx.restore();
    }

    // 层级字母：只标**当前**层级（参照画的是已达成等级，不是上限），满级加实心点
    if (tier > 0 && (!dense || owned)) {
      var grade = ['a', 'b', 'c', 'd', 'e'][Math.min(4, tier)];
      Pen.text(ctx, grade, c.x - r * 0.82, c.y - r * 0.72, Math.max(8, r * 0.38),
        owned ? ((Pen.palette && Pen.palette().grade) || '#f4ecdb') : NEUTRAL, 'center', 'middle', 'bold', true);
    }

    // NPC 城：城头挂一面降旗，和空城的空白剪影区分开
    if (isNpc) {
      ctx.save();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = NEUTRAL;
      ctx.lineWidth = Math.max(1, r * 0.06);
      ctx.beginPath();
      ctx.moveTo(c.x + r * 0.34, c.y - r * 0.32);
      ctx.lineTo(c.x + r * 0.34, c.y - r * 1.0);
      ctx.stroke();
      ctx.fillStyle = NEUTRAL;
      ctx.beginPath();
      ctx.moveTo(c.x + r * 0.34, c.y - r * 1.0);
      ctx.lineTo(c.x + r * 0.78, c.y - r * 0.86);
      ctx.lineTo(c.x + r * 0.34, c.y - r * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      Pen.text(ctx, '降', c.x, c.y + r * 0.05, Math.max(8, r * 0.5), paper, 'center', 'middle', 'bold');
    }

    // 人口进度弧（空城=占领人口，己方城=升级人口）；升级瞬间画清零动画
    var upT = c.upT || 0;
    if (upT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(0.85, upT * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, r * 0.14);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(c.x, c.y, r * 1.08, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, upT));
      ctx.stroke();
      ctx.restore();
      Pen.text(ctx, '层级 +1', c.x, c.y + r * 1.42, Math.max(9, r * 0.36), color, 'center', 'middle', 'bold', true);
    } else {
      var need2 = c.need || 0;
      if (need2 > 0 && c.pop > 0) {
        var prog2 = Math.min(1, c.pop / need2);
        ctx.save();
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.9;
        ctx.lineWidth = Math.max(2, r * 0.12);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(c.x, c.y, r * 1.08, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog2);
        ctx.stroke();
        ctx.restore();
        Pen.text(ctx, c.pop + '/' + need2, c.x, c.y + r * 1.42, Math.max(8, r * 0.34), color, 'center', 'middle', 'bold', true);
      }
    }

    // 血条 + 驻兵
    if (owned || isNpc) {
      var bw = r * 1.9;
      var ratio = Math.max(0, Math.min(1, (c.hp || 0) / (c.maxHp || 1)));
      ctx.save();
      ctx.fillStyle = 'rgba(30,26,22,0.35)';
      ctx.fillRect(c.x - bw / 2, c.y + r * 1.16, bw, 3);
      ctx.fillStyle = isNpc ? NEUTRAL : color;
      ctx.fillRect(c.x - bw / 2, c.y + r * 1.16, bw * ratio, 3);
      ctx.restore();
      if (c.cap) {
        Pen.text(ctx, (c.garrison || 0) + '/' + c.cap, c.x, c.y + r * 1.62,
          Math.max(8, r * 0.32), 'rgba(50,44,36,0.7)', 'center', 'middle', 'bold', true);
      }
    }
  }


  /**
   * 荆棘丛（派生障碍）：一团贴地墨晕 + 一圈外翻尖刺，残耐久越低刺越秃。
   * 造型与三套皮肤共用同一套几何，只取皮肤墨色，所以换肤不会露出参照素材。
   * opts: {x,y,r,ratio（剩余耐久 0~1）,pulse（刚扎到兵时 0~1）,t}
   */
  function thorns(ctx, opts) {
    pal();
    var x = opts.x, y = opts.y;
    var r = Math.max(4.5, opts.r || 12);
    var ratio = opts.ratio === undefined ? 1 : Math.max(0, Math.min(1, opts.ratio));
    var pulse = opts.pulse || 0;
    var ink = (Pen.palette && Pen.palette().ink) || INK;
    var soft = (Pen.palette && Pen.palette().inkSoft) || '#4a443d';
    var accent = (Pen.palette && Pen.palette().accent) || RED;
    var t = opts.t || 0;

    ctx.save();
    ctx.translate(x, y);
    // 贴地墨影
    ctx.globalAlpha = 0.2 + 0.1 * ratio;
    ctx.fillStyle = soft;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.42, r * 0.95, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 刺：数量随剩余耐久减少（踩秃后只剩几根）
    var spikes = Math.max(4, Math.round(9 * (0.35 + 0.65 * ratio)));
    ctx.globalAlpha = 0.55 + 0.4 * ratio;
    ctx.strokeStyle = pulse > 0.4 ? accent : ink;
    ctx.lineCap = 'round';
    for (var i = 0; i < spikes; i++) {
      var a = (Math.PI * 2 * i) / spikes + 0.35 + Math.sin(t * 1.4 + i) * 0.06;
      var len = r * (0.62 + 0.5 * ((i * 37) % 10) / 10) * (0.7 + 0.3 * ratio);
      var bx = Math.cos(a) * r * 0.3, by = Math.sin(a) * r * 0.22;
      var tipX = Math.cos(a) * len, tipY = -Math.abs(Math.sin(a)) * len * 0.9 - r * 0.18;
      ctx.lineWidth = Math.max(1, r * 0.11);
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.quadraticCurveTo(Math.cos(a) * len * 0.55, Math.sin(a) * len * 0.2 - r * 0.3, tipX, tipY);
      ctx.stroke();
      // 小分叉
      if (i % 2 === 0) {
        ctx.lineWidth = Math.max(0.8, r * 0.07);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * len * 0.55, -r * 0.25);
        ctx.lineTo(Math.cos(a + 0.4) * len * 0.8, -r * 0.5);
        ctx.stroke();
      }
    }
    // 中心墨团
    ctx.globalAlpha = 0.5 + 0.3 * ratio;
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.ellipse(0, r * 0.05, r * 0.42, r * 0.3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** 兼容旧命名。 */
  var node = city;

  /** 卡面图标（兵种/塔/技）。 */
  function cardIcon(ctx, art, x, y, s, color) {
    pal();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = color || INK;
    ctx.strokeStyle = color || INK;
    ctx.lineCap = 'round';
    if (art === 'spear' || art === 'cav' || art === 'shield' || art === 'bow' || art === 'sword') {
      soldier(ctx, {
        cls: art, x: 0, y: 14, size: 1.42, color: color || INK, t: 0.6, moving: true, engaged: true, ratio: 1
      });
    } else if (art === 'rocket') {
      // 火箭：弹体 + 尾焰
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-4, 16);
      ctx.lineTo(-2, -8);
      ctx.quadraticCurveTo(0, -18, 2, -8);
      ctx.lineTo(4, 16);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.moveTo(-6, 16);
      ctx.quadraticCurveTo(0, 26, 6, 16);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-2, 18);
      ctx.lineTo(-6, 24);
      ctx.moveTo(2, 18);
      ctx.lineTo(6, 24);
      ctx.stroke();
    } else if (art === 'train') {
      // 练兵：旗 + 上升箭头
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-10, 18);
      ctx.lineTo(-10, -18);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-10, -18);
      ctx.lineTo(8, -13);
      ctx.lineTo(-10, -6);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(8, 16);
      ctx.lineTo(8, 2);
      ctx.moveTo(2, 8);
      ctx.lineTo(8, 2);
      ctx.lineTo(14, 8);
      ctx.stroke();
    } else if (art === 'heal') {
      // 医疗：药囊 + 十字
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 4, 15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-2, -13);
      ctx.lineTo(2, -13);
      ctx.lineTo(3, -6);
      ctx.lineTo(-3, -6);
      ctx.closePath();
      ctx.fill();
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.moveTo(-7, 4);
      ctx.lineTo(7, 4);
      ctx.moveTo(0, -3);
      ctx.lineTo(0, 11);
      ctx.stroke();
    } else if (art === 'march') {
      // 神速行军：三重风纹
      ctx.lineWidth = 2.2;
      for (var mw = 0; mw < 3; mw++) {
        ctx.beginPath();
        ctx.moveTo(-16 + mw * 3, -10 + mw * 8);
        ctx.quadraticCurveTo(0, -16 + mw * 8, 15 - mw * 2, -6 + mw * 8);
        ctx.stroke();
      }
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
    } else if (TOWER_ART[art]) {
      tower(ctx, { x: 0, y: 16, size: 1.02, color: color || INK, t: 0, ratio: 1, side: 'blue' });
      emblem(ctx, TOWER_ART[art], color || INK);
    } else if (EMBLEM_ART[art]) {
      emblem(ctx, EMBLEM_ART[art], color || INK);
    } else {
      // 兜底：一枚墨印，保证任何新卡都有图标
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** 塔卡徽记：10 种塔各一个小记号（全部自绘线条）。 */
  var TOWER_ART = {
    arrowTower: 'arrow', crossbow: 'crossbow', dart: 'dart', catapult: 'cannon',
    claw: 'claw', bowup: 'bowup', fire: 'flame', bolt: 'bolt',
    musketTower: 'musket', repeater: 'repeater'
  };

  /** 技卡徽记。 */
  var EMBLEM_ART = {
    convert: 'convert', reorg: 'reorg', chain: 'chain', ward: 'ward',
    charge: 'charge', reinforce: 'reinforce', vanguard: 'vanguard',
    boar: 'boar', ghost: 'ghost', firepit: 'firepit'
  };

  /** 徽记线稿：x/y 为卡面中心。 */
  function emblem(ctx, code, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    if (code === 'arrow') {
      ctx.beginPath();
      ctx.moveTo(-9, 8); ctx.lineTo(9, -8);
      ctx.moveTo(9, -8); ctx.lineTo(2, -7);
      ctx.moveTo(9, -8); ctx.lineTo(8, -1);
      ctx.stroke();
    } else if (code === 'crossbow') {
      ctx.beginPath();
      ctx.arc(0, -2, 11, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-11, 6); ctx.lineTo(11, 6);
      ctx.moveTo(0, -12); ctx.lineTo(0, 12);
      ctx.stroke();
    } else if (code === 'dart') {
      ctx.beginPath();
      ctx.moveTo(0, -11); ctx.lineTo(7, 0); ctx.lineTo(0, 11); ctx.lineTo(-7, 0);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(0, 4); ctx.stroke();
    } else if (code === 'cannon') {
      ctx.beginPath(); ctx.arc(-2, 2, 8, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(3, -3); ctx.lineTo(12, -12); ctx.stroke();
      ctx.beginPath(); ctx.arc(12, -12, 3, 0, Math.PI * 2); ctx.fill();
    } else if (code === 'claw') {
      for (var c = -1; c <= 1; c++) {
        ctx.beginPath();
        ctx.moveTo(c * 8, 11);
        ctx.quadraticCurveTo(c * 11, -2, c * 4, -11);
        ctx.stroke();
      }
    } else if (code === 'bowup') {
      ctx.beginPath(); ctx.arc(0, 0, 10, -Math.PI * 0.7, Math.PI * 0.7); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-7, -11); ctx.lineTo(-7, 11);
      ctx.moveTo(-2, 0); ctx.lineTo(12, 0);
      ctx.stroke();
    } else if (code === 'flame') {
      ctx.beginPath();
      ctx.moveTo(0, 12);
      ctx.quadraticCurveTo(-12, 2, -2, -12);
      ctx.quadraticCurveTo(1, -2, 5, -8);
      ctx.quadraticCurveTo(13, 3, 0, 12);
      ctx.stroke();
    } else if (code === 'bolt') {
      ctx.beginPath();
      ctx.moveTo(1, -12); ctx.lineTo(-7, 1); ctx.lineTo(0, 1);
      ctx.lineTo(-2, 12); ctx.lineTo(8, -2); ctx.lineTo(1, -2);
      ctx.closePath(); ctx.stroke();
    } else if (code === 'musket') {
      ctx.beginPath();
      ctx.moveTo(-10, 8); ctx.lineTo(8, -6);
      ctx.lineTo(11, -2); ctx.lineTo(-7, 12);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(12, -10); ctx.lineTo(6, -11); ctx.stroke();
    } else if (code === 'repeater') {
      for (var d = 0; d < 3; d++) {
        ctx.beginPath();
        ctx.arc(-8 + d * 8, 0, 3.2, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath(); ctx.moveTo(-11, 8); ctx.lineTo(11, 8); ctx.stroke();
    } else if (code === 'convert') {
      ctx.beginPath();
      ctx.moveTo(-11, -5); ctx.lineTo(9, -5);
      ctx.moveTo(5, -9); ctx.lineTo(9, -5); ctx.lineTo(5, -1);
      ctx.moveTo(11, 6); ctx.lineTo(-9, 6);
      ctx.moveTo(-5, 2); ctx.lineTo(-9, 6); ctx.lineTo(-5, 10);
      ctx.stroke();
    } else if (code === 'reorg') {
      ctx.beginPath();
      ctx.arc(0, 0, 10, Math.PI * 0.25, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(8, -10); ctx.lineTo(12, -3); ctx.lineTo(4, -3);
      ctx.closePath(); ctx.fill();
    } else if (code === 'chain') {
      ctx.beginPath(); ctx.arc(-6, 0, 6, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(6, 0, 6, 0, Math.PI * 2); ctx.stroke();
    } else if (code === 'ward') {
      ctx.beginPath();
      ctx.moveTo(0, -12); ctx.lineTo(10, -7); ctx.lineTo(10, 4);
      ctx.quadraticCurveTo(0, 13, -10, 4);
      ctx.lineTo(-10, -7); ctx.closePath(); ctx.stroke();
    } else if (code === 'charge') {
      ctx.beginPath();
      ctx.moveTo(-12, 8); ctx.lineTo(6, 8);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-12, 2); ctx.lineTo(2, 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-12, -4); ctx.lineTo(12, -4);
      ctx.moveTo(7, -9); ctx.lineTo(12, -4); ctx.lineTo(7, 1);
      ctx.stroke();
    } else if (code === 'reinforce') {
      for (var r2 = -1; r2 <= 1; r2++) {
        ctx.beginPath(); ctx.arc(r2 * 8, 6, 3.4, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, 2); ctx.lineTo(0, -11);
      ctx.moveTo(-5, -6); ctx.lineTo(0, -11); ctx.lineTo(5, -6);
      ctx.stroke();
    } else if (code === 'vanguard') {
      ctx.beginPath(); ctx.moveTo(-8, 12); ctx.lineTo(-8, -12); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-8, -12); ctx.lineTo(10, -7); ctx.lineTo(-8, -1);
      ctx.closePath(); ctx.fill();
    } else if (code === 'boar') {
      ctx.beginPath(); ctx.arc(0, 2, 9, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(-4, 2, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(4, 2, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-9, -6); ctx.lineTo(-13, -12);
      ctx.moveTo(9, -6); ctx.lineTo(13, -12);
      ctx.stroke();
    } else if (code === 'ghost') {
      ctx.beginPath();
      ctx.arc(0, -2, 8, Math.PI, Math.PI * 2);
      ctx.lineTo(8, 10);
      ctx.quadraticCurveTo(4, 6, 0, 10);
      ctx.quadraticCurveTo(-4, 6, -8, 10);
      ctx.closePath(); ctx.stroke();
      ctx.beginPath(); ctx.arc(-3, -3, 1.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(3, -3, 1.4, 0, Math.PI * 2); ctx.fill();
    } else if (code === 'firepit') {
      ctx.beginPath(); ctx.arc(0, 2, 11, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.quadraticCurveTo(-8, 2, -1, -9);
      ctx.quadraticCurveTo(1, -1, 4, -6);
      ctx.quadraticCurveTo(10, 4, 0, 10);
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
    var lvIdx = Math.max(0, Math.min(2, (cardDef.level || 1) - 1));
    if (!small) {
      Pen.text(ctx, cardDef.brief, x + w / 2, y + h * 0.9, Math.max(7, w * 0.115), 'rgba(52,44,36,0.7)', 'center', 'middle', 'normal', true);
      // 类型 + 级别（I / II / III）
      Pen.text(ctx, cat.label + ' ' + Config.CARD_LEVELS[lvIdx], x + w * 0.2, y + h * 0.12, Math.max(8, w * 0.13), '#f7efdd', 'center', 'middle', 'bold', true);
    }
    // 级别小点（三档，点亮到当前级别）
    var pipR = Math.max(1.6, w * 0.028);
    for (var pp = 0; pp < 3; pp++) {
      ctx.save();
      ctx.globalAlpha = pp <= lvIdx ? 0.95 : 0.3;
      ctx.fillStyle = pp <= lvIdx ? '#f0d089' : '#6b6154';
      ctx.beginPath();
      ctx.arc(x + w * 0.16 + pp * pipR * 3, y + h - Math.max(5, h * 0.045), pipR, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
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
    thorns: thorns,
    city: city,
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
