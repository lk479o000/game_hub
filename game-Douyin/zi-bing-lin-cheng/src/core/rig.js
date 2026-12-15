/**
 * 字兵骨架：把「字形笔画」绑定到一副人形骨架上，并按状态生成姿势。
 *
 * 这不是给字加一个小人，而是把笔画本身蒙皮到骨头：
 * 头（head）、躯干（torso）、左右臂（armL/armR）、左右腿（legL/legR）。
 * 每条笔画的每个控制点按权重跟随骨头旋转，于是「字」自己会呼吸、迈步、挥砍、散架。
 *
 * 全部是纯函数（不碰 canvas / Date / Math.random），可在 Node 里直接单测。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./glyphs.js'));
  } else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Rig = factory(root.ZiBing.Glyphs);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Glyphs) {
  'use strict';

  var DEG = Math.PI / 180;
  var FOOT = [50, 100];

  // 每个部位默认的骨骼权重（笔画刚性跟随，交界处留一点躯干权重避免撕裂）
  var PART_WEIGHTS = {
    head: [['head', 0.82], ['torso', 0.18]],
    helm: [['head', 0.82], ['torso', 0.18]],
    torso: [['torso', 1]],
    armL: [['armL', 0.86], ['torso', 0.14]],
    armR: [['armR', 0.86], ['torso', 0.14]],
    legL: [['legL', 1]],
    legR: [['legR', 1]]
  };

  var prepared = {};

  function meanX(pts) {
    var sum = 0;
    for (var i = 0; i < pts.length; i++) sum += pts[i][0];
    return sum / pts.length;
  }

  /** 自动判别笔画属于哪个部位（作者未显式指定时）。 */
  function classify(stroke) {
    var top = 999;
    var bottom = -999;
    for (var i = 0; i < stroke.p.length; i++) {
      var y = stroke.p[i][1];
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
    var cx = meanX(stroke.p);
    if (bottom < 42) return 'head';
    if (top < 46 && cx < 41) return 'armL';
    if (top < 46 && cx > 59) return 'armR';
    if (bottom > 78 && cx < 48) return 'legL';
    if (bottom > 78 && cx > 52) return 'legR';
    return 'torso';
  }

  /**
   * 预编译一个字形：给每条笔画算好骨头权重与自身重心。
   * 结果缓存，热路径只做矩阵运算。
   */
  function prepare(glyph) {
    if (prepared[glyph.char]) return prepared[glyph.char];
    var rig = Glyphs.rigOf(glyph.char);
    var strokes = [];
    for (var i = 0; i < glyph.strokes.length; i++) {
      var s = glyph.strokes[i];
      var part = s.part || classify(s);
      var weights = PART_WEIGHTS[part] || PART_WEIGHTS.torso;
      var cx = 0;
      var cy = 0;
      for (var k = 0; k < s.p.length; k++) {
        cx += s.p[k][0];
        cy += s.p[k][1];
      }
      cx /= s.p.length;
      cy /= s.p.length;
      strokes.push({
        src: s.p,
        w: s.w,
        taper: s.taper || [0.62, 1],
        part: part,
        weights: weights,
        cx: cx,
        cy: cy
      });
    }
    var out = { char: glyph.char, rig: rig, strokes: strokes };
    prepared[glyph.char] = out;
    return out;
  }

  function rotate(px, py, pivot, deg) {
    if (!deg) return [px, py];
    var a = deg * DEG;
    var cos = Math.cos(a);
    var sin = Math.sin(a);
    var dx = px - pivot[0];
    var dy = py - pivot[1];
    return [pivot[0] + dx * cos - dy * sin, pivot[1] + dx * sin + dy * cos];
  }

  /**
   * 计算一条笔画在姿势下的实际绘制点。
   * 先把每个控制点按各骨头的旋转/平移做仿射，再按权重加权平均（线性混合蒙皮）。
   */
  function skinStroke(stroke, rig, pose) {
    var bones = {
      head: { pivot: rotate(rig.neck[0], rig.neck[1], rig.hip, pose.torso), deg: pose.torso + pose.head },
      torso: { pivot: rig.hip, deg: pose.torso },
      armL: { pivot: rotate(rig.shoulderL[0], rig.shoulderL[1], rig.hip, pose.torso), deg: pose.torso + pose.armL },
      armR: { pivot: rotate(rig.shoulderR[0], rig.shoulderR[1], rig.hip, pose.torso), deg: pose.torso + pose.armR },
      legL: { pivot: rig.hipL, deg: pose.legL + pose.torso * 0.15 },
      legR: { pivot: rig.hipR, deg: pose.legR + pose.torso * 0.15 }
    };
    var pts = [];
    for (var i = 0; i < stroke.src.length; i++) {
      var x = stroke.src[i][0];
      var y = stroke.src[i][1];
      var ax = 0;
      var ay = 0;
      for (var w = 0; w < stroke.weights.length; w++) {
        var boneName = stroke.weights[w][0];
        var weight = stroke.weights[w][1];
        var bone = bones[boneName] || bones.torso;
        var p = rotate(x, y, bone.pivot, bone.deg);
        ax += p[0] * weight;
        ay += p[1] * weight;
      }
      pts.push([ax, ay]);
    }

    // 根变换：绕脚下中点做缩放 + 倾倒 + 位移（呼吸起伏 / 前冲 / 倒地）
    var out = [];
    var cos = Math.cos(pose.lean * DEG);
    var sin = Math.sin(pose.lean * DEG);
    for (var j = 0; j < pts.length; j++) {
      var dx = (pts[j][0] - FOOT[0]) * pose.scale;
      var dy = (pts[j][1] - FOOT[1]) * pose.scale;
      var rx = FOOT[0] + dx * cos - dy * sin + pose.ox;
      var ry = FOOT[1] + dx * sin + dy * cos + pose.oy + pose.bob;
      out.push([rx, ry]);
    }

    var alpha = pose.alpha;
    var width = stroke.w * pose.scale;

    // 死亡散架：每条笔画独立飞散、旋转、变淡
    if (pose.scatter > 0) {
      var seed = (stroke.cx * 12.9898 + stroke.cy * 78.233) % 6.283;
      var dir = Math.sin(seed) > 0 ? 1 : -1;
      var spread = pose.scatter;
      var ang = (12 + Math.abs(Math.sin(seed)) * 34) * dir * spread;
      var shiftX = Math.sin(seed * 3.1) * 26 * spread * spread;
      var shiftY = -Math.cos(seed * 2.3) * 16 * spread * spread + 30 * spread * spread;
      for (var m = 0; m < out.length; m++) {
        out[m] = rotate(out[m][0] + shiftX, out[m][1] + shiftY, [stroke.cx, stroke.cy], ang);
      }
      alpha *= 1 - 0.55 * spread;
      width *= 1 - 0.25 * spread;
    }

    return { p: out, w: width, alpha: alpha, part: stroke.part };
  }

  /** 生成一帧的全部笔画（供渲染层直接画）。 */
  function apply(glyph, pose) {
    var prep = prepare(glyph);
    var list = [];
    var count = prep.strokes.length;
    var visible = pose.reveal >= 1 ? count : Math.floor(count * pose.reveal + 0.0001);
    for (var i = 0; i < count; i++) {
      if (i > visible) break;
      var cut = 1;
      if (i === visible && pose.reveal < 1) {
        var frac = count * pose.reveal - visible;
        cut = Math.max(0.06, frac);
      }
      var sk = skinStroke(prep.strokes[i], prep.rig, pose);
      if (cut < 1) sk.p = clipPolyline(sk.p, cut);
      if (sk.p.length >= 2) list.push(sk);
    }
    return list;
  }

  function clipPolyline(pts, frac) {
    var total = 0;
    var segs = [];
    for (var i = 1; i < pts.length; i++) {
      var dx = pts[i][0] - pts[i - 1][0];
      var dy = pts[i][1] - pts[i - 1][1];
      var len = Math.sqrt(dx * dx + dy * dy);
      segs.push(len);
      total += len;
    }
    if (total <= 0.0001) return pts.slice(0, 2);
    var want = total * frac;
    var out = [pts[0]];
    var acc = 0;
    for (var k = 0; k < segs.length; k++) {
      if (acc + segs[k] >= want) {
        var t = (want - acc) / (segs[k] || 1);
        out.push([
          pts[k][0] + (pts[k + 1][0] - pts[k][0]) * t,
          pts[k][1] + (pts[k + 1][1] - pts[k][1]) * t
        ]);
        return out;
      }
      acc += segs[k];
      out.push(pts[k + 1]);
    }
    return out;
  }

  function basePose() {
    return {
      bob: 0, lean: 0, scale: 1, ox: 0, oy: 0,
      head: 0, torso: 0, armL: 0, armR: 0, legL: 0, legR: 0,
      scatter: 0, alpha: 1, reveal: 1
    };
  }

  /**
   * 状态 → 姿势。t 是局部时间（秒），phase 用来错开同屏单位的步伐。
   * 全部由 sin/cos 驱动，确定性、无随机。
   */
  function pose(state, t, opts) {
    opts = opts || {};
    var p = basePose();
    var phase = opts.phase || 0;
    var seed = opts.seed || 0;
    t = t + phase;

    if (state === 'idle') {
      var breath = Math.sin(t * 2.1 + seed);
      var sway = Math.sin(t * 0.93 + seed * 1.7);
      p.torso = breath * 1.6;
      p.head = -breath * 2.2 + sway * 0.8;
      p.armL = 3 + breath * 2.6 + sway * 1.4;
      p.armR = -2 - breath * 2.2 - sway * 1.2;
      p.legL = sway * 0.6;
      p.legR = -sway * 0.6;
      p.bob = breath * 0.7;
      p.scale = 1 + breath * 0.004;
      return p;
    }

    if (state === 'walk') {
      var rate = opts.stride || 2.7;
      var c = t * rate + seed;
      var s = Math.sin(c);
      var c2 = Math.cos(c);
      p.legL = s * 24 - 3;
      p.legR = -s * 24 - 3;
      p.bob = -Math.abs(c2) * 2.6 - 0.6;
      p.torso = 5.5 + Math.sin(c * 2) * 1.1;
      p.head = -3.2 + Math.sin(c * 2) * 1.4;
      p.armL = -s * 17 + 4;
      p.armR = s * 14 - 3;
      p.lean = 1.5 + Math.sin(c) * 0.8;
      return p;
    }

    if (state === 'attack') {
      // prog: 0 起手 → 0.3 蓄力顶 → 0.5 命中 → 1 收势
      var prog = Math.max(0, Math.min(1, opts.prog || 0));
      var style = opts.style || 'slash';
      var wind = prog < 0.32 ? prog / 0.32 : Math.max(0, 1 - (prog - 0.32) / 0.26);
      wind = Math.max(0, Math.min(1, wind));
      var strike = prog < 0.32 ? 0 : Math.min(1, (prog - 0.3) / 0.22);
      var ease = 1 - Math.pow(1 - strike, 2.2);
      var settle = prog > 0.62 ? 1 - (prog - 0.62) / 0.38 : 1;
      settle = Math.max(0, Math.min(1, settle));

      if (style === 'draw') {
        p.armL = -46 - wind * 8 + ease * 6;
        p.armR = -18 - wind * 34 + ease * 46;
        p.torso = -6 * wind + 8 * ease * settle;
        p.head = -4 * wind + 3 * ease;
        p.lean = -2 * wind + 3 * ease * settle;
        p.legL = -6 * wind;
        p.legR = 6 * wind;
        p.ox = -3 * wind + 2 * ease * settle;
      } else if (style === 'slam') {
        p.armR = -104 * wind + 96 * ease * settle;
        p.armL = -34 * wind + 26 * ease * settle;
        p.torso = -13 * wind + 17 * ease * settle;
        p.head = -6 * wind + 7 * ease;
        p.lean = -4 * wind + 7 * ease * settle;
        p.legL = -9 * wind + 4 * ease;
        p.legR = 8 * wind - 2 * ease;
        p.ox = -4 * wind + 7 * ease * settle;
        p.oy = -1.5 * wind;
      } else if (style === 'thrust') {
        p.armR = -26 * wind + 34 * ease * settle;
        p.armL = -18 * wind + 12 * ease * settle;
        p.torso = -7 * wind + 11 * ease * settle;
        p.lean = -2 * wind + 6 * ease * settle;
        p.ox = -3 * wind + 9 * ease * settle;
        p.legL = -12 * wind + 6 * ease;
        p.legR = 10 * wind - 3 * ease;
        p.head = -2 * wind + 3 * ease;
      } else {
        // slash：刀/戈/斧的横挥
        p.armR = -74 * wind + 62 * ease * settle;
        p.armL = 16 * wind - 14 * ease * settle;
        p.torso = -11 * wind + 14 * ease * settle;
        p.head = -5 * wind + 5 * ease;
        p.lean = -3 * wind + 8 * ease * settle;
        p.ox = -3 * wind + 8 * ease * settle;
        p.legL = -8 * wind + 3 * ease;
        p.legR = 7 * wind - 2 * ease;
      }
      p.bob = -1.2 * wind;
      return p;
    }

    if (state === 'hurt') {
      var hp = Math.max(0, Math.min(1, opts.prog || 0));
      var k = 1 - hp;
      p.torso = -12 * k;
      p.head = -9 * k;
      p.armL = 22 * k;
      p.armR = -18 * k;
      p.ox = -5 * k;
      p.lean = -5 * k;
      p.bob = -1.6 * k;
      p.scale = 1 - 0.02 * k;
      return p;
    }

    if (state === 'die') {
      var dp = Math.max(0, Math.min(1, opts.prog || 0));
      var ease2 = dp * dp;
      p.lean = 86 * Math.min(1, ease2 * 1.5);
      p.oy = 6 * ease2;
      p.scatter = Math.max(0, Math.min(1, (dp - 0.18) / 0.82));
      p.alpha = 1 - 0.75 * Math.max(0, (dp - 0.45) / 0.55);
      p.legL = 20 * ease2;
      p.legR = -18 * ease2;
      p.head = -12 * ease2;
      p.armR = -30 * ease2;
      p.armL = 28 * ease2;
      return p;
    }

    if (state === 'spawn') {
      var sp = Math.max(0, Math.min(1, opts.prog || 0));
      var e = 1 - Math.pow(1 - sp, 3);
      p.reveal = Math.min(1, sp * 1.55);
      p.scale = 0.62 + 0.38 * e;
      p.alpha = Math.min(1, sp * 2.6);
      p.bob = (1 - e) * 8;
      p.torso = (1 - e) * -7;
      p.head = (1 - e) * -6;
      p.armL = (1 - e) * 24;
      p.armR = (1 - e) * -20;
      return p;
    }

    if (state === 'merge') {
      var mp = Math.max(0, Math.min(1, opts.prog || 0));
      var pop = Math.sin(Math.min(1, mp) * Math.PI);
      p.scale = 1 + pop * 0.22;
      p.alpha = 1 - pop * 0.15;
      p.armL = 30 * pop;
      p.armR = -30 * pop;
      p.torso = -5 * pop;
      p.head = -4 * pop;
      p.bob = -pop * 3;
      return p;
    }

    return p;
  }

  /** 一帧时间内的动画状态推进（纯函数，供 core 战斗层与渲染层共用）。 */
  function timer(state, age, dur, opts) {
    var prog = dur > 0 ? Math.max(0, Math.min(1, age / dur)) : 1;
    var o = { prog: prog };
    for (var k in opts) if (Object.prototype.hasOwnProperty.call(opts, k)) o[k] = opts[k];
    o.prog = prog;
    return pose(state, opts && opts.t ? opts.t : age, o);
  }

  return {
    prepare: prepare,
    apply: apply,
    pose: pose,
    timer: timer,
    clipPolyline: clipPolyline,
    classify: classify
  };
}));
