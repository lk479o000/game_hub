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
    [54, 240, 426].forEach(function (x) {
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
    ctx.fillText('广度', 54, 176);
    ctx.fillText('爆发', 426, 176);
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

  /**
   * 字形笔画表：每个字拆成 N 根笔画，逐笔绑定到具体骨骼节点。
   * b = 绑定节点（chest/neck/head/shoulderL|R/elbowL|R/handL|R/hipL|R/kneeL|R/footL|R）
   * p = 归一化坐标（x 相对 box 宽、y 相对 box 高，0 为 box 中心），w = 粗细倍率
   * 横向长横等挂不上肢体的笔画，按语义绑到 neck（领/肩线）或 chest（胸），
   * 见每根笔画的节点标注图 screenshots/glyph-bone-*.png
   */
  var BINDS = [
    'chest', 'neck', 'head',
    'shoulderL', 'shoulderR', 'elbowL', 'elbowR', 'handL', 'handR',
    'hipL', 'hipR', 'kneeL', 'kneeR', 'footL', 'footR'
  ];

  var GLYPHS = {
    '侠': [
      { b: 'shoulderL', p: [[-0.22, -0.32], [-0.14, -0.20]], w: 1.0 },
      { b: 'hipL', p: [[-0.16, -0.18], [-0.16, 0.08]], w: 1.0 },
      { b: 'neck', p: [[-0.04, -0.33], [0.16, -0.33]], w: 1.0 },
      { b: 'chest', p: [[0.06, -0.31], [0.10, -0.24]], w: 0.9 },
      { b: 'shoulderL', p: [[0.05, -0.22], [-0.08, -0.06]], w: 1.0 },
      { b: 'handR', p: [[0.02, -0.22], [0.16, -0.04]], w: 1.0 },
      { b: 'hipR', p: [[0.0, -0.22], [0.0, 0.12]], w: 1.1 },
      { b: 'chest', p: [[-0.04, -0.10], [0.10, -0.10]], w: 1.0 }
    ],
    '兵': [
      { b: 'shoulderL', p: [[-0.24, -0.34], [-0.06, -0.24]], w: 1.0 },
      { b: 'neck', p: [[-0.12, -0.24], [0.08, -0.24]], w: 1.0 },
      { b: 'chest', p: [[-0.10, -0.24], [-0.10, 0.02]], w: 1.1 },
      { b: 'chest', p: [[-0.14, -0.12], [0.10, -0.12]], w: 1.0 },
      { b: 'hipR', p: [[-0.10, 0.02], [0.10, 0.02], [0.10, 0.07]], w: 1.0 },
      { b: 'hipL', p: [[0.02, -0.02], [-0.14, 0.16]], w: 1.0 },
      { b: 'hipR', p: [[0.04, -0.02], [0.18, 0.14]], w: 1.0 }
    ],
    '妖': [
      { b: 'shoulderL', p: [[0.02, -0.30], [-0.16, -0.14]], w: 1.0 },
      { b: 'hipL', p: [[-0.18, -0.10], [0.06, 0.12]], w: 1.0 },
      { b: 'neck', p: [[-0.20, -0.02], [0.12, -0.02]], w: 1.0 },
      { b: 'shoulderR', p: [[-0.10, -0.34], [0.04, -0.26]], w: 1.0 },
      { b: 'chest', p: [[-0.12, -0.22], [0.14, -0.22]], w: 1.0 },
      { b: 'shoulderL', p: [[-0.02, -0.22], [-0.16, 0.10]], w: 1.0 },
      { b: 'handR', p: [[0.04, -0.22], [0.20, 0.10]], w: 1.0 }
    ],
    '鬼': [
      { b: 'shoulderL', p: [[-0.10, -0.36], [-0.02, -0.30]], w: 0.9 },
      { b: 'neck', p: [[-0.14, -0.28], [0.10, -0.28], [0.10, -0.06]], w: 1.0 },
      { b: 'chest', p: [[-0.14, -0.28], [-0.14, -0.06]], w: 1.0 },
      { b: 'chest', p: [[-0.14, -0.18], [0.10, -0.18]], w: 1.0 },
      { b: 'chest', p: [[-0.14, -0.06], [0.10, -0.06]], w: 1.0 },
      { b: 'hipL', p: [[-0.06, -0.06], [-0.20, 0.14]], w: 1.0 },
      { b: 'hipR', p: [[0.10, -0.06], [0.10, 0.10], [0.22, 0.10]], w: 1.0 },
      { b: 'elbowR', p: [[0.02, 0.02], [0.10, 0.08]], w: 0.9 }
    ],
    '煞': [
      { b: 'shoulderL', p: [[-0.02, -0.34], [-0.20, -0.20]], w: 1.0 },
      { b: 'chest', p: [[0.06, -0.34], [0.12, -0.28]], w: 0.9 },
      { b: 'neck', p: [[-0.16, -0.26], [0.16, -0.26]], w: 1.0 },
      { b: 'chest', p: [[0.0, -0.26], [0.0, 0.02]], w: 1.1 },
      { b: 'shoulderL', p: [[0.04, -0.10], [-0.10, 0.04]], w: 1.0 },
      { b: 'handR', p: [[0.06, -0.10], [0.22, 0.06]], w: 1.0 },
      { b: 'kneeL', p: [[-0.16, 0.12], [-0.14, 0.18]], w: 0.9 },
      { b: 'hipL', p: [[-0.03, 0.12], [-0.01, 0.18]], w: 0.9 },
      { b: 'hipR', p: [[0.08, 0.12], [0.10, 0.18]], w: 0.9 },
      { b: 'kneeR', p: [[0.18, 0.12], [0.20, 0.18]], w: 0.9 }
    ],
    '魃': [
      { b: 'shoulderL', p: [[-0.06, -0.38], [0.02, -0.32]], w: 0.9 },
      { b: 'neck', p: [[-0.12, -0.30], [0.10, -0.30], [0.10, -0.12]], w: 1.0 },
      { b: 'chest', p: [[-0.12, -0.21], [0.10, -0.21]], w: 1.0 },
      { b: 'chest', p: [[-0.12, -0.30], [-0.12, -0.12]], w: 1.0 },
      { b: 'hipL', p: [[-0.02, -0.12], [-0.18, 0.06]], w: 1.0 },
      { b: 'hipR', p: [[0.10, -0.12], [0.10, 0.06], [0.22, 0.06]], w: 1.0 },
      { b: 'shoulderR', p: [[0.02, -0.02], [0.20, -0.02]], w: 1.0 },
      { b: 'handR', p: [[0.12, -0.02], [0.24, -0.16]], w: 1.0 },
      { b: 'hipR', p: [[0.12, 0.0], [0.02, 0.16]], w: 1.0 },
      { b: 'elbowL', p: [[-0.02, 0.04], [-0.10, 0.12]], w: 0.9 }
    ],
    '魔': [
      { b: 'head', p: [[-0.02, -0.42], [-0.02, -0.36]], w: 0.9 },
      { b: 'neck', p: [[-0.22, -0.36], [0.22, -0.36]], w: 1.0 },
      { b: 'shoulderL', p: [[-0.18, -0.36], [-0.28, -0.16]], w: 1.0 },
      { b: 'chest', p: [[-0.20, -0.24], [-0.04, -0.24]], w: 1.0 },
      { b: 'chest', p: [[-0.12, -0.30], [-0.12, -0.10]], w: 1.0 },
      { b: 'hipL', p: [[-0.14, -0.16], [-0.26, -0.02]], w: 1.0 },
      { b: 'hipR', p: [[-0.10, -0.16], [0.0, -0.02]], w: 1.0 },
      { b: 'shoulderR', p: [[0.04, -0.30], [0.22, -0.30]], w: 1.0 },
      { b: 'elbowR', p: [[0.20, -0.30], [0.20, -0.10]], w: 1.0 },
      { b: 'hipR', p: [[0.06, -0.10], [-0.02, 0.08]], w: 1.0 },
      { b: 'handR', p: [[0.16, -0.10], [0.16, 0.08], [0.26, 0.08]], w: 1.0 }
    ]
  };

  /** 按姿势算出全部骨骼节点与关节角（figure / 测试 / 标注图共用） */
  function poseBones(box, o) {
    o = o || {};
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

    var armL = wobble * 0.8 - recoil * 0.5;
    var armR = -wobble * 0.8 - recoil * 0.5;
    var elbL = [shL[0] - 0.14 * box.w * Math.cos(armL), shL[1] - 0.14 * box.w * Math.sin(armL) + 0.05 * box.h];
    var elbR = [shR[0] + 0.14 * box.w * Math.cos(armR), shR[1] + 0.14 * box.w * Math.sin(armR) + 0.05 * box.h];
    var handL = [elbL[0] + 0.05 * box.w * Math.cos(armL * 1.6) - 0.02 * box.w, elbL[1] + 0.12 * box.h];
    var handR = [elbR[0] - 0.05 * box.w * Math.cos(armR * 1.6) + 0.02 * box.w, elbR[1] + 0.12 * box.h];

    var legL = wobble * 1.15;
    var legR = -wobble * 1.15;
    var hipL = [waist[0] - 0.07 * box.w, waist[1]];
    var hipR = [waist[0] + 0.07 * box.w, waist[1]];
    var kneeL = [hipL[0] - 0.03 * box.w + Math.sin(legL) * 0.10 * box.w, hipL[1] + 0.12 * box.h * Math.cos(legL)];
    var kneeR = [hipR[0] + 0.03 * box.w + Math.sin(legR) * 0.10 * box.w, hipR[1] + 0.12 * box.h * Math.cos(legR)];
    var footL = [kneeL[0] + Math.sin(legL * 1.4) * 0.05 * box.w, kneeL[1] + 0.11 * box.h];
    var footR = [kneeR[0] + Math.sin(legR * 1.4) * 0.05 * box.w, kneeR[1] + 0.11 * box.h];

    return {
      t: t, walk: walk, speed: speed, recoil: recoil, lean: lean,
      chestDy: chestDy, chestRot: chestRot,
      waist: waist, neck: neck, head: head,
      shL: shL, shR: shR, elbL: elbL, elbR: elbR, handL: handL, handR: handR,
      hipL: hipL, hipR: hipR, kneeL: kneeL, kneeR: kneeR, footL: footL, footR: footR,
      armL: armL, armR: armR, legL: legL, legR: legR
    };
  }

  /** 字形整体铺满 box：x 放大 1.48、y 放大 1.05 并以 -0.10 为锚点（保证外接框仍在 box 内） */
  var GLYPH_TF = { x: 1.48, y: 1.05, cy: -0.10 };

  /** 把一根笔画按它的绑定节点变换到现在的位置（先随胸腔，再叠加关节自转） */
  function placeStroke(box, stroke, bones) {
    var out = [];
    for (var i = 0; i < stroke.p.length; i++) {
      var gx = stroke.p[i][0] * GLYPH_TF.x;
      var gy = (stroke.p[i][1] - GLYPH_TF.cy) * GLYPH_TF.y + GLYPH_TF.cy;
      var pt = rotAbout(
        [box.x + gx * box.w, box.y + gy * box.h + bones.chestDy],
        bones.waist, bones.chestRot
      );
      var b = stroke.b;
      if (b === 'neck') pt = rotAbout(pt, bones.neck, bones.chestRot * 0.5);
      else if (b === 'head') pt = rotAbout(pt, bones.head, bones.chestRot * 0.7);
      else if (b === 'shoulderL') pt = rotAbout(pt, bones.shL, bones.armL * 0.9);
      else if (b === 'shoulderR') pt = rotAbout(pt, bones.shR, bones.armR * 0.9);
      else if (b === 'elbowL') {
        pt = rotAbout(pt, bones.shL, bones.armL * 0.5);
        pt = rotAbout(pt, bones.elbL, bones.armL * 0.55);
      } else if (b === 'elbowR') {
        pt = rotAbout(pt, bones.shR, bones.armR * 0.5);
        pt = rotAbout(pt, bones.elbR, bones.armR * 0.55);
      } else if (b === 'handL') {
        pt = rotAbout(pt, bones.shL, bones.armL * 0.5);
        pt = rotAbout(pt, bones.elbL, bones.armL * 0.5);
        pt = rotAbout(pt, bones.handL, bones.armL * 0.4);
      } else if (b === 'handR') {
        pt = rotAbout(pt, bones.shR, bones.armR * 0.5);
        pt = rotAbout(pt, bones.elbR, bones.armR * 0.5);
        pt = rotAbout(pt, bones.handR, bones.armR * 0.4);
      } else if (b === 'hipL') pt = rotAbout(pt, bones.hipL, bones.legL * 0.9);
      else if (b === 'hipR') pt = rotAbout(pt, bones.hipR, bones.legR * 0.9);
      else if (b === 'kneeL') {
        pt = rotAbout(pt, bones.hipL, bones.legL * 0.5);
        pt = rotAbout(pt, bones.kneeL, bones.legL * 0.9);
      } else if (b === 'kneeR') {
        pt = rotAbout(pt, bones.hipR, bones.legR * 0.5);
        pt = rotAbout(pt, bones.kneeR, bones.legR * 0.9);
      } else if (b === 'footL') {
        pt = rotAbout(pt, bones.hipL, bones.legL * 0.4);
        pt = rotAbout(pt, bones.kneeL, bones.legL * 0.7);
      } else if (b === 'footR') {
        pt = rotAbout(pt, bones.hipR, bones.legR * 0.4);
        pt = rotAbout(pt, bones.kneeR, bones.legR * 0.7);
      }
      out.push(pt);
    }
    return out;
  }

  function glyphStrokes(glyph) {
    return GLYPHS[glyph] || GLYPHS['侠'];
  }

  /**
   * 画一个「活的字」：字形笔画全部挂骨，人体笔画压到 0.34 透明度作「骨」。
   * opts.walk 走路相位（缺省按时间），opts.speed 0..1，opts.lean 后仰，opts.recoil 出手后坐
   */
  function figure(ctx, box, glyph, opts) {
    var o = opts || {};
    var bones = poseBones(box, o);
    var ink = C.ink;
    var thin = Math.max(1.4, box.w * 0.055);
    var thick = Math.max(2, box.w * 0.085);

    // 人体骨架（淡墨，作为字的「骨」）
    brushLine(ctx, bones.hipL, bones.kneeL, thick, ink, 0.26);
    brushLine(ctx, bones.kneeL, bones.footL, thin, ink, 0.22);
    brushLine(ctx, bones.hipR, bones.kneeR, thick, ink, 0.26);
    brushLine(ctx, bones.kneeR, bones.footR, thin, ink, 0.22);
    brushDot(ctx, bones.hipL, thick * 0.45, ink);
    brushDot(ctx, bones.hipR, thick * 0.45, ink);
    brushLine(ctx, bones.neck, bones.waist, Math.max(2.2, box.w * 0.11), ink, 0.26);
    brushLine(ctx, bones.shL, bones.elbL, thick, ink, 0.26);
    brushLine(ctx, bones.elbL, bones.handL, thin, ink, 0.22);
    brushLine(ctx, bones.shR, bones.elbR, thick, ink, 0.26);
    brushLine(ctx, bones.elbR, bones.handR, thin, ink, 0.22);
    brushDot(ctx, bones.head, Math.max(2.4, box.w * 0.085), ink);

    // 字形笔画：逐笔按绑定节点变换
    var strokes = glyphStrokes(glyph);
    for (var i = 0; i < strokes.length; i++) {
      var pts = placeStroke(box, strokes[i], bones);
      var w = thin * 1.5 * (strokes[i].w || 1);
      for (var j = 1; j < pts.length; j++) brushLine(ctx, pts[j - 1], pts[j], w, ink, 0.95);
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
      figure(ctx, box, h.glyph || '侠', {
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
    var power = Math.max(0, Math.min(3, b.power | 0));
    var scale = 1 + power * 0.12;
    var haloA = 0.14 + power * 0.10 + (tier === 'arrow' ? 0 : 0.08);
    var fat = box.w * (0.55 + power * 0.12);
    Draw.withBox(ctx, box, function () {
      // 成长可见：叠弹道/穿透后加粗 + 光晕逐级变亮
      if (power >= 1) {
        ctx.save();
        ctx.globalAlpha = 0.10 + power * 0.07;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, fat * 1.35, box.h * (0.42 + power * 0.06), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      Draw.halo(ctx, box, color, haloA);
      if (tier === 'arrow') {
        ctx.save();
        ctx.fillStyle = C.ink;
        ctx.beginPath();
        ctx.arc(box.x, box.y + 1, 2.2 + power * 0.55, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = C.ink;
        ctx.lineWidth = 1.3 + power * 0.35;
        ctx.beginPath();
        ctx.moveTo(box.x, box.y + 4);
        ctx.lineTo(box.x, box.y + 8 + power);
        ctx.stroke();
        ctx.restore();
      }
      Draw.brushGlyph(ctx, glyph, {
        x: box.x, y: box.y, w: box.w * scale, h: box.h * scale, key: box.key
      }, {
        color: color,
        stretch: (box.h * 0.82) / (box.w * 0.99),
        rotate: Math.sin(t * 18 + b.phase) * 0.06
      });
    });
  }

  /** 标注图/测试用：返回当前姿势下每根笔画的折线坐标 */
  function layoutGlyph(glyph, pose, box) {
    var bones = poseBones(box, pose);
    return glyphStrokes(glyph).map(function (s, i) {
      return { id: i + 1, bind: s.b, w: s.w || 1, points: placeStroke(box, s, bones) };
    });
  }

  /** 死亡逐笔飞散：按绑定部位给方向（左臂左上、右臂右上、左腿左下、右腿右下、胸颈向上） */
  function deathVectors(glyph) {
    var map = {
      shoulderL: [-0.75, -0.55], elbowL: [-0.75, -0.55], handL: [-0.75, -0.55],
      shoulderR: [0.75, -0.55], elbowR: [0.75, -0.55], handR: [0.75, -0.55],
      hipL: [-0.6, 0.65], kneeL: [-0.6, 0.65], footL: [-0.6, 0.65],
      hipR: [0.6, 0.65], kneeR: [0.6, 0.65], footR: [0.6, 0.65],
      neck: [0, -1], head: [0.15, -0.95], chest: [0, -0.85]
    };
    return glyphStrokes(glyph).map(function (s) { return map[s.b] || map.chest; });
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
    bullet: bullet,
    BINDS: BINDS,
    GLYPHS: GLYPHS,
    glyphStrokes: glyphStrokes,
    layoutGlyph: layoutGlyph,
    deathVectors: deathVectors,
    poseBones: poseBones,
    figure: figure
  };
}));
