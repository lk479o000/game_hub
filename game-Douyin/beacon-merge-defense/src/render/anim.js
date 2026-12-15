/*
 * 帧动画：汉字棋子不做「走/跑」，但攻击可以是一串可读的帧。
 *   刀：蓄 → 斩 → 收（3 帧）
 *   枪：缩 → 刺 → 收（3 帧）
 *   骑：伏 → 冲 → 尘（3 帧）
 *   弓：拉弓 3 帧（nock/pull/full，按冷却余量推帧）→ 射出 2 帧（loose/recoil）
 *       → 箭矢飞行 → 命中 3 帧（impact/spread/fade）
 * 只负责「画」，不碰游戏状态；攻击数据仍来自 core 的 unitAttack 事件。
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../core/config.js'), require('./art.js'), require('./heroes.js'));
  } else {
    root.BMD = root.BMD || {};
    root.BMD.Anim = factory(root.BMD.Config, root.BMD.Art, root.BMD.Heroes);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, A, Heroes) {
  'use strict';

  var P = A.P;

  // [帧名, 时长]
  var ATTACK = {
    slash: [['wind', 0.05], ['cut', 0.10], ['back', 0.10]],
    thrust: [['coil', 0.05], ['thrust', 0.10], ['pull', 0.10]],
    charge: [['crouch', 0.05], ['gallop', 0.10], ['trail', 0.12]],
    shoot: [['loose', 0.07], ['recoil', 0.08]]
  };
  var DRAW = [['nock', 0.11], ['pull', 0.11], ['full', 0.12]];     // 弓：拉弓 3 帧 / 0.34s
  var HIT = [['impact', 0.07], ['spread', 0.07], ['fade', 0.08]];   // 弓：命中 3 帧

  function span(frames) {
    var t = 0;
    for (var i = 0; i < frames.length; i++) t += frames[i][1];
    return t;
  }
  var DRAW_SPAN = span(DRAW);
  var HIT_SPAN = span(HIT);

  function create() {
    var states = {};   // uid -> { frames, t, total }
    var arrows = [];
    var marks = [];
    var skills = [];

    function play(uid, frames) {
      if (uid === undefined || uid === null) return;
      states[uid] = { frames: frames, t: 0, total: span(frames) || 0.01 };
    }

    // 攻击事件：非弓只播攻击帧；弓额外发射一支会飞的箭，落点再播命中帧。
    function attack(ev) {
      if (!ev) return;
      if (ev.anim === 'shoot') {
        play(ev.uid, ATTACK.shoot);
        if (ev.from && ev.to) {
          var dx = ev.to.x - ev.from.x, dy = ev.to.y - ev.from.y;
          var dist = Math.sqrt(dx * dx + dy * dy);
          arrows.push({
            x0: ev.from.x, y0: ev.from.y, x1: ev.to.x, y1: ev.to.y,
            t: 0, dur: Math.max(0.08, Math.min(0.26, dist / 1500)), hero: ev.hero || null
          });
          // 弓的副箭：同一次射击的第二支箭（视觉上必须能看出「一弓两箭」）
          if (ev.to2) {
            var dx2 = ev.to2.x - ev.from.x, dy2 = ev.to2.y - ev.from.y;
            var dist2 = Math.sqrt(dx2 * dx2 + dy2 * dy2);
            arrows.push({
              x0: ev.from.x, y0: ev.from.y, x1: ev.to2.x, y1: ev.to2.y,
              t: -0.04, dur: Math.max(0.08, Math.min(0.26, dist2 / 1500)), hero: ev.hero || null
            });
          }
        }
      } else {
        play(ev.uid, ATTACK[ev.anim] || ATTACK.slash);
      }
      // 近战武将：每次命中都留一个专属命中印（枪/刀/震波/青芒/黑风各不相同）
      if (ev.hero && ev.anim !== 'shoot' && ev.to) {
        marks.push({ x: ev.to.x, y: ev.to.y, t: 0, total: 0.28, hero: ev.hero });
      }
    }

    // 主动技：每个武将一套独立形状（整列穿刺/大月牙/箭雨/怒吼/仁德/号令）
    function skill(ev) {
      if (!ev || !ev.hero) return;
      skills.push({ hero: ev.hero, x: ev.x, y: ev.y, lane: ev.lane, t: 0, total: 0.62 });
    }

    function update(dt) {
      var k;
      for (k in states) {
        var s = states[k];
        s.t += dt;
        if (s.t >= s.total) delete states[k];
      }
      var born = [];
      for (var i = arrows.length - 1; i >= 0; i--) {
        var a = arrows[i];
        a.t += dt;
        if (a.t >= a.dur) {
          // 命中帧从 0 开始：不要在同一帧就被 dt 推到 fade
          born.push({ x: a.x1, y: a.y1, t: 0, hero: a.hero });
          arrows.splice(i, 1);
        }
      }
      for (var m = marks.length - 1; m >= 0; m--) {
        marks[m].t += dt;
        if (marks[m].t >= (marks[m].total || HIT_SPAN)) marks.splice(m, 1);
      }
      for (var b = 0; b < born.length; b++) marks.push(born[b]);
      // 武将技能层
      for (var sk = skills.length - 1; sk >= 0; sk--) {
        skills[sk].t += dt;
        if (skills[sk].t >= skills[sk].total) skills.splice(sk, 1);
      }
    }

    // 当前帧：优先攻击序列；弓在没有攻击序列时按冷却余量推「拉弓」三帧
    function pose(u) {
      if (!u) return { name: 'idle', k: 0, index: 0 };
      var s = states[u.uid];
      if (s) {
        var acc = 0;
        for (var i = 0; i < s.frames.length; i++) {
          var d = s.frames[i][1];
          if (s.t < acc + d) return { name: s.frames[i][0], k: (s.t - acc) / d, index: i };
          acc += d;
        }
        return { name: s.frames[s.frames.length - 1][0], k: 1, index: s.frames.length - 1 };
      }
      if (u.anim === 'shoot' && u.cd > 0 && u.cd < DRAW_SPAN) {
        var kk = 1 - u.cd / DRAW_SPAN;
        var idx = Math.min(DRAW.length - 1, Math.floor(kk * DRAW.length));
        return { name: DRAW[idx][0], k: kk, index: idx };
      }
      return { name: 'idle', k: 0, index: 0 };
    }

    // 身体姿态：只给很小的位移/缩放，字必须仍然读得清
    function transform(p) {
      switch (p.name) {
        case 'wind': return { rot: -0.05, sx: 1.02, sy: 0.98, ox: -1, oy: 0 };
        case 'cut': return { rot: 0.05, sx: 1.05, sy: 1.0, ox: 3, oy: -1 };
        case 'back': return { rot: 0.01, sx: 1.0, sy: 1.0, ox: 1, oy: 0 };
        case 'coil': return { rot: 0, sx: 0.98, sy: 1.02, ox: -2, oy: 0 };
        case 'thrust': return { rot: 0, sx: 1.04, sy: 1.0, ox: 6, oy: 0 };
        case 'pull': return { rot: 0, sx: 1.0, sy: 1.0, ox: 2, oy: 0 };
        case 'crouch': return { rot: 0, sx: 1.03, sy: 0.97, ox: -2, oy: 1 };
        case 'gallop': return { rot: -0.02, sx: 1.07, sy: 1.0, ox: 7, oy: 0 };
        case 'trail': return { rot: 0, sx: 1.02, sy: 1.0, ox: 2, oy: 0 };
        case 'nock': return { rot: 0, sx: 0.99, sy: 1.0, ox: 0, oy: 0 };
        case 'pull': return { rot: -0.02, sx: 0.97, sy: 1.0, ox: -1, oy: 0 };
        case 'full': return { rot: -0.03, sx: 0.95, sy: 1.0, ox: -2, oy: 0 };
        case 'loose': return { rot: 0.02, sx: 1.06, sy: 1.0, ox: 2, oy: 0 };
        case 'recoil': return { rot: 0, sx: 0.98, sy: 1.0, ox: -1, oy: 0 };
        default: return { rot: 0, sx: 1, sy: 1, ox: 0, oy: 0 };
      }
    }

    // ---- 武器笔触 ----
    function drawBlade(ctx, name, color) {
      var rot = name === 'wind' ? -0.55 : name === 'cut' ? 0.75 : name === 'back' ? 0.35 : 0;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      ctx.lineWidth = 3.2;
      ctx.globalAlpha = name === 'idle' ? 0.5 : 0.92;
      ctx.rotate(rot);
      ctx.beginPath();
      ctx.arc(0, 2, 30, -2.5, -0.6);
      ctx.stroke();
      ctx.restore();
      if (name === 'cut') {
        ctx.save();
        ctx.globalAlpha = 0.5;
        ctx.strokeStyle = 'rgba(168,52,42,0.9)';
        ctx.lineWidth = 5.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(2, 4, 40, -1.9, 0.35);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawSpear(ctx, name, color) {
      var off = name === 'coil' ? -9 : name === 'thrust' ? 16 : name === 'pull' ? 4 : 0;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      ctx.lineWidth = 3;
      ctx.globalAlpha = name === 'idle' ? 0.55 : 0.95;
      ctx.beginPath();
      ctx.moveTo(-26 + off * 0.35, 24);
      ctx.lineTo(30 + off, -26 + off * 0.3);
      ctx.stroke();
      var tx = 30 + off, ty = -26 + off * 0.3;
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - 9, ty + 4);
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - 4, ty + 9);
      ctx.stroke();
      if (name === 'thrust') {
        ctx.globalAlpha = 0.4;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tx + 8, ty - 6);
        ctx.lineTo(tx + 26, ty - 16);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawRider(ctx, name, color) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      var n = name === 'crouch' ? 2 : name === 'gallop' ? 4 : 3;
      var len = name === 'gallop' ? 16 : name === 'trail' ? 10 : 6;
      ctx.globalAlpha = name === 'idle' ? 0.45 : 0.85;
      for (var i = 0; i < n; i++) {
        ctx.lineWidth = name === 'gallop' ? 4 : 3.4;
        ctx.beginPath();
        ctx.moveTo(-38 - i * 6, -14 + i * 13);
        ctx.lineTo(-38 - i * 6 + len, -15 + i * 13);
        ctx.stroke();
      }
      if (name === 'gallop') {
        // 冲锋时把骑枪放平
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(4, -2);
        ctx.lineTo(40, -6);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(40, -6);
        ctx.lineTo(32, -2);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawBow(ctx, name, color) {
      var pull = name === 'nock' ? 2 : name === 'pull' ? 9 : name === 'full' ? 15 : name === 'recoil' ? -3 : 0;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineCap = 'round';
      // 弓身
      ctx.lineWidth = 2.8;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      ctx.arc(-18, 0, 24, -1.15, 1.15);
      ctx.stroke();
      // 弓弦：拉弓时向后拉成三角
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.moveTo(-10, -21);
      ctx.lineTo(-10 + pull, 0);
      ctx.lineTo(-10, 21);
      ctx.stroke();
      // 搭箭：nock/pull/full 三帧箭逐渐后拉
      if (name === 'nock' || name === 'pull' || name === 'full') {
        ctx.globalAlpha = 0.95;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-10 + pull, 0);
        ctx.lineTo(16 + pull, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(16 + pull, 0);
        ctx.lineTo(11 + pull, -3.2);
        ctx.moveTo(16 + pull, 0);
        ctx.lineTo(11 + pull, 3.2);
        ctx.stroke();
        if (name === 'full') {
          ctx.globalAlpha = 0.35;
          ctx.strokeStyle = 'rgba(201,154,63,0.9)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(-18, 0, 28, -1.0, 1.0);
          ctx.stroke();
        }
      }
      // 射出：箭已离弦，留一道尾迹
      if (name === 'loose') {
        ctx.globalAlpha = 0.6;
        ctx.strokeStyle = 'rgba(63,111,74,0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(26, -1);
        ctx.stroke();
      }
      ctx.restore();
    }

    function drawWeapon(ctx, u, color, pose) {
      var type = u.type;
      if (u.hero && C.HEROES[u.hero]) type = C.HEROES[u.hero].type;
      var name = pose ? pose.name : 'idle';
      if (type === 'blade') drawBlade(ctx, name, color);
      else if (type === 'spear') drawSpear(ctx, name, color);
      else if (type === 'rider') drawRider(ctx, name, color);
      else if (type === 'bow') drawBow(ctx, name, color);
    }

    // ---- 箭矢：从射手飞向落点（每帧都是实体，不是一闪） ----
    function drawArrows(ctx) {
      for (var i = 0; i < arrows.length; i++) {
        var a = arrows[i];
        var k = Math.max(0, Math.min(1, a.t / a.dur));
        var x = a.x0 + (a.x1 - a.x0) * k;
        var y = a.y0 + (a.y1 - a.y0) * k;
        var ang = Math.atan2(a.y1 - a.y0, a.x1 - a.x0);
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(ang);
        ctx.strokeStyle = a.hero ? 'rgba(168,52,42,0.95)' : 'rgba(43,33,24,0.9)';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-4, -2.6);
        ctx.moveTo(0, 0);
        ctx.lineTo(-4, 2.6);
        ctx.stroke();
        ctx.globalAlpha = 0.35;
        ctx.beginPath();
        ctx.moveTo(-24, 0);
        ctx.lineTo(-16, 0);
        ctx.stroke();
        ctx.restore();
      }
    }

    // ---- 命中：三帧扩散的墨点 + 短促放射笔触（impact 帧额外给一个亮点，保证在深色敌牌上也读得出） ----
    function drawMarks(ctx) {
      for (var i = 0; i < marks.length; i++) {
        var m = marks[i];
        var k = Math.min(1, m.t / HIT_SPAN);
        var idx = m.t < HIT[0][1] ? 0 : (m.t < HIT[0][1] + HIT[1][1] ? 1 : 2);
        ctx.save();
        ctx.translate(m.x, m.y);
        if (m.hero && Heroes.drawHit(ctx, m.hero, k)) {
          ctx.restore();
          continue;
        }
        if (idx === 0) {
          ctx.globalAlpha = 0.85;
          ctx.fillStyle = 'rgba(251,244,226,0.9)';
          ctx.beginPath();
          ctx.arc(0, 0, 7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.strokeStyle = m.hero ? 'rgba(168,52,42,0.95)' : 'rgba(43,33,24,0.95)';
        ctx.globalAlpha = 1 - k * 0.8;
        ctx.lineWidth = idx === 0 ? 4 : idx === 1 ? 3 : 2;
        var r = 9 + k * 20;
        var bars = idx === 0 ? 4 : idx === 1 ? 5 : 3;
        for (var b = 0; b < bars; b++) {
          var ang = (Math.PI * 2 / bars) * b + k * 0.6;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * r * 0.45, Math.sin(ang) * r * 0.45);
          ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
          ctx.stroke();
        }
        ctx.globalAlpha = (1 - k) * 0.6;
        ctx.strokeStyle = 'rgba(63,111,74,0.95)';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 武将技能层
    function drawSkills(ctx) {
      for (var i = 0; i < skills.length; i++) {
        var s = skills[i];
        Heroes.drawSkill(ctx, s, Math.min(1, s.t / s.total));
      }
    }

    function clear() {
      states = {};
      arrows.length = 0;
      marks.length = 0;
      skills.length = 0;
    }

    function info() {
      return {
        attack: ATTACK, draw: DRAW, hit: HIT,
        drawSpan: DRAW_SPAN, hitSpan: HIT_SPAN,
        live: Object.keys(states).length, arrows: arrows.length, marks: marks.length, skills: skills.length
      };
    }

    return {
      attack: attack, skill: skill, update: update, pose: pose, transform: transform,
      drawWeapon: drawWeapon, drawArrows: drawArrows, drawMarks: drawMarks, drawSkills: drawSkills,
      clear: clear, info: info
    };
  }

  return { create: create, ATTACK: ATTACK, DRAW: DRAW, HIT: HIT, span: span };
});
