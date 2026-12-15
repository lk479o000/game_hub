/**
 * 战场渲染：坐标映射、静态背景（宣纸+城墙+远山）、据点/军阵/墨效。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pen.js'), require('./units.js'), require('../core/config.js'));
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Field = factory(root.InkSiege.Pen, root.InkSiege.Units, root.InkSiege.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Pen, Units, Config) {
  'use strict';

  var WORLD = Config.WORLD;
  var bgCache = {};

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function layout(w, h, safeTop, safeBottom) {
    var top = Math.max(28, safeTop || 0) + 54;
    var barH = clamp(h * 0.16, 108, 154);
    var bottomPad = Math.max(6, safeBottom || 0);
    var barY = h - bottomPad - barH;
    var fx = w * 0.025;
    var fy = top;
    var fw = w - fx * 2;
    var fh = barY - 8 - fy;
    if (fh < 240) fh = 240;
    var scale = Math.min(fw / WORLD.w, fh / WORLD.h);
    return {
      w: w, h: h,
      top: top,
      field: { x: fx, y: fy, w: fw, h: fh },
      scale: scale,
      ox: fx + (fw - WORLD.w * scale) / 2,
      oy: fy + (fh - WORLD.h * scale) / 2,
      bar: { x: 0, y: barY, w: w, h: barH },
      safeTop: safeTop || 0,
      safeBottom: bottomPad
    };
  }

  function toScreen(lay, wx, wy) {
    return { x: lay.ox + wx * lay.scale, y: lay.oy + wy * lay.scale };
  }

  function toWorld(lay, sx, sy) {
    return { x: (sx - lay.ox) / lay.scale, y: (sy - lay.oy) / lay.scale };
  }

  function inField(lay, sx, sy) {
    var f = lay.field;
    return sx >= f.x && sx <= f.x + f.w && sy >= f.y && sy <= f.y + f.h;
  }

  /** 战场静态底：宣纸 + 城墙 + 远山 + 地形墨晕。 */
  function buildBackground(platform, lay, dark) {
    var key = Math.round(lay.w) + 'x' + Math.round(lay.h) + (dark ? ':d' : ':l');
    if (bgCache[key]) return bgCache[key];
    var canvas = platform.createCanvas(lay.w, lay.h);
    var c = canvas.getContext('2d');
    var paper = Pen.paperTile(platform, lay.w, lay.h, dark ? 'dark' : 'light');
    c.drawImage(paper, 0, 0, lay.w, lay.h);

    // 远山（只在城墙两侧露出）
    c.save();
    c.beginPath();
    c.rect(0, lay.field.y - 30, lay.w, lay.field.h + 30);
    c.clip();
    Pen.mountains(c, lay.w, lay.field.y + lay.field.h * 0.46, 'battle', { layers: 2, baseY: lay.field.y + 26, color: dark ? 'rgba(150,144,132,' : 'rgba(84,78,68,' });
    c.restore();

    // 地形墨晕（让中间有“沙盘”层次）
    var f = lay.field;
    Pen.wash(c, f.x + f.w * 0.5, f.y + f.h * 0.48, f.w * 0.52, dark ? 'rgba(190,182,166,ALPHA)' : 'rgba(120,108,86,ALPHA)', dark ? 0.12 : 0.1, 'wash');
    Pen.wash(c, f.x + f.w * 0.18, f.y + f.h * 0.3, f.w * 0.3, dark ? 'rgba(200,190,172,ALPHA)' : 'rgba(90,80,64,ALPHA)', 0.07, 'wash2');

    // 城墙
    var wallH = clamp(lay.h * 0.062, 42, 66);
    Pen.cityWall(c, -8, lay.field.y + 6, lay.w + 16, wallH, { dark: dark });

    // 沙盘边线（左右虚线）
    c.save();
    c.globalAlpha = 0.28;
    c.strokeStyle = dark ? '#c9bea7' : '#4a4238';
    c.lineWidth = 1;
    c.setLineDash([3, 6]);
    var lx = f.x + f.w * 0.055;
    var rx = f.x + f.w * 0.945;
    c.beginPath();
    c.moveTo(lx, f.y + wallH + 14);
    c.lineTo(lx, f.y + f.h - 8);
    c.moveTo(rx, f.y + wallH + 14);
    c.lineTo(rx, f.y + f.h - 8);
    c.stroke();
    c.restore();

    // 两端城门墨影
    Pen.wash(c, f.x + f.w * 0.5, f.y + 8, f.w * 0.24, dark ? 'rgba(0,0,0,ALPHA)' : 'rgba(40,32,24,ALPHA)', 0.16, 'gatewash');
    Pen.wash(c, f.x + f.w * 0.5, f.y + f.h - 6, f.w * 0.26, dark ? 'rgba(0,0,0,ALPHA)' : 'rgba(40,32,24,ALPHA)', 0.12, 'gatewash2');

    bgCache[key] = canvas;
    return canvas;
  }

  function Field() {
    this.particles = [];
    this.texts = [];
    this.shake = 0;
    this.time = 0;
    this.bg = null;
    this.bgKey = '';
  }

  Field.prototype.reset = function () {
    this.particles = [];
    this.texts = [];
    this.shake = 0;
  };

  Field.prototype.addFx = function (fx) {
    var self = this;
    if (fx.t === 'deploy') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.55, color: fx.side === 'red' ? Units.RED : Units.INK, r0: 6, r1: 46 });
    } else if (fx.t === 'annihilate') {
      for (var i = 0; i < 4; i++) {
        this.particles.push({
          kind: 'drop', x: fx.x, y: fx.y, age: 0, life: 0.5 + Math.random() * 0.3,
          vx: (Math.random() - 0.5) * 46, vy: -18 - Math.random() * 34,
          r: 1.2 + Math.random() * 2.1, color: fx.side === 'red' ? '#b8453a' : '#241f1b'
        });
      }
      this.particles.push({ kind: 'blot', x: fx.x, y: fx.y, age: 0, life: 0.42, r0: 3, r1: 13, color: fx.side === 'red' ? '#b8453a' : '#241f1b' });
    } else if (fx.t === 'capture') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.8, color: fx.side === 'red' ? Units.RED : Units.INK, r0: 12, r1: 74 });
      this.particles.push({ kind: 'blot', x: fx.x, y: fx.y, age: 0, life: 0.7, r0: 10, r1: 34, color: fx.side === 'red' ? '#9d2f26' : '#221d19' });
      this.texts.push({ x: fx.x, y: fx.y - 16, age: 0, life: 1.2, text: (fx.side === 'blue' ? '墨染 ' : '敌夺 ') + this.nodeName(fx.node), color: fx.side === 'blue' ? Units.INK : Units.RED });
      this.shake = Math.max(this.shake, 3);
    } else if (fx.t === 'arrow') {
      this.particles.push({ kind: 'arrow', x: fx.x0, y: fx.y0, x2: fx.x1, y2: fx.y1, age: 0, life: 0.16, color: fx.side === 'red' ? '#8d2a22' : '#2b2620' });
    } else if (fx.t === 'build') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.5, color: '#4b3a2a', r0: 4, r1: 40 });
    } else if (fx.t === 'cast') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.6, color: fx.kind === 'rain' ? '#2b2620' : '#8a6a24', r0: 8, r1: 80 });
    } else if (fx.t === 'rainTick') {
      this.particles.push({ kind: 'rain', x: fx.x, y: fx.y, age: 0, life: 0.45, r: fx.radius, color: '#2b2620' });
    } else if (fx.t === 'gateHit') {
      this.particles.push({ kind: 'blot', x: fx.x, y: fx.y, age: 0, life: 0.6, r0: 10, r1: 60, color: '#2b2620' });
      this.texts.push({ x: fx.x, y: fx.y + 18, age: 0, life: 1, text: '-' + Math.round(fx.amount), color: '#7d221b' });
      this.shake = Math.max(this.shake, 7);
    } else if (fx.t === 'towerGone') {
      for (var k = 0; k < 5; k++) {
        this.particles.push({
          kind: 'drop', x: fx.x, y: fx.y - 10, age: 0, life: 0.55,
          vx: (Math.random() - 0.5) * 60, vy: -10 - Math.random() * 40,
          r: 1.6 + Math.random() * 2.4, color: '#3a3129'
        });
      }
    } else if (fx.t === 'combo') {
      for (var q = 0; q < 10; q++) {
        this.particles.push({
          kind: 'drop', x: fx.x, y: fx.y, age: 0, life: 0.7 + Math.random() * 0.4,
          vx: (Math.random() - 0.5) * 90, vy: -40 - Math.random() * 60,
          r: 2 + Math.random() * 3, color: q % 2 ? '#d8cdb4' : '#8a7f68'
        });
      }
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.7, color: '#d0722c', r0: 10, r1: 96 });
      this.texts.push({ x: fx.x, y: fx.y - 26, age: 0, life: 1.4, text: fx.name + '！', color: '#9d4a1c' });
      this.shake = Math.max(this.shake, 5);
    } else if (fx.t === 'summon') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.5, color: '#4a443d', r0: 4, r1: 44 });
      this.texts.push({ x: fx.x, y: fx.y - 18, age: 0, life: 1, text: '征兵 ' + fx.n, color: '#3a3a2c' });
    } else if (fx.t === 'boom') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.45, color: '#8a5a2a', r0: 6, r1: fx.radius || 50 });
      this.particles.push({ kind: 'blot', x: fx.x, y: fx.y, age: 0, life: 0.5, r0: 6, r1: 22, color: '#6d4a26' });
      this.shake = Math.max(this.shake, 4);
    } else if (fx.t === 'burnTick') {
      for (var b = 0; b < 3; b++) {
        this.particles.push({
          kind: 'drop', x: fx.x + (Math.random() - 0.5) * fx.radius, y: fx.y + (Math.random() - 0.5) * fx.radius * 0.6,
          age: 0, life: 0.4 + Math.random() * 0.3,
          vx: (Math.random() - 0.5) * 20, vy: -22 - Math.random() * 26,
          r: 1.2 + Math.random() * 1.6, color: '#c06a28'
        });
      }
    } else if (fx.t === 'start') {
      this.particles.push({ kind: 'ring', x: WORLD.w * 0.5, y: WORLD.h * 0.5, age: 0, life: 0.9, color: '#2b2620', r0: 20, r1: 260 });
    }
    void self;
  };

  Field.prototype.nodeName = function (id) {
    var map = Config.MAPS.standard.nodes.concat(Config.MAPS.wide.nodes, Config.MAPS.tutorial.nodes, Config.MAPS.tutorial2.nodes, Config.MAPS.tutorial3.nodes);
    for (var i = 0; i < map.length; i++) if (map[i].id === id) return map[i].name;
    return '';
  };

  Field.prototype.update = function (dt) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 26);
    var list = this.particles;
    for (var i = list.length - 1; i >= 0; i--) {
      var p = list[i];
      p.age += dt;
      if (p.kind === 'drop') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 150 * dt;
      }
      if (p.age >= p.life) list.splice(i, 1);
    }
    for (var k = this.texts.length - 1; k >= 0; k--) {
      var t = this.texts[k];
      t.age += dt;
      t.y -= dt * 16;
      if (t.age >= t.life) this.texts.splice(k, 1);
    }
  };

  Field.prototype.render = function (ctx, sim, lay, opts) {
    opts = opts || {};
    var dark = !!opts.dark;
    var bg = buildBackground(opts.platform, lay, dark);
    ctx.save();
    var sh = this.shake;
    if (sh > 0.2) ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    ctx.drawImage(bg, 0, 0, lay.w, lay.h);

    // 战场裁剪
    var f = lay.field;
    ctx.save();
    ctx.beginPath();
    ctx.rect(f.x, f.y + 4, f.w, f.h - 4);
    ctx.clip();

    // 中央要冲墨晕
    for (var ci = 0; ci < sim.nodes.length; ci++) {
      if (sim.nodes[ci].type !== 'central') continue;
      var cn = sim.nodes[ci];
      var cp = toScreen(lay, cn.x, cn.y);
      Pen.wash(ctx, cp.x, cp.y, 74 * lay.scale / 0.62, 'rgba(30,26,22,ALPHA)', 0.16, 'central');
    }

    // 据点
    for (var i = 0; i < sim.nodes.length; i++) {
      var n = sim.nodes[i];
      var p = toScreen(lay, n.x, n.y);
      Units.node(ctx, {
        node: { id: n.id, name: n.name, x: p.x, y: p.y, owner: n.owner, cap: n.cap, capSide: n.capSide, type: n.type, buff: n.buff, pulse: n.pulse },
        r: clamp(26 * lay.scale * 1.5, 17, 34),
        scale: lay.scale * 1.2,
        t: this.time,
        showBuff: true
      });
    }

    // 墨法区域
    for (var z = 0; z < sim.zones.length; z++) {
      var zone = sim.zones[z];
      var zp = toScreen(lay, zone.x, zone.y);
      var zr = zone.radius * lay.scale;
      var prog = zone.left / zone.total;
      ctx.save();
      if (zone.kind === 'rain') {
        ctx.globalAlpha = 0.22 + 0.12 * Math.sin(this.time * 9);
        Pen.inkBlob(ctx, zp.x, zp.y, zr, '#221d19', 'zone' + zone.id, 1, 0.22);
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = 'rgba(30,25,20,0.7)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 5]);
        ctx.beginPath();
        ctx.arc(zp.x, zp.y, zr, 0, Math.PI * 2);
        ctx.stroke();
      } else if (zone.kind === 'fire') {
        ctx.globalAlpha = 0.26 + 0.1 * Math.sin(this.time * 13);
        Pen.inkBlob(ctx, zp.x, zp.y, zr * 0.94, '#b3541f', 'zone' + zone.id, 1, 0.26);
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = '#d0722c';
        ctx.lineWidth = 1.8;
        for (var fa = 0; fa < 7; fa++) {
          var ang0 = fa / 7 * Math.PI * 2 + this.time * 0.8;
          var rr = zr * (0.7 + 0.22 * Math.sin(this.time * 6 + fa));
          ctx.beginPath();
          ctx.moveTo(zp.x + Math.cos(ang0) * rr * 0.45, zp.y + Math.sin(ang0) * rr * 0.45);
          ctx.quadraticCurveTo(
            zp.x + Math.cos(ang0 + 0.3) * rr, zp.y + Math.sin(ang0 + 0.3) * rr,
            zp.x + Math.cos(ang0) * rr, zp.y + Math.sin(ang0) * rr
          );
          ctx.stroke();
        }
      } else if (zone.kind === 'snare') {
        ctx.globalAlpha = 0.55;
        ctx.strokeStyle = '#5a4a32';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        for (var sr = 0; sr < 3; sr++) {
          ctx.beginPath();
          ctx.arc(zp.x, zp.y, zr * (0.42 + sr * 0.28), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      } else if (zone.kind === 'wall') {
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = '#6c7a55';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(zp.x, zp.y, zr * (0.72 + 0.1 * Math.sin(this.time * 4)), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.16;
        Pen.inkBlob(ctx, zp.x, zp.y, zr * 0.9, '#6c7a55', 'zone3' + zone.id, 1, 0.2);
      } else {
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = zone.side === 'red' ? '#8d2a22' : '#8a6a24';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.arc(zp.x, zp.y, zr * (0.7 + 0.3 * prog), 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.12;
        Pen.inkBlob(ctx, zp.x, zp.y, zr * 0.9, zone.side === 'red' ? '#a5352c' : '#8a6a24', 'zone2' + zone.id, 1, 0.2);
      }
      ctx.restore();
    }

    // 塔
    for (var ti = 0; ti < sim.towers.length; ti++) {
      var tw = sim.towers[ti];
      var tp = toScreen(lay, tw.x, tw.y);
      Units.tower(ctx, {
        x: tp.x, y: tp.y, size: clamp(lay.scale * 1.35, 0.6, 1.5),
        color: tw.side === 'red' ? Units.RED : '#241f1b',
        t: this.time, ratio: tw.ink / tw.maxInk, flash: tw.flash, side: tw.side
      });
    }

    // 兵（按 y 排序，靠下的压住靠上的）
    var units = sim.units.slice().sort(function (a, b) { return a.y - b.y; });
    for (var u = 0; u < units.length; u++) {
      var un = units[u];
      var up = toScreen(lay, un.x, un.y);
      var ratio = clamp(un.ink / un.maxInk, 0.08, 1);
      Units.soldier(ctx, {
        cls: un.cls,
        x: up.x,
        y: up.y,
        size: clamp(lay.scale * 1.35, 0.62, 1.6) * (un.side === 'neutral' ? 0.78 : 1),
        color: un.side === 'red' ? Units.RED : (un.side === 'neutral' ? '#7d7466' : '#1e1a17'),
        t: this.time,
        bob: un.bob,
        moving: !un.engaged,
        engaged: un.engaged,
        ratio: ratio
      });
      if (un.buffT > 0) {
        ctx.save();
        ctx.globalAlpha = 0.4;
        ctx.strokeStyle = '#c8a45c';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(up.x, up.y - 12, 15 * lay.scale * 1.6, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (un.defT > 0) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.strokeStyle = '#6c7a55';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(up.x, up.y - 10, 13 * lay.scale * 1.6, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        ctx.restore();
      }
      if (un.wet > 0) {
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.15 * Math.sin(this.time * 10 + un.id);
        ctx.fillStyle = '#2b4a5a';
        ctx.beginPath();
        ctx.arc(up.x + 9, up.y - 8, 2.1 * lay.scale * 1.6, 0, Math.PI * 2);
        ctx.arc(up.x + 13, up.y - 4, 1.6 * lay.scale * 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (un.slow > 0) {
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = '#7a6547';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(up.x - 10, up.y + 4);
        ctx.lineTo(up.x + 10, up.y + 4);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 墨效
    for (var pi = 0; pi < this.particles.length; pi++) {
      var pa = this.particles[pi];
      var k = pa.age / pa.life;
      var sp = toScreen(lay, pa.x, pa.y);
      ctx.save();
      if (pa.kind === 'ring') {
        ctx.globalAlpha = (1 - k) * 0.7;
        ctx.strokeStyle = pa.color;
        ctx.lineWidth = 2.2 * (1 - k) + 0.6;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, (pa.r0 + (pa.r1 - pa.r0) * k) * lay.scale * 1.5, 0, Math.PI * 2);
        ctx.stroke();
      } else if (pa.kind === 'blot') {
        ctx.globalAlpha = (1 - k) * 0.55;
        Pen.inkBlob(ctx, sp.x, sp.y, (pa.r0 + (pa.r1 - pa.r0) * k) * lay.scale * 1.5, pa.color, 'fx' + pi, 1, 0.3);
      } else if (pa.kind === 'drop') {
        ctx.globalAlpha = 1 - k * k;
        ctx.fillStyle = pa.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, pa.r * lay.scale * 1.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (pa.kind === 'arrow') {
        var sp2 = toScreen(lay, pa.x2, pa.y2);
        ctx.globalAlpha = 1 - k;
        ctx.strokeStyle = pa.color;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(sp.x, sp.y);
        ctx.lineTo(sp2.x, sp2.y);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(sp2.x, sp2.y, 2, 0, Math.PI * 2);
        ctx.fillStyle = pa.color;
        ctx.fill();
      } else if (pa.kind === 'rain') {
        ctx.globalAlpha = (1 - k) * 0.5;
        var rr = pa.r * lay.scale;
        for (var d = 0; d < 7; d++) {
          var ang = Pen.rnd(pi, d) * 6.28;
          var dist = Pen.rnd(pi + 3, d) * rr;
          ctx.fillStyle = '#2b2620';
          ctx.beginPath();
          ctx.arc(sp.x + Math.cos(ang) * dist, sp.y + Math.sin(ang) * dist, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 浮动文字
    for (var xi = 0; xi < this.texts.length; xi++) {
      var tx = this.texts[xi];
      var txp = toScreen(lay, tx.x, tx.y);
      ctx.save();
      ctx.globalAlpha = Math.min(1, (tx.life - tx.age) * 1.6);
      Pen.text(ctx, tx.text, txp.x, txp.y, 13, tx.color, 'center', 'middle', 'bold');
      ctx.restore();
    }

    // 出兵落点预览
    if (opts.preview) {
      var pw = opts.preview;
      var pp = toScreen(lay, pw.x, pw.y);
      var core = sim.sides.blue.core;
      var cp2 = toScreen(lay, core.x, core.y);
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = pw.ok ? '#2f6f8f' : '#a5352c';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 6]);
      var pts = pw.route && pw.route.length ? pw.route : [{ x: core.x, y: core.y }, { x: pw.x, y: pw.y }];
      ctx.beginPath();
      for (var pi2 = 0; pi2 < pts.length; pi2++) {
        var pt = toScreen(lay, pts[pi2].x, pts[pi2].y);
        if (pi2 === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      if (pts.length > 2) {
        var mid = toScreen(lay, pts[1].x, pts[1].y);
        ctx.globalAlpha = 0.85;
        Pen.text(ctx, pw.laneName || '', mid.x, mid.y + 12, 10, pw.ok ? '#2f6f8f' : '#a5352c', 'center', 'middle', 'bold');
      }
      ctx.globalAlpha = 0.75;
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pp.x, pp.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = pw.ok ? '#2f6f8f' : '#a5352c';
      ctx.fill();
      Pen.text(ctx, pw.label || '落点', pp.x, pp.y - 30, 11, pw.ok ? '#2f6f8f' : '#a5352c', 'center', 'middle', 'bold');
      ctx.restore();
    }

    ctx.restore(); // clip

    // 上下城门
    var blueCore = sim.sides.blue.core;
    var redCore = sim.sides.red.core;
    var bp = toScreen(lay, blueCore.x, blueCore.y);
    var rp = toScreen(lay, redCore.x, redCore.y);
    drawGate(ctx, lay, bp.x, bp.y, sim.sides.blue, 'blue', this.time);
    drawGate(ctx, lay, rp.x, rp.y, sim.sides.red, 'red', this.time);

    ctx.restore();
  };

  /** 城门/主营：墨池 + 城台剪影 + 血量墨环。 */
  function drawGate(ctx, lay, x, y, side, sideId, time) {
    var color = sideId === 'red' ? Units.RED : '#221d19';
    var ratio = Math.max(0.02, Math.min(1, side.coreHp / side.coreMax));
    var s = Math.max(0.55, Math.min(1.35, lay.scale * 1.55));
    ctx.save();
    // 墨池
    ctx.globalAlpha = 0.13;
    Pen.inkBlob(ctx, x, y + 8 * s, 34 * s, color, 'gate' + sideId, 1, 0.22);
    ctx.globalAlpha = 1;
    ctx.translate(x, y);
    // 城台
    ctx.fillStyle = sideId === 'red' ? '#8d2a22' : '#2b2620';
    ctx.beginPath();
    ctx.moveTo(-26 * s, 9 * s);
    ctx.lineTo(-20 * s, -9 * s);
    ctx.lineTo(20 * s, -9 * s);
    ctx.lineTo(26 * s, 9 * s);
    ctx.closePath();
    ctx.fill();
    // 垛口
    for (var i = -2; i <= 2; i++) {
      ctx.fillRect((i * 10 - 3) * s, -13 * s, 6 * s, 5 * s);
    }
    // 门洞
    ctx.fillStyle = '#efe6d3';
    ctx.beginPath();
    ctx.moveTo(-6 * s, 8 * s);
    ctx.lineTo(-6 * s, 1 * s);
    ctx.arc(0, 1 * s, 6 * s, Math.PI, 0);
    ctx.lineTo(6 * s, 8 * s);
    ctx.closePath();
    ctx.fill();
    // 旗
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -13 * s);
    ctx.lineTo(0, -24 * s);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -24 * s);
    ctx.lineTo(11 * s, -21 * s);
    ctx.lineTo(0, -18 * s);
    ctx.closePath();
    ctx.fillStyle = sideId === 'red' ? '#d05a4c' : '#c8a45c';
    ctx.fill();
    // 标签
    Pen.text(ctx, sideId === 'red' ? '敌' : '我', 0, -1 * s, 9 * s, '#f4ecdb', 'center', 'middle', 'bold');
    // 裂缝：城门越残，裂纹越多
    if (ratio < 0.82) {
      var cracks = Math.min(6, Math.round((1 - ratio) * 8));
      ctx.save();
      ctx.globalAlpha = 0.45 + 0.35 * (1 - ratio);
      ctx.strokeStyle = '#f2ead8';
      ctx.lineWidth = 1.1;
      for (var ci = 0; ci < cracks; ci++) {
        var a0 = Pen.rnd('crack' + sideId, ci) * Math.PI * 2;
        var rr = 12 * s;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a0) * rr, Math.sin(a0) * rr * 0.7);
        ctx.lineTo(Math.cos(a0 + 0.22) * (rr + 8 * s), Math.sin(a0 + 0.22) * (rr + 8 * s) * 0.7);
        ctx.lineTo(Math.cos(a0 + 0.1) * (rr + 14 * s), Math.sin(a0 + 0.1) * (rr + 14 * s) * 0.7);
        ctx.stroke();
      }
      ctx.restore();
    }
    // 城门血量
    Pen.text(ctx, String(Math.ceil(side.coreHp)), 0, 42 * s, Math.max(9, 10 * s), color, 'center', 'middle', 'bold');
    // 墨环
    ctx.strokeStyle = 'rgba(40,34,28,0.22)';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(0, 0, 30 * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 30 * s, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
    ctx.stroke();
    ctx.restore();
  }

  function text(ctx, str, x, y, size, color, align, baseline, weight, sans) {
    Pen.text(ctx, str, x, y, size, color, align, baseline, weight, sans);
  }

  return {
    Field: Field,
    layout: layout,
    toScreen: toScreen,
    toWorld: toWorld,
    inField: inField,
    buildBackground: buildBackground,
    text: text
  };
}));
