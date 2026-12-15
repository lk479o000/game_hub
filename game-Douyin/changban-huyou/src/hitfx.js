/**
 * 长坂护幼 · 单位级打击美术（每一类单位有自己的轨迹形状 / 颜色 / 节奏 / 命中反馈）
 *
 * 参考同类作品的可执行规则（不是「加个火花」）：
 * 1. 轮廓先于颜色：枪是「细长突刺」、刀是「弧月」、弓是「直细箭线」、骑是「楔形冲击」，
 *    即使全部去色也能凭形状分辨是谁打出的。
 * 2. 命中要「定格」：重击/暴击额外顿帧 + 一段短白闪，普通命中只有 0.1s 内收束的碎片。
 * 3. 色相分工：我方暖金（赵云）/冷白（枪）/朱红（刀）/木黄（弓）/蓝灰（骑）；
 *    敌方统一压暗并偏赭，首领用朱红大弧，避免与我方混淆。
 * 4. 层次：每次命中 = 轨迹 + 命中环 + 碎片 + （重击时才有的）冲击波，普通命中不给冲击波。
 * 5. 数量守纪律：同屏同类碎片有上限，回收最旧，宁少勿糊。
 */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.HitFx = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var hasNode = typeof module === 'object' && module.exports && typeof require === 'function';
  var Config = hasNode ? require('./config.js') : root.CBH.Config;

  var TAU = Math.PI * 2;

  /** 单位 × 打击项覆盖表：key 必须与 core 里的 kind/type 一致 */
  var STYLES = {
    /* ---------------- 我方：赵云与四兵种 ---------------- */
    player: {
      label: '赵云 · 枪', shape: 'thrust', color: '#f2e6cd', accent: '#c6973f',
      len: 96, width: 13, dur: 0.22, shards: 4, ring: 22, shake: 1.1, halt: 0.055, sfx: 'slash'
    },
    qiang: {
      label: '枪兵', shape: 'thrust', color: '#dbe6ea', accent: '#8f3b2f',
      len: 62, width: 8, dur: 0.18, shards: 3, ring: 14, shake: 0.5, halt: 0.02, sfx: 'slash'
    },
    dao: {
      label: '刀兵', shape: 'arc', color: '#e88a63', accent: '#a3342a',
      len: 52, width: 15, dur: 0.2, shards: 3, ring: 16, shake: 0.7, halt: 0.03, sfx: 'slash'
    },
    gong: {
      label: '弓兵', shape: 'streak', color: '#e8c878', accent: '#9b6a35',
      len: 88, width: 3.5, dur: 0.16, shards: 2, ring: 9, shake: 0.3, halt: 0, sfx: 'arrow'
    },
    qi: {
      label: '骑兵', shape: 'wedge', color: '#9fc0d8', accent: '#3d6484',
      len: 66, width: 20, dur: 0.26, shards: 4, ring: 18, shake: 0.9, halt: 0.035, sfx: 'dash'
    },

    /* ---------------- 敌方兵种 ---------------- */
    spear: {
      label: '曹枪兵', shape: 'thrust', color: '#8d3a2f', accent: '#5a1f1b',
      len: 40, width: 5, dur: 0.16, shards: 2, ring: 8, shake: 0.2, halt: 0, sfx: 'hit'
    },
    archer: {
      label: '曹弓手', shape: 'streak', color: '#9b6a35', accent: '#6d4823',
      len: 58, width: 2.5, dur: 0.14, shards: 1, ring: 6, shake: 0.15, halt: 0, sfx: 'arrow'
    },
    shield: {
      label: '盾卫', shape: 'shock', color: '#7d8a92', accent: '#5d4a3a',
      len: 34, width: 9, dur: 0.24, shards: 3, ring: 20, shake: 0.8, halt: 0.03, sfx: 'hit'
    },
    charge: {
      label: '曹轻骑', shape: 'wedge', color: '#7c4a2c', accent: '#4a2a15',
      len: 54, width: 14, dur: 0.2, shards: 2, ring: 10, shake: 0.5, halt: 0.02, sfx: 'dash'
    },
    horn: {
      label: '曹号角兵', shape: 'call', color: '#c6973f', accent: '#7a5a2a',
      len: 40, width: 5, dur: 0.5, shards: 0, ring: 26, shake: 0, halt: 0, sfx: 'warn'
    },

    /* ---------------- 首领与特殊 ---------------- */
    boss: {
      label: '曹军都督', shape: 'arc', color: '#d24b32', accent: '#5a1f1b',
      len: 120, width: 26, dur: 0.34, shards: 6, ring: 34, shake: 2.2, halt: 0.07, sfx: 'boss'
    },
    banner: {
      label: '督战旗', shape: 'shock', color: '#c6973f', accent: '#7d2119',
      len: 40, width: 10, dur: 0.26, shards: 3, ring: 22, shake: 0.6, halt: 0.02, sfx: 'hit'
    }
  };

  // 兵符稀有度 → 描边点缀色（同兵种也能看出品阶）
  var RARITY = { 1: '#9c8b73', 2: '#5f8068', 3: '#3d6484', 4: '#8a5aa8', 5: '#c2452f', 6: '#c6973f' };

  var MAX_ITEMS = 64;
  var MAX_PER_STYLE = 10;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function HitFx() {
    this.items = [];
    this.time = 0;
    this.stats = { spawned: 0, recycled: 0 };
  }

  HitFx.prototype.styleOf = function (key) { return STYLES[key] || STYLES.spear; };
  HitFx.prototype.styles = function () { return Object.keys(STYLES); };

  HitFx.prototype._push = function (item) {
    this.items.push(item);
    while (this.items.length > MAX_ITEMS) { this.items.shift(); this.stats.recycled++; }
    var same = 0;
    for (var i = this.items.length - 1; i >= 0; i--) {
      if (this.items[i].key === item.key) same++;
    }
    if (same > MAX_PER_STYLE) {
      for (var j = 0; j < this.items.length; j++) {
        if (this.items[j].key === item.key) { this.items.splice(j, 1); this.stats.recycled++; break; }
      }
    }
    this.stats.spawned++;
    return item;
  };

  /** 我方兵种出手：从 (x,y) 飞向 (tx,ty)，轨迹形状按兵种 */
  HitFx.prototype.spawnShot = function (kind, x, y, tx, ty, opts) {
    opts = opts || {};
    var st = this.styleOf(kind);
    return this._push({
      kind: 'shot', key: kind, st: st,
      x: x, y: y, tx: tx, ty: ty,
      angle: Math.atan2(ty - y, tx - x),
      t: 0, dur: st.dur + 0.05,
      tint: RARITY[opts.rarity] || st.accent,
      heavy: !!opts.heavy
    });
  };

  /** 命中：敌方兵种/首领被打，或被重击 */
  HitFx.prototype.spawnHit = function (type, x, y, opts) {
    opts = opts || {};
    var st = this.styleOf(type);
    var heavy = !!opts.heavy;
    return this._push({
      kind: 'hit', key: type, st: st,
      x: x, y: y,
      angle: opts.angle != null ? opts.angle : -Math.PI / 2,
      t: 0, dur: st.dur * (heavy ? 1.45 : 1),
      heavy: heavy, crit: !!opts.crit,
      tint: opts.crit ? '#f8f1de' : st.color
    });
  };

  /** 赵云本人的出手：比友军枪更长更亮，重击再叠一圈冲击波 */
  HitFx.prototype.spawnPlayerStrike = function (x, y, angle, heavy) {
    return this._push({
      kind: 'hit', key: 'player', st: STYLES.player,
      x: x, y: y, angle: angle,
      t: 0, dur: STYLES.player.dur * (heavy ? 1.6 : 1),
      heavy: !!heavy, crit: false, tint: STYLES.player.color
    });
  };

  HitFx.prototype.update = function (dt) {
    this.time += dt;
    for (var i = this.items.length - 1; i >= 0; i--) {
      var it = this.items[i];
      it.t += dt;
      if (it.t >= it.dur) this.items.splice(i, 1);
    }
  };

  /* --------------------------------- 绘制 --------------------------------- */

  function tri(ctx, x, y, ang, len, wid) {
    // 细长突刺：菱形枪芒
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.lineTo(x + Math.cos(ang + Math.PI / 2) * wid * 0.5, y + Math.sin(ang + Math.PI / 2) * wid * 0.5);
    ctx.lineTo(x - Math.cos(ang) * len * 0.35, y - Math.sin(ang) * len * 0.35);
    ctx.lineTo(x + Math.cos(ang - Math.PI / 2) * wid * 0.5, y + Math.sin(ang - Math.PI / 2) * wid * 0.5);
    ctx.closePath();
  }

  HitFx.prototype._drawShape = function (ctx, it, p) {
    var st = it.st, k = 1 - p;
    var ang = it.angle;
    var len = st.len * (it.kind === 'shot' ? 1 : 0.9) * (0.55 + k * 0.45);
    var wid = st.width * (0.5 + k * 0.5);
    ctx.globalAlpha = clamp(k * 1.15, 0, 1);

    if (st.shape === 'thrust') {
      ctx.fillStyle = it.tint;
      tri(ctx, it.x, it.y, ang, len, wid);
      ctx.fill();
    } else if (st.shape === 'arc') {
      ctx.strokeStyle = st.color;
      ctx.lineWidth = wid;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(it.x, it.y, len * 0.8, ang - 1.15 + p * 0.5, ang + 1.15 + p * 0.5);
      ctx.stroke();
      ctx.globalAlpha *= 0.55;
      ctx.strokeStyle = st.accent;
      ctx.lineWidth = wid * 0.45;
      ctx.beginPath();
      ctx.arc(it.x, it.y, len * 0.62, ang - 0.9 + p * 0.5, ang + 0.9 + p * 0.5);
      ctx.stroke();
    } else if (st.shape === 'streak') {
      var g = ctx.createLinearGradient(it.x, it.y, it.x + Math.cos(ang) * len, it.y + Math.sin(ang) * len);
      g.addColorStop(0, st.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.strokeStyle = g;
      ctx.lineWidth = wid;
      ctx.beginPath();
      ctx.moveTo(it.x, it.y);
      ctx.lineTo(it.x + Math.cos(ang) * len, it.y + Math.sin(ang) * len);
      ctx.stroke();
    } else if (st.shape === 'wedge') {
      ctx.fillStyle = st.color;
      ctx.beginPath();
      ctx.moveTo(it.x + Math.cos(ang) * len, it.y + Math.sin(ang) * len);
      ctx.lineTo(it.x + Math.cos(ang + 0.42) * len * 0.36, it.y + Math.sin(ang + 0.42) * len * 0.36);
      ctx.lineTo(it.x + Math.cos(ang - 0.42) * len * 0.36, it.y + Math.sin(ang - 0.42) * len * 0.36);
      ctx.closePath();
      ctx.fill();
    } else if (st.shape === 'shock') {
      ctx.strokeStyle = st.color;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.arc(it.x, it.y, len * (0.4 + p * 0.9), 0, TAU);
      ctx.stroke();
    } else if (st.shape === 'call') {
      ctx.strokeStyle = st.color;
      ctx.lineWidth = 2.5;
      for (var r = 0; r < 3; r++) {
        ctx.globalAlpha = clamp(k * (1 - r * 0.28), 0, 1);
        ctx.beginPath();
        ctx.arc(it.x, it.y, len * (0.5 + p * 1.4) + r * 12, 0, TAU);
        ctx.stroke();
      }
    }
  };

  HitFx.prototype._drawImpact = function (ctx, it, p) {
    var st = it.st;
    if (!st.ring) return;
    var k = 1 - p;
    // 命中环：普通命中只有一圈细环，重击/暴击才有第二圈与碎片
    ctx.globalAlpha = clamp(k * 0.9, 0, 1);
    ctx.strokeStyle = it.tint;
    ctx.lineWidth = it.heavy ? 3.2 : 1.6;
    ctx.beginPath();
    ctx.arc(it.x, it.y, st.ring * (0.35 + p * 1.15), 0, TAU);
    ctx.stroke();

    var shards = it.heavy ? st.shards + 3 : st.shards;
    if (shards > 0) {
      ctx.fillStyle = it.heavy ? st.accent : it.tint;
      ctx.globalAlpha = clamp(k * 0.85, 0, 1);
      for (var i = 0; i < shards; i++) {
        var a = it.angle + (i / shards) * TAU + p * 0.8;
        var d = st.ring * (0.5 + p * 1.2);
        var s = (it.heavy ? 3.6 : 2.4) * k;
        ctx.fillRect(it.x + Math.cos(a) * d - s / 2, it.y + Math.sin(a) * d - s / 2, s, s);
      }
    }
    if (it.heavy) {
      ctx.globalAlpha = clamp(k * 0.5, 0, 1);
      ctx.strokeStyle = '#f8f1de';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(it.x, it.y, st.ring * (0.5 + p * 1.9), 0, TAU);
      ctx.stroke();
    }
  };

  HitFx.prototype.draw = function (ctx) {
    if (!ctx || !this.items.length) return;
    ctx.save();
    for (var i = 0; i < this.items.length; i++) {
      var it = this.items[i];
      var p = clamp(it.t / it.dur, 0, 1);
      if (it.kind === 'shot') {
        // 飞行：起点到终点的进度由 p 决定，命中后才出现命中环
        var px = it.x + (it.tx - it.x) * clamp(p * 1.6, 0, 1);
        var py = it.y + (it.ty - it.y) * clamp(p * 1.6, 0, 1);
        var ghost = { x: px, y: py, angle: it.angle, st: it.st, kind: it.kind, tint: it.tint, heavy: it.heavy };
        this._drawShape(ctx, ghost, p);
        if (p > 0.55) {
          ctx.globalAlpha = clamp((p - 0.55) * 1.6, 0, 1);
          ctx.strokeStyle = it.tint;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(it.tx, it.ty, it.st.ring * (0.3 + (p - 0.55) * 2.2), 0, TAU);
          ctx.stroke();
        }
      } else {
        this._drawShape(ctx, it, p);
        this._drawImpact(ctx, it, p);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  };

  /** 屏幕反馈：重击/首领命中才给震屏，避免整局都在抖 */
  HitFx.prototype.shakeOf = function (type, heavy) {
    var st = this.styleOf(type);
    return (heavy ? st.shake * 1.6 : st.shake * 0.6);
  };
  HitFx.prototype.haltOf = function (type, heavy) {
    var st = this.styleOf(type);
    return heavy ? Math.max(st.halt, 0.05) : st.halt * 0.5;
  };

  return { HitFx: HitFx, STYLES: STYLES, RARITY: RARITY };
});
