/**
 * HUD 与所有界面：标题、选关、词条、战斗、暂停、结算、广告遮罩、新手引导。
 * 只负责画和给出热区，点击逻辑在 app.js。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./layout.js'),
      require('./glyph-pen.js'),
      require('../core/glyphs.js'),
      require('../core/rig.js'),
      require('../core/units.js'),
      require('../core/levels.js')
    );
  } else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Hud = factory(
      root.ZiBing.Layout,
      root.ZiBing.GlyphPen,
      root.ZiBing.Glyphs,
      root.ZiBing.Rig,
      root.ZiBing.Units,
      root.ZiBing.Levels
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Layout, Pen, Glyphs, Rig, Units, Levels) {
  'use strict';

  var INK = '#1b1512';
  var INK_FAINT = 'rgba(27,21,18,0.45)';
  var PAPER = '#f2e9d6';
  var GOLD = '#a97c33';
  var BLOOD = '#9d2b1f';
  var JADE = '#20463c';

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

  function paperBack(ctx) {
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, Layout.W, Layout.H);
    ctx.fillStyle = 'rgba(40,34,28,0.07)';
    ctx.beginPath();
    ctx.moveTo(-10, Layout.H * 0.42);
    ctx.quadraticCurveTo(90, Layout.H * 0.24, 200, Layout.H * 0.38);
    ctx.quadraticCurveTo(300, Layout.H * 0.5, 400, Layout.H * 0.36);
    ctx.lineTo(400, Layout.H * 0.75);
    ctx.lineTo(-10, Layout.H * 0.75);
    ctx.closePath();
    ctx.fill();
  }

  // ---------------- 战斗 HUD ----------------

  function drawTop(ctx, battle, level, time) {
    var hp = Layout.hpBar;
    var title = '第 ' + level.id + ' 关 · ' + level.name;
    if (battle.boon && battle.boon.name) title += ' · ' + battle.boon.name;
    text(ctx, title, 14, 34, 15, INK, 'left', 600);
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
    bar(ctx, hp.playerX, hp.y, hp.w, hp.h, pRatio, battle.skin === 'qing' ? JADE : 'rgba(30,26,22,0.82)');
    text(ctx, '敌城 ' + Math.round(battle.sides.enemy.baseHp), hp.enemyX + hp.w, hp.y - 4, 10, INK_FAINT, 'right');
    bar(ctx, hp.enemyX, hp.y, hp.w, hp.h, eRatio, BLOOD);

    // 兵符 / 墨
    var s = battle.sides.player;
    text(ctx, '兵符', 14, 92, 11, INK_FAINT);
    bar(ctx, 48, 83, 92, 9, s.supply / s.maxSupply, 'rgba(27,21,18,0.62)');
    text(ctx, s.supply.toFixed(1), 148, 92, 11, INK, 'left', 600);

    ctx.fillStyle = battle.skin === 'qing' ? JADE : 'rgba(27,21,18,0.75)';
    ctx.beginPath();
    ctx.arc(196, 87, 5, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, '墨 ' + Math.floor(s.ink), 208, 92, 12, INK, 'left', 600);
    if (s.buff > 0) {
      text(ctx, '擂鼓 ' + s.buff.toFixed(1) + 's', 264, 92, 11, GOLD, 'left', 600);
    }
    if (battle.skin === 'qing') {
      text(ctx, '青墨', Layout.W - 16, 92, 10, JADE, 'right', 700);
    }
  }

  function drawCards(ctx, battle, ui, time) {
    var keys = battle.availableKeys();
    var rects = Layout.cards(keys.length);
    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      var type = Units.def(key);
      var rect = rects[i];
      var k = rect.h / 148;
      var cd = battle.sides.player.cooldowns[key] || 0;
      var afford = battle.sides.player.supply >= type.cost && cd <= 0;
      var selected = ui.selected === key;
      var level = battle.upgradeLevel(key);
      var glyph = Units.glyphFor(key, level >= 3 ? 3 : level >= 1 ? 2 : 1);
      var compact = rect.compact || rect.w < 62;

      ctx.save();
      ctx.globalAlpha = afford ? 1 : 0.55;
      ctx.fillStyle = selected ? 'rgba(184,135,59,0.16)' : 'rgba(255,255,255,0.42)';
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
      ctx.fill();
      ctx.strokeStyle = selected ? GOLD : 'rgba(27,21,18,0.28)';
      ctx.lineWidth = selected ? 2 : 1;
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 10);
      ctx.stroke();

      glyphIcon(ctx, glyph, rect.x + rect.w / 2, rect.y + 62 * k, compact ? 34 : 40, INK, 'idle', time * 0.8 + i);
      text(ctx, type.name, rect.x + rect.w / 2, rect.y + 84 * k, compact ? 11 : 12, INK, 'center', 600);
      text(ctx, '符 ' + type.cost, rect.x + rect.w / 2, rect.y + 102 * k, 10.5, INK_FAINT, 'center');

      // 冷却遮罩
      if (cd > 0 && type.cd > 0) {
        var kk = Math.min(1, cd / type.cd);
        ctx.fillStyle = 'rgba(27,21,18,0.28)';
        var hh = (rect.h - 8) * kk;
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
      if (!compact) {
        if (!maxed) text(ctx, cost + '墨', rect.x + rect.w / 2, rect.y + 120 * k, 10, battle.sides.player.ink >= cost ? GOLD : INK_FAINT, 'center');
        text(ctx, 'Lv' + (level + 1), rect.x + rect.w / 2, rect.y + 140 * k, 9, INK_FAINT, 'center');
      }
      ctx.restore();
    }
    return rects;
  }

  function drawSkill(ctx, battle) {
    var b = Layout.skillBtn;
    var s = battle.sides.player;
    var cost = battle.skillCost ? battle.skillCost() : 8;
    var ready = s.ink >= cost && s.skillCd <= 0;
    ctx.save();
    ctx.fillStyle = ready ? 'rgba(184,135,59,0.2)' : 'rgba(27,21,18,0.08)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fill();
    ctx.strokeStyle = ready ? GOLD : 'rgba(27,21,18,0.22)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.stroke();
    text(ctx, '擂鼓', b.x + b.w / 2, b.y + 18, 14, ready ? INK : INK_FAINT, 'center', 700);
    text(ctx, s.skillCd > 0 ? Math.ceil(s.skillCd) + 's' : cost + '墨', b.x + b.w / 2, b.y + 33, 10, INK_FAINT, 'center');
    ctx.restore();
  }

  /** 战地补给：激励视频广告位（AD 角标明确标注）。 */
  function drawResupply(ctx, ads) {
    var b = Layout.resupplyBtn;
    var gate = ads && ads.canShow ? ads.canShow('battle_supply') : { ok: true };
    ctx.save();
    ctx.fillStyle = gate.ok ? 'rgba(255,255,255,0.5)' : 'rgba(27,21,18,0.06)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fill();
    ctx.strokeStyle = gate.ok ? 'rgba(27,21,18,0.34)' : 'rgba(27,21,18,0.16)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.stroke();
    text(ctx, '补给 +6', b.x + b.w / 2 + 4, b.y + 18, 13, gate.ok ? INK : INK_FAINT, 'center', 700);
    // AD 小角标
    ctx.fillStyle = gate.ok ? GOLD : 'rgba(27,21,18,0.2)';
    roundRect(ctx, b.x + 6, b.y + 7, 20, 12, 3);
    ctx.fill();
    text(ctx, 'AD', b.x + 16, b.y + 16, 8, '#fff', 'center', 700);
    text(ctx, gate.ok ? '看广告' : '暂不可用', b.x + b.w / 2, b.y + 33, 9, INK_FAINT, 'center');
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

  function drawBattle(ctx, battle, level, ui, time, effects, ads) {
    drawTop(ctx, battle, level, time);
    drawTip(ctx, level, battle.time);
    drawSkill(ctx, battle);
    drawResupply(ctx, ads);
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

  // ---------------- 新手引导 ----------------

  function tutorialTarget(step, battle) {
    if (!battle) return null;
    if (step === 0) {
      var cards = Layout.cards(battle.availableKeys().length);
      return cards[0] || null;
    }
    if (step === 1 || step === 2) {
      return { x: Layout.field.left - 6, y: Layout.lane(1) - 46, w: Layout.field.right - Layout.field.left + 12, h: 92 };
    }
    if (step === 3) {
      var c = Layout.cards(battle.availableKeys().length)[0];
      return c ? Layout.upgradeButton(c) : null;
    }
    return null;
  }

  var TUTORIAL_TEXT = [
    '先点这张兵牌，选中「步卒」',
    '再点任意一条兵道，把卒派出去',
    '两个相同的字撞在一起，会自动合成高一阶',
    '点兵牌右上角的 ↑，花墨升级兵种'
  ];

  function drawTutorial(ctx, tutorial, time, battle) {
    if (!tutorial) return null;
    var target = tutorialTarget(tutorial.step, battle);
    var pulse = 0.5 + 0.5 * Math.sin(time * 5);
    if (target) {
      ctx.save();
      ctx.strokeStyle = 'rgba(184,135,59,' + (0.55 + pulse * 0.4) + ')';
      ctx.lineWidth = 2.4;
      roundRect(ctx, target.x - 4, target.y - 4, target.w + 8, target.h + 8, 10);
      ctx.stroke();
      ctx.restore();
    }
    // 借鉴参考包 lottie 手势引导的表现：第 2 步用一段循环的滑动轨迹
    // 演示「把兵牌拖到兵道」，纯 Canvas 自绘，不引入 lottie 运行时。
    if (tutorial.step === 1 && battle) {
      var card = Layout.cards(battle.availableKeys().length)[0];
      if (card) {
        var cx = card.x + card.w / 2;
        var cy = card.y + card.h / 2;
        var dx = Layout.W / 2;
        var dy = Layout.lane(1);
        var phase = (time % 2.4) / 2.4;
        var k = phase < 0.72 ? phase / 0.72 : 1;
        var mx = cx + (dx - cx) * k;
        var my = cy + (dy - cy) * k - Math.sin(Math.PI * k) * 46;
        ctx.save();
        ctx.strokeStyle = 'rgba(184,135,59,0.5)';
        ctx.lineWidth = 2;
        ctx.setLineDash([7, 6]);
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo(cx, cy - 60, dx, dy);
        ctx.stroke();
        ctx.setLineDash([]);
        // 指尖 + 余波
        ctx.fillStyle = 'rgba(27,21,18,0.82)';
        ctx.beginPath();
        ctx.arc(mx, my, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(184,135,59,' + (0.7 - k * 0.5) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(mx, my, 12 + k * 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    var bubbleH = Layout.H < 760 ? 52 : 62;
    var y = Layout.skillBtn.y - bubbleH - 10;
    var w = Layout.W - 44;
    var x = 22;
    ctx.save();
    ctx.fillStyle = 'rgba(24,19,14,0.9)';
    roundRect(ctx, x, y, w, bubbleH, 10);
    ctx.fill();
    text(ctx, TUTORIAL_TEXT[Math.min(TUTORIAL_TEXT.length - 1, tutorial.step)], x + 14, y + 25, 12.5, '#f2e9d6', 'left', 600);
    var hint = tutorial.step === 1
      ? '第 2 / 4 步 · 也可以直接把兵牌拖到兵道'
      : '第 ' + (tutorial.step + 1) + ' / 4 步 · 跟着做一遍就会了';
    text(ctx, hint, x + 14, y + 45, 10.5, 'rgba(242,233,214,0.6)', 'left');
    var skip = { x: x + w - 56, y: y + 10, w: 44, h: 24 };
    ctx.strokeStyle = 'rgba(242,233,214,0.4)';
    ctx.lineWidth = 1;
    roundRect(ctx, skip.x, skip.y, skip.w, skip.h, 6);
    ctx.stroke();
    text(ctx, '跳过', skip.x + skip.w / 2, skip.y + 16, 10.5, 'rgba(242,233,214,0.8)', 'center');
    ctx.restore();
    return skip;
  }

  // ---------------- 广告遮罩 ----------------

  function drawAdOverlay(ctx, pending, time) {
    ctx.save();
    ctx.fillStyle = 'rgba(12,9,7,0.82)';
    ctx.fillRect(0, 0, Layout.W, Layout.H);
    var w = Layout.W - 72;
    var h = 250;
    var x = 36;
    var y = (Layout.H - h) / 2;
    ctx.fillStyle = PAPER;
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    // 顶部 AD 标
    ctx.fillStyle = GOLD;
    roundRect(ctx, x + w / 2 - 22, y - 12, 44, 24, 6);
    ctx.fill();
    text(ctx, 'AD', x + w / 2, y + 5, 12, '#fff', 'center', 700);

    text(ctx, pending.label || '模拟广告 · 未发布', Layout.W / 2, y + 54, 15, BLOOD, 'center', 700);
    text(ctx, pending.title || '激励视频', Layout.W / 2, y + 82, 20, INK, 'center', 700);
    text(ctx, pending.kind === 'rewarded' ? '完整观看后可领取奖励' : '结算插屏', Layout.W / 2, y + 106, 11, INK_FAINT, 'center');

    // 进度条
    var bw = w - 56;
    var ratio = Math.max(0, Math.min(1, pending.t / pending.duration));
    bar(ctx, x + 28, y + 132, bw, 8, ratio, GOLD, 'rgba(27,21,18,0.12)');
    text(ctx, '广告不可用不会影响正常游戏', Layout.W / 2, y + 168, 10.5, INK_FAINT, 'center');
    text(ctx, '（未发布版本使用本地模拟广告）', Layout.W / 2, y + 188, 10.5, INK_FAINT, 'center');
    text(ctx, Math.ceil(pending.duration - pending.t) + 's', Layout.W / 2, y + 222, 12, INK, 'center', 600);
    ctx.restore();
  }

  // ---------------- 标题 ----------------

  function titleLayout() {
    var btnY = Layout.H - 224;
    var bw = Layout.W - 92;
    var adW = (bw - 10) / 2;
    return {
      start: { x: 46, y: btnY, w: bw, h: 58 },
      adOffline: { x: 46, y: btnY + 70, w: adW, h: 40 },
      adSkin: { x: 46 + adW + 10, y: btnY + 70, w: adW, h: 40 },
      banner: Layout.banner
    };
  }

  function drawTitle(ctx, ui, time, save, ads) {
    paperBack(ctx);
    var tl = titleLayout();
    var squadY = Math.min(Layout.H - 300, Math.max(360, Layout.H * 0.56));

    // 印章
    ctx.save();
    ctx.strokeStyle = 'rgba(157,43,31,0.75)';
    ctx.lineWidth = 2;
    roundRect(ctx, Layout.W - 78, 42, 38, 38, 5);
    ctx.stroke();
    text(ctx, '字', Layout.W - 59, 68, 20, BLOOD, 'center', 700);
    ctx.restore();

    // 标题四字：每个字自己呼吸，不是静态文字
    var chars = ['字', '兵', '临', '城'];
    var baseY = Layout.H >= 780 ? 250 : 216;
    for (var i = 0; i < chars.length; i++) {
      var x = 84 + i * 76;
      var y = baseY + i * 26 + Math.sin(time * 1.7 + i) * 2;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(time * 1.2 + i * 0.9) * 0.014);
      text(ctx, chars[i], 0, 0, 74, i === 3 ? BLOOD : INK, 'center', 700);
      ctx.restore();
    }
    text(ctx, 'GLYPH LEGION', 48, baseY + 44, 11, INK_FAINT, 'left', 600);
    text(ctx, '每一笔都是兵，每一个兵都是一个字', 48, baseY + 66, 11.5, INK_FAINT);

    // 巡游的一排字兵
    var squad = ['卒', '兵', '甲', '刀', '弓', '将'];
    for (var s = 0; s < squad.length; s++) {
      var sx = 42 + s * 57 + Math.sin(time * 0.8 + s) * 3;
      var gy = squadY + Math.sin(time * 2.2 + s * 0.9) * 2;
      var ps = Rig.pose(s % 3 === 0 ? 'walk' : 'idle', time * 1.1 + s * 0.7, { phase: s });
      Pen.draw(ctx, Rig.apply(Glyphs.get(squad[s]), ps), {
        x: sx, footY: gy, size: 38, ink: s % 4 === 2 ? 'rgba(27,21,18,0.62)' : INK, halo: 'rgba(27,21,18,0.06)'
      });
    }
    text(ctx, '点兵牌 → 点兵道 · 同字同阶相撞自动合成', 26, squadY + 30, 10.5, INK_FAINT);

    // 进度
    var cleared = Math.min(Levels.count(), save.cleared || 0);
    text(ctx, '已通关 ' + cleared + ' / ' + Levels.count(), 48, tl.start.y - 22, 12, INK, 'left', 600);
    text(ctx, '歼敌 ' + (save.totalKills || 0), Layout.W - 48, tl.start.y - 22, 11, INK_FAINT, 'right');
    if (save.skinTrial > 0) {
      text(ctx, '青墨试用 · 剩余 ' + save.skinTrial + ' 场', 48, tl.start.y - 4, 10.5, JADE, 'left', 600);
    }
    if (save.bonus && (save.bonus.supply || save.bonus.ink)) {
      text(ctx, '下场开局：+' + save.bonus.supply + ' 兵符 +' + save.bonus.ink + ' 墨', 48, tl.start.y - 4, 10.5, GOLD, 'left', 600);
    }

    // 开始
    ctx.fillStyle = 'rgba(27,21,18,0.92)';
    roundRect(ctx, tl.start.x, tl.start.y, tl.start.w, tl.start.h, 10);
    ctx.fill();
    text(ctx, '起 兵', Layout.W / 2, tl.start.y + 37, 22, '#f2e9d6', 'center', 700);

    // 两个激励视频按钮
    drawAdButton(ctx, tl.adOffline, 'AD', '下场 +8 兵符', save.bonus && save.bonus.supply > 0);
    drawAdButton(ctx, tl.adSkin, 'AD', save.skinTrial > 0 ? '青墨 ×' + save.skinTrial : '青墨试用 3 场', save.skinTrial > 0);

    // Banner（Mock 时在画布底部画出广告位并明确标注）
    var bn = tl.banner;
    if (ads && ads.isMock && ads.isMock()) {
      ctx.save();
      ctx.fillStyle = 'rgba(27,21,18,0.05)';
      ctx.fillRect(0, bn.y, Layout.W, bn.h);
      ctx.strokeStyle = 'rgba(27,21,18,0.14)';
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(8, bn.y + 6, Layout.W - 16, bn.h - 12);
      ctx.setLineDash([]);
      text(ctx, '模拟广告 · 未发布', Layout.W / 2, bn.y + 24, 11, BLOOD, 'center', 600);
      text(ctx, 'Banner 广告位（首页）', Layout.W / 2, bn.y + 40, 9.5, INK_FAINT, 'center');
      ctx.restore();
    }
    return tl;
  }

  function drawAdButton(ctx, r, tag, label, highlight) {
    ctx.save();
    ctx.fillStyle = highlight ? 'rgba(184,135,59,0.18)' : 'rgba(255,255,255,0.5)';
    roundRect(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.fill();
    ctx.strokeStyle = highlight ? GOLD : 'rgba(27,21,18,0.26)';
    ctx.lineWidth = 1.2;
    roundRect(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.stroke();
    ctx.fillStyle = GOLD;
    roundRect(ctx, r.x + 8, r.y + 7, 22, 13, 3);
    ctx.fill();
    text(ctx, tag, r.x + 19, r.y + 17, 8, '#fff', 'center', 700);
    text(ctx, label, r.x + r.w / 2 + 8, r.y + 28, 11, INK, 'center', 600);
    ctx.restore();
  }

  // ---------------- 选关 ----------------

  function drawLevels(ctx, save, time) {
    paperBack(ctx);
    text(ctx, '选 关', 26, 70, 28, INK, 'left', 700);
    text(ctx, '通关解锁下一关 · 星级看主城剩余血量 · 每关可带 1 个词条', 26, 96, 10.5, INK_FAINT);
    var cols = 4;
    var cw = 84;
    var chh = 92;
    var gapX = 10;
    var gapY = 12;
    var x0 = (Layout.W - (cols * cw + (cols - 1) * gapX)) / 2;
    var y0 = 126;
    var rects = [];
    var total = Levels.count();
    for (var i = 0; i < total; i++) {
      var col = i % cols;
      var row = Math.floor(i / cols);
      var x = x0 + col * (cw + gapX);
      var y = y0 + row * (chh + gapY);
      var unlocked = i < save.cleared + 1;
      var stars = (save.stars && save.stars[i]) || 0;
      var lv = Levels.LEVELS[i];
      ctx.save();
      ctx.globalAlpha = unlocked ? 1 : 0.4;
      ctx.fillStyle = stars > 0 ? 'rgba(184,135,59,0.14)' : 'rgba(255,255,255,0.5)';
      roundRect(ctx, x, y, cw, chh, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(27,21,18,0.25)';
      ctx.lineWidth = 1;
      roundRect(ctx, x, y, cw, chh, 10);
      ctx.stroke();
      text(ctx, String(i + 1), x + 8, y + 20, 12, INK_FAINT, 'left', 700);
      glyphIcon(ctx, i >= 11 ? '将' : i >= 7 ? '奔' : i >= 3 ? '兵' : '卒', x + cw / 2, y + 68, 38, unlocked ? INK : INK_FAINT, 'idle', time * 0.7 + i);
      text(ctx, lv ? lv.name : '未解锁', x + cw / 2, y + 87, 9.5, INK_FAINT, 'center');
      if (stars) text(ctx, '★'.repeat(stars), x + cw - 6, y + 19, 9, GOLD, 'right');
      ctx.restore();
      rects.push({ x: x, y: y, w: cw, h: chh, locked: !unlocked, index: i });
    }
    var back = { x: 26, y: Layout.H - 72, w: 96, h: 44 };
    ctx.strokeStyle = INK_FAINT;
    roundRect(ctx, back.x, back.y, back.w, back.h, 8);
    ctx.stroke();
    text(ctx, '返回', back.x + back.w / 2, back.y + 28, 14, INK, 'center');
    return { levels: rects, back: back };
  }

  // ---------------- 词条三选一 ----------------

  function drawBoons(ctx, offer, time, levelId) {
    paperBack(ctx);
    var lv = Levels.get(levelId || 0);
    text(ctx, '临 阵 词 条', Layout.W / 2, 82, 26, INK, 'center', 700);
    text(ctx, lv ? '第 ' + lv.id + ' 关 · ' + lv.name : '选择一条带进战场', Layout.W / 2, 106, 11.5, INK_FAINT, 'center');
    var rects = Layout.boonCards(offer.length);
    for (var i = 0; i < offer.length; i++) {
      var b = offer[i];
      var r = rects[i];
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      roundRect(ctx, r.x, r.y, r.w, r.h, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(27,21,18,0.28)';
      ctx.lineWidth = 1.2;
      roundRect(ctx, r.x, r.y, r.w, r.h, 12);
      ctx.stroke();
      // 朱砂印章
      ctx.fillStyle = 'rgba(157,43,31,0.9)';
      roundRect(ctx, r.x + 16, r.y + 22, 48, 48, 5);
      ctx.fill();
      text(ctx, b.seal, r.x + 40, r.y + 56, 26, '#f2e9d6', 'center', 700);
      text(ctx, b.name, r.x + 80, r.y + 38, 18, INK, 'left', 700);
      text(ctx, b.desc, r.x + 80, r.y + 62, 11.5, INK_FAINT, 'left');
      text(ctx, '点此选择', r.x + 80, r.y + 82, 10, GOLD, 'left', 600);
      ctx.restore();
    }
    var back = { x: 26, y: Layout.H - 64, w: 84, h: 40 };
    ctx.strokeStyle = INK_FAINT;
    roundRect(ctx, back.x, back.y, back.w, back.h, 8);
    ctx.stroke();
    text(ctx, '返回', back.x + back.w / 2, back.y + 26, 13, INK, 'center');
    return { cards: rects, back: back };
  }

  // ---------------- 面板 / 结算 / 暂停 ----------------

  function drawPanel(ctx, title, lines, buttons, accent, adText) {
    ctx.fillStyle = 'rgba(20,16,12,0.55)';
    ctx.fillRect(0, 0, Layout.W, Layout.H);
    var w = Layout.W - 64;
    var h = 210 + lines.length * 22 + (adText ? 52 : 0);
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
    var ad = null;
    if (adText) {
      ad = { x: x + 22, y: y + 100 + lines.length * 22, w: w - 44, h: 38 };
      ctx.fillStyle = 'rgba(184,135,59,0.16)';
      roundRect(ctx, ad.x, ad.y, ad.w, ad.h, 8);
      ctx.fill();
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 1;
      roundRect(ctx, ad.x, ad.y, ad.w, ad.h, 8);
      ctx.stroke();
      ctx.fillStyle = GOLD;
      roundRect(ctx, ad.x + 8, ad.y + 12, 22, 13, 3);
      ctx.fill();
      text(ctx, 'AD', ad.x + 19, ad.y + 22, 8, '#fff', 'center', 700);
      text(ctx, adText, ad.x + ad.w / 2 + 8, ad.y + 24, 11.5, INK, 'center', 600);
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
    return { buttons: rects, ad: ad };
  }

  function drawResult(ctx, win, stats, level, nextUnlocked) {
    var lines = [
      '用时 ' + stats.time.toFixed(1) + ' 秒',
      '出兵 ' + stats.deploys + ' · 合成 ' + stats.merges + ' · 升级 ' + stats.upgrades,
      '占城 ' + stats.captures + ' · 歼敌 ' + stats.kills,
      '主城剩余 ' + Math.round(stats.playerBase) + ' / ' + Math.round(stats.playerBaseMax)
    ];
    var buttons;
    var actions;
    if (win) {
      if (nextUnlocked) {
        buttons = ['下一关', '重打', '选关'];
        actions = ['next', 'retry', 'levels'];
      } else {
        buttons = ['选关', '重打'];
        actions = ['levels', 'retry'];
      }
    } else {
      buttons = ['再战', '选关'];
      actions = ['retry', 'levels'];
    }
    var title = win ? '城 破' : '主 城 失 守';
    var lead = win ? ['守军尽墨，敌城已破。'] : ['字兵溃散，且退守本阵。'];
    var res = drawPanel(ctx, title, lead.concat(lines), buttons, win ? INK : BLOOD, '看广告 · 下场 +4 兵符 +4 墨');
    return { buttons: res.buttons, ad: res.ad, actions: actions };
  }

  function drawPause(ctx) {
    return drawPanel(ctx, '暂 停', ['战场上的一切都停下了'], ['继续', '重打', '选关']).buttons;
  }

  return {
    drawBattle: drawBattle,
    drawTitle: drawTitle,
    drawLevels: drawLevels,
    drawBoons: drawBoons,
    drawResult: drawResult,
    drawPause: drawPause,
    drawTutorial: drawTutorial,
    drawAdOverlay: drawAdOverlay,
    roundRect: roundRect,
    text: text
  };
}));
