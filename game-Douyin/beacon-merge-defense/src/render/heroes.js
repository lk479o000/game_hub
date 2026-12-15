/*
 * 组合武将的专属视觉身份。
 * 目标：不看名字也能认出是谁——棋牌边框形状、配色、武器轨迹、命中与技能都不同，
 * 而不是「同一个兵牌换个颜色」。
 *
 * 每个英雄固定 5 个字段：
 *   frame  —— 棋牌外形（diamond/seal/hex/iron/jade/banner），用几何形状区分
 *   palette—— 底色/边色/字色/光晕，取各自的典故色（赵云银、关羽赤、黄忠赭、张飞铁、刘备青、曹操靛）
 *   weapon —— 武器轨迹（长枪/偃月刀/长弓/丈八蛇矛/双股剑/令旗）
 *   hit    —— 命中特效（三连刺/月牙/金箭/震波/青芒/黑风）
 *   skill  —— 主动技表现（整列穿刺/大月牙/箭雨/怒吼/仁德/号令）
 * 攻击范围也写进几何：枪最长、刀最短、弓最远、辅助是圆环、召唤是旗杆。
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../core/config.js'), require('./art.js'));
  } else {
    root.BMD = root.BMD || {};
    root.BMD.Heroes = factory(root.BMD.Config, root.BMD.Art);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, A) {
  'use strict';

  var P = A.P;

  var STYLES = {
    zhaoyun: {
      frame: 'diamond', weapon: 'spear', hit: 'tripleThrust', skill: 'laneStreaks',
      tile: 'rgba(236,242,246,0.98)', border: '#5b7f96', glyph: '#244a63', glow: 'rgba(91,143,175,0.7)',
      emblem: '赵', accent: '#5b8fb0', note: '银枪·长距穿刺'
    },
    guanyu: {
      frame: 'seal', weapon: 'guandao', hit: 'crescent', skill: 'greatCrescent',
      tile: 'rgba(251,232,222,0.98)', border: '#a8342a', glyph: '#7d1f18', glow: 'rgba(168,52,42,0.72)',
      emblem: '关', accent: '#c0533f', note: '赤印·短距横斩'
    },
    huangzhong: {
      frame: 'hex', weapon: 'longbow', hit: 'goldArrow', skill: 'arrowRain',
      tile: 'rgba(250,240,216,0.98)', border: '#a8792a', glyph: '#6f4d17', glow: 'rgba(201,154,63,0.72)',
      emblem: '黄', accent: '#c99a3f', note: '赭弓·远程点射'
    },
    zhangfei: {
      frame: 'iron', weapon: 'serpent', hit: 'shockwave', skill: 'roar',
      tile: 'rgba(238,232,222,0.98)', border: '#4a4038', glyph: '#2b2420', glow: 'rgba(74,64,56,0.7)',
      emblem: '张', accent: '#5a4a3f', note: '铁牌·近身震退'
    },
    liubei: {
      frame: 'jade', weapon: 'twinSwords', hit: 'jadeBloom', skill: 'benevolence',
      tile: 'rgba(233,245,235,0.98)', border: '#3f7a4e', glyph: '#24512f', glow: 'rgba(63,122,78,0.7)',
      emblem: '刘', accent: '#4f8a5a', note: '青玉·范围治疗'
    },
    caocao: {
      frame: 'banner', weapon: 'flag', hit: 'darkWind', skill: 'summonBanner',
      tile: 'rgba(234,236,246,0.98)', border: '#2f4f7a', glyph: '#223a5c', glow: 'rgba(47,79,122,0.72)',
      emblem: '曹', accent: '#3f64a0', note: '靛旗·召唤号令'
    }
  };

  // ---------- 棋牌外形 ----------
  function poly(ctx, cx, cy, rx, ry, n, rot) {
    ctx.beginPath();
    for (var i = 0; i < n; i++) {
      var a = rot + (Math.PI * 2 / n) * i;
      var x = cx + Math.cos(a) * rx, y = cy + Math.sin(a) * ry;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawTile(ctx, u, w, h, time) {
    var st = STYLES[u.hero];
    if (!st) return false;
    var hw = w / 2, hh = h / 2;
    ctx.save();
    // 底色：所有英雄都保留一个「牌」的底，再叠各自的形状
    A.roundRect(ctx, -hw, -hh, w, h, st.frame === 'jade' ? 12 : 6);
    ctx.fillStyle = st.tile;
    ctx.fill();
    ctx.strokeStyle = st.border;
    ctx.lineWidth = 2.6;
    ctx.stroke();

    if (st.frame === 'diamond') {
      // 赵云：四角内切菱形 + 枪尖角标
      ctx.strokeStyle = st.border;
      ctx.lineWidth = 1.6;
      ctx.globalAlpha = 0.85;
      poly(ctx, 0, 0, hw - 7, hh - 7, 4, -Math.PI / 2);
      ctx.stroke();
      ctx.globalAlpha = 0.65;
      for (var d = 0; d < 4; d++) {
        var ang = -Math.PI / 2 + d * Math.PI / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * (hw - 2), Math.sin(ang) * (hh - 2));
        ctx.lineTo(Math.cos(ang) * (hw - 10), Math.sin(ang) * (hh - 10));
        ctx.stroke();
      }
    } else if (st.frame === 'seal') {
      // 关羽：印章式厚边 + 四角方钉 + 月牙暗纹
      ctx.strokeStyle = st.border;
      ctx.lineWidth = 3.4;
      A.roundRect(ctx, -hw + 3.5, -hh + 3.5, w - 7, h - 7, 2);
      ctx.stroke();
      ctx.fillStyle = st.border;
      ctx.globalAlpha = 0.8;
      [[-hw + 5, -hh + 5], [hw - 9, -hh + 5], [-hw + 5, hh - 9], [hw - 9, hh - 9]].forEach(function (p) {
        ctx.fillRect(p[0], p[1], 4, 4);
      });
      ctx.globalAlpha = 0.3;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(-hw + 12, hh - 10, 14, -1.2, 0.5);
      ctx.stroke();
    } else if (st.frame === 'hex') {
      // 黄忠：六边形内框 + 左右箭羽
      ctx.strokeStyle = st.border;
      ctx.lineWidth = 1.8;
      poly(ctx, 0, 0, hw - 6, hh - 6, 6, Math.PI / 6);
      ctx.stroke();
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1.5;
      for (var s = -1; s <= 1; s += 2) {
        ctx.beginPath();
        ctx.moveTo(s * (hw - 8), -6);
        ctx.lineTo(s * (hw - 15), 0);
        ctx.lineTo(s * (hw - 8), 6);
        ctx.stroke();
      }
    } else if (st.frame === 'iron') {
      // 张飞：铁牌锯齿边 + 四角铆钉
      ctx.strokeStyle = st.border;
      ctx.lineWidth = 2.2;
      ctx.globalAlpha = 0.9;
      for (var i2 = 0; i2 < 12; i2++) {
        var t = i2 / 12 * Math.PI * 2;
        var r1 = hw - 5, r2 = hw - 1.5;
        ctx.beginPath();
        ctx.moveTo(Math.cos(t) * r1, Math.sin(t) * (hh - 5));
        ctx.lineTo(Math.cos(t + 0.18) * r2, Math.sin(t + 0.18) * (hh - 1.5));
        ctx.stroke();
      }
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = st.border;
      [[-hw + 8, -hh + 8], [hw - 8, -hh + 8], [-hw + 8, hh - 8], [hw - 8, hh - 8]].forEach(function (p) {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 2.4, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (st.frame === 'jade') {
      // 刘备：玉牌双圈 + 四角青点
      ctx.strokeStyle = st.border;
      ctx.lineWidth = 1.8;
      ctx.globalAlpha = 0.85;
      A.roundRect(ctx, -hw + 6, -hh + 6, w - 12, h - 12, 9);
      ctx.stroke();
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1.2;
      A.roundRect(ctx, -hw + 11, -hh + 11, w - 22, h - 22, 7);
      ctx.stroke();
      ctx.fillStyle = st.border;
      ctx.globalAlpha = 0.75;
      [[-hw + 12, -hh + 12], [hw - 12, -hh + 12], [-hw + 12, hh - 12], [hw - 12, hh - 12]].forEach(function (p) {
        ctx.beginPath();
        ctx.arc(p[0], p[1], 2.2, 0, Math.PI * 2);
        ctx.fill();
      });
    } else if (st.frame === 'banner') {
      // 曹操：靛色旗框 + 左侧旗杆 + 右上三角令旗
      ctx.strokeStyle = st.border;
      ctx.lineWidth = 2.4;
      A.roundRect(ctx, -hw + 3, -hh + 3, w - 6, h - 6, 4);
      ctx.stroke();
      ctx.save();
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = st.border;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-hw + 6, hh - 6);
      ctx.lineTo(-hw + 6, -hh + 6);
      ctx.stroke();
      ctx.fillStyle = st.accent;
      ctx.beginPath();
      ctx.moveTo(-hw + 6, -hh + 6);
      ctx.lineTo(-hw + 6 + 16, -hh + 6 + 6);
      ctx.lineTo(-hw + 6, -hh + 6 + 13);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // 左上角小印：用单字标记身份（不抢占中间的姓名）
    ctx.globalAlpha = 0.9;
    A.text(ctx, st.emblem || '将', -hw + 13, -hh + 17, 11, st.border, {
      stroke: 'rgba(255,250,236,0.85)', strokeWidth: 3, weight: '700'
    });
    ctx.restore();
    return true;
  }

  // ---------- 武器轨迹 ----------
  function drawSpear(ctx, name, st) {
    var off = name === 'coil' ? -10 : name === 'thrust' ? 20 : name === 'pull' ? 4 : 0;
    ctx.save();
    ctx.strokeStyle = st.border;
    ctx.lineCap = 'round';
    ctx.globalAlpha = name === 'idle' ? 0.6 : 0.95;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-26 + off * 0.3, 24);
    ctx.lineTo(32 + off, -24);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(32 + off, -24);
    ctx.lineTo(22 + off, -20);
    ctx.moveTo(32 + off, -24);
    ctx.lineTo(27 + off, -15);
    ctx.stroke();
    if (name === 'thrust') {
      // 三段枪影：赵云的「七进七出」是连续穿刺，不是一下
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = st.accent;
      ctx.lineWidth = 2;
      for (var i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-4 + off + i * 7, 4 - i * 6);
        ctx.lineTo(20 + off + i * 9, -10 - i * 7);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawGuandao(ctx, name, st) {
    var rot = name === 'wind' ? -0.6 : name === 'cut' ? 0.9 : name === 'back' ? 0.4 : 0;
    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = st.border;
    ctx.lineCap = 'round';
    ctx.globalAlpha = name === 'idle' ? 0.6 : 0.95;
    ctx.lineWidth = 3.2;
    // 刀杆
    ctx.beginPath();
    ctx.moveTo(-20, 26);
    ctx.lineTo(18, -18);
    ctx.stroke();
    // 偃月刀头：厚背月牙
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(22, -22, 15, -2.2, -0.2);
    ctx.stroke();
    if (name === 'cut') {
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = st.accent;
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(4, 4, 32, -1.7, 0.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawLongbow(ctx, name, st) {
    var pull = name === 'nock' ? 2 : name === 'pull' ? 10 : name === 'full' ? 16 : name === 'recoil' ? -3 : 0;
    ctx.save();
    ctx.strokeStyle = st.border;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.9;
    ctx.lineWidth = 2.8;
    // 加长的弓臂：黄忠是全场最远，视觉上就要比普通弓大一号
    ctx.beginPath();
    ctx.arc(-22, 0, 30, -1.25, 1.25);
    ctx.stroke();
    ctx.strokeStyle = st.accent;
    ctx.lineWidth = 1.8;
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.moveTo(-12, -27);
    ctx.lineTo(-12 + pull, 0);
    ctx.lineTo(-12, 27);
    ctx.stroke();
    if (name === 'nock' || name === 'pull' || name === 'full') {
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = st.glyph;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-12 + pull, 0);
      ctx.lineTo(20 + pull, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(20 + pull, 0);
      ctx.lineTo(13 + pull, -4);
      ctx.moveTo(20 + pull, 0);
      ctx.lineTo(13 + pull, 4);
      ctx.stroke();
    }
    if (name === 'loose') {
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = st.accent;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(2, 0);
      ctx.lineTo(30, -2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSerpent(ctx, name, st) {
    var rot = name === 'wind' ? -0.45 : name === 'cut' ? 0.8 : name === 'back' ? 0.3 : 0;
    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = st.border;
    ctx.lineCap = 'round';
    ctx.globalAlpha = name === 'idle' ? 0.6 : 0.95;
    // 丈八蛇矛：更粗、带分叉
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-24, 24);
    ctx.lineTo(20, -20);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(20, -20);
    ctx.lineTo(30, -26);
    ctx.moveTo(22, -14);
    ctx.lineTo(31, -12);
    ctx.stroke();
    if (name === 'cut') {
      // 怒吼震波：三圈短波
      ctx.globalAlpha = 0.45;
      ctx.strokeStyle = st.accent;
      ctx.lineWidth = 2.6;
      for (var i = 1; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(8, 0, 8 + i * 7, -0.9, 0.9);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawTwinSwords(ctx, name, st) {
    var rot = name === 'wind' ? -0.25 : name === 'cut' ? 0.35 : name === 'back' ? 0.1 : 0;
    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = st.border;
    ctx.lineCap = 'round';
    ctx.globalAlpha = name === 'idle' ? 0.55 : 0.9;
    ctx.lineWidth = 2.6;
    for (var s = -1; s <= 1; s += 2) {
      ctx.beginPath();
      ctx.moveTo(s * 12, 24);
      ctx.lineTo(s * 22, -18);
      ctx.stroke();
    }
    if (name === 'cut') {
      // 仁德：不是杀伤弧，是一圈青色柔光
      ctx.globalAlpha = 0.35;
      ctx.strokeStyle = st.accent;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 2, 24, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawFlag(ctx, name, st) {
    var rot = name === 'crouch' ? -0.1 : name === 'gallop' ? 0.18 : name === 'trail' ? 0.06 : 0;
    ctx.save();
    ctx.rotate(rot);
    ctx.strokeStyle = st.border;
    ctx.lineCap = 'round';
    ctx.globalAlpha = name === 'idle' ? 0.6 : 0.95;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-18, 26);
    ctx.lineTo(-18, -22);
    ctx.stroke();
    ctx.fillStyle = st.accent;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.moveTo(-18, -22);
    ctx.lineTo(12, -14);
    ctx.lineTo(-18, -6);
    ctx.closePath();
    ctx.fill();
    if (name === 'gallop' || name === 'trail') {
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = st.accent;
      ctx.lineWidth = 2;
      for (var i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(-34 - i * 5, -10 + i * 10);
        ctx.lineTo(-20 - i * 5, -12 + i * 10);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  var WEAPON_DRAW = {
    spear: drawSpear, guandao: drawGuandao, longbow: drawLongbow,
    serpent: drawSerpent, twinSwords: drawTwinSwords, flag: drawFlag
  };

  function drawWeapon(ctx, u, pose) {
    var st = STYLES[u.hero];
    if (!st) return false;
    var fn = WEAPON_DRAW[st.weapon];
    if (!fn) return false;
    fn(ctx, pose ? pose.name : 'idle', st);
    return true;
  }

  // ---------- 命中特效 ----------
  function drawHit(ctx, hero, k) {
    var st = STYLES[hero];
    if (!st) return false;
    var a = ctx.globalAlpha;
    ctx.save();
    ctx.strokeStyle = st.border;
    ctx.lineCap = 'round';
    ctx.globalAlpha = Math.max(0, 0.95 - k * 0.8);
    switch (st.hit) {
      case 'tripleThrust':
        ctx.lineWidth = 2.6;
        for (var i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(-16 + k * 8, i * 6);
          ctx.lineTo(6 + k * 14, i * 6 - 2);
          ctx.stroke();
        }
        break;
      case 'crescent':
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(-2, 0, 10 + k * 14, -1.8, 0.9);
        ctx.stroke();
        ctx.globalAlpha *= 0.5;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(-2, 0, 16 + k * 18, -1.5, 0.7);
        ctx.stroke();
        break;
      case 'goldArrow':
        ctx.strokeStyle = st.accent;
        ctx.lineWidth = 3;
        for (var g = 0; g < 3; g++) {
          var ang = -0.6 + g * 0.6;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * 6, Math.sin(ang) * 6);
          ctx.lineTo(Math.cos(ang) * (18 + k * 10), Math.sin(ang) * (18 + k * 10));
          ctx.stroke();
        }
        break;
      case 'shockwave':
        ctx.lineWidth = 3.4;
        for (var w = 0; w < 2; w++) {
          ctx.globalAlpha = Math.max(0, 0.8 - k * 0.7 - w * 0.2);
          ctx.beginPath();
          ctx.arc(0, 0, 8 + k * 26 + w * 8, 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      case 'jadeBloom':
        ctx.strokeStyle = st.accent;
        ctx.lineWidth = 2.4;
        for (var p2 = 0; p2 < 6; p2++) {
          var aa = p2 / 6 * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(aa) * 5, Math.sin(aa) * 5);
          ctx.lineTo(Math.cos(aa) * (14 + k * 12), Math.sin(aa) * (14 + k * 12));
          ctx.stroke();
        }
        break;
      case 'darkWind':
        ctx.strokeStyle = st.accent;
        ctx.lineWidth = 3;
        for (var d2 = 0; d2 < 3; d2++) {
          ctx.beginPath();
          ctx.arc(-6 + d2 * 6, 0, 8 + k * 10, -2.2, -0.4);
          ctx.stroke();
        }
        break;
    }
    ctx.restore();
    ctx.globalAlpha = a;
    return true;
  }

  // ---------- 主动技表现 ----------
  // ev: {hero, x, y, lane, count}
  function drawSkill(ctx, ev, k) {
    var st = STYLES[ev.hero];
    if (!st) return false;
    ctx.save();
    ctx.strokeStyle = st.border;
    ctx.lineCap = 'round';
    ctx.globalAlpha = Math.max(0, 1 - k * 0.9);
    var laneY = ev.y;
    switch (st.skill) {
      case 'laneStreaks':
        ctx.lineWidth = 3.2;
        for (var i = 0; i < 3; i++) {
          var yy = laneY + (i - 1) * 7;
          ctx.beginPath();
          ctx.moveTo(ev.x - 40 + k * 90, yy);
          ctx.lineTo(ev.x + 220 + k * 90, yy - 2);
          ctx.stroke();
        }
        break;
      case 'greatCrescent':
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(ev.x, laneY, 40 + k * 90, -1.8, 0.9);
        ctx.stroke();
        ctx.globalAlpha *= 0.5;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(ev.x, laneY, 58 + k * 110, -1.6, 0.8);
        ctx.stroke();
        break;
      case 'arrowRain':
        // 黄忠：不是一支箭，是一排从上往下落的箭雨（6 支，覆盖一整段路）
        // 用深赭色而不是亮金：在米色棋盘上必须读得出来
        ctx.strokeStyle = st.glyph;
        ctx.lineWidth = 3.2;
        for (var a2 = 0; a2 < 6; a2++) {
          var ax = ev.x + 18 + a2 * 26;
          var sy = laneY - 120 + k * 150 + (a2 % 2) * 14;
          ctx.beginPath();
          ctx.moveTo(ax, sy - 34);
          ctx.lineTo(ax - 4, sy + 22);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(ax - 4, sy + 22);
          ctx.lineTo(ax - 9, sy + 12);
          ctx.moveTo(ax - 4, sy + 22);
          ctx.lineTo(ax + 1, sy + 12);
          ctx.stroke();
        }
        break;
      case 'roar':
        ctx.lineWidth = 3.6;
        for (var r = 0; r < 3; r++) {
          ctx.globalAlpha = Math.max(0, 0.85 - k * 0.7 - r * 0.2);
          ctx.beginPath();
          ctx.arc(ev.x, laneY, 16 + k * 70 + r * 14, 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
      case 'benevolence':
        ctx.strokeStyle = st.accent;
        ctx.lineWidth = 2.4;
        for (var b = 0; b < 2; b++) {
          ctx.globalAlpha = Math.max(0, 0.75 - k * 0.6 - b * 0.2);
          ctx.beginPath();
          ctx.arc(ev.x, laneY, 18 + k * 50 + b * 12, 0, Math.PI * 2);
          ctx.stroke();
        }
        for (var pl = 0; pl < 5; pl++) {
          var pa = pl / 5 * Math.PI * 2 + k;
          ctx.globalAlpha = 0.6 * (1 - k);
          ctx.fillStyle = st.accent;
          ctx.beginPath();
          ctx.arc(ev.x + Math.cos(pa) * (20 + k * 30), laneY + Math.sin(pa) * (14 + k * 20), 3, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      case 'summonBanner':
        ctx.strokeStyle = st.border;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ev.x, laneY + 30);
        ctx.lineTo(ev.x, laneY - 30 - k * 10);
        ctx.stroke();
        ctx.fillStyle = st.accent;
        ctx.globalAlpha = 0.75 * (1 - k * 0.6);
        ctx.beginPath();
        ctx.moveTo(ev.x, laneY - 30 - k * 10);
        ctx.lineTo(ev.x + 34, laneY - 20 - k * 10);
        ctx.lineTo(ev.x, laneY - 8 - k * 10);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 0.6 * (1 - k);
        ctx.strokeStyle = st.accent;
        ctx.lineWidth = 2;
        for (var s2 = 0; s2 < 2; s2++) {
          ctx.beginPath();
          ctx.arc(ev.x + (s2 ? 34 : -34), laneY + 18, 12 + k * 18, 0, Math.PI * 2);
          ctx.stroke();
        }
        break;
    }
    ctx.restore();
    return true;
  }

  return {
    STYLES: STYLES,
    drawTile: drawTile,
    drawWeapon: drawWeapon,
    drawHit: drawHit,
    drawSkill: drawSkill
  };
});
