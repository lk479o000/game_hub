/**
 * 皮肤 1：水墨活字兵法（默认）
 * 做旧宣纸 + 淡山水墨线；单位是活的毛笔汉字，受击白闪、击碎飞墨。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../draw.js'));
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Skins = root.InkLanes.Skins || {};
    root.InkLanes.Skins.ink = factory(root.InkLanes.Draw);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Draw) {
  'use strict';

  var C = {
    paper: '#efe5cd',
    paperDeep: '#e3d5b6',
    ink: '#1f1d1a',
    inkSoft: '#4b463d',
    red: '#a5352c',
    gold: '#b98a2e',
    green: '#4f6b5a'
  };

  function paperTexture(ctx, view) {
    ctx.fillStyle = C.paper;
    ctx.fillRect(view.x0, view.y0, view.w, view.h);
    var g = ctx.createLinearGradient(0, view.y0, 0, view.y1);
    g.addColorStop(0, 'rgba(120,96,58,0.14)');
    g.addColorStop(0.45, 'rgba(255,250,236,0.06)');
    g.addColorStop(1, 'rgba(90,68,38,0.18)');
    ctx.fillStyle = g;
    ctx.fillRect(view.x0, view.y0, view.w, view.h);
    ctx.save();
    ctx.globalAlpha = 0.05;
    ctx.strokeStyle = C.inkSoft;
    ctx.lineWidth = 1;
    for (var i = 0; i < 90; i++) {
      var y = view.y0 + (i / 90) * view.h + Draw.hash01(i) * 6;
      ctx.beginPath();
      ctx.moveTo(view.x0, y);
      ctx.lineTo(view.x1, y + Draw.hash01(i + 7) * 2 - 1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function ridge(ctx, points, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = C.inkSoft;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (var i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.lineTo(500, 420);
    ctx.lineTo(-20, 420);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function mountains(ctx, t) {
    // 远山两层：淡墨剪影 + 一条水线
    ridge(ctx, [
      [-20, 352], [30, 336], [66, 292], [96, 318], [130, 262], [168, 306],
      [206, 250], [244, 300], [282, 258], [322, 310], [358, 274], [402, 316],
      [446, 288], [500, 340]
    ], 0.05);
    ridge(ctx, [
      [-20, 382], [24, 368], [58, 330], [94, 356], [128, 312], [160, 348],
      [198, 300], [236, 344], [274, 306], [314, 350], [352, 322], [392, 356],
      [436, 328], [474, 360], [500, 350]
    ], 0.075);
    ctx.save();
    ctx.globalAlpha = 0.1;
    ctx.strokeStyle = C.inkSoft;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(18, 392);
    ctx.bezierCurveTo(130, 376, 240, 402, 462, 380);
    ctx.stroke();
    ctx.restore();
  }

  function laneMarks(ctx) {
    ctx.save();
    ctx.strokeStyle = C.inkSoft;
    ctx.globalAlpha = 0.09;
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 11]);
    [74, 240, 406].forEach(function (x) {
      ctx.beginPath();
      ctx.moveTo(x, 140);
      ctx.lineTo(x, 700);
      ctx.stroke();
    });
    ctx.restore();
    // 两侧淡淡的「发育区」印章底纹
    ctx.save();
    ctx.globalAlpha = 0.07;
    ctx.fillStyle = C.red;
    ctx.font = '700 12px ' + Draw.FONT;
    ctx.textAlign = 'center';
    ctx.fillText('广度', 74, 176);
    ctx.fillText('爆发', 406, 176);
    ctx.restore();
  }

  function defenseLine(ctx, t) {
    ctx.save();
    ctx.globalAlpha = 0.26;
    ctx.strokeStyle = C.ink;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 806);
    for (var x = 10; x <= 470; x += 28) {
      ctx.quadraticCurveTo(x + 14, 806 + Math.sin(x * 0.11 + t) * 2, x + 28, 806);
    }
    ctx.stroke();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = C.red;
    Draw.roundRect(ctx, 396, 814, 30, 30, 3);
    ctx.fill();
    ctx.fillStyle = C.paper;
    ctx.font = '700 14px ' + Draw.FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('守', 411, 830);
    ctx.restore();
  }

  function vignette(ctx, view) {
    ctx.save();
    var g = ctx.createRadialGradient(240, 430, 160, 240, 430, 560);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(58,44,26,0.22)');
    ctx.fillStyle = g;
    ctx.fillRect(view.x0, view.y0, view.w, view.h);
    ctx.restore();
  }

  function drawBackground(ctx, view, battle, t) {
    paperTexture(ctx, view);
    mountains(ctx, t);
    // 淡「守」水印
    ctx.save();
    ctx.globalAlpha = 0.024;
    ctx.fillStyle = C.ink;
    ctx.font = '700 300px ' + Draw.FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('守', 240, 470);
    ctx.restore();
    laneMarks(ctx);
    defenseLine(ctx, t);
    vignette(ctx, view);
  }

  function hero(ctx, box, h, t) {
    var speed = Draw.clamp(Math.abs(h.vx || 0) / 520, 0, 1);
    var step = Math.sin(t * 13);
    var lean = Draw.clamp((h.vx || 0) / 760, -1, 1) * 0.15;
    var bob = step * 1.8 * speed;
    var recoil = (h.recoil || 0) * 2.2;
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, '#8a7a5c', 0.13, true);
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = C.ink;
      ctx.beginPath();
      ctx.ellipse(box.x, box.y + 21, 15, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // 迈步的两笔
      ctx.save();
      ctx.strokeStyle = C.ink;
      ctx.lineCap = 'round';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.moveTo(box.x - 7, box.y + 18);
      ctx.quadraticCurveTo(box.x - 9 + step * 5, box.y + 22, box.x - 5 + step * 7, box.y + 23);
      ctx.moveTo(box.x + 7, box.y + 18);
      ctx.quadraticCurveTo(box.x + 9 - step * 5, box.y + 22, box.x + 5 - step * 7, box.y + 23);
      ctx.stroke();
      ctx.restore();
      Draw.brushGlyph(ctx, '侠', box, {
        color: C.ink,
        rotate: lean,
        dy: bob + recoil,
        stretch: (box.h * 0.84) / (box.w * 0.99)
      });
      // 朱砂小印
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = C.red;
      ctx.fillRect(box.x + 9, box.y - 21, 6, 6);
      ctx.restore();
      Draw.flashGlyph(ctx, '侠', box, h.flash || 0, { stretch: (box.h * 0.84) / (box.w * 0.99) });
    });
  }

  function monster(ctx, box, m, t) {
    var bob = Math.sin(t * 6.4 + m.phase) * 1.4;
    var rot = Math.sin(t * 4.1 + m.phase) * 0.05;
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, m.type === 'gui' ? '#5a4a5c' : '#6d6152', 0.11);
      if (m.type === 'gui') {
        ctx.save();
        ctx.strokeStyle = C.inkSoft;
        ctx.globalAlpha = 0.5;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(box.x - 12, box.y + 19);
        ctx.quadraticCurveTo(box.x - 4, box.y + 21 + bob * 0.6, box.x, box.y + 20);
        ctx.moveTo(box.x + 12, box.y + 19);
        ctx.quadraticCurveTo(box.x + 4, box.y + 21 - bob * 0.6, box.x, box.y + 20);
        ctx.stroke();
        ctx.restore();
      }
      Draw.brushGlyph(ctx, m.glyph, box, {
        color: C.ink,
        dy: bob,
        rotate: rot,
        stretch: (box.h * 0.88) / (box.w * 0.99)
      });
      if (m.type === 'yao') {
        ctx.save();
        ctx.fillStyle = C.red;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(box.x + 11, box.y - 12, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (m.type === 'bing') {
        ctx.save();
        ctx.strokeStyle = C.inkSoft;
        ctx.globalAlpha = 0.6;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(box.x - 13, box.y + 19);
        ctx.lineTo(box.x + 13, box.y + 19);
        ctx.stroke();
        ctx.restore();
      }
      Draw.flashGlyph(ctx, m.glyph, box, m.flash, { stretch: (box.h * 0.88) / (box.w * 0.99) });
    });
  }

  function boss(ctx, box, m, t) {
    var pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, C.red, 0.13 + pulse * 0.05, true);
      ctx.save();
      ctx.globalAlpha = 0.55 + pulse * 0.25;
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 2.5;
      var s = 6;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (dir) {
        var cx = box.x + dir[0] * (box.w / 2 - 6);
        var cy = box.y + dir[1] * (box.h / 2 - 6);
        ctx.beginPath();
        ctx.moveTo(cx, cy + dir[1] * s);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx - dir[0] * s, cy);
        ctx.stroke();
      });
      ctx.restore();
      Draw.brushGlyph(ctx, '魔', box, {
        color: '#17151a',
        stroke: C.gold,
        strokeWidth: 3,
        dy: Math.sin(t * 2.6) * 1.6,
        stretch: (box.h * 0.86) / (box.w * 0.99)
      });
      Draw.flashGlyph(ctx, '魔', box, m.flash, { stretch: (box.h * 0.86) / (box.w * 0.99) });
    });
  }

  function prop(ctx, box, p, t) {
    var bob = Math.sin(t * 2.2 + p.phase) * 1.5;
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, p.side === 'left' ? C.red : C.gold, 0.12);
      ctx.save();
      ctx.translate(box.x, box.y + bob);
      if (p.side === 'left') {
        // 古风印章
        Draw.roundRect(ctx, -19, -22, 38, 44, 3);
        ctx.fillStyle = '#e6d2ad';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = C.red;
        ctx.stroke();
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = C.red;
        ctx.lineWidth = 1;
        ctx.strokeRect(-14, -17, 28, 34);
        ctx.globalAlpha = 1;
        ctx.fillStyle = C.red;
        ctx.font = '700 24px ' + Draw.FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.glyph, 0, 1);
        // 挂绳
        ctx.strokeStyle = C.inkSoft;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.quadraticCurveTo(0, -25, 6, -26);
        ctx.stroke();
      } else {
        // 青铜鼎
        ctx.fillStyle = '#7d7a5c';
        Draw.roundRect(ctx, -16, -10, 32, 22, 4);
        ctx.fill();
        ctx.fillStyle = '#9c9770';
        Draw.roundRect(ctx, -16, -14, 32, 6, 2);
        ctx.fill();
        ctx.strokeStyle = '#5f5c42';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-12, 12); ctx.lineTo(-14, 24);
        ctx.moveTo(0, 12); ctx.lineTo(0, 25);
        ctx.moveTo(12, 12); ctx.lineTo(14, 24);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-18, -8, 6, Math.PI * 0.6, Math.PI * 1.5);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(18, -8, 6, Math.PI * 1.5, Math.PI * 0.4);
        ctx.stroke();
        ctx.fillStyle = C.gold;
        ctx.font = '700 17px ' + Draw.FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.glyph, 0, 1);
      }
      ctx.restore();
      Draw.whiteFlashShape(ctx, box, p.flash, function () {
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, box.w * 0.42, box.h * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  function bullet(ctx, box, b, t) {
    var tier = b.crit ? 'thunder' : (b.pierce > 0 || b.dmg >= 9 ? 'sword' : 'arrow');
    var glyph = tier === 'thunder' ? '雷' : (tier === 'sword' ? '剑' : '矢');
    var color = tier === 'thunder' ? C.gold : (tier === 'sword' ? C.red : C.ink);
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, color, tier === 'arrow' ? 0.16 : 0.24);
      if (tier === 'arrow') {
        ctx.save();
        ctx.fillStyle = C.ink;
        ctx.beginPath();
        ctx.arc(box.x, box.y + 1, 2.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(box.x, box.y + 4);
        ctx.lineTo(box.x, box.y + 8);
        ctx.stroke();
        ctx.restore();
      }
      Draw.brushGlyph(ctx, glyph, box, {
        color: color,
        stretch: (box.h * 0.82) / (box.w * 0.99),
        rotate: Math.sin(t * 18 + b.phase) * 0.06
      });
    });
  }

  return {
    id: 'ink',
    name: '水墨活字兵法',
    short: '水墨',
    subtitle: '宣纸 · 活字 · 飞墨',
    order: 0,
    palette: { bg: C.paper, hud: 'rgba(32,28,23,0.92)', accent: C.red, text: C.ink, chip: '#e4d3ae' },
    particle: { ink: true, crit: C.gold, break: C.red, absorb: '#7a6a4c', kill: '#2b2722' },
    drawBackground: drawBackground,
    hero: hero,
    monster: monster,
    boss: boss,
    prop: prop,
    bullet: bullet
  };
}));
