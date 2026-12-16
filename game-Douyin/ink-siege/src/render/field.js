/**
 * 战场渲染：坐标映射、静态背景（宣纸 + 远山 + 地形墨晕）、城池/兵/塔/墨效。
 * 本轮没有上下城门，画面中间是若干具名城池；2~5 个势力用不同墨色区分。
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

  /**
   * 尺寸实测：不再相信「配置里的比例 = 画面上的比例」。
   *
   * 兵/塔的绘制函数会超出名义高度（骑兵的枪、马头、脚下墨影），城池又会被层级环、
   * 人口弧、城名文字撑大，所以配置里写 0.72 并不等于屏幕上 0.72。
   * 这里用离屏 canvas 把同一个绘制函数单独画一遍，读回不透明像素包围盒，
   * 得到「兵 size=1 的真实绘制高」「城半径 r 的真实绘制直径」，再反推尺寸。
   * 结果按皮肤 + 半径缓存，一次战斗只算一次。
   */
  var artCache = {};
  /** 兜底值来自 tools/measure-scale.js 的实测输出（取不到像素时用）。 */
  var FALLBACK = { unitH1: 41, towerH1: 52, cityK: 1.62 };

  function alphaBox(platform, size, draw) {
    var cv = platform.createCanvas(size, size);
    var ctx = cv.getContext('2d');
    if (!ctx) return null;
    ctx.clearRect(0, 0, size, size);
    ctx.save();
    draw(ctx);
    ctx.restore();
    var data;
    try { data = ctx.getImageData(0, 0, size, size).data; } catch (e) { return null; }
    if (!data || !data.length) return null;
    var minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
    for (var y = 0; y < size; y++) {
      for (var x = 0; x < size; x++) {
        if (data[(y * size + x) * 4 + 3] > 8) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return null;
    return { w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  function measureArt(platform, skinId) {
    var key = skinId || 'mo';
    if (artCache[key]) return artCache[key];
    var m = { unitH1: 0, unitW1: 0, towerH1: 0, city: {} };
    var classes = ['spear', 'cav', 'shield', 'bow', 'sword', 'boar', 'ghost', 'beast'];
    // 走动/挥击会改变剪影高度（马腿摆动、枪尖上挑），所以按多个动画相位取最大值，
    // 否则「平均相位」量出来的 40px 在战场上会出现 44px 的帧。
    var phases = [0, 0.13, 0.26, 0.39, 0.52, 0.65, 0.78, 0.91];
    for (var i = 0; i < classes.length; i++) {
      for (var ph = 0; ph < phases.length; ph++) {
        var bb = alphaBox(platform, 128, (function (cls, t, bob) {
          return function (ctx) {
            Units.soldier(ctx, {
              cls: cls, x: 64, y: 100, size: 1, color: '#1b1815',
              t: t, bob: bob, ratio: 1, engaged: true, moving: true
            });
          };
        })(classes[i], phases[ph], ph * 0.7));
        if (bb && bb.h > m.unitH1) { m.unitH1 = bb.h; m.unitW1 = Math.max(m.unitW1, bb.w); }
      }
    }
    var tb = alphaBox(platform, 128, function (ctx) {
      Units.tower(ctx, { x: 64, y: 100, size: 1, color: '#1b1815', t: 0.35, ratio: 1, side: 0 });
    });
    if (tb) m.towerH1 = tb.h;
    if (!m.unitH1) m.unitH1 = FALLBACK.unitH1;
    if (!m.towerH1) m.towerH1 = FALLBACK.towerH1;
    artCache[key] = m;
    return m;
  }

  /**
   * 城池「外圈直径」：用空名、0 级、无人口的城单独画一遍量包围盒，
   * 量到的是 r×1.52 的虚线圈 + 描边，不含城名/角标/层级字母（那些在圈内，不改变外圈大小）。
   */
  function cityDrawn(platform, m, r, dense) {
    var key = r.toFixed(2) + (dense ? 'd' : '');
    if (m.city[key] !== undefined) return m.city[key];
    var box = 180;
    // 固定用 dense 模式量：dense 下不画类型角标与层级字母（那些是贴在圈外的装饰，
    // 会把包围盒撑大 18%，量出来的「城直径」就不是外圈了）。
    var bb = alphaBox(platform, box, function (ctx) {
      Units.city(ctx, {
        r: r, dense: true, t: 0.4, scale: 1,
        city: {
          id: 1, name: '', x: box / 2, y: box / 2, owner: 0, type: 'attack',
          // cap/hp 置 0：不画驻兵数字与血条文字，量到的是「外圈 + 墨晕」这个可见轮廓
          tier: 0, maxLevel: 0, pop: 0, need: 1, cap: 0, hp: 0, maxHp: 0
        }
      });
    });
    var d = bb ? Math.max(bb.w, bb.h) : r * FALLBACK.cityK * 2;
    m.city[key] = d;
    return d;
  }

  /**
   * 战场尺寸：兵高 = 城池绘制直径 × RULE.unitToCityDrawn，再除以实测的 sprite 溢出系数。
   * 没有独立最小值：密图把城缩到 9px，兵就跟着等比缩到 4px，不会把人撑大。
   */
  function sizesFor(platform, cityRx, dense, skinId) {
    var m = measureArt(platform, skinId);
    var cityD = cityDrawn(platform, m, cityRx, dense);
    var R = Config.RULE;
    var unitPx = cityD * R.unitToCityDrawn;
    var towerPx = cityD * R.towerToCityDrawn;
    var propPx = cityD * R.propToCityDrawn;
    return {
      cityD: cityD,
      unitPx: unitPx, unitSize: unitPx / m.unitH1,
      towerPx: towerPx, towerSize: towerPx / m.towerH1,
      propPx: propPx,
      unitH1: m.unitH1, towerH1: m.towerH1
    };
  }

  function factionColor(fid) {
    if (fid === 0) return (Pen.palette && Pen.palette().ink) || '#1e1a17';
    if (fid === undefined || fid === null || fid < 0) return (Pen.palette && Pen.palette().neutral) || '#7d7466';
    return Config.FACTION_COLORS[fid] || '#1e1a17';
  }

  /**
   * 战场布局 + 视野（相机）。
   *
   * 旧做法：所有图都塞进同一块 600×980 盘面，城池半径写死 15~34px。
   * 结果 1419 座城按同一尺寸画，密图相邻城直接叠在一起（参照判读：格宽 25、城径 50、
   * 实际最近两城间距 75 单位起）。
   *
   * 新做法：
   * 1) 每张图按自己的城域包围盒整图缩放（密图不再被盘面尺寸稀释）；
   * 2) 若整图缩放后最近两城间距仍小于点选热区，则对整图再放大（zoom ≤ 1.9），
   *    让城池跟着一起变大，而不是把城缩成点；
   * 3) 放大后视野会超出屏幕，由 cam 记录中心点，玩家拖空地平移。
   */
  function layout(w, h, safeTop, safeBottom, map, cam) {
    var top = Math.max(28, safeTop || 0) + 54;
    var barH = clamp(h * 0.125, 84, 108);
    var bottomPad = Math.max(6, safeBottom || 0);
    var barY = h - bottomPad - barH;
    var fx = w * 0.025;
    var fy = top;
    var fw = w - fx * 2;
    var fh = barY - 8 - fy;
    if (fh < 240) fh = 240;

    var scale = Math.min(fw / WORLD.w, fh / WORLD.h);
    var ox = fx + (fw - WORLD.w * scale) / 2;
    var oy = fy + (fh - WORLD.h * scale) / 2;
    var view = { zoom: 1, cx: WORLD.w / 2, cy: WORLD.h / 2, viewW: WORLD.w, viewH: WORLD.h, bbox: null, pannable: false };

    if (map && map.bbox && map.minGap) {
      var b = map.bbox;
      var pad = Math.max(map.minGap * 0.5, 14);
      var spanX = Math.max(1, (b.x1 - b.x0) + pad * 2);
      var spanY = Math.max(1, (b.y1 - b.y0) + pad * 2);
      var fit = Math.min(fw / spanX, fh / spanY, 1.15);
      var gapPx = Math.max(1, map.minGap * fit);
      var zoom = clamp((Config.RULE.cityHotPx * 1.1) / gapPx, 1, 2);
      var s = fit * zoom;
      var viewW = fw / s;
      var viewH = fh / s;
      var cx = cam && typeof cam.cx === 'number' ? cam.cx : (b.x0 + b.x1) / 2;
      var cy = cam && typeof cam.cy === 'number' ? cam.cy : (b.y0 + b.y1) / 2;
      var slackX = (b.x1 - b.x0) * 0.06 + 6;
      var slackY = (b.y1 - b.y0) * 0.06 + 6;
      if (viewW < (b.x1 - b.x0) + slackX * 2) cx = clamp(cx, b.x0 + viewW / 2 - slackX, b.x1 - viewW / 2 + slackX);
      else cx = (b.x0 + b.x1) / 2;
      if (viewH < (b.y1 - b.y0) + slackY * 2) cy = clamp(cy, b.y0 + viewH / 2 - slackY, b.y1 - viewH / 2 + slackY);
      else cy = (b.y0 + b.y1) / 2;
      scale = s;
      ox = fx + fw / 2 - cx * scale;
      oy = fy + fh / 2 - cy * scale;
      view.zoom = zoom;
      view.cx = cx;
      view.cy = cy;
      view.viewW = viewW;
      view.viewH = viewH;
      view.bbox = b;
      view.pannable = zoom > 1.02;
    }

    return {
      w: w, h: h,
      top: top,
      field: { x: fx, y: fy, w: fw, h: fh },
      scale: scale,
      ox: ox,
      oy: oy,
      bar: { x: 0, y: barY, w: w, h: barH },
      cam: view,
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

  /** 战场静态底：宣纸 + 远山 + 沙盘墨晕（无城墙、无城门）。 */
  function buildBackground(platform, lay, dark) {
    var styleId = (Pen.palette && Pen.palette().name) || 'mo';
    var key = Math.round(lay.w) + 'x' + Math.round(lay.h) + (dark ? ':d' : ':l') + ':' + styleId;
    if (bgCache[key]) return bgCache[key];
    var canvas = platform.createCanvas(lay.w, lay.h);
    var c = canvas.getContext('2d');
    var paper = Pen.paperTile(platform, lay.w, lay.h, dark ? 'dark' : 'light');
    c.drawImage(paper, 0, 0, lay.w, lay.h);

    c.save();
    c.beginPath();
    c.rect(0, lay.field.y - 30, lay.w, lay.field.h + 60);
    c.clip();
    Pen.mountains(c, lay.w, lay.field.y + lay.field.h * 0.4, 'battle',
      { layers: 2, baseY: lay.field.y + 20, color: dark ? 'rgba(150,144,132,' : 'rgba(84,78,68,' });
    c.restore();

    var f = lay.field;
    Pen.wash(c, f.x + f.w * 0.5, f.y + f.h * 0.5, f.w * 0.55, dark ? 'rgba(190,182,166,ALPHA)' : 'rgba(120,108,86,ALPHA)', dark ? 0.12 : 0.09, 'wash');
    Pen.wash(c, f.x + f.w * 0.2, f.y + f.h * 0.28, f.w * 0.3, dark ? 'rgba(200,190,172,ALPHA)' : 'rgba(90,80,64,ALPHA)', 0.06, 'wash2');
    Pen.wash(c, f.x + f.w * 0.8, f.y + f.h * 0.74, f.w * 0.28, dark ? 'rgba(200,190,172,ALPHA)' : 'rgba(90,80,64,ALPHA)', 0.06, 'wash3');

    // 沙盘边线
    c.save();
    c.globalAlpha = 0.26;
    c.strokeStyle = dark ? '#c9bea7' : '#4a4238';
    c.lineWidth = 1;
    c.setLineDash([3, 6]);
    c.strokeRect(f.x + 0.5, f.y + 0.5, f.w - 1, f.h - 1);
    c.restore();

    bgCache[key] = canvas;
    return canvas;
  }

  /**
   * 四套地图主题的地貌线稿（参照包 ground/11、21、31、41 四张底图归纳：
   * 山水、关隘、河洛、荒原），全部用 Canvas 线条自绘，不引用任何外部素材。
   */
  function drawTheme(ctx, lay, theme) {
    var f = lay.field;
    var rgb = (Pen.palette && Pen.palette().rgb) || '58,52,44';
    ctx.save();
    ctx.beginPath();
    ctx.rect(f.x, f.y, f.w, f.h);
    ctx.clip();
    ctx.strokeStyle = 'rgba(' + rgb + ',0.16)';
    ctx.fillStyle = 'rgba(' + rgb + ',0.10)';
    ctx.lineWidth = 1;
    var i, x, y;
    if (theme === 0) {
      // 山水：远山两叠 + 底部水纹
      for (var m = 0; m < 2; m++) {
        ctx.globalAlpha = m ? 0.5 : 0.9;
        ctx.beginPath();
        ctx.moveTo(f.x, f.y + f.h * (0.30 + m * 0.05));
        for (i = 0; i <= 8; i++) {
          x = f.x + f.w * (i / 8);
          y = f.y + f.h * (0.30 + m * 0.05) - 34 * Pen.rnd(i, m) - 8 * m;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(f.x + f.w, f.y + f.h * 0.5);
        ctx.lineTo(f.x, f.y + f.h * 0.5);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      for (i = 0; i < 7; i++) {
        y = f.y + f.h * (0.84 + i * 0.02);
        ctx.beginPath();
        ctx.moveTo(f.x + f.w * 0.06 + i * 6, y);
        ctx.lineTo(f.x + f.w * (0.94 - i * 0.03), y);
        ctx.stroke();
      }
    } else if (theme === 1) {
      // 关隘：两侧山墙 + 中间隘口
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y + f.h * 0.1);
      ctx.lineTo(f.x + f.w * 0.3, f.y + f.h * 0.38);
      ctx.lineTo(f.x + f.w * 0.22, f.y + f.h);
      ctx.lineTo(f.x, f.y + f.h);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(f.x + f.w, f.y + f.h * 0.1);
      ctx.lineTo(f.x + f.w * 0.7, f.y + f.h * 0.38);
      ctx.lineTo(f.x + f.w * 0.78, f.y + f.h);
      ctx.lineTo(f.x + f.w, f.y + f.h);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.moveTo(f.x + f.w * 0.5, f.y + f.h * 0.12);
      ctx.lineTo(f.x + f.w * 0.5, f.y + f.h * 0.88);
      ctx.setLineDash([2, 8]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (theme === 2) {
      // 河洛：斜贯的河道与两岸
      ctx.globalAlpha = 0.5;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y + f.h * 0.62);
      ctx.quadraticCurveTo(f.x + f.w * 0.5, f.y + f.h * 0.44, f.x + f.w, f.y + f.h * 0.6);
      ctx.lineTo(f.x + f.w, f.y + f.h * 0.74);
      ctx.quadraticCurveTo(f.x + f.w * 0.5, f.y + f.h * 0.56, f.x, f.y + f.h * 0.74);
      ctx.closePath();
      ctx.fill();
      ctx.globalAlpha = 1;
      for (i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.moveTo(f.x + f.w * 0.1, f.y + f.h * (0.66 + i * 0.012));
        ctx.quadraticCurveTo(f.x + f.w * 0.5, f.y + f.h * (0.5 + i * 0.012), f.x + f.w * 0.9, f.y + f.h * (0.64 + i * 0.012));
        ctx.stroke();
      }
    } else {
      // 荒原：碎石与裂纹
      for (i = 0; i < 18; i++) {
        x = f.x + f.w * Pen.rnd(i, 11);
        y = f.y + f.h * Pen.rnd(i, 23);
        ctx.globalAlpha = 0.4 + Pen.rnd(i, 7) * 0.4;
        ctx.beginPath();
        ctx.ellipse(x, y, 3 + Pen.rnd(i, 5) * 9, 1.6 + Pen.rnd(i, 9) * 4, Pen.rnd(i, 3) * 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 0.7;
      for (i = 0; i < 4; i++) {
        ctx.beginPath();
        ctx.moveTo(f.x + f.w * (0.1 + i * 0.22), f.y + f.h * 0.1);
        ctx.lineTo(f.x + f.w * (0.2 + i * 0.22), f.y + f.h * 0.55);
        ctx.lineTo(f.x + f.w * (0.14 + i * 0.22), f.y + f.h * 0.92);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function Field() {
    this.particles = [];
    this.texts = [];
    this.shake = 0;
    this.time = 0;
    /** 城池升级动画计时（cityId -> 剩余秒数），驱动人口条清零与层级圈增长。 */
    this.cityAnim = {};
  }

  Field.prototype.reset = function () {
    this.particles = [];
    this.texts = [];
    this.shake = 0;
    this.cityAnim = {};
  };

  Field.prototype.cityName = function (sim, id) {
    for (var i = 0; i < sim.cities.length; i++) if (sim.cities[i].id === id) return sim.cities[i].name;
    return '';
  };

  Field.prototype.addFx = function (fx) {
    var color = factionColor(fx.faction);
    var i, k;
    if (fx.t === 'deploy') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.55, color: color, r0: 6, r1: 44 });
    } else if (fx.t === 'spawn') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.4, color: color, r0: 4, r1: 24 });
    } else if (fx.t === 'annihilate') {
      for (i = 0; i < 4; i++) {
        this.particles.push({
          kind: 'drop', x: fx.x, y: fx.y, age: 0, life: 0.45 + Math.random() * 0.3,
          vx: (Math.random() - 0.5) * 44, vy: -18 - Math.random() * 32,
          r: 1.2 + Math.random() * 2, color: color
        });
      }
      this.particles.push({ kind: 'blot', x: fx.x, y: fx.y, age: 0, life: 0.4, r0: 3, r1: 12, color: color });
    } else if (fx.t === 'capture') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.85, color: color, r0: 12, r1: 78 });
      this.particles.push({ kind: 'blot', x: fx.x, y: fx.y, age: 0, life: 0.7, r0: 10, r1: 34, color: color });
      this.texts.push({ x: fx.x, y: fx.y - 18, age: 0, life: 1.3, text: '据 ' + (fx.name || ''), color: color });
      this.shake = Math.max(this.shake, 3);
    } else if (fx.t === 'upgrade') {
      var lvName = ['a', 'b', 'c', 'd', 'e'];
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.7, color: color, r0: 10, r1: 62 });
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.95, color: color, r0: 8, r1: 92 });
      this.texts.push({
        x: fx.x, y: fx.y - 20, age: 0, life: 1.3,
        text: '城池升级 ' + lvName[Math.max(0, (fx.tier || 0) - 1)] + '→' + lvName[Math.min(4, fx.tier || 0)],
        color: color
      });
      this.cityAnim[fx.city] = 0.6;
    } else if (fx.t === 'surrender') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 1.0, color: '#7d7466', r0: 16, r1: 110 });
      this.texts.push({ x: fx.x, y: fx.y - 26, age: 0, life: 1.8, text: '投降 · 城归残部', color: '#5a534a' });
    } else if (fx.t === 'npc') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.8, color: '#7d7466', r0: 10, r1: 54 });
    } else if (fx.t === 'absorb') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.4, color: color, r0: 4, r1: 26 });
    } else if (fx.t === 'broken') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.9, color: color, r0: 16, r1: 96 });
      this.particles.push({ kind: 'blot', x: fx.x, y: fx.y, age: 0, life: 0.8, r0: 12, r1: 44, color: color });
      this.texts.push({ x: fx.x, y: fx.y - 20, age: 0, life: 1.4, text: '破城', color: color });
      this.shake = Math.max(this.shake, 7);
    } else if (fx.t === 'arrow') {
      this.particles.push({ kind: 'arrow', x: fx.x0, y: fx.y0, x2: fx.x1, y2: fx.y1, age: 0, life: 0.16, color: color });
    } else if (fx.t === 'build') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.5, color: '#4b3a2a', r0: 4, r1: 38 });
    } else if (fx.t === 'cast') {
      // 施法表现按卡面走 CARD_FX（每张卡都有条目，不再统一一个圈）
      var cf = (Config.cardFx && Config.cardFx(fx.kind)) || null;
      var c0 = (cf && cf.color) || color;
      var r0 = (cf && cf.r0) || 8;
      var r1 = (cf && cf.r1) || 84;
      var style = (cf && cf.style) || 'burst';
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.62, color: c0, r0: r0, r1: r1 });
      if (style === 'burst') {
        this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.9, color: c0, r0: r0 * 0.6, r1: r1 * 1.15 });
        for (var cb = 0; cb < ((cf && cf.drops) || 8); cb++) {
          this.particles.push({
            kind: 'drop', x: fx.x, y: fx.y, age: 0, life: 0.45 + Math.random() * 0.45,
            vx: (Math.random() - 0.5) * 200, vy: -30 - Math.random() * 110,
            r: 1.4 + Math.random() * 2.6, color: cb % 2 ? c0 : '#3a3129'
          });
        }
      } else if (style === 'beam') {
        for (var bn = 0; bn < 5; bn++) {
          this.particles.push({
            kind: 'drop', x: fx.x, y: fx.y, age: 0, life: 0.4,
            vx: (Math.random() - 0.5) * 60, vy: -160 - Math.random() * 90,
            r: 1.4 + Math.random() * 1.8, color: c0
          });
        }
      } else if (style === 'summon') {
        this.particles.push({ kind: 'blot', x: fx.x, y: fx.y, age: 0, life: 0.6, r0: r0 * 0.6, r1: r1 * 0.7, color: c0 });
      } else if (style === 'build') {
        this.particles.push({ kind: 'ring', x: fx.x, y: fx.y + 10, age: 0, life: 0.7, color: c0, r0: 3, r1: r1 * 0.8 });
      } else {
        // zone：范围圈 + 内圈
        this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.85, color: c0, r0: r1 * 0.9, r1: r1 * 1.25 });
      }
      if (cf && cf.text) this.texts.push({ x: fx.x, y: fx.y - 22, age: 0, life: 1.0, text: cf.text, color: c0 });
      if (cf && cf.shake) this.shake = Math.max(this.shake, cf.shake);
    } else if (fx.t === 'summon') {
      var sf = (Config.cardFx && Config.cardFx(fx.cardId)) || null;
      var sc = (sf && sf.color) || color;
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.5, color: sc, r0: 6, r1: (sf && sf.r1) || 46 });
      this.particles.push({ kind: 'blot', x: fx.x, y: fx.y, age: 0, life: 0.55, r0: 6, r1: 22, color: sc });
    } else if (fx.t === 'convert') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.6, color: '#7a5a3a', r0: 4, r1: 34 });
      this.texts.push({ x: fx.x, y: fx.y - 16, age: 0, life: 0.9, text: '倒戈', color: '#7a5a3a' });
    } else if (fx.t === 'monster') {
      this.particles.push({ kind: 'blot', x: fx.x, y: fx.y, age: 0, life: 0.7, r0: 8, r1: 30, color: '#4a443d' });
    } else if (fx.t === 'mine') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.5, color: '#3a3129', r0: 3, r1: 40 });
      this.texts.push({ x: fx.x, y: fx.y - 14, age: 0, life: 0.8, text: '布雷', color: '#3a3129' });
    } else if (fx.t === 'firepit') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.7, color: '#8a5a2a', r0: 6, r1: fx.radius || 70 });
      this.particles.push({ kind: 'blot', x: fx.x, y: fx.y, age: 0, life: 0.8, r0: 10, r1: 34, color: '#8a5a2a' });
    } else if (fx.t === 'volley') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.5, color: '#8a6a24', r0: 6, r1: 60 });
    } else if (fx.t === 'charge') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.5, color: '#a5352c', r0: 8, r1: (fx.radius || 70) * 0.9 });
      this.texts.push({ x: fx.x, y: fx.y - 16, age: 0, life: 0.9, text: '冲锋', color: '#a5352c' });
    } else if (fx.t === 'refresh') {
      this.particles.push({ kind: 'blot', x: fx.x, y: fx.y, age: 0, life: 0.4, r0: 4, r1: 16, color: color });
    } else if (fx.t === 'thorn') {
      this.particles.push({ kind: 'drop', x: fx.x, y: fx.y, age: 0, life: 0.5, vx: 0, vy: -60, r: 2.2, color: '#a5352c' });
    } else if (fx.t === 'thornGone') {
      for (var tg = 0; tg < 6; tg++) {
        this.particles.push({
          kind: 'drop', x: fx.x, y: fx.y, age: 0, life: 0.5,
          vx: (Math.random() - 0.5) * 80, vy: -20 - Math.random() * 50,
          r: 1.4 + Math.random() * 1.8, color: '#3a3129'
        });
      }
    } else if (fx.t === 'towerShot') {
      this.particles.push({ kind: 'blot', x: fx.x, y: fx.y - 18, age: 0, life: 0.18, r0: 2, r1: 7, color: '#8a6a24' });
    } else if (fx.t === 'boom') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.5, color: '#8a5a2a', r0: 6, r1: fx.radius || 60 });
      for (k = 0; k < 8; k++) {
        this.particles.push({
          kind: 'drop', x: fx.x, y: fx.y, age: 0, life: 0.4 + Math.random() * 0.4,
          vx: (Math.random() - 0.5) * 120, vy: -20 - Math.random() * 60,
          r: 1.6 + Math.random() * 2.4, color: k % 2 ? '#c06a28' : '#3a3129'
        });
      }
      this.shake = Math.max(this.shake, 5);
    } else if (fx.t === 'heal') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.6, color: '#3f7d4a', r0: 8, r1: (fx.radius || 96) * 0.8 });
    } else if (fx.t === 'march') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.5, color: '#c8a45c', r0: 8, r1: (fx.radius || 100) * 0.8 });
    } else if (fx.t === 'order') {
      this.particles.push({ kind: 'ring', x: fx.x, y: fx.y, age: 0, life: 0.7, color: color, r0: 8, r1: 34 });
      this.texts.push({ x: fx.x, y: fx.y - 14, age: 0, life: 0.9, text: '行军令', color: color });
    } else if (fx.t === 'siege') {
      this.particles.push({ kind: 'blot', x: fx.x + (Math.random() - 0.5) * 20, y: fx.y + (Math.random() - 0.5) * 20, age: 0, life: 0.3, r0: 4, r1: 14, color: color });
    } else if (fx.t === 'towerGone') {
      for (k = 0; k < 5; k++) {
        this.particles.push({
          kind: 'drop', x: fx.x, y: fx.y - 10, age: 0, life: 0.55,
          vx: (Math.random() - 0.5) * 60, vy: -10 - Math.random() * 40,
          r: 1.6 + Math.random() * 2.4, color: '#3a3129'
        });
      }
    } else if (fx.t === 'eliminate') {
      this.texts.push({ x: WORLD.w * 0.5, y: WORLD.h * 0.3, age: 0, life: 1.6, text: '势力覆灭', color: color });
    } else if (fx.t === 'start') {
      this.particles.push({ kind: 'ring', x: WORLD.w * 0.5, y: WORLD.h * 0.5, age: 0, life: 0.9, color: '#2b2620', r0: 20, r1: 260 });
    }
  };

  function simOf() { return { cities: [] }; }

  Field.prototype.update = function (dt) {
    this.time += dt;
    this.shake = Math.max(0, this.shake - dt * 26);
    for (var cid in this.cityAnim) {
      if (!Object.prototype.hasOwnProperty.call(this.cityAnim, cid)) continue;
      this.cityAnim[cid] -= dt;
      if (this.cityAnim[cid] <= 0) delete this.cityAnim[cid];
    }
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
    var self = this;
    ctx.save();
    var sh = this.shake;
    if (sh > 0.2) ctx.translate((Math.random() - 0.5) * sh, (Math.random() - 0.5) * sh);
    ctx.drawImage(bg, 0, 0, lay.w, lay.h);
    if (sim.map) drawTheme(ctx, lay, sim.map.theme || 0);

    var f = lay.field;
    ctx.save();
    ctx.beginPath();
    ctx.rect(f.x, f.y + 4, f.w, f.h - 4);
    ctx.clip();

    // 城池
    var cityRx = Math.max(4.5, (sim.cityR || 20) * lay.scale);
    var denseMap = cityRx < 13;
    /**
     * 尺寸规范（所有皮肤共用）：兵/塔/道具全部按「城池真实绘制直径」换算，
     * 比例与实测方法见 docs/美术尺寸规范.md 与 tools/measure-scale.js。
     */
    var sz = sizesFor(opts.platform, cityRx, denseMap, (Pen.palette && Pen.palette().id) || 'mo');
    var unitPx = sz.unitPx;
    var unitSize = sz.unitSize;
    var towerSize = sz.towerSize;
    var propPx = sz.propPx;
    for (var i = 0; i < sim.cities.length; i++) {
      var c = sim.cities[i];
      var p = toScreen(lay, c.x, c.y);
      var lastTier = Config.RULE.popNeed.length - 1;
      var need = c.owner < 0 ? sim.captureNeed(c) : Config.RULE.popNeed[Math.min(lastTier, c.tier)];
      var cap = Config.RULE.garrisonCap[Math.min(lastTier, c.tier)];
      Units.city(ctx, {
        city: {
          id: c.id, name: c.name, x: p.x, y: p.y,
          owner: c.owner, tier: c.tier, maxLevel: c.maxLevel,
          pop: c.pop, need: need, type: c.type, hp: c.hp, maxHp: c.maxHp,
          garrison: c.owner >= 0 ? sim.garrisonOf(c) : 0, cap: cap, pulse: c.pulse,
          npc: !!c.npc, upT: this.cityAnim[c.id] || 0
        },
        r: cityRx,
        scale: lay.scale * 1.2,
        dense: denseMap,
        t: this.time
      });
    }

    // 塔
    for (var ti = 0; ti < sim.towers.length; ti++) {
      var tw = sim.towers[ti];
      var tp = toScreen(lay, tw.x, tw.y);
      Units.tower(ctx, {
        x: tp.x, y: tp.y, size: towerSize,
        color: factionColor(tw.faction),
        t: this.time, ratio: tw.ink / tw.maxInk, flash: tw.flash, side: tw.faction
      });
    }

    // 地雷与火坑（参考包里的地雷/防护火坑，全部自绘；尺寸 = 城直径 × propToCity）
    var mi, mp;
    for (mi = 0; mi < (sim.mines || []).length; mi++) {
      mp = toScreen(lay, sim.mines[mi].x, sim.mines[mi].y);
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.fillStyle = '#2a2521';
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, propPx * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c8a45c';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, propPx, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    var zi, zp;
    for (zi = 0; zi < (sim.zones || []).length; zi++) {
      var zn = sim.zones[zi];
      zp = toScreen(lay, zn.x, zn.y);
      ctx.save();
      ctx.globalAlpha = 0.22 + 0.1 * Math.sin(this.time * 6 + zi);
      ctx.fillStyle = '#a5352c';
      ctx.beginPath();
      ctx.arc(zp.x, zp.y, zn.radius * lay.scale * 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#7a2a22';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
    }

    // 荆棘丛（派生地形障碍）：画在兵下面，和城池同一套整图缩放
    var hazards = sim.hazards || [];
    for (var hj = 0; hj < hazards.length; hj++) {
      var hz = hazards[hj];
      if (hz.dead) continue;
      var hp2 = toScreen(lay, hz.x, hz.y);
      Units.thorns(ctx, {
        x: hp2.x, y: hp2.y, r: hz.r * lay.scale,
        ratio: Math.max(0, hz.hp / hz.maxHp), pulse: hz.pulse || 0, t: this.time
      });
    }

    // 兵（按 y 排序）；opts.hideUnits 只给 tools/measure-scale.js 量像素用
    var units = opts.hideUnits ? [] : sim.units.slice().sort(function (a, b) { return a.y - b.y; });
    var selected = opts.selectedIds || [];
    for (var u = 0; u < units.length; u++) {
      var un = units[u];
      if (opts.onlyUnit && un.id !== opts.onlyUnit) continue;
      var up = toScreen(lay, un.x, un.y);
      var ratio = clamp(un.ink / un.maxInk, 0.06, 1);
      var color = factionColor(un.faction);
      var isSel = selected.indexOf(un.id) >= 0;
      Units.soldier(ctx, {
        cls: un.cls, x: up.x, y: up.y,
        size: unitSize,
        color: color, t: this.time, bob: un.bob,
        moving: !un.engaged, engaged: un.engaged, ratio: ratio
      });
      // 血条：宽、高、离脚的距离全部跟兵高走。
      // 旧写法固定 4px 偏移 + 2.6px 高，密图里兵只有 18px 时血条把包围盒撑大 37%，
      // 屏幕上就成了「兵比城大」。现在整块随 unitPx 缩，总高 = 1.15 × unitPx。
      var bw = Math.max(4, unitPx * 0.5);
      var bh = Math.max(1.1, unitPx * 0.055);
      var by = up.y + Math.max(1.8, unitPx * 0.1);
      ctx.save();
      ctx.fillStyle = 'rgba(28,24,20,0.4)';
      ctx.fillRect(up.x - bw / 2, by, bw, bh);
      ctx.fillStyle = ratio > 0.5 ? color : '#a5352c';
      ctx.fillRect(up.x - bw / 2, by, bw * ratio, bh);
      ctx.restore();
      // 选中圈（跟兵高一起缩，密图里不会比城还大）
      if (isSel) {
        ctx.save();
        ctx.globalAlpha = 0.85;
        ctx.strokeStyle = '#c8a45c';
        ctx.lineWidth = Math.max(0.9, unitPx * 0.07);
        ctx.beginPath();
        ctx.ellipse(up.x, up.y + unitPx * 0.05, Math.max(3.5, unitPx * 0.34), Math.max(1.6, unitPx * 0.13), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (un.boostT > 0) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.strokeStyle = '#c8a45c';
        ctx.lineWidth = Math.max(0.9, unitPx * 0.06);
        ctx.beginPath();
        ctx.arc(up.x, up.y - unitPx * 0.5, Math.max(4, unitPx * 0.45), 0, Math.PI * 2);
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

    // 圈选框
    if (opts.selection) {
      var s = opts.selection;
      var a = toScreen(lay, Math.min(s.x0, s.x1), Math.min(s.y0, s.y1));
      var b = toScreen(lay, Math.max(s.x0, s.x1), Math.max(s.y0, s.y1));
      ctx.save();
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = '#2f6f8f';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
      ctx.globalAlpha = 0.08;
      ctx.fillStyle = '#2f6f8f';
      ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
      ctx.restore();
    }

    // 出牌预览
    if (opts.preview) {
      var pw = opts.preview;
      var pp = toScreen(lay, pw.x, pw.y);
      ctx.save();
      ctx.globalAlpha = 0.75;
      ctx.strokeStyle = pw.ok ? '#2f6f8f' : '#a5352c';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 6]);
      if (pw.radius) {
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, pw.radius * lay.scale, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 0.1;
        ctx.fillStyle = pw.ok ? '#2f6f8f' : '#a5352c';
        ctx.fill();
        ctx.globalAlpha = 0.75;
      }
      if (pw.city) {
        var cp = toScreen(lay, pw.city.x, pw.city.y);
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, pw.city.r || 40, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pp.x, pp.y, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = pw.ok ? '#2f6f8f' : '#a5352c';
        ctx.fill();
      }
      Pen.text(ctx, pw.label || '', pp.x, pp.y - 26, 11, pw.ok ? '#2f6f8f' : '#a5352c', 'center', 'middle', 'bold');
      ctx.restore();
    }
    void self;
    ctx.restore(); // clip
    ctx.restore();
  };

  return {
    Field: Field,
    layout: layout,
    toScreen: toScreen,
    toWorld: toWorld,
    inField: inField,
    buildBackground: buildBackground,
    /** 供 tools/measure-scale.js 复核：返回与 draw() 完全一致的实测尺寸。 */
    sizesFor: sizesFor,
    measureArt: measureArt,
    cityDrawn: cityDrawn,
    scaleTrace: function () { return { art: artCache, fallback: FALLBACK }; }
  };
}));
