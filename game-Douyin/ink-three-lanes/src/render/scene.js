/**
 * 场景装配：背景 → 道具/怪物/子弹/英雄 → 特效 → 判定框 → HUD。
 * 负责把逻辑状态转成各皮肤 painter 的调用，不含任何玩法数值。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./draw.js'), require('../core/shapes.js'), require('./hud.js'), require('./debug.js'), require('./assets.js'));
  } else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Scene = factory(
      root.InkLanes.Draw, root.InkLanes.Shapes, root.InkLanes.Hud, root.InkLanes.DebugPanel, root.InkLanes.Assets
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Draw, Shapes, Hud, DebugPanel, Assets) {
  'use strict';

  var L = Shapes.LAYOUT;

  function rect(x, y, w, h) {
    return { x: x, y: y, w: w, h: h, cx: x + w / 2, cy: y + h / 2 };
  }

  function drawProp(ctx, skin, p, t) {
    var box = Shapes.boxAt('prop', p.x, p.y + Math.sin(t * 2.2 + p.phase) * 2);
    ctx.save();
    if (p.life < 2.2) ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(t * 8));
    if (!Assets.draw(ctx, skin.id, 'prop_' + p.side, box)) skin.prop(ctx, box, p, t);
    ctx.restore();
    if (Assets.enabled && p.flash > 0) {
      Draw.whiteFlashShape(ctx, box, p.flash, function () {
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, box.w * 0.42, box.h * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    // 独立血条（所有皮肤同一尺寸与位置）
    var pct = p.hp / p.maxHp;
    Draw.hpBar(ctx, p.x - 23, p.y - 37, 46, 5, pct, pct > 0.4 ? '#d9a441' : '#c3452f', 'rgba(20,16,12,0.55)');
  }

  function drawMonster(ctx, skin, m, t) {
    var key = m.boss ? 'boss' : 'monster';
    var box = Shapes.boxAt(key, m.x, m.y);
    ctx.save();
    var bitmapKey = m.boss ? 'boss' : 'monster_' + m.type;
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
    if (m.slowT > 0) {
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.strokeStyle = '#8fd8e8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r + 3, 0, Math.PI * 2);
      ctx.stroke();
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

    var i;
    for (i = 0; i < battle.props.length; i++) drawProp(ctx, skin, battle.props[i], t);

    var monsters = battle.monsters.slice().sort(function (a, b) { return a.y - b.y; });
    for (i = 0; i < monsters.length; i++) drawMonster(ctx, skin, monsters[i], t);

    for (i = 0; i < battle.bullets.length; i++) {
      var b = battle.bullets[i];
      var bbox = Shapes.boxAt('bullet', b.x, b.y);
      var tier = b.crit ? 'bullet_thunder' : (b.pierce > 0 || b.dmg >= 9 ? 'bullet_sword' : 'bullet_base');
      if (!Assets.draw(ctx, skin.id, tier, bbox)) skin.bullet(ctx, bbox, b, t);
    }

    var hb = Shapes.boxAt('hero', battle.hero.x, L.heroY);
    if (!Assets.draw(ctx, skin.id, 'hero', hb)) skin.hero(ctx, hb, battle.hero, t);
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

  function titleLayout() {
    var cards = [];
    for (var i = 0; i < 3; i++) cards.push({ index: i, rect: rect(17 + i * 150, 452, 140, 102) });
    return {
      cards: cards,
      start: rect(120, 572, 240, 62)
    };
  }

  function drawTitle(ctx, opts) {
    var skin = opts.skin;
    var t = opts.time;
    if (!opts.skipBackground) skin.drawBackground(ctx, opts.view, null, t);
    var pal = skin.palette;

    // 氛围遮罩，保证文字可读
    var g = ctx.createLinearGradient(0, 40, 0, 460);
    g.addColorStop(0, 'rgba(10,8,6,0.55)');
    g.addColorStop(0.65, 'rgba(10,8,6,0.12)');
    g.addColorStop(1, 'rgba(10,8,6,0.32)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 40, 480, 420);

    // 展示：三只小怪 + 英雄 + 弹道
    var demo = [
      { x: 118, y: 292 + Math.sin(t * 1.8) * 5, type: 'bing', glyph: '兵' },
      { x: 240, y: 254 + Math.sin(t * 1.5 + 2) * 5, type: 'yao', glyph: '妖' },
      { x: 362, y: 298 + Math.sin(t * 1.7 + 4) * 5, type: 'gui', glyph: '鬼' }
    ];
    for (var i = 0; i < demo.length; i++) {
      var m = demo[i];
      var mb = Shapes.boxAt('monster', m.x, m.y);
      skin.monster(ctx, mb, { type: m.type, glyph: m.glyph, phase: i * 1.7, flash: 0 }, t);
    }
    // 弹道（展示升级形态）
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
    var hero = { x: 240, vx: Math.sin(t * 2.2) * 120, recoil: Math.max(0, Math.sin(t * 4.4)), fireFlash: 0.4, flash: 0 };
    skin.hero(ctx, Shapes.boxAt('hero', 240, 404), hero, t);

    // 标题
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = pal.text;
    ctx.font = '700 52px ' + Draw.FONT;
    ctx.fillText('墨守三路', 240, 126);
    ctx.fillStyle = pal.accent;
    ctx.fillRect(150, 162, 180, 2);
    ctx.fillStyle = pal.text;
    ctx.globalAlpha = 0.86;
    ctx.font = '500 13px ' + Draw.FONT;
    ctx.fillText('竖屏三路塔防射击 · 自动开火，只控左右', 240, 186);
    ctx.globalAlpha = 1;
    // 朱砂印
    ctx.fillStyle = pal.accent;
    Draw.roundRect(ctx, 372, 86, 38, 38, 4);
    ctx.fill();
    ctx.fillStyle = '#f6ead0';
    ctx.font = '700 24px ' + Draw.FONT;
    ctx.fillText('守', 391, 106);
    ctx.restore();

    // 皮肤卡片
    var input = opts.input;
    var lay = titleLayout();
    for (var c = 0; c < lay.cards.length; c++) {
      var card = lay.cards[c];
      var sk = opts.skins[c];
      var active = sk.id === skin.id;
      var r = card.rect;
      ctx.save();
      Draw.roundRect(ctx, r.x, r.y, r.w, r.h, 10);
      ctx.fillStyle = active ? 'rgba(255,240,208,0.2)' : 'rgba(16,14,10,0.42)';
      ctx.fill();
      ctx.strokeStyle = active ? pal.accent : 'rgba(255,255,255,0.24)';
      ctx.lineWidth = active ? 2 : 1;
      ctx.stroke();
      // 迷你英雄
      sk.hero(ctx, Shapes.boxAt('hero', r.x + 30, r.y + 54, 0.72), {
        vx: 0, recoil: 0, fireFlash: 0, flash: 0
      }, t);
      ctx.fillStyle = pal.text;
      ctx.font = '700 13px ' + Draw.FONT;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(sk.name, r.x + 56, r.y + 30);
      ctx.globalAlpha = 0.6;
      ctx.font = '500 10px ' + Draw.FONT;
      ctx.fillText(sk.subtitle, r.x + 56, r.y + 48);
      ctx.globalAlpha = 1;
      if (active) {
        ctx.fillStyle = pal.accent;
        ctx.font = '700 10px ' + Draw.FONT;
        ctx.textAlign = 'right';
        ctx.fillText('使用中', r.x + r.w - 10, r.y + 14);
      }
      ctx.restore();
    }

    // 开始按钮
    var start = lay.start;
    var pulse = 0.5 + 0.5 * Math.sin(t * 3);
    ctx.save();
    Draw.roundRect(ctx, start.x, start.y, start.w, start.h, 12);
    ctx.fillStyle = pal.accent;
    ctx.globalAlpha = 0.86 + pulse * 0.14;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff8e8';
    ctx.font = '700 24px ' + Draw.FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('开始守关', start.cx, start.cy);
    ctx.restore();

    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.text;
    ctx.globalAlpha = 0.72;
    ctx.font = '500 12px ' + Draw.FONT;
    ctx.fillText('左右滑动 / 拖拽移动 · 自动无冷却开火', 240, 660);
    ctx.fillText('中路清怪，抓住空档去两侧击碎印章与宝箱', 240, 682);
    ctx.globalAlpha = 0.45;
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.fillText('v1.0 · 三套原创国风皮肤 · ' + (opts.adLabel || '模拟广告'), 240, 832);
    ctx.restore();
  }

  function resultLayout() {
    return {
      card: rect(34, 168, 412, 520),
      revive: rect(66, 470, 348, 56),
      restart: rect(66, 540, 348, 50),
      skin: rect(150, 604, 180, 34)
    };
  }

  function drawResult(ctx, opts) {
    var battle = opts.battle;
    var skin = opts.skin;
    var pal = skin.palette;
    var lay = resultLayout();
    ctx.save();
    ctx.fillStyle = 'rgba(8,6,5,0.62)';
    ctx.fillRect(0, 0, 480, 854);
    var c = lay.card;
    Draw.roundRect(ctx, c.x, c.y, c.w, c.h, 16);
    ctx.fillStyle = 'rgba(24,22,19,0.94)';
    ctx.fill();
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f4e7cf';
    ctx.font = '700 34px ' + Draw.FONT;
    ctx.fillText('防线告破', 240, 226);
    ctx.fillStyle = pal.accent;
    ctx.font = '600 12px ' + Draw.FONT;
    ctx.fillText('第 ' + battle.wave + ' 波 · ' + Hud.mmss(battle.time), 240, 250);

    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(70, 268, 340, 1);

    var rows = [
      ['抵达波次', '第 ' + battle.wave + ' 波'],
      ['存活时间', Hud.mmss(battle.time)],
      ['击破敌人', String(battle.kills)],
      ['击碎道具', String(battle.propsBroken)],
      ['本局评分', String(battle.score)]
    ];
    for (var i = 0; i < rows.length; i++) {
      var y = 300 + i * 30;
      ctx.textAlign = 'left';
      ctx.fillStyle = 'rgba(244,231,207,0.62)';
      ctx.font = '500 12px ' + Draw.FONT;
      ctx.fillText(rows[i][0], 78, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#f4e7cf';
      ctx.font = '700 14px ' + Draw.FONT;
      ctx.fillText(rows[i][1], 402, y);
    }

    // 增益留存
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(244,231,207,0.55)';
    ctx.font = '500 11px ' + Draw.FONT;
    ctx.fillText('本局成长', 240, 438);
    var order = ['fen', 'ji', 'han', 'bei', 'bao', 'po'];
    for (var k = 0; k < order.length; k++) {
      var n = battle.stacks[order[k]] || 0;
      var x = 88 + k * 52;
      ctx.save();
      Draw.roundRect(ctx, x - 21, 446, 42, 20, 4);
      ctx.fillStyle = n ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.05)';
      ctx.fill();
      ctx.fillStyle = n ? '#f4e7cf' : 'rgba(244,231,207,0.3)';
      ctx.font = '600 11px ' + Draw.FONT;
      ctx.textAlign = 'center';
      ctx.fillText(order[k] === 'fen' ? '分' + n : order[k] === 'ji' ? '疾' + n : order[k] === 'han' ? '寒' + n
        : order[k] === 'bei' ? '倍' + n : order[k] === 'bao' ? '暴' + n : '破' + n, x, 456);
      ctx.restore();
    }

    // 复活按钮
    var rv = lay.revive;
    var canRevive = !battle.reviveUsed;
    Draw.roundRect(ctx, rv.x, rv.y, rv.w, rv.h, 10);
    ctx.fillStyle = canRevive ? 'rgba(210,161,60,0.9)' : 'rgba(255,255,255,0.08)';
    ctx.fill();
    ctx.strokeStyle = canRevive ? '#ffe3a0' : 'rgba(255,255,255,0.18)';
    ctx.stroke();
    ctx.fillStyle = canRevive ? '#2a1d0c' : 'rgba(255,255,255,0.35)';
    ctx.font = '700 17px ' + Draw.FONT;
    ctx.textAlign = 'center';
    ctx.fillText(canRevive ? '看广告复活（本局 1 次）' : '本局已用过复活', 240, rv.y + 34);

    var rs = lay.restart;
    Draw.roundRect(ctx, rs.x, rs.y, rs.w, rs.h, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.stroke();
    ctx.fillStyle = '#f4e7cf';
    ctx.font = '700 17px ' + Draw.FONT;
    ctx.fillText('再来一局', 240, rs.y + 30);

    var sk = lay.skin;
    Draw.roundRect(ctx, sk.x, sk.y, sk.w, sk.h, 8);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();
    ctx.fillStyle = 'rgba(244,231,207,0.8)';
    ctx.font = '600 12px ' + Draw.FONT;
    ctx.fillText('切换皮肤 · ' + skin.short, sk.cx, sk.cy + 1);

    ctx.fillStyle = 'rgba(244,231,207,0.45)';
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.fillText('广告位：' + (opts.adLabel || '模拟广告（adunit-placeholder）'), 240, 664);
    ctx.restore();
  }

  function drawAdOverlay(ctx, opts) {
    ctx.save();
    ctx.fillStyle = 'rgba(6,5,4,0.82)';
    ctx.fillRect(0, 0, 480, 854);
    Draw.roundRect(ctx, 86, 330, 308, 190, 14);
    ctx.fillStyle = 'rgba(18,15,12,0.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,227,160,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe3a0';
    ctx.font = '700 20px ' + Draw.FONT;
    ctx.fillText('模拟广告播放中…', 240, 386);
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '500 12px ' + Draw.FONT;
    ctx.fillText('占位广告位 ' + (opts.adUnitId || 'adunit-placeholder'), 240, 414);
    var dots = Math.floor(opts.time * 3) % 4;
    ctx.fillStyle = '#ffe3a0';
    for (var i = 0; i < dots; i++) {
      ctx.beginPath();
      ctx.arc(218 + i * 14, 444, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.fillText('真实环境会调用 tt.createRewardedVideoAd；看完才发奖励', 240, 486);
    ctx.restore();
  }

  function drawToast(ctx, text, time, skin) {
    if (!text) return;
    var a = Math.min(1, time * 3);
    ctx.save();
    ctx.globalAlpha = a;
    Draw.roundRect(ctx, 118, 132, 244, 34, 8);
    ctx.fillStyle = 'rgba(20,18,14,0.82)';
    ctx.fill();
    ctx.strokeStyle = skin.palette.accent;
    ctx.stroke();
    ctx.fillStyle = '#f6ead0';
    ctx.font = '600 13px ' + Draw.FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 240, 149);
    ctx.restore();
  }

  return {
    drawWorld: drawWorld,
    drawTitle: drawTitle,
    drawResult: drawResult,
    drawAdOverlay: drawAdOverlay,
    drawToast: drawToast,
    titleLayout: titleLayout,
    resultLayout: resultLayout,
    drawProp: drawProp,
    drawMonster: drawMonster
  };
}));
