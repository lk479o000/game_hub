/**
 * 场景装配：背景 → 道具/怪物/子弹/英雄 → 特效 → 判定框 → HUD。
 * 另含主界面、关卡选择、修炼、奇遇三选一、结算与广告遮罩。
 * 不含任何玩法数值。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./draw.js'), require('../core/shapes.js'), require('./hud.js'), require('./debug.js'), require('./assets.js'), require('../core/levels.js'), require('../core/config.js'), require('../core/bestiary.js'));
  } else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Scene = factory(
      root.InkLanes.Draw, root.InkLanes.Shapes, root.InkLanes.Hud, root.InkLanes.DebugPanel,
      root.InkLanes.Assets, root.InkLanes.Levels, root.InkLanes.Config, root.InkLanes.Bestiary
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Draw, Shapes, Hud, DebugPanel, Assets, Levels, Config, Bestiary) {
  'use strict';

  var L = Shapes.LAYOUT;
  var W = Shapes.W;

  function rect(x, y, w, h) {
    return { x: x, y: y, w: w, h: h, cx: x + w / 2, cy: y + h / 2 };
  }

  function inside(r, x, y) { return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h; }

  function coinBadge(ctx, coins, unlocked) {
    ctx.save();
    Draw.roundRect(ctx, 338, 14, 128, 42, 9);
    ctx.fillStyle = 'rgba(18,15,12,0.55)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,227,160,0.35)';
    ctx.stroke();
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffe3a0';
    ctx.font = '700 15px ' + Draw.FONT;
    ctx.fillText('铜钱 ' + (coins || 0), 456, 32);
    ctx.fillStyle = 'rgba(244,231,207,0.6)';
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.fillText('已解锁 第 ' + (unlocked || 1) + ' 关', 456, 48);
    ctx.restore();
  }

  /**
   * 道具纵深队列：slot 0 最下、最大最实、唯一可击中；
   * 越往后越小、越透明、越虚（加轻微模糊），打掉队首后整列下移补位。
   * 血量越低，painter 会按 p.hp/p.maxHp 画裂纹、开箱与掉落感。
   */
  var PROP_DEPTH = {
    scale: [1, 0.84, 0.68, 0.54],
    alpha: [1, 0.78, 0.58, 0.42],
    blur: [0, 0, 1.1, 1.7]
  };

  function drawProp(ctx, skin, p, t) {
    var depth = Math.min(p.slot || 0, 3);
    var scale = PROP_DEPTH.scale[depth];
    var alpha = PROP_DEPTH.alpha[depth];
    var bob = Math.sin(t * 2.2 + p.phase) * (depth === 0 ? 2 : 1);
    var box = { x: 0, y: 0, w: Shapes.UNIT.prop.w, h: Shapes.UNIT.prop.h, key: 'prop' };
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.scale(scale, scale);
    if (depth >= 2 && 'filter' in ctx) ctx.filter = 'blur(' + PROP_DEPTH.blur[depth] + 'px)';
    ctx.globalAlpha = alpha;
    if (depth === 0 && Config.PROP.expireFront && p.life > 0 && p.life < 2.2) {
      ctx.globalAlpha = alpha * (0.45 + 0.55 * Math.abs(Math.sin(t * 8)));
    }
    if (!Assets.draw(ctx, skin.id, 'prop_' + p.buff, box)) skin.prop(ctx, box, p, t);
    if (Assets.enabled && p.flash > 0) {
      Draw.whiteFlashShape(ctx, box, p.flash, function () {
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, box.w * 0.42, box.h * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.restore();
    if (depth !== 0) {
      // 未来道具：一条淡淡的虚线连向队首，读作队列而不是散落
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = skin.palette.accent;
      ctx.setLineDash([3, 5]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y + 4);
      ctx.lineTo(p.x, p.y + 30);
      ctx.stroke();
      ctx.restore();
      return;
    }
    var pct = p.hp / p.maxHp;
    Draw.hpBar(ctx, p.x - 23, p.y - 37, 46, 5, pct, pct > 0.4 ? '#d9a441' : '#c3452f', 'rgba(20,16,12,0.55)');
    // 破损档位标记：越接近打碎，血条上方多一颗亮点
    var tier = pct <= 0.33 ? 2 : (pct <= 0.66 ? 1 : 0);
    if (tier > 0) {
      ctx.save();
      ctx.fillStyle = tier > 1 ? '#ffd66e' : '#e0b45a';
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 7 + p.phase);
      for (var i = 0; i <= tier; i++) {
        ctx.beginPath();
        ctx.arc(p.x - 5 + i * 5, p.y - 43, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawMonster(ctx, skin, m, t) {
    var key = m.boss ? 'boss' : (m.elite ? 'elite' : 'monster');
    var box = Shapes.boxAt(key, m.x, m.y);
    if (m.elite) {
      ctx.save();
      ctx.globalAlpha = 0.28 + 0.12 * Math.sin(t * 4 + m.phase);
      ctx.fillStyle = '#e0b45a';
      ctx.beginPath();
      ctx.ellipse(m.x, m.y, box.w * 0.62, box.h * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    var bitmapKey = m.boss ? 'boss' : (m.elite ? 'elite' : 'monster_' + m.type);
    if (!Assets.draw(ctx, skin.id, bitmapKey, box)) {
      if (m.boss) skin.boss(ctx, box, m, t);
      else skin.monster(ctx, box, m, t);
    }
    ctx.restore();
    if (Assets.enabled && m.flash > 0) {
      Draw.whiteFlashShape(ctx, box, m.flash, function () {
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, box.w * 0.38, box.h * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    // 状态可读：减速 / 灼烧必须一眼能认出（对齐 VS「反馈即信息」）
    if (m.slowT > 0) {
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.2 * Math.sin(t * 5 + (m.phase || 0));
      ctx.fillStyle = 'rgba(120, 200, 230, 0.22)';
      ctx.beginPath();
      ctx.ellipse(m.x, m.y, (m.r || 18) + 6, (m.r || 18) + 4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.7;
      ctx.strokeStyle = '#8fd8e8';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(m.x, m.y, (m.r || 18) + 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#b8eaf5';
      ctx.font = '600 9px ' + Draw.FONT;
      ctx.textAlign = 'center';
      ctx.fillText('缓', m.x, m.y - (m.r || 18) - 8);
      ctx.restore();
    }
    if (m.burnT > 0 && m.burnDps > 0) {
      ctx.save();
      var pulse = 0.4 + 0.35 * Math.sin(t * 8 + (m.phase || 0));
      ctx.globalAlpha = pulse;
      ctx.fillStyle = '#c8452f';
      ctx.beginPath();
      ctx.arc(m.x - 6, m.y - (m.r || 18) - 2, 2.2, 0, Math.PI * 2);
      ctx.arc(m.x + 5, m.y - (m.r || 18) + 1, 1.8, 0, Math.PI * 2);
      ctx.arc(m.x + 1, m.y - (m.r || 18) - 6, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#e07040';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(m.x, m.y, (m.r || 18) + 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = '#ffb080';
      ctx.font = '600 9px ' + Draw.FONT;
      ctx.textAlign = 'center';
      ctx.fillText('灼', m.x, m.y - (m.r || 18) - 8);
      ctx.restore();
    }
    // 护盾怪：身前半圈铁盾光，盾破即消失
    if (m.shield > 0) {
      ctx.save();
      ctx.globalAlpha = 0.42 + 0.22 * Math.sin(t * 6 + (m.phase || 0));
      ctx.strokeStyle = '#cfe6ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r + 4, -Math.PI * 0.92, Math.PI * 0.92);
      ctx.stroke();
      ctx.restore();
    }
    // 鼓动巫：脚下一圈治疗波纹
    if (m.healer) {
      ctx.save();
      ctx.globalAlpha = 0.22 + 0.16 * Math.sin(t * 3.2 + (m.phase || 0));
      ctx.strokeStyle = '#8fd8a8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y + 10, 14 + Math.sin(t * 3.2) * 2, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // 章节 Boss 机制：战鼓光环 / 唤潮涨落 / 墨罚射线蓄力
    if (m.boss && m.mech === 'aura') {
      ctx.save();
      ctx.globalAlpha = 0.26 + 0.12 * Math.sin(t * 4.2);
      ctx.strokeStyle = '#e2b34a';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(m.x, m.y, box.w * 0.9 + Math.sin(t * 4.2) * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#e2b34a';
      ctx.font = '600 10px ' + Draw.FONT;
      ctx.textAlign = 'center';
      ctx.fillText('战鼓', m.x, m.y - box.h * 0.72);
      ctx.restore();
    } else if (m.boss && m.mech === 'summon') {
      ctx.save();
      ctx.globalAlpha = 0.24 + 0.14 * Math.sin(t * 3.6);
      ctx.strokeStyle = '#c33a2a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(m.x, m.y + 6, box.w * 0.78 + Math.sin(t * 3.6) * 4, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = '#e2b34a';
      ctx.font = '600 10px ' + Draw.FONT;
      ctx.textAlign = 'center';
      ctx.fillText('唤潮', m.x, m.y - box.h * 0.72);
      ctx.restore();
    } else if (m.boss && m.mech === 'beam' && m.beamCharge > 0) {
      ctx.save();
      var warn = Math.min(1, m.beamCharge / 0.9);
      ctx.globalAlpha = 0.35 + 0.45 * (1 - warn);
      ctx.strokeStyle = '#c33a2a';
      ctx.lineWidth = 2 + 3 * (1 - warn);
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(m.aimX, m.y + m.r);
      ctx.lineTo(m.aimX, 800);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  /** 三列分割：两侧道具道偏窄 + 中路加宽，竖线取 LAYOUT.laneLeft/Right */
  function drawLanes(ctx, skin, view) {
    var y0 = view.y0;
    var h = view.h;
    var left = L.laneLeft;
    var right = L.laneRight;
    ctx.save();
    var g = ctx.createLinearGradient(0, 0, left, 0);
    g.addColorStop(0, 'rgba(12,10,8,0.34)');
    g.addColorStop(1, 'rgba(12,10,8,0.06)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y0, left, h);
    var g2 = ctx.createLinearGradient(right, 0, W, 0);
    g2.addColorStop(0, 'rgba(12,10,8,0.06)');
    g2.addColorStop(1, 'rgba(12,10,8,0.34)');
    ctx.fillStyle = g2;
    ctx.fillRect(right, y0, W - right, h);
    [left, right].forEach(function (x) {
      ctx.strokeStyle = 'rgba(26,20,14,0.46)';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(x, y0 + 6);
      ctx.lineTo(x, y0 + h - 24);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(217,164,65,0.62)';
      ctx.lineWidth = 2;
      for (var y = y0 + 30; y < y0 + h - 40; y += 54) {
        ctx.beginPath();
        ctx.moveTo(x - 7, y);
        ctx.lineTo(x + 7, y);
        ctx.stroke();
      }
    });
    ctx.restore();
  }

  /** 外援：三种形态各自的外观与攻击方式都不同（墨鸦 / 石狮 / 狼骑） */
  function drawSummons(ctx, skin, battle, t) {
    var list = battle.summons || [];
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      var spec = (Config.SUMMONS && Config.SUMMONS[s.kind]) || { color: '#e2b34a' };
      var bob = Math.sin(t * 3 + (s.phase || 0)) * 3;
      ctx.save();
      ctx.translate(s.x, s.y + bob);
      // 存活时间环
      var left = Math.max(0, s.until - battle.time) / (s.duration || 1);
      ctx.globalAlpha = 0.8;
      ctx.strokeStyle = spec.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 24, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = spec.color;
      if (s.form === 'bird') {
        // 墨鸦：双翼三角 + 细长身
        ctx.beginPath();
        ctx.moveTo(-20, -2); ctx.lineTo(0, -12); ctx.lineTo(20, -2);
        ctx.lineTo(0, 4); ctx.closePath();
        ctx.globalAlpha = 0.85;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.ellipse(0, 6, 5, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f6ead0';
        ctx.font = '700 9px ' + Draw.FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.glyph, 0, 6);
      } else if (s.form === 'lion') {
        // 石狮：方座 + 鬃毛 + 重击
        ctx.fillRect(-13, -8, 26, 20);
        ctx.beginPath();
        ctx.arc(0, -14, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(20,16,12,0.75)';
        ctx.font = '700 11px ' + Draw.FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.glyph, 0, -14);
      } else {
        // 狼骑：菱形披风 + 长枪
        ctx.beginPath();
        ctx.moveTo(0, -20); ctx.lineTo(15, 0); ctx.lineTo(0, 18); ctx.lineTo(-15, 0);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f6ead0';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -6); ctx.lineTo(0, 16);
        ctx.stroke();
        ctx.fillStyle = '#f6ead0';
        ctx.font = '700 10px ' + Draw.FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(s.glyph, 0, 0);
      }
      ctx.restore();
    }
  }

  function drawWorld(ctx, opts) {
    var skin = opts.skin;
    var battle = opts.battle;
    var effects = opts.effects;
    var t = opts.time;
    var view = opts.view;
    if (!opts.skipBackground) skin.drawBackground(ctx, view, battle, t);
    drawLanes(ctx, skin, view);

    var i;
    var props = battle.props.slice().sort(function (a, b) { return (b.slot || 0) - (a.slot || 0); });
    for (i = 0; i < props.length; i++) drawProp(ctx, skin, props[i], t);

    var monsters = battle.monsters.slice().sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < monsters.length; i++) drawMonster(ctx, skin, monsters[i], t);

    for (i = 0; i < battle.bullets.length; i++) {
      var b = battle.bullets[i];
      var bbox = Shapes.boxAt('bullet', b.x, b.y);
      var tier = b.crit ? 'bullet_thunder' : (b.pierce > 0 || b.dmg >= 9 ? 'bullet_sword' : 'bullet_base');
      if (!Assets.draw(ctx, skin.id, tier, bbox)) skin.bullet(ctx, bbox, b, t);
    }

    // 弩鬼蓄力预警：锁定列虚线 + 落点标记，先给提示再落矢
    for (i = 0; i < battle.monsters.length; i++) {
      var am = battle.monsters[i];
      if (!am.archer || !(am.chargeT > 0)) continue;
      var prog = 1 - am.chargeT / 0.75;
      ctx.save();
      ctx.globalAlpha = 0.28 + prog * 0.5;
      ctx.strokeStyle = '#c8452f';
      ctx.lineWidth = 1.6 + prog * 1.6;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(am.x, am.y + 8);
      ctx.lineTo(am.aimX || am.x, L.heroY - 6);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.arc(am.aimX || am.x, L.heroY - 6, 8 + prog * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    var bolts = battle.enemyBolts || [];
    for (i = 0; i < bolts.length; i++) {
      var eb = bolts[i];
      ctx.save();
      ctx.fillStyle = '#c8452f';
      ctx.beginPath();
      ctx.moveTo(eb.x, eb.y + 10);
      ctx.lineTo(eb.x - 3, eb.y - 6);
      ctx.lineTo(eb.x, eb.y - 2);
      ctx.lineTo(eb.x + 3, eb.y - 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    var hb = Shapes.boxAt('hero', battle.hero.x, L.heroY);
    if (!Assets.draw(ctx, skin.id, 'hero', hb)) skin.hero(ctx, hb, battle.hero, t);
    drawSummons(ctx, skin, battle, t);
    if (battle.hero.fireFlash > 0.05) {
      ctx.save();
      ctx.globalAlpha = battle.hero.fireFlash * 0.5;
      ctx.fillStyle = skin.palette.accent;
      ctx.beginPath();
      ctx.arc(battle.hero.x, L.muzzleY, 5 + battle.hero.fireFlash * 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (effects) effects.draw(ctx);
    if (opts.showHit) DebugPanel.drawHitboxes(ctx, battle);
  }

  function button(ctx, r, label, pal, opts) {
    opts = opts || {};
    ctx.save();
    Draw.roundRect(ctx, r.x, r.y, r.w, r.h, opts.radius || 9);
    ctx.fillStyle = opts.fill || 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = opts.stroke || 'rgba(255,255,255,0.4)';
    ctx.lineWidth = opts.lineWidth || 1;
    ctx.stroke();
    ctx.fillStyle = opts.color || pal.text;
    ctx.font = (opts.weight || '700') + ' ' + (opts.size || 14) + 'px ' + Draw.FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, r.cx, r.cy + 0.5);
    ctx.restore();
  }

  /* ---------------- 主界面 ---------------- */

  function titleLayout() {
    return {
      start: rect(110, 398, 260, 54),
      adDouble: rect(120, 462, 236, 38),
      endless: rect(364, 462, 100, 38),
      nav: [rect(16, 512, 104, 40), rect(132, 512, 104, 40), rect(248, 512, 104, 40), rect(364, 512, 104, 40)],
      cards: [
        { index: 0, rect: rect(17, 566, 140, 92) },
        { index: 1, rect: rect(171, 566, 140, 92) },
        { index: 2, rect: rect(325, 566, 140, 92) }
      ]
    };
  }

  function drawTitle(ctx, opts) {
    var skin = opts.skin;
    var t = opts.time;
    if (!opts.skipBackground) skin.drawBackground(ctx, opts.view, null, t);
    var pal = skin.palette;

    var g = ctx.createLinearGradient(0, 40, 0, 420);
    g.addColorStop(0, 'rgba(10,8,6,0.55)');
    g.addColorStop(0.65, 'rgba(10,8,6,0.10)');
    g.addColorStop(1, 'rgba(10,8,6,0.30)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 40, W, 380);

    var demo = [
      { x: 118, y: 292 + Math.sin(t * 1.8) * 5, type: 'bing', glyph: '兵' },
      { x: 240, y: 254 + Math.sin(t * 1.5 + 2) * 5, type: 'yao', glyph: '妖' },
      { x: 362, y: 298 + Math.sin(t * 1.7 + 4) * 5, type: 'gui', glyph: '鬼' }
    ];
    for (var i = 0; i < demo.length; i++) {
      var m = demo[i];
      skin.monster(ctx, Shapes.boxAt('monster', m.x, m.y), { type: m.type, glyph: m.glyph, phase: i * 1.7, flash: 0 }, t);
    }
    var defs = [
      { x: 228, y: 336, crit: false, dmg: 5, pierce: 0 },
      { x: 240, y: 312, crit: false, dmg: 10, pierce: 0 },
      { x: 252, y: 288, crit: true, dmg: 10, pierce: 0 }
    ];
    for (var k = 0; k < defs.length; k++) {
      var bd = defs[k];
      skin.bullet(ctx, Shapes.boxAt('bullet', bd.x, bd.y), {
        crit: bd.crit, dmg: bd.dmg, pierce: bd.pierce, phase: k
      }, t);
    }
    skin.hero(ctx, Shapes.boxAt('hero', 240, 340), {
      x: 240, vx: Math.sin(t * 2.2) * 120, recoil: Math.max(0, Math.sin(t * 4.4)), fireFlash: 0.4, flash: 0
    }, t);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.text;
    ctx.font = '700 52px ' + Draw.FONT;
    ctx.fillText('墨守三路', 240, 112);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(150, 146, 180, 2);
    ctx.fillStyle = pal.text;
    ctx.globalAlpha = 0.86;
    ctx.font = '500 13px ' + Draw.FONT;
    ctx.fillText('竖屏三路塔防射击 · 自动开火，只控左右', 240, 170);
    ctx.globalAlpha = 1;

    ctx.fillStyle = pal.accent;
    Draw.roundRect(ctx, 372, 82, 38, 38, 4);
    ctx.fill();
    ctx.fillStyle = '#f6ead0';
    ctx.font = '700 24px ' + Draw.FONT;
    ctx.fillText('守', 391, 102);

    ctx.restore();
    coinBadge(ctx, opts.coins, opts.unlocked);

    var lay = titleLayout();
    button(ctx, lay.start, '进入 第 ' + (opts.levelId || 1) + ' 关 · ' + (opts.levelName || '竹影小径'), pal, {
      fill: pal.accent, color: '#fff8e8', size: 19, radius: 12
    });
    button(ctx, lay.adDouble, '看广告 · 开局双倍火力 60s', pal, {
      fill: 'rgba(48,36,22,0.72)', stroke: '#e2b34a', color: '#ffe3a0', size: 12, radius: 8
    });
    button(ctx, lay.endless, opts.endlessUnlocked ? '无尽 · 最高 ' + (opts.endlessBest || 0) + ' 波' : '无尽 · 锁', pal, {
      fill: opts.endlessUnlocked ? 'rgba(48,36,22,0.72)' : 'rgba(20,18,14,0.5)',
      stroke: opts.endlessUnlocked ? '#e2b34a' : 'rgba(255,255,255,0.2)',
      color: opts.endlessUnlocked ? '#ffe3a0' : 'rgba(244,231,207,0.42)', size: 11, radius: 8
    });
    button(ctx, lay.nav[0], '关卡 · 30', pal, { size: 13 });
    button(ctx, lay.nav[1], '修炼 · 武器库', pal, { size: 12 });
    button(ctx, lay.nav[2], '怪物图鉴', pal, { size: 12 });
    button(ctx, lay.nav[3], '切换皮肤', pal, { size: 12 });

    for (var c = 0; c < lay.cards.length; c++) {
      var card = lay.cards[c];
      var sk = opts.skins[c];
      var active = sk.id === skin.id;
      var r = card.rect;
      ctx.save();
      Draw.roundRect(ctx, r.x, r.y, r.w, r.h, 9);
      ctx.fillStyle = active ? 'rgba(255,240,208,0.2)' : 'rgba(16,14,10,0.42)';
      ctx.fill();
      ctx.strokeStyle = active ? pal.accent : 'rgba(255,255,255,0.24)';
      ctx.lineWidth = active ? 2 : 1;
      ctx.stroke();
      sk.hero(ctx, Shapes.boxAt('hero', r.x + 28, r.y + 48, 0.62), {
        vx: 0, recoil: 0, fireFlash: 0, flash: 0
      }, t);
      ctx.fillStyle = pal.text;
      ctx.font = '700 12px ' + Draw.FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(sk.name, r.x + 52, r.y + 28);
      ctx.globalAlpha = 0.6;
      ctx.font = '500 9px ' + Draw.FONT;
      ctx.fillText(sk.subtitle, r.x + 52, r.y + 45);
      ctx.globalAlpha = 1;
      if (active) {
        ctx.fillStyle = pal.accent;
        ctx.font = '700 9px ' + Draw.FONT;
        ctx.textAlign = 'right';
        ctx.fillText('使用中', r.x + r.w - 8, r.y + 13);
      }
      ctx.restore();
    }

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.text;
    ctx.globalAlpha = 0.72;
    ctx.font = '500 12px ' + Draw.FONT;
    ctx.fillText('左右滑动 / 拖拽移动 · 自动无冷却开火', 240, 690);
    ctx.fillText('中路清怪，抓住空档去两侧击碎印章与宝箱', 240, 712);
    ctx.globalAlpha = 0.45;
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.fillText('v2.0 · 30 关 / 6 章 · ' + (opts.adLabel || '模拟广告'), 240, 832);
    ctx.restore();
  }

  /* ---------------- 关卡选择 ---------------- */

  function levelsLayout() {
    var cards = [];
    for (var i = 0; i < Levels.count(); i++) {
      var ch = Math.floor(i / 5);
      var idx = i % 5;
      cards.push({ id: i + 1, rect: rect(18 + idx * 90, 132 + ch * 112, 82, 72) });
    }
    return { back: rect(14, 14, 74, 32), cards: cards };
  }

  function drawLevels(ctx, opts) {
    var skin = opts.skin;
    var pal = skin.palette;
    var meta = opts.meta;
    var lay = levelsLayout();
    ctx.save();
    ctx.fillStyle = 'rgba(12,10,8,0.55)';
    ctx.fillRect(0, 0, W, 854);
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.text;
    ctx.font = '700 24px ' + Draw.FONT;
    ctx.fillText('关卡选择 · 30 关 / 6 章', 240, 70);
    coinBadge(ctx, meta.coins, meta.unlocked);
    button(ctx, lay.back, '返回', pal, { size: 12 });

    for (var c = 0; c < Levels.CHAPTERS.length; c++) {
      var chapter = Levels.CHAPTERS[c];
      var y = 132 + c * 112;
      ctx.textAlign = 'left';
      ctx.fillStyle = chapter.theme;
      ctx.fillRect(14, y - 20, 3, 12);
      ctx.fillStyle = 'rgba(244,231,207,0.92)';
      ctx.font = '700 13px ' + Draw.FONT;
      ctx.fillText('第' + chapter.id + '章 · ' + chapter.name, 22, y - 10);
      ctx.fillStyle = 'rgba(244,231,207,0.52)';
      ctx.font = '500 9px ' + Draw.FONT;
      ctx.textAlign = 'right';
      ctx.fillText(chapter.desc, 462, y - 10);
    }

    for (var i = 0; i < lay.cards.length; i++) {
      var card = lay.cards[i];
      var level = Levels.get(card.id);
      var r = card.rect;
      var unlocked = card.id <= (meta.unlocked || 1);
      var won = meta.wins && meta.wins[card.id];
      var boss = card.id % 5 === 0;
      ctx.save();
      Draw.roundRect(ctx, r.x, r.y, r.w, r.h, 7);
      ctx.fillStyle = !unlocked ? 'rgba(16,14,12,0.62)' : (won ? 'rgba(226,179,74,0.16)' : 'rgba(255,255,255,0.10)');
      ctx.fill();
      ctx.strokeStyle = boss ? '#e2b34a' : (unlocked ? 'rgba(255,255,255,0.30)' : 'rgba(255,255,255,0.12)');
      ctx.lineWidth = boss ? 1.8 : 1;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = unlocked ? pal.text : 'rgba(244,231,207,0.35)';
      ctx.font = '700 18px ' + Draw.FONT;
      ctx.fillText(String(card.id), r.cx, r.y + 24);
      if (unlocked) {
        ctx.font = '500 9px ' + Draw.FONT;
        ctx.fillStyle = 'rgba(244,231,207,0.7)';
        ctx.fillText(level.name, r.cx, r.y + 39);
        ctx.fillText('W' + level.waves + (boss ? ' · Boss' : ''), r.cx, r.y + 52);
        ctx.fillStyle = 'rgba(244,231,207,0.5)';
        ctx.fillText(Math.round(level.target[0] * 100) + '-' + Math.round(level.target[1] * 100) + '%', r.cx, r.y + 64);
      } else {
        ctx.fillStyle = 'rgba(244,231,207,0.55)';
        ctx.font = '700 11px ' + Draw.FONT;
        ctx.fillText('未解锁', r.cx, r.y + 48);
      }
      if (won) {
        ctx.fillStyle = '#ffe3a0';
        ctx.font = '700 9px ' + Draw.FONT;
        ctx.textAlign = 'right';
        ctx.fillText('已过', r.x + r.w - 5, r.y + 12);
      }
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244,231,207,0.5)';
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.fillText('每 5 关章节 Boss · 目标胜率为设计区间，按右侧修炼与奇遇浮动', 240, 810);
    ctx.restore();
  }

  /* ---------------- 怪物图鉴 ---------------- */

  function codexLayout() {
    var cards = [];
    var list = Bestiary.list();
    for (var i = 0; i < list.length; i++) {
      var col = i % 2;
      var row = Math.floor(i / 2);
      cards.push({ index: i, id: list[i].id, rect: rect(14 + col * 230, 96 + row * 104, 222, 96) });
    }
    return { back: rect(14, 14, 74, 32), cards: cards };
  }

  function drawCodex(ctx, opts) {
    var skin = opts.skin;
    var pal = skin.palette;
    var lay = codexLayout();
    var list = Bestiary.list();
    ctx.save();
    ctx.fillStyle = 'rgba(10,8,6,0.82)';
    ctx.fillRect(0, 0, W, 854);
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.text;
    ctx.font = '700 24px ' + Draw.FONT;
    ctx.fillText('怪物图鉴 · ' + list.length + ' 种', 240, 64);
    ctx.fillStyle = 'rgba(244,231,207,0.55)';
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.fillText('名称 / 简介 / 外形与动作 / 克制关系 · 数值与 Config 同源', 240, 82);
    button(ctx, lay.back, '返回', pal, { size: 12 });

    for (var i = 0; i < lay.cards.length; i++) {
      var card = lay.cards[i];
      var m = list[card.index];
      var r = card.rect;
      ctx.save();
      Draw.roundRect(ctx, r.x, r.y, r.w, r.h, 8);
      ctx.fillStyle = m.tier === '章节 Boss' ? 'rgba(226,179,74,0.16)'
        : (m.tier === 'Boss' || m.tier === '大精英' ? 'rgba(165,53,44,0.16)' : 'rgba(255,255,255,0.08)');
      ctx.fill();
      ctx.strokeStyle = m.tier.indexOf('Boss') >= 0 ? '#e2b34a' : 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = pal.accent;
      ctx.font = '700 26px ' + Draw.FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(m.glyph, r.x + 12, r.y + 28);
      ctx.fillStyle = pal.text;
      ctx.font = '700 14px ' + Draw.FONT;
      ctx.fillText(m.name, r.x + 46, r.y + 20);
      ctx.fillStyle = 'rgba(244,231,207,0.5)';
      ctx.font = '500 9px ' + Draw.FONT;
      ctx.fillText(m.tier + (m.chapter ? ' · 第 ' + m.chapter + ' 章' : ''), r.x + 46, r.y + 34);
      ctx.fillStyle = 'rgba(244,231,207,0.72)';
      ctx.font = '500 9px ' + Draw.FONT;
      ctx.fillText(clip(m.intro, 21), r.x + 12, r.y + 54);
      ctx.fillStyle = 'rgba(244,231,207,0.5)';
      ctx.font = '500 9px ' + Draw.FONT;
      ctx.fillText(clip(m.mech ? '机制：' + m.mech + ' · ' + m.mechDesc : '外形：' + m.shape, 24), r.x + 12, r.y + 70);
      ctx.fillStyle = 'rgba(226,179,74,0.8)';
      ctx.fillText(clip(m.mech ? '应对：' + m.mechCounter : '克制：' + m.counter, 24), r.x + 12, r.y + 86);
      ctx.restore();
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244,231,207,0.42)';
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.fillText('图鉴随关卡推进自动解锁阅读 · ' + list.length + ' 种含常规 Boss 与 20 个章节 Boss', 240, 826);
    ctx.restore();
  }

  function clip(text, max) {
    if (!text) return '';
    return text.length > max ? text.slice(0, max - 1) + '…' : text;
  }

  /* ---------------- 修炼 / 武器库 ---------------- */

  function metaLayout() {
    var rows = [];
    for (var i = 0; i < 3; i++) {
      rows.push({
        index: i,
        rect: rect(30, 150 + i * 142, 420, 118),
        buy: rect(340, 178 + i * 142, 94, 40)
      });
    }
    return { back: rect(14, 14, 74, 32), rows: rows };
  }

  function drawMeta(ctx, opts) {
    var skin = opts.skin;
    var pal = skin.palette;
    var meta = opts.meta;
    var upgrades = opts.upgrades;
    var lay = metaLayout();
    ctx.save();
    ctx.fillStyle = 'rgba(12,10,8,0.58)';
    ctx.fillRect(0, 0, W, 854);
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.text;
    ctx.font = '700 24px ' + Draw.FONT;
    ctx.fillText('修炼 · 武器库', 240, 70);
    coinBadge(ctx, meta.coins, meta.unlocked);
    button(ctx, lay.back, '返回', pal, { size: 12 });

    for (var i = 0; i < lay.rows.length; i++) {
      var row = lay.rows[i];
      var up = upgrades[i];
      var lv = meta.upgrades[up.id] || 0;
      var maxed = lv >= up.max;
      var cost = maxed ? 0 : up.cost(lv);
      var can = !maxed && meta.coins >= cost;
      var r = row.rect;
      ctx.save();
      Draw.roundRect(ctx, r.x, r.y, r.w, r.h, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.stroke();
      ctx.fillStyle = pal.accent;
      ctx.font = '700 26px ' + Draw.FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(up.glyph, r.x + 18, r.y + 42);
      ctx.fillStyle = pal.text;
      ctx.font = '700 17px ' + Draw.FONT;
      ctx.fillText(up.name + '  Lv.' + lv + ' / ' + up.max, r.x + 60, r.y + 32);
      ctx.fillStyle = 'rgba(244,231,207,0.6)';
      ctx.font = '500 11px ' + Draw.FONT;
      ctx.fillText(up.desc, r.x + 60, r.y + 56);
      ctx.fillStyle = '#ffe3a0';
      ctx.font = '700 13px ' + Draw.FONT;
      ctx.fillText('当前：' + up.effect(lv), r.x + 60, r.y + 80);
      ctx.restore();
      button(ctx, row.buy, maxed ? '已满级' : ('升级 ' + cost), pal, {
        fill: maxed ? 'rgba(255,255,255,0.06)' : (can ? 'rgba(226,179,74,0.9)' : 'rgba(255,255,255,0.10)'),
        color: maxed ? 'rgba(244,231,207,0.4)' : (can ? '#2a1d0c' : 'rgba(244,231,207,0.55)'),
        stroke: can ? '#ffe3a0' : 'rgba(255,255,255,0.25)',
        size: 12
      });
    }

    Draw.roundRect(ctx, 30, 600, 420, 104, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = pal.text;
    ctx.font = '700 12px ' + Draw.FONT;
    ctx.fillText('修炼说明', 46, 622);
    ctx.fillStyle = 'rgba(244,231,207,0.58)';
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.fillText('铜钱来源：每局评分 + 通关奖励；失败也有 40% 关卡奖励。', 46, 642);
    ctx.fillText('升级永久生效，下一局开局即套用；皮肤与关卡进度已写入本地存档。', 46, 658);
    ctx.fillText('历史最高 第 ' + (meta.highest || 1) + ' 关 · 已解锁 ' + (meta.unlocked || 1) + ' · 累计 ' + (meta.runs || 0) + ' 局', 46, 678);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244,231,207,0.45)';
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.fillText('存档 v2 · 旧版皮肤选择自动迁移', 240, 730);
    ctx.fillStyle = 'rgba(244,231,207,0.4)';
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.restore();
  }

  /* ---------------- 道具说明（点击暂停） ---------------- */

  function propInspectLayout() {
    return {
      panel: rect(48, 220, 384, 340),
      close: rect(96, 490, 288, 48)
    };
  }

  function drawPropInspect(ctx, opts) {
    var skin = opts.skin;
    var pal = skin.palette;
    var p = opts.prop;
    var spec = (Config.BUFFS && Config.BUFFS[p.buff]) || {};
    var lay = propInspectLayout();
    var depth = p.slot || 0;
    ctx.save();
    ctx.fillStyle = 'rgba(6,5,4,0.72)';
    ctx.fillRect(0, 0, W, 854);
    Draw.roundRect(ctx, lay.panel.x, lay.panel.y, lay.panel.w, lay.panel.h, 14);
    ctx.fillStyle = 'rgba(28,23,17,0.96)';
    ctx.fill();
    ctx.strokeStyle = pal.accent || '#e2b34a';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = spec.color || '#e2b34a';
    ctx.font = '700 42px ' + Draw.FONT;
    ctx.fillText(spec.glyph || p.glyph || '?', 240, 278);
    ctx.fillStyle = '#f4e7cf';
    ctx.font = '700 24px ' + Draw.FONT;
    ctx.fillText(spec.name || p.buff || '道具', 240, 318);
    ctx.fillStyle = 'rgba(244,231,207,0.78)';
    ctx.font = '500 14px ' + Draw.FONT;
    ctx.fillText(spec.desc || '未知效果', 240, 352);

    ctx.fillStyle = 'rgba(244,231,207,0.48)';
    ctx.font = '500 11px ' + Draw.FONT;
    var sideLabel = (p.side === 'left') ? '左侧 · 广度 / 控场' : '右侧 · 爆发 / 数值';
    ctx.fillText(sideLabel, 240, 388);
    if (depth === 0) {
      ctx.fillText('队首 · 移到正下方即可击碎领取', 240, 414);
    } else {
      ctx.fillText('未来 · 再等 ' + depth + ' 个队首被打碎后轮到', 240, 414);
    }
    var stacks = opts.stacks;
    if (stacks !== undefined && stacks !== null) {
      ctx.fillText('本局已叠 ' + stacks + (spec.max ? ' / ' + spec.max : ''), 240, 438);
    }

    Draw.roundRect(ctx, lay.close.x, lay.close.y, lay.close.w, lay.close.h, 10);
    ctx.fillStyle = 'rgba(226,179,74,0.92)';
    ctx.fill();
    ctx.fillStyle = '#1a1410';
    ctx.font = '700 16px ' + Draw.FONT;
    ctx.fillText('继续战斗', 240, lay.close.cy);
    ctx.restore();
  }

  /* ---------------- 三选一奇遇 ---------------- */

  function perkLayout() {
    var cards = [];
    for (var i = 0; i < 3; i++) cards.push({ index: i, rect: rect(54, 250 + i * 146, 372, 128) });
    return { panel: rect(30, 118, 420, 636), cards: cards };
  }

  function drawPerk(ctx, opts) {
    var skin = opts.skin;
    var pal = skin.palette;
    var options = opts.options || [];
    var lay = perkLayout();
    ctx.save();
    ctx.fillStyle = 'rgba(6,5,4,0.82)';
    ctx.fillRect(0, 0, W, 854);
    Draw.roundRect(ctx, lay.panel.x, lay.panel.y, lay.panel.w, lay.panel.h, 16);
    ctx.fillStyle = 'rgba(28,23,17,0.96)';
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4e7cf';
    ctx.font = '700 26px ' + Draw.FONT;
    ctx.fillText('奇遇 · 三选一', 240, 176);
    ctx.fillStyle = 'rgba(244,231,207,0.55)';
    ctx.font = '500 11px ' + Draw.FONT;
    ctx.fillText('Boss 已破，卷轴展开：选择一条本局词条', 240, 202);

    for (var i = 0; i < lay.cards.length && i < options.length; i++) {
      var card = lay.cards[i];
      var p = options[i];
      var r = card.rect;
      ctx.save();
      Draw.roundRect(ctx, r.x, r.y, r.w, r.h, 10);
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(226,179,74,0.65)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.fillStyle = '#e2b34a';
      ctx.font = '700 34px ' + Draw.FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.glyph, r.x + 30, r.y + 46);
      ctx.fillStyle = '#f4e7cf';
      ctx.font = '700 20px ' + Draw.FONT;
      ctx.fillText(p.name, r.x + 82, r.y + 34);
      ctx.fillStyle = 'rgba(244,231,207,0.68)';
      ctx.font = '500 12px ' + Draw.FONT;
      var words = p.desc;
      ctx.fillText(words, r.x + 82, r.y + 62);
      ctx.fillStyle = 'rgba(244,231,207,0.45)';
      ctx.font = '500 10px ' + Draw.FONT;
      ctx.fillText('点按选择 · 当前 ' + (opts.battle.perks[p.id] || 0) + ' / ' + p.max, r.x + 82, r.y + 88);
      ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244,231,207,0.4)';
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.fillText('选择后战斗继续 · 词条数值可在单测与模拟器中复核', 240, 722);
    ctx.restore();
  }

  /* ---------------- 结算 ---------------- */

  function resultLayout(victory) {
    if (victory) {
      return {
        card: rect(34, 96, 412, 600),
        next: rect(66, 540, 348, 50),
        retry: rect(66, 598, 348, 42),
        home: rect(66, 648, 348, 38)
      };
    }
    return {
      card: rect(28, 80, 424, 700),
      growth: [
        { id: 'ad', rect: rect(52, 438, 376, 38), btn: rect(302, 441, 118, 32) },
        { id: 'member', rect: rect(52, 482, 376, 38), btn: rect(302, 485, 118, 32) },
        { id: 'daily', rect: rect(52, 526, 376, 38), btn: rect(302, 529, 118, 32) }
      ],
      revive: rect(52, 578, 232, 44),
      shard: rect(290, 578, 138, 44),
      retry: rect(52, 630, 376, 38),
      home: rect(52, 676, 376, 36)
    };
  }

  function drawResult(ctx, opts) {
    var battle = opts.battle;
    var skin = opts.skin;
    var pal = skin.palette;
    var victory = battle.phase === 'victory';
    var lay = resultLayout(victory);
    var gain = opts.gain || { coins: opts.coins || 0, gems: 0, shards: 0 };
    var meta = opts.meta || { coins: 0, gems: 0, shards: 0, member: false };
    ctx.save();
    ctx.fillStyle = 'rgba(8,6,5,0.78)';
    ctx.fillRect(0, 0, W, 854);
    var c = lay.card;
    Draw.roundRect(ctx, c.x, c.y, c.w, c.h, 16);
    ctx.fillStyle = 'rgba(24,22,19,0.95)';
    ctx.fill();
    ctx.strokeStyle = victory ? '#e2b34a' : pal.accent;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = victory ? '#ffe3a0' : '#f4e7cf';
    ctx.font = '700 32px ' + Draw.FONT;
    var ending = victory ? opts.ending : null;
    ctx.fillText(ending ? ending.title : (victory ? '守关成功' : '防线告破'), 240, 150);
    ctx.fillStyle = pal.accent;
    ctx.font = '600 12px ' + Draw.FONT;
    var lv = opts.level;
    ctx.fillText((lv ? ('第 ' + lv.id + ' 关 · ' + lv.name) : ('无尽 · 最高 ' + (opts.endlessBest || 0) + ' 波')) +
      ' · 第 ' + battle.wave + ' 波 · ' + Hud.mmss(battle.time), 240, 176);
    if (lv && lv.line) {
      ctx.fillStyle = 'rgba(244,231,207,0.52)';
      ctx.font = '500 10px ' + Draw.FONT;
      ctx.fillText(lv.line, 240, 192);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(70, 204, 340, 1);

    var rows = [
      ['抵达波次', '第 ' + battle.wave + (lv ? ' / ' + lv.waves : '') + ' 波'],
      ['存活时间', Hud.mmss(battle.time)],
      ['击破敌人', String(battle.kills)],
      ['击碎道具', String(battle.propsBroken)],
      ['本局评分', String(battle.score)]
    ];
    for (var i = 0; i < rows.length; i++) {
      var y = 228 + i * 26;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(244,231,207,0.62)';
      ctx.font = '500 12px ' + Draw.FONT;
      ctx.fillText(rows[i][0], 78, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#f4e7cf';
      ctx.font = '700 14px ' + Draw.FONT;
      ctx.fillText(rows[i][1], 402, y);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe3a0';
    ctx.font = '700 22px ' + Draw.FONT;
    ctx.fillText('+铜钱 ' + (gain.coins || 0), 240, 366);
    ctx.font = '600 12px ' + Draw.FONT;
    ctx.fillStyle = 'rgba(244,231,207,0.72)';
    ctx.fillText('+钻石 ' + (gain.gems || 0) + ' · +碎片 ' + (gain.shards || 0) +
      (gain.memberBonus ? ' · 会员加成 +' + gain.memberBonus : ''), 240, 386);
    if (gain.bossFirst) {
      ctx.fillStyle = '#ffd66e';
      ctx.font = '700 11px ' + Draw.FONT;
      ctx.fillText('瓶颈关首通奖赏已入账（铜钱 / 钻石 / 碎片）', 240, 404);
    }

    if (ending) {
      ctx.fillStyle = 'rgba(255,227,160,0.88)';
      ctx.font = '500 11px ' + Draw.FONT;
      for (var ei = 0; ei < ending.lines.length; ei++) {
        ctx.fillText(ending.lines[ei], 240, 424 + ei * 16);
      }
      ctx.fillStyle = '#ffd66e';
      ctx.font = '700 12px ' + Draw.FONT;
      ctx.fillText(ending.hint, 240, 424 + ending.lines.length * 16 + 6);
    }

    if (victory) {
      var hasNext = lv && lv.id < Levels.count();
      var nextLabel = hasNext ? ('下一关 · 第 ' + (lv.id + 1) + ' 关') : '全部通关 · 进入无尽';
      button(ctx, lay.next, nextLabel, pal, {
        fill: 'rgba(226,179,74,0.9)', color: '#2a1d0c', size: 17
      });
      button(ctx, lay.retry, '再打一次', pal, {
        size: 14, fill: 'rgba(255,255,255,0.14)', color: '#f4e7cf', stroke: 'rgba(255,255,255,0.38)'
      });
      button(ctx, lay.home, '返回主界面', pal, {
        size: 13, fill: 'rgba(255,255,255,0.08)', color: 'rgba(244,231,207,0.8)', stroke: 'rgba(255,255,255,0.25)'
      });
    } else {
      // 失败后引导成长：铜钱 / 钻石 / 碎片三条来源，按钮全部真实改存档
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(244,231,207,0.6)';
      ctx.font = '700 11px ' + Draw.FONT;
      ctx.fillText('失败后成长 · 三条来源（存档会立刻写入）', 52, 426);
      var growthRows = [
        { id: 'ad', label: '铜钱 · 看广告 +' + Config.ECONOMY.adCoins, text: opts.adUsed ? '已领取' : '看广告', on: !opts.adUsed },
        { id: 'member', label: '钻石 · 开通会员 +' + Config.ECONOMY.memberCoins + '（结算 +40%）', text: meta.member ? '已开通' : '开通会员', on: !meta.member },
        { id: 'daily', label: '碎片 · 每日免费 +' + Config.ECONOMY.dailyShards + '（含铜钱/钻石）', text: opts.dailyClaimed ? '明日再来' : '免费领取', on: !opts.dailyClaimed }
      ];
      for (var g = 0; g < lay.growth.length; g++) {
        var row = lay.growth[g];
        var info = growthRows[g];
        var rr = row.rect;
        ctx.save();
        Draw.roundRect(ctx, rr.x, rr.y, rr.w, rr.h, 7);
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.18)';
        ctx.stroke();
        ctx.fillStyle = 'rgba(244,231,207,0.78)';
        ctx.font = '500 11px ' + Draw.FONT;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(info.label, rr.x + 12, rr.y + rr.h / 2);
        ctx.restore();
        button(ctx, row.btn, info.text, pal, {
          size: 11,
          fill: info.on ? 'rgba(226,179,74,0.85)' : 'rgba(255,255,255,0.08)',
          color: info.on ? '#2a1d0c' : 'rgba(244,231,207,0.45)',
          stroke: info.on ? '#ffe3a0' : 'rgba(255,255,255,0.2)'
        });
      }
      var canRevive = !battle.reviveUsed;
      button(ctx, lay.revive, canRevive ? '看广告复活（本局 1 次）' : '本局已用过复活', pal, {
        fill: canRevive ? 'rgba(210,161,60,0.9)' : 'rgba(255,255,255,0.08)',
        color: canRevive ? '#2a1d0c' : 'rgba(255,255,255,0.35)',
        stroke: canRevive ? '#ffe3a0' : 'rgba(255,255,255,0.18)', size: 14
      });
      button(ctx, lay.shard, canRevive ? ('碎片复活 ' + Config.ECONOMY.shardReviveCost) : '已复活', pal, {
        fill: canRevive ? 'rgba(127,156,116,0.85)' : 'rgba(255,255,255,0.08)',
        color: canRevive ? '#12200f' : 'rgba(255,255,255,0.35)',
        stroke: canRevive ? '#cfe8c2' : 'rgba(255,255,255,0.18)', size: 12
      });
      button(ctx, lay.retry, '重试本关', pal, {
        size: 14, fill: 'rgba(255,255,255,0.14)', color: '#f4e7cf', stroke: 'rgba(255,255,255,0.38)'
      });
      button(ctx, lay.home, '返回主界面', pal, {
        size: 13, fill: 'rgba(255,255,255,0.08)', color: 'rgba(244,231,207,0.8)', stroke: 'rgba(255,255,255,0.25)'
      });
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244,231,207,0.5)';
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.fillText('余额：铜钱 ' + (meta.coins || 0) + ' · 钻石 ' + (meta.gems || 0) + ' · 碎片 ' + (meta.shards || 0) +
      (meta.member ? ' · 会员' : ''), 240, victory ? 690 : 742);
    ctx.fillStyle = 'rgba(244,231,207,0.4)';
    ctx.font = '500 9px ' + Draw.FONT;
    ctx.fillText('广告位：' + (opts.adLabel || '模拟广告'), 240, victory ? 708 : 760);
    ctx.restore();
  }

  function drawAdOverlay(ctx, opts) {
    ctx.save();
    ctx.fillStyle = 'rgba(6,5,4,0.84)';
    ctx.fillRect(0, 0, W, 854);
    Draw.roundRect(ctx, 76, 324, 328, 200, 14);
    ctx.fillStyle = 'rgba(18,15,12,0.97)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,227,160,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe3a0';
    ctx.font = '700 20px ' + Draw.FONT;
    ctx.fillText('模拟广告播放中…', 240, 376);
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '600 13px ' + Draw.FONT;
    ctx.fillText(opts.placementLabel || '激励视频', 240, 404);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '500 11px ' + Draw.FONT;
    ctx.fillText('占位广告位 ' + (opts.adUnitId || 'adunit-placeholder'), 240, 428);
    var dots = Math.floor(opts.time * 3) % 4;
    ctx.fillStyle = '#ffe3a0';
    for (var i = 0; i < dots; i++) {
      ctx.beginPath();
      ctx.arc(218 + i * 14, 456, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.fillText('真实环境调用 tt.createRewardedVideoAd；看完才发奖励', 240, 496);
    ctx.restore();
  }

  function drawToast(ctx, text, time, skin) {
    if (!text) return;
    var a = Math.min(1, time * 3);
    ctx.save();
    ctx.globalAlpha = a;
    Draw.roundRect(ctx, 108, 700, 264, 36, 8);
    ctx.fillStyle = 'rgba(20,18,14,0.88)';
    ctx.fill();
    ctx.strokeStyle = skin.palette.accent;
    ctx.stroke();
    ctx.fillStyle = '#f6ead0';
    ctx.font = '600 13px ' + Draw.FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 240, 718);
    ctx.restore();
  }

  return {
    drawWorld: drawWorld,
    drawTitle: drawTitle,
    drawLevels: drawLevels,
    drawMeta: drawMeta,
    drawCodex: drawCodex,
    drawPerk: drawPerk,
    drawPropInspect: drawPropInspect,
    drawResult: drawResult,
    drawAdOverlay: drawAdOverlay,
    drawToast: drawToast,
    titleLayout: titleLayout,
    levelsLayout: levelsLayout,
    metaLayout: metaLayout,
    codexLayout: codexLayout,
    perkLayout: perkLayout,
    propInspectLayout: propInspectLayout,
    resultLayout: resultLayout,
    drawProp: drawProp,
    drawSummons: drawSummons,
    drawMonster: drawMonster
  };
}));
