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

  /*
   * 笔画级骨骼：把「字」拆成有粗细的笔画，每一笔绑到 肩/肘/胯/膝/胸 上。
   * 站立呼吸（胸廓起伏）、走路两腿交替 + 髋部起伏、出手后坐、受击后仰。
   * 所有坐标都收在 box 的 72% 内，保证三套皮肤尺寸一致。
   */
  function rotAbout(p, c, a) {
    var dx = p[0] - c[0];
    var dy = p[1] - c[1];
    var cs = Math.cos(a);
    var sn = Math.sin(a);
    return [c[0] + dx * cs - dy * sn, c[1] + dx * sn + dy * cs];
  }

  function brushLine(ctx, a, b, w, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // 两遍：宽而淡的墨晕 + 窄而实的笔心
    ctx.globalAlpha *= 0.22;
    ctx.lineWidth = w * 1.8;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    ctx.globalAlpha = alpha === undefined ? 1 : alpha;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(a[0], a[1]);
    ctx.lineTo(b[0], b[1]);
    ctx.stroke();
    ctx.restore();
  }

  function brushDot(ctx, p, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** 每个字的专属笔画（相对腰部的归一化坐标），让字形本身读作人形 */
  function accents(glyph) {
    var map = {
      '侠': [
        [[-0.24, -0.34], [-0.06, -0.24]],
        [[0.06, -0.34], [0.22, -0.26]]
      ],
      '兵': [
        [[-0.22, -0.34], [0.22, -0.34]],
        [[-0.10, -0.34], [-0.14, -0.24]],
        [[0.10, -0.34], [0.14, -0.24]]
      ],
      '妖': [
        [[-0.26, -0.33], [-0.08, -0.20]],
        [[0.24, -0.34], [0.10, -0.21]]
      ],
      '鬼': [
        [[-0.10, -0.33], [0.10, -0.33], [0.10, -0.20], [-0.10, -0.20], [-0.10, -0.33]]
      ],
      '煞': [
        [[-0.20, 0.34], [-0.16, 0.36]],
        [[-0.02, 0.35], [0.02, 0.36]],
        [[0.16, 0.34], [0.20, 0.36]]
      ],
      '魃': [
        [[-0.12, -0.34], [-0.28, -0.24]],
        [[0.12, -0.34], [0.28, -0.24]]
      ],
      '魔': [
        [[-0.22, -0.34], [-0.10, -0.30], [0.10, -0.34], [0.22, -0.30]]
      ]
    };
    return map[glyph] || map['侠'];
  }

  /**
   * 画一个「活的字」：字形即人形，笔画各有骨骼。
   * opts.walk 走路相位（缺省按时间），opts.speed 0..1，opts.lean 后仰，opts.recoil 出手后坐
   */
  function figure(ctx, box, glyph, opts) {
    var o = opts || {};
    var t = o.t || 0;
    var walk = o.walk === undefined ? t * 8.4 : o.walk;
    var speed = Draw.clamp(o.speed === undefined ? 0.32 : o.speed, 0, 1);
    var recoil = Draw.clamp(o.recoil || 0, 0, 1);
    var lean = Draw.clamp(o.lean || 0, 0, 1);
    var wobble = Math.sin(walk) * (0.10 + speed * 0.28);
    var hipBob = -Math.abs(Math.sin(walk)) * 0.018 * (0.5 + speed);
    var breathe = Math.sin(t * 2.1 + (o.phase || 0)) * 0.008;
    var chestDy = (breathe + hipBob) * box.h - recoil * 1.6;
    var chestRot = Draw.clamp((o.tilt || 0), -1, 1) * 0.10 + Math.sin(walk) * 0.018 - lean * 0.20;

    var waist = [box.x, box.y + 0.08 * box.h + chestDy];
    var neck = rotAbout([box.x, box.y - 0.20 * box.h + chestDy], waist, chestRot);
    var head = rotAbout([box.x, box.y - 0.30 * box.h + chestDy], waist, chestRot);
    var shL = rotAbout([box.x - 0.13 * box.w, box.y - 0.15 * box.h + chestDy], waist, chestRot);
    var shR = rotAbout([box.x + 0.13 * box.w, box.y - 0.15 * box.h + chestDy], waist, chestRot);

    // 手臂：肩 → 肘 → 手，出手时整体上抬后坐
    var armL = wobble * 0.8 - recoil * 0.5;
    var armR = -wobble * 0.8 - recoil * 0.5;
    var elbL = [shL[0] - 0.14 * box.w * Math.cos(armL), shL[1] - 0.14 * box.w * Math.sin(armL) + 0.05 * box.h];
    var elbR = [shR[0] + 0.14 * box.w * Math.cos(armR), shR[1] + 0.14 * box.w * Math.sin(armR) + 0.05 * box.h];
    var handL = [elbL[0] + 0.05 * box.w * Math.cos(armL * 1.6) - 0.02 * box.w, elbL[1] + 0.12 * box.h];
    var handR = [elbR[0] - 0.05 * box.w * Math.cos(armR * 1.6) + 0.02 * box.w, elbR[1] + 0.12 * box.h];

    // 腿：胯 → 膝 → 脚，两腿交替迈步
    var legL = wobble * 1.15;
    var legR = -wobble * 1.15;
    var hipL = [waist[0] - 0.07 * box.w, waist[1]];
    var hipR = [waist[0] + 0.07 * box.w, waist[1]];
    var kneeL = [hipL[0] - 0.03 * box.w + Math.sin(legL) * 0.10 * box.w, hipL[1] + 0.12 * box.h * Math.cos(legL)];
    var kneeR = [hipR[0] + 0.03 * box.w + Math.sin(legR) * 0.10 * box.w, hipR[1] + 0.12 * box.h * Math.cos(legR)];
    var footL = [kneeL[0] + Math.sin(legL * 1.4) * 0.05 * box.w, kneeL[1] + 0.11 * box.h];
    var footR = [kneeR[0] + Math.sin(legR * 1.4) * 0.05 * box.w, kneeR[1] + 0.11 * box.h];

    var ink = C.ink;
    var thin = Math.max(1.4, box.w * 0.055);
    var thick = Math.max(2, box.w * 0.085);

    // 腿 + 胯
    brushLine(ctx, hipL, kneeL, thick, ink, 0.88);
    brushLine(ctx, kneeL, footL, thin, ink, 0.82);
    brushLine(ctx, hipR, kneeR, thick, ink, 0.88);
    brushLine(ctx, kneeR, footR, thin, ink, 0.82);
    brushDot(ctx, hipL, thick * 0.5, ink);
    brushDot(ctx, hipR, thick * 0.5, ink);
    // 躯干 + 颈
    brushLine(ctx, neck, waist, Math.max(2.2, box.w * 0.11), ink, 0.94);
    // 手臂
    brushLine(ctx, shL, elbL, thick, ink, 0.9);
    brushLine(ctx, elbL, handL, thin, ink, 0.85);
    brushLine(ctx, shR, elbR, thick, ink, 0.9);
    brushLine(ctx, elbR, handR, thin, ink, 0.85);
    // 头：一点 + 两侧挑笔
    brushDot(ctx, head, Math.max(2.4, box.w * 0.085), ink);
    // 字本身的特征笔画，跟着胸腔一起动
    var acc = accents(glyph);
    for (var i = 0; i < acc.length; i++) {
      var line = acc[i];
      var pts = [];
      for (var k = 0; k < line.length; k++) {
        pts.push(rotAbout([box.x + line[k][0] * box.w, box.y + line[k][1] * box.h + chestDy], waist, chestRot));
      }
      for (var j = 1; j < pts.length; j++) brushLine(ctx, pts[j - 1], pts[j], thin * 1.1, ink, 0.8);
    }
  }

  function hero(ctx, box, h, t) {
    var speed = Draw.clamp(Math.abs(h.vx || 0) / 520, 0, 1);
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, '#8a7a5c', 0.13, true);
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = C.ink;
      ctx.beginPath();
      ctx.ellipse(box.x, box.y + 22, 13, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      figure(ctx, box, '侠', {
        t: t,
        walk: t * (5.4 + speed * 7.2),
        speed: speed,
        recoil: h.recoil || 0,
        lean: h.flash || 0,
        tilt: Draw.clamp((h.vx || 0) / 760, -1, 1)
      });
      // 朱砂小印
      ctx.save();
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = C.red;
      ctx.fillRect(box.x + 10, box.y - 21, 6, 6);
      ctx.restore();
      Draw.flashGlyph(ctx, '侠', box, h.flash || 0, { stretch: (box.h * 0.84) / (box.w * 0.99) });
    });
  }

  function monster(ctx, box, m, t) {
    var gui = m.type === 'gui';
    var yao = m.type === 'yao';
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, gui ? '#5a4a5c' : '#6d6152', 0.11);
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.fillStyle = C.ink;
      ctx.beginPath();
      ctx.ellipse(box.x, box.y + 20, 12, 2.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      figure(ctx, box, m.glyph || '兵', {
        t: t,
        phase: m.phase || 0,
        walk: t * (gui ? 4.2 : (yao ? 8.6 : 6.4)) + (m.phase || 0),
        speed: gui ? 0.18 : (yao ? 0.7 : 0.4),
        tilt: Math.sin(t * 4.1 + (m.phase || 0)) * 0.4
      });
      if (yao) {
        ctx.save();
        ctx.fillStyle = C.red;
        ctx.globalAlpha = 0.85;
        ctx.beginPath();
        ctx.arc(box.x + 11, box.y - 12, 2.2, 0, Math.PI * 2);
        ctx.fill();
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
      var s = 8;
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (dir) {
        var cx = box.x + dir[0] * (box.w / 2 - 8);
        var cy = box.y + dir[1] * (box.h / 2 - 8);
        ctx.beginPath();
        ctx.moveTo(cx, cy + dir[1] * s);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx - dir[0] * s, cy);
        ctx.stroke();
      });
      ctx.restore();
      figure(ctx, box, '魔', {
        t: t,
        walk: t * 5.2 + (m.phase || 0),
        speed: 0.5,
        tilt: Math.sin(t * 2.6) * 0.5
      });
      Draw.flashGlyph(ctx, '魔', box, m.flash, { stretch: (box.h * 0.86) / (box.w * 0.99) });
    });
  }

  function prop(ctx, box, p, t) {
    var bob = Math.sin(t * 2.2 + p.phase) * 1.5;
    var wear = p.maxHp ? Draw.clamp(1 - p.hp / p.maxHp, 0, 1) : 0;
    var tier = wear >= 0.67 ? 2 : (wear >= 0.34 ? 1 : 0);
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, p.side === 'left' ? C.red : C.gold, 0.12 + wear * 0.05);
      ctx.save();
      ctx.translate(box.x, box.y + bob);
      ctx.rotate(wear * (p.side === 'left' ? -0.06 : 0.06));
      if (p.side === 'left') {
        // 古风印章：越破越斜、边角崩口、印面开裂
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
        if (tier >= 1) {
          ctx.save();
          ctx.strokeStyle = 'rgba(60,40,26,0.75)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(-19, -12);
          ctx.lineTo(-10, -6);
          ctx.lineTo(-13, 4);
          ctx.lineTo(-4, 9);
          if (tier >= 2) {
            ctx.moveTo(19, 6);
            ctx.lineTo(11, 10);
            ctx.lineTo(13, 20);
            ctx.moveTo(2, -22);
            ctx.lineTo(-1, -13);
          }
          ctx.stroke();
          ctx.restore();
        }
        if (tier >= 2) {
          // 崩口：左下角缺一块
          ctx.save();
          ctx.fillStyle = 'rgba(239,229,205,0.96)';
          ctx.beginPath();
          ctx.moveTo(-19, 12);
          ctx.lineTo(-18, 22);
          ctx.lineTo(-8, 22);
          ctx.lineTo(-13, 16);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
        // 挂绳
        ctx.strokeStyle = C.inkSoft;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -22);
        ctx.quadraticCurveTo(0, -25, 6, -26);
        ctx.stroke();
      } else {
        // 青铜鼎：越破鼎盖越歪、鼎身开裂、内部透出金光
        ctx.fillStyle = '#7d7a5c';
        Draw.roundRect(ctx, -16, -10, 32, 22, 4);
        ctx.fill();
        ctx.save();
        ctx.translate(0, -14 - wear * 6);
        ctx.rotate(wear * 0.35);
        ctx.fillStyle = '#9c9770';
        Draw.roundRect(ctx, -16, -4, 32, 7, 2);
        ctx.fill();
        ctx.strokeStyle = '#5f5c42';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
        if (tier >= 1) {
          ctx.save();
          ctx.fillStyle = 'rgba(226,179,74,' + (0.25 + wear * 0.55) + ')';
          ctx.beginPath();
          ctx.ellipse(0, -8, 12, 3.2, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(52,46,32,0.8)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(-16, 2);
          ctx.lineTo(-9, 5);
          ctx.lineTo(-11, 11);
          if (tier >= 2) {
            ctx.moveTo(16, -2);
            ctx.lineTo(9, 2);
            ctx.lineTo(12, 9);
            ctx.moveTo(0, 12);
            ctx.lineTo(2, 20);
          }
          ctx.stroke();
          ctx.restore();
        }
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
    particle: { ink: true, strokes: true, crit: C.gold, break: C.red, absorb: '#7a6a4c', kill: '#2b2722' },
    drawBackground: drawBackground,
    hero: hero,
    monster: monster,
    boss: boss,
    prop: prop,
    bullet: bullet
  };
}));
