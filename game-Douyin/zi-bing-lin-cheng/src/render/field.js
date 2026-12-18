/**
 * 战场绘制：宣纸、远山、三条兵道、主城、关隘、字兵、墨箭、墨花。
 * 单位不是「小人 + 头顶文字」，画的就是字本身：位置、朝向、挥砍、倒地全部由字形形变完成。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./layout.js'), require('./glyph-pen.js'), require('../core/glyphs.js'), require('../core/rig.js'));
  } else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Field = factory(root.ZiBing.Layout, root.ZiBing.GlyphPen, root.ZiBing.Glyphs, root.ZiBing.Rig);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Layout, Pen, Glyphs, Rig) {
  'use strict';

  var COLORS = {
    paper: '#f2e9d6',
    paperDeep: '#e6d9bf',
    ink: '#1b1512',
    inkSoft: 'rgba(27,21,18,0.55)',
    playerInk: '#171310',
    enemyInk: '#8b231a',
    neutralInk: '#6f675c',
    gold: '#b8873b',
    blood: '#9d2b1f'
  };

  var mountains = null;

  function buildScenery() {
    var layers = [];
    var seed = 7;
    function rnd() {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    }
    for (var l = 0; l < 2; l++) {
      var pts = [];
      var baseY = 196 + l * 46;
      var amp = 54 - l * 16;
      for (var i = 0; i <= 12; i++) {
        pts.push([i / 12 * Layout.W, baseY - Math.abs(Math.sin(i * 0.7 + l * 2)) * amp - rnd() * 18]);
      }
      layers.push(pts);
    }
    return layers;
  }

  function drawPaper(ctx) {
    ctx.fillStyle = COLORS.paper;
    ctx.fillRect(0, 0, Layout.W, Layout.H);
    if (!mountains) mountains = buildScenery();
    // 远山
    for (var l = 0; l < mountains.length; l++) {
      var pts = mountains[l];
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (var i = 1; i < pts.length; i++) {
        var prev = pts[i - 1];
        var cur = pts[i];
        ctx.quadraticCurveTo(prev[0], prev[1], (prev[0] + cur[0]) / 2, (prev[1] + cur[1]) / 2);
      }
      ctx.lineTo(Layout.W, Layout.field.top + 140);
      ctx.lineTo(0, Layout.field.top + 140);
      ctx.closePath();
      ctx.fillStyle = l === 0 ? 'rgba(70,62,52,0.13)' : 'rgba(50,45,38,0.1)';
      ctx.fill();
    }
    // 纸纹
    ctx.fillStyle = 'rgba(120,100,70,0.05)';
    var s = 1;
    for (var k = 0; k < 220; k++) {
      s = (s * 16807) % 2147483647;
      var x = (s % 390);
      s = (s * 16807) % 2147483647;
      var y = (s % Math.round(Layout.H));
      ctx.fillRect(x, y, 2, 2);
    }
    // 边缘压暗
    var grad = ctx.createLinearGradient(0, 0, 0, Layout.H);
    grad.addColorStop(0, 'rgba(60,50,36,0.14)');
    grad.addColorStop(0.22, 'rgba(60,50,36,0)');
    grad.addColorStop(0.8, 'rgba(60,50,36,0)');
    grad.addColorStop(1, 'rgba(60,50,36,0.2)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, Layout.W, Layout.H);
  }

  function drawLanes(ctx, time) {
    var top = Layout.laneY[0] - 46;
    var bottom = Layout.laneY[2] + 46;
    // 战场底色（比宣纸略深一点点）
    ctx.fillStyle = 'rgba(148,130,100,0.1)';
    ctx.fillRect(0, top - 8, Layout.W, bottom - top + 16);
    // 前景河滩：把战场和底部按钮区分开
    var fg = ctx.createLinearGradient(0, bottom, 0, Layout.H - 240);
    fg.addColorStop(0, 'rgba(96,82,60,0.16)');
    fg.addColorStop(1, 'rgba(96,82,60,0)');
    ctx.fillStyle = fg;
    ctx.fillRect(0, bottom, Layout.W, Layout.H - 240 - bottom);
    // 前景芦苇
    ctx.strokeStyle = 'rgba(70,60,44,0.28)';
    ctx.lineWidth = 1.2;
    for (var r = 0; r < 7; r++) {
      var rx = 16 + r * 54 + Math.sin(time * 0.7 + r) * 2;
      var ry = bottom + 16;
      ctx.beginPath();
      ctx.moveTo(rx, ry + 14);
      ctx.quadraticCurveTo(rx + 4, ry - 6, rx + 2 + Math.sin(time + r) * 3, ry - 26);
      ctx.stroke();
    }
    var g = ctx.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, 'rgba(126,112,86,0.16)');
    g.addColorStop(0.5, 'rgba(96,84,62,0.06)');
    g.addColorStop(1, 'rgba(126,112,86,0.18)');
    ctx.fillStyle = g;
    ctx.fillRect(0, top, Layout.W, bottom - top);

    for (var i = 0; i < 3; i++) {
      var y = Layout.laneY[i];
      ctx.strokeStyle = 'rgba(40,32,24,0.26)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(Layout.field.left - 8, y + 22);
      ctx.lineTo(Layout.field.right + 8, y + 22);
      ctx.stroke();
      // 兵道尘土
      ctx.fillStyle = 'rgba(60,50,36,0.05)';
      for (var d = 0; d < 9; d++) {
        var dx = ((d * 53 + i * 17) % 340) + 20;
        ctx.beginPath();
        ctx.ellipse(dx, y + 20, 10, 2.4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** 一段城墙：竖着的粗笔 + 垛口，主城与关隘都靠它把兵道「堵住」。 */
  function wall(ctx, x, top, bottom, ink, width, notches) {
    ctx.save();
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.82;
    var w = width || 6;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, top);
    ctx.lineTo(x + w / 2, top);
    ctx.lineTo(x + w / 2, bottom);
    ctx.lineTo(x - w / 2, bottom);
    ctx.closePath();
    ctx.fill();
    if (notches) {
      for (var i = 0; i < 4; i++) {
        var ny = top + 14 + i * 26;
        if (ny > bottom - 8) break;
        ctx.beginPath();
        ctx.moveTo(x + w / 2, ny);
        ctx.lineTo(x + w / 2 + 9, ny + 2);
        ctx.lineTo(x + w / 2 + 9, ny + 7);
        ctx.lineTo(x + w / 2, ny + 9);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawBase(ctx, side, hp, maxHp, time) {
    var isPlayer = side === 'player';
    var x = isPlayer ? 34 : Layout.W - 34;
    var ink = isPlayer ? COLORS.playerInk : COLORS.enemyInk;
    var wallTop = Layout.laneY[0] - 34;
    wall(ctx, x, wallTop, Layout.laneY[2] + 40, ink, 8, true);
    // 城头大字：立在城墙上方，不和城墙笔画打架
    var glyph = Glyphs.get('城');
    var pose = Rig.pose('idle', time * 0.6, {});
    Pen.draw(ctx, Rig.apply(glyph, pose), {
      x: x, footY: wallTop - 6, size: 46, ink: ink, halo: 'rgba(242,233,214,0.85)'
    });
    // 旗
    var flagY = Math.max(116, wallTop - 96);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, wallTop);
    ctx.lineTo(x, flagY);
    ctx.stroke();
    var flap = Math.sin(time * 3 + (isPlayer ? 0 : 1.2)) * 3;
    ctx.fillStyle = isPlayer ? 'rgba(30,26,22,0.82)' : 'rgba(150,40,28,0.82)';
    ctx.beginPath();
    ctx.moveTo(x, flagY);
    ctx.lineTo(x + (isPlayer ? 20 : -20), flagY + 6 + flap);
    ctx.lineTo(x, flagY + 16);
    ctx.closePath();
    ctx.fill();
  }

  function drawFort(ctx, fort, time) {
    var x = Layout.worldToX(fort.x);
    var glyph = Glyphs.get('关');
    var ink = fort.owner === 'player' ? COLORS.playerInk : fort.owner === 'enemy' ? COLORS.enemyInk : COLORS.neutralInk;
    var pose = Rig.pose('idle', time * 0.5 + fort.x, {});
    var shake = fort.hitFlash ? Math.sin(time * 62) * 1.8 * fort.hitFlash : 0;
    var top = Layout.laneY[0] - 56;
    var bottom = Layout.laneY[2] + 26;
    var w = 68;
    var fsize = 76 * Math.max(0.78, Math.min(1, Layout.density || 1));
    // 关隘牌位：一块竖着的木牌，字就刻在上面
    ctx.save();
    ctx.fillStyle = 'rgba(242,233,214,0.62)';
    ctx.strokeStyle = ink;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - w / 2 + shake, top + 6);
    ctx.quadraticCurveTo(x + shake, top - 4, x + w / 2 + shake, top + 6);
    ctx.lineTo(x + w / 2 + shake, bottom);
    ctx.lineTo(x - w / 2 + shake, bottom);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    Pen.draw(ctx, Rig.apply(glyph, pose), {
      x: x + shake, footY: (top + bottom) / 2 + 38, size: fsize, ink: ink, halo: 'rgba(242,233,214,0.9)'
    });
    // 血条
    var bw = 52;
    var ratio = Math.max(0, fort.hp / fort.maxHp);
    ctx.fillStyle = 'rgba(30,24,18,0.2)';
    ctx.fillRect(x - bw / 2, bottom + 6, bw, 4);
    ctx.fillStyle = fort.owner === 'enemy' ? COLORS.blood : COLORS.ink;
    ctx.fillRect(x - bw / 2, bottom + 6, bw * ratio, 4);
    ctx.fillStyle = 'rgba(50,40,30,0.55)';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(fort.owner === 'player' ? '我' : fort.owner === 'enemy' ? '敌' : '空', x, top - 6);
    ctx.textAlign = 'left';
  }

  /** 单位这一帧的姿势：站/走/攻/受击/死/合成，全由字形骨骼解算。 */
  function unitPose(unit) {
    var opts;
    if (unit.state === 'spawn') {
      return Rig.pose('spawn', 0, { prog: Math.min(1, unit.age / 0.34) });
    }
    if (unit.state === 'die') {
      return Rig.pose('die', 0, { prog: Math.min(1, unit.age / 0.9) });
    }
    if (unit.state === 'attack') {
      return Rig.pose('attack', 0, { prog: Math.min(1, unit.stateT / 0.46), style: unit.style });
    }
    if (unit.moved) {
      return Rig.pose('walk', unit.animT, { phase: unit.id * 0.43, stride: 2.4 });
    }
    return Rig.pose('idle', unit.animT, { phase: unit.id * 0.43 });
  }

  /**
   * 可合流提示：与 battle.mergePass 同条件（同侧/同字/同阶/同兵道/间距 ≤100）。
   * 只做视觉预判，不改变任何战斗状态。
   */
  function mergeReadySet(units) {
    var set = {};
    for (var i = 0; i < units.length; i++) {
      var a = units[i];
      if (a.dead || a.state === 'die' || a.state === 'spawn') continue;
      for (var j = i + 1; j < units.length; j++) {
        var b = units[j];
        if (b.dead || b.state === 'die' || b.state === 'spawn') continue;
        if (a.side !== b.side || a.key !== b.key || a.tier !== b.tier || a.lane !== b.lane) continue;
        if (Math.abs(a.x - b.x) > 100) continue;
        set[a.id] = true;
        set[b.id] = true;
      }
    }
    return set;
  }

  function drawUnit(ctx, unit, time, battle, mergeReady) {
    var glyph = Glyphs.get(unit.glyph);
    if (!glyph) return;
    var x = Layout.worldToX(unit.x);
    var y = Layout.laneY[unit.lane] + 26 + ((unit.id % 3) - 1) * 4;
    var pose = unitPose(unit);
    // 敌军朝左冲：只翻转前冲位移，不镜像字（镜像后字就不认得了）
    if (unit.side === 'enemy') pose.ox = -pose.ox;
    var skin = unit.side === 'player' && battle && battle.skin === 'qing';
    var ink = unit.side === 'player' ? (skin ? '#20463c' : COLORS.playerInk) : COLORS.enemyInk;
    var size = 38 * (unit.size || 1) * Math.max(0.82, Math.min(1, Layout.density || 1));
    var hpRatio = unit.maxHp > 0 ? Math.max(0, Math.min(1, unit.hp / unit.maxHp)) : 1;

    // 脚下状态层：阵营形状码 / 字阶刻度 / 可合流金环 / 残血红弧。
    // 颜色只作辅助，形状与位置在灰度、色盲、小屏下都能读。
    if (unit.state !== 'die') {
      var mx = x + size * 0.66;
      var my = y + 2;
      ctx.save();
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = ink;
      ctx.fillStyle = ink;
      ctx.lineWidth = 1.4;
      if (unit.side === 'player') {
        ctx.beginPath();
        ctx.arc(mx, my, 4.1, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(mx - 4.4, my - 4.4);
        ctx.lineTo(mx + 4.4, my);
        ctx.lineTo(mx - 4.4, my + 4.4);
        ctx.closePath();
        ctx.fill();
      }
      // 字阶刻度：1~3 个实心点，空位淡显，替代「只看体型」。
      var pips = Math.min(3, unit.tier || 1);
      var px0 = x - size * 0.7;
      for (var p = 0; p < 3; p++) {
        ctx.globalAlpha = p < pips ? 0.78 : 0.18;
        ctx.beginPath();
        ctx.arc(px0 + p * 5.6, my, 2.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      if (mergeReady) {
        ctx.save();
        ctx.strokeStyle = 'rgba(184,135,59,0.95)';
        ctx.lineWidth = 2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.ellipse(x, y + 3, size * 0.6, size * 0.18, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (hpRatio > 0 && hpRatio < 0.35) {
        ctx.save();
        ctx.strokeStyle = 'rgba(157,43,31,' + (0.55 + 0.3 * Math.sin(time * 8 + unit.id)) + ')';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(x, y + 3, size * 0.42, size * 0.14, 0, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
        ctx.restore();
      }
    }

    if (unit.state === 'die') {
      // 倒下的字：散架 + 墨迹
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = 'rgba(40,30,24,0.25)';
      ctx.beginPath();
      ctx.ellipse(x, y, 16 * pose.scatter + 6, 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    Pen.draw(ctx, Rig.apply(glyph, pose), {
      x: x,
      footY: y,
      size: size,
      bold: 1.42,
      ink: unit.hitFlash > 0.35 ? (unit.side === 'player' ? '#4a3a2a' : '#c0503f') : ink,
      shadow: 'rgba(40,30,22,0.5)',
      shadowAlpha: 0.16 * (1 - pose.scatter)
    });
    // 受击的墨点
    if (unit.hitFlash > 0.5) {
      ctx.strokeStyle = unit.side === 'player' ? 'rgba(30,20,14,0.5)' : 'rgba(160,50,36,0.5)';
      ctx.lineWidth = 1.4;
      var r = 6 + (1 - unit.hitFlash) * 12;
      ctx.beginPath();
      ctx.arc(x, y - size * 0.5, r, 0.4, 2.2);
      ctx.stroke();
    }
    // 高阶兵的血条
    if (unit.tier >= 2 && unit.hp < unit.maxHp) {
      var w = 26;
      ctx.fillStyle = 'rgba(30,24,18,0.22)';
      ctx.fillRect(x - w / 2, y - size - 6, w, 2);
      ctx.fillStyle = unit.side === 'player' ? '#2f2a24' : COLORS.blood;
      ctx.fillRect(x - w / 2, y - size - 6, w * Math.max(0, unit.hp / unit.maxHp), 2);
    }
  }

  function drawShots(ctx, shots) {
    for (var i = 0; i < shots.length; i++) {
      var s = shots[i];
      var x = Layout.worldToX(s.x);
      var y = Layout.laneY[s.lane] + 4;
      var dir = s.side === 'player' ? 1 : -1;
      ctx.strokeStyle = s.side === 'player' ? 'rgba(30,24,18,0.85)' : 'rgba(150,40,28,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - dir * 9, y - 3);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - dir * 9, y - 3);
      ctx.lineTo(x - dir * 13, y - 6);
      ctx.stroke();
    }
  }

  function drawEffects(ctx, effects) {
    for (var i = 0; i < effects.length; i++) {
      var e = effects[i];
      var k = e.t / e.dur;
      var x = Layout.worldToX(e.x);
      var y = Layout.laneY[e.lane === undefined ? 1 : e.lane];
      if (e.type === 'hit') {
        ctx.strokeStyle = 'rgba(30,22,16,' + (0.5 * (1 - k)) + ')';
        ctx.lineWidth = 1.4;
        for (var a = 0; a < 4; a++) {
          var ang = a * 1.6 + e.seed;
          ctx.beginPath();
          ctx.moveTo(x + Math.cos(ang) * (4 + k * 12), y - 12 + Math.sin(ang) * (4 + k * 12));
          ctx.lineTo(x + Math.cos(ang) * (8 + k * 20), y - 12 + Math.sin(ang) * (8 + k * 20));
          ctx.stroke();
        }
      } else if (e.type === 'merge') {
        ctx.strokeStyle = 'rgba(184,135,59,' + (0.75 * (1 - k)) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y - 12, 6 + k * 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = 'rgba(184,135,59,' + (0.4 * (1 - k)) + ')';
        ctx.beginPath();
        ctx.arc(x, y - 12, 3 + k * 10, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.type === 'capture') {
        ctx.strokeStyle = (e.side === 'player' ? 'rgba(28,22,16,' : 'rgba(150,40,28,') + (0.8 * (1 - k)) + ')';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y + 6, 10 + k * 46, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.type === 'fireOil') {
        ctx.fillStyle = 'rgba(190,90,30,' + (0.5 * (1 - k)) + ')';
        for (var f = 0; f < 5; f++) {
          var fx = x + Math.sin(f * 2.1 + e.seed) * 10;
          ctx.beginPath();
          ctx.ellipse(fx, y - 6 - k * 18 - f * 2, 4 * (1 - k) + 1, 7 * (1 - k) + 1, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (e.type === 'baseHit') {
        ctx.strokeStyle = 'rgba(150,40,28,' + (0.7 * (1 - k)) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y - 20, 12 + k * 40, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  function draw(ctx, battle, time, effects) {
    drawPaper(ctx);
    drawLanes(ctx, time);
    drawBase(ctx, 'player', battle.sides.player.baseHp, battle.sides.player.baseMaxHp, time);
    drawBase(ctx, 'enemy', battle.sides.enemy.baseHp, battle.sides.enemy.baseMaxHp, time);
    // 后面的兵先画，形成前后遮挡
    var list = battle.units.slice().sort(function (a, b) {
      if (a.lane !== b.lane) return a.lane - b.lane;
      return a.x - b.x;
    });
    for (var i = 0; i < battle.forts.length; i++) drawFort(ctx, battle.forts[i], time);
    var mergeReady = mergeReadySet(list);
    for (var u = 0; u < list.length; u++) drawUnit(ctx, list[u], time, battle, !!mergeReady[list[u].id]);
    drawShots(ctx, battle.shots);
    if (effects) drawEffects(ctx, effects);
  }

  return { draw: draw, COLORS: COLORS };
}));
