/**
 * HUD 与所有界面：标题、选关、战斗、暂停、结算。
 * 只负责画和给出热区，点击逻辑在 app.js。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./layout.js'), require('./glyph-pen.js'), require('../core/glyphs.js'), require('../core/rig.js'), require('../core/units.js'));
  } else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Hud = factory(root.ZiBing.Layout, root.ZiBing.GlyphPen, root.ZiBing.Glyphs, root.ZiBing.Rig, root.ZiBing.Units);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Layout, Pen, Glyphs, Rig, Units) {
  'use strict';

  var INK = '#1b1512';
  var INK_FAINT = 'rgba(27,21,18,0.45)';
  var PAPER = '#f2e9d6';
  var GOLD = '#a97c33';
  var BLOOD = '#9d2b1f';

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function text(ctx, str, x, y, size, color, align, weight) {
    ctx.font = (weight || 500) + ' ' + size + 'px "PingFang SC","Noto Sans CJK SC","Microsoft YaHei",sans-serif';
    ctx.fillStyle = color || INK;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
    ctx.textAlign = 'left';
  }

  function glyphIcon(ctx, char, x, y, size, ink, poseState, t) {
    var glyph = Glyphs.get(char);
    if (!glyph) return;
    var pose = Rig.pose(poseState || 'idle', t || 0, {});
    Pen.draw(ctx, Rig.apply(glyph, pose), { x: x, footY: y, size: size, ink: ink, halo: 'rgba(0,0,0,0.05)' });
  }

  function bar(ctx, x, y, w, h, ratio, color, back) {
    ctx.fillStyle = back || 'rgba(40,32,24,0.18)';
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    if (ratio > 0.001) {
      ctx.fillStyle = color;
      roundRect(ctx, x, y, Math.max(h, w * Math.min(1, ratio)), h, h / 2);
      ctx.fill();
    }
  }

  function drawTop(ctx, battle, level, time) {
    var hp = Layout.hpBar;
    text(ctx, '第 ' + level.id + ' 关 · ' + level.name, 14, 34, 16, INK, 'left', 600);
    // 暂停
    var pb = Layout.pauseBtn;
    ctx.strokeStyle = INK_FAINT;
    ctx.lineWidth = 1.2;
    roundRect(ctx, pb.x, pb.y, pb.w, pb.h, 8);
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillRect(pb.x + 14, pb.y + 9, 4, 16);
    ctx.fillRect(pb.x + 23, pb.y + 9, 4, 16);

    var pRatio = battle.sides.player.baseHp / battle.sides.player.baseMaxHp;
    var eRatio = battle.sides.enemy.baseHp / battle.sides.enemy.baseMaxHp;
    text(ctx, '我城 ' + Math.round(battle.sides.player.baseHp), hp.playerX, hp.y - 4, 10, INK_FAINT);
    bar(ctx, hp.playerX, hp.y, hp.w, hp.h, pRatio, 'rgba(30,26,22,0.82)');
    text(ctx, '敌城 ' + Math.round(battle.sides.enemy.baseHp), hp.enemyX + hp.w, hp.y - 4, 10, INK_FAINT, 'right');
    bar(ctx, hp.enemyX, hp.y, hp.w, hp.h, eRatio, BLOOD);

    // 兵符 / 墨
    var s = battle.sides.player;
    text(ctx, '兵符', 14, 92, 11, INK_FAINT);
    bar(ctx, 48, 83, 92, 9, s.supply / s.maxSupply, 'rgba(27,21,18,0.62)');
    text(ctx, s.supply.toFixed(1), 148, 92, 11, INK, 'left', 600);

    ctx.fillStyle = 'rgba(27,21,18,0.75)';
    ctx.beginPath();
    ctx.arc(196, 87, 5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, '墨 ' + Math.floor(s.ink), 208, 92, 12, INK, 'left', 600);
    if (s.buff > 0) {
      text(ctx, '擂鼓 ' + s.buff.toFixed(1) + 's', 272, 92, 11, GOLD, 'left', 600);
    }
  }

  function drawCards(ctx, battle, ui, time) {
    var keys = battle.availableKeys();
    var rects = Layout.cards(keys.length);
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var type = Units.def(key);
      var rect = rects[i];
      var cd = battle.sides.player.cooldowns[key] || 0;
      var afford = battle.sides.player.supply >= type.cost && cd <= 0;
      var selected = ui.selected === key;
      var level = battle.upgradeLevel(key);
      var glyph = Units.glyphFor(key, level >= 3 ? 3 : level >= 1 ? 2 : 1);

      ctx.save();
      ctx.globalAlpha = afford ? 1 : 0.55;
      ctx.fillStyle = selected ? 'rgba(184,135,59,0.16)' : 'rgba(255,255,255,0.42)';
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
      ctx.fill();
      ctx.strokeStyle = selected ? GOLD : 'rgba(27,21,18,0.28)';
      ctx.lineWidth = selected ? 2 : 1;
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
      ctx.stroke();

      glyphIcon(ctx, glyph, rect.x + rect.w / 2, rect.y + 66, 40, INK, 'idle', time * 0.8 + i);
      text(ctx, type.name, rect.x + rect.w / 2, rect.y + 86, 12, INK, 'center', 600);
      text(ctx, '符 ' + type.cost, rect.x + rect.w / 2, rect.y + 104, 11, INK_FAINT, 'center');

      // 冷却遮罩
      if (cd > 0 && type.cd > 0) {
        var k = Math.min(1, cd / type.cd);
        ctx.fillStyle = 'rgba(27,21,18,0.28)';
        var hh = (rect.h - 8) * k;
        roundRect(ctx, rect.x + 4, rect.y + 4 + (rect.h - 8 - hh), rect.w - 8, hh, 8);
        ctx.fill();
      }

      // 升级角标
      var ub = Layout.upgradeButton(rect);
      var cost = battle.upgradeCost(key);
      var maxed = level >= 4;
      ctx.fillStyle = maxed ? 'rgba(27,21,18,0.12)' : (battle.sides.player.ink >= cost ? 'rgba(184,135,59,0.9)' : 'rgba(27,21,18,0.14)');
      roundRect(ctx, ub.x, ub.y, ub.w, ub.h, 6);
      ctx.fill();
      text(ctx, maxed ? '满' : '↑' + (level + 1), ub.x + ub.w / 2, ub.y + 15, 10, maxed ? INK_FAINT : (battle.sides.player.ink >= cost ? '#fff' : INK_FAINT), 'center', 700);
      if (!maxed) text(ctx, cost + '墨', rect.x + rect.w / 2, rect.y + 122, 10, battle.sides.player.ink >= cost ? GOLD : INK_FAINT, 'center');
      text(ctx, 'Lv' + (level + 1), rect.x + rect.w / 2, rect.y + 140, 9, INK_FAINT, 'center');
      ctx.restore();
    }
    return rects;
  }

  function drawSkill(ctx, battle) {
    var b = Layout.skillBtn;
    var s = battle.sides.player;
    var ready = s.ink >= 8 && s.skillCd <= 0;
    ctx.save();
    ctx.fillStyle = ready ? 'rgba(184,135,59,0.2)' : 'rgba(27,21,18,0.08)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fill();
    ctx.strokeStyle = ready ? GOLD : 'rgba(27,21,18,0.22)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.stroke();
    text(ctx, '擂鼓', b.x + b.w / 2, b.y + 18, 14, ready ? INK : INK_FAINT, 'center', 700);
    text(ctx, s.skillCd > 0 ? Math.ceil(s.skillCd) + 's' : '8墨', b.x + b.w / 2, b.y + 33, 10, INK_FAINT, 'center');
    ctx.restore();
  }

  function drawTip(ctx, level, time) {
    if (time > 7.5) return;
    var a = time < 1 ? time : time > 6 ? Math.max(0, 1 - (time - 6) / 1.5) : 1;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(27,21,18,0.82)';
    roundRect(ctx, 20, 108, Layout.W - 40, 40, 8);
    ctx.fill();
    text(ctx, level.tip || level.brief, Layout.W / 2, 133, 11.5, '#f2e9d6', 'center', 500);
    ctx.restore();
  }

  function drawBattle(ctx, battle, level, ui, time, effects) {
    drawTop(ctx, battle, level, time);
    drawTip(ctx, level, battle.time);
    drawSkill(ctx, battle);
    drawCards(ctx, battle, ui, time);
    // 拖拽中的兵影
    if (ui.drag && ui.drag.key) {
      var g = Units.glyphFor(ui.drag.key, 1);
      ctx.save();
      ctx.globalAlpha = 0.5;
      glyphIcon(ctx, g, ui.drag.x, ui.drag.y + 20, 44, INK, 'walk', time);
      ctx.restore();
    }
  }

  function drawTitle(ctx, ui, time, save) {
    // 背景
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, Layout.W, Layout.H);
    // 水墨山
    ctx.fillStyle = 'rgba(40,34,28,0.09)';
    ctx.beginPath();
    ctx.moveTo(-10, 320);
    ctx.quadraticCurveTo(90, 200, 200, 300);
    ctx.quadraticCurveTo(300, 380, 400, 290);
    ctx.lineTo(400, 560);
    ctx.lineTo(-10, 560);
    ctx.closePath();
    ctx.fill();

    // 一排字兵
    var squad = ['卒', '兵', '刀', '弓', '盾', '将'];
    for (var i = 0; i < squad.length; i++) {
      var x = 46 + i * 56;
      var pose = Rig.pose(i % 2 ? 'walk' : 'idle', time * 0.9 + i * 0.7, { phase: i });
      var gy = 552 + Math.sin(time * 1.6 + i) * 1.5;
      Pen.draw(ctx, Rig.apply(Glyphs.get(squad[i]), pose), {
        x: x, footY: gy, size: 50, ink: INK, halo: 'rgba(27,21,18,0.08)'
      });
    }
    // 标题
    text(ctx, '字', 44, 200, 76, INK, 'left', 700);
    text(ctx, '兵', 122, 236, 76, INK, 'left', 700);
    text(ctx, '临', 206, 268, 76, INK, 'left', 700);
    text(ctx, '城', 288, 300, 76, BLOOD, 'left', 700);
    text(ctx, 'GLYPH LEGION', 46, 330, 12, INK_FAINT, 'left', 600);
    text(ctx, '每一笔都是兵，每一个兵都是一个字', 46, 356, 12, INK_FAINT);

    // 开始按钮
    var btn = { x: 46, y: 620, w: Layout.W - 92, h: 58 };
    ctx.fillStyle = 'rgba(27,21,18,0.9)';
    roundRect(ctx, btn.x, btn.y, btn.w, btn.h, 10);
    ctx.fill();
    text(ctx, '起 兵', Layout.W / 2, btn.y + 37, 22, '#f2e9d6', 'center', 700);
    text(ctx, '已通关 ' + (save.cleared || 0) + ' / 12', Layout.W / 2, btn.y + 92, 12, INK_FAINT, 'center');
    // 玩法
    text(ctx, '点兵牌 → 点兵道出兵；同字同阶相撞自动合成；', 24, 742, 11, INK_FAINT);
    text(ctx, '破敌主城过关，己方主城被破则败。', 24, 760, 11, INK_FAINT);
    return btn;
  }

  function drawLevels(ctx, save, time) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, Layout.W, Layout.H);
    text(ctx, '选 关', 26, 70, 28, INK, 'left', 700);
    text(ctx, '通关解锁下一关；每关星级看主城剩余血量', 26, 96, 11, INK_FAINT);
    var cols = 3;
    var cw = 104;
    var chh = 96;
    var gap = 13;
    var x0 = (Layout.W - (cols * cw + (cols - 1) * gap)) / 2;
    var y0 = 130;
    var rects = [];
    for (var i = 0; i < 12; i++) {
      var col = i % cols;
      var row = Math.floor(i / cols);
      var x = x0 + col * (cw + gap);
      var y = y0 + row * (chh + gap);
      var unlocked = i < save.cleared + 1;
      var stars = (save.stars && save.stars[i]) || 0;
      ctx.save();
      ctx.globalAlpha = unlocked ? 1 : 0.4;
      ctx.fillStyle = stars > 0 ? 'rgba(184,135,59,0.14)' : 'rgba(255,255,255,0.5)';
      roundRect(ctx, x, y, cw, chh, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(27,21,18,0.25)';
      ctx.lineWidth = 1;
      roundRect(ctx, x, y, cw, chh, 10);
      ctx.stroke();
      text(ctx, String(i + 1), x + 10, y + 24, 13, INK_FAINT, 'left', 700);
      glyphIcon(ctx, i >= 5 ? '将' : i >= 2 ? '兵' : '卒', x + cw / 2, y + 74, 42, unlocked ? INK : INK_FAINT, 'idle', time * 0.7 + i);
      text(ctx, unlocked ? ['渡口', '土坡', '断桥', '关隘', '双堡', '夜袭', '火油', '铁壁', '长驱', '合围', '血战', '城破'][i] : '未解锁', x + cw / 2, y + 92, 10, INK_FAINT, 'center');
      if (stars) text(ctx, '★'.repeat(stars), x + cw - 8, y + 20, 10, GOLD, 'right');
      ctx.restore();
      rects.push({ x: x, y: y, w: cw, h: chh, locked: !unlocked, index: i });
    }
    var back = { x: 26, y: Layout.H - 74, w: 96, h: 44 };
    ctx.strokeStyle = INK_FAINT;
    roundRect(ctx, back.x, back.y, back.w, back.h, 8);
    ctx.stroke();
    text(ctx, '返回', back.x + back.w / 2, back.y + 28, 14, INK, 'center');
    return { levels: rects, back: back };
  }

  function drawPanel(ctx, title, lines, buttons, accent) {
    ctx.fillStyle = 'rgba(20,16,12,0.55)';
    ctx.fillRect(0, 0, Layout.W, Layout.H);
    var w = Layout.W - 64;
    var h = 210 + lines.length * 22;
    var x = 32;
    var y = (Layout.H - h) / 2 - 20;
    ctx.fillStyle = PAPER;
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(27,21,18,0.2)';
    ctx.lineWidth = 1.4;
    roundRect(ctx, x, y, w, h, 14);
    ctx.stroke();
    text(ctx, title, Layout.W / 2, y + 54, 26, accent || INK, 'center', 700);
    for (var i = 0; i < lines.length; i++) {
      text(ctx, lines[i], Layout.W / 2, y + 88 + i * 22, 12.5, INK_FAINT, 'center');
    }
    var rects = [];
    var bw = (w - 40 - (buttons.length - 1) * 10) / buttons.length;
    for (var b = 0; b < buttons.length; b++) {
      var bx = x + 20 + b * (bw + 10);
      var by = y + h - 62;
      var primary = b === 0;
      ctx.fillStyle = primary ? 'rgba(27,21,18,0.9)' : 'rgba(255,255,255,0.5)';
      roundRect(ctx, bx, by, bw, 42, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(27,21,18,0.24)';
      ctx.lineWidth = 1;
      roundRect(ctx, bx, by, bw, 42, 9);
      ctx.stroke();
      text(ctx, buttons[b], bx + bw / 2, by + 27, 14, primary ? '#f2e9d6' : INK, 'center', 600);
      rects.push({ x: bx, y: by, w: bw, h: 42 });
    }
    return rects;
  }

  function drawResult(ctx, win, stats, level, nextUnlocked) {
    var lines = [
      '用时 ' + stats.time.toFixed(1) + ' 秒',
      '出兵 ' + stats.deploys + ' · 合成 ' + stats.merges + ' · 升级 ' + stats.upgrades,
      '占城 ' + stats.captures + ' · 歼敌 ' + stats.kills,
      '主城剩余 ' + Math.round(stats.playerBase) + ' / ' + Math.round(stats.playerBaseMax)
    ];
    var buttons = win
      ? (nextUnlocked ? ['下一关', '重打', '选关'] : ['选关', '重打'])
      : ['再战', '选关'];
    return drawPanel(ctx, win ? '城 破' : '主 城 失 守', win ? ['守军尽墨，敌城已破。'] .concat(lines) : ['字兵溃散，且退守本阵。'].concat(lines), buttons, win ? INK : BLOOD);
  }

  function drawPause(ctx) {
    return drawPanel(ctx, '暂 停', ['战场上的一切都停下了'], ['继续', '重打', '选关']);
  }

  return {
    drawBattle: drawBattle,
    drawTitle: drawTitle,
    drawLevels: drawLevels,
    drawResult: drawResult,
    drawPause: drawPause,
    roundRect: roundRect,
    text: text
  };
}));
