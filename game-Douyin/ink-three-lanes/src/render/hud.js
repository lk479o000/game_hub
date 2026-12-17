/**
 * HUD：波次 / 存活 / 击破 / 六种增益 / 顶部「切换皮肤」/ 调试入口 / 防线告急。
 * 所有坐标基于 480×854 逻辑画布，与皮肤无关（只换配色）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./draw.js'), require('../core/config.js'));
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Hud = factory(root.InkLanes.Draw, root.InkLanes.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Draw, Config) {
  'use strict';

  var W = 480;

  function rect(x, y, w, h) {
    return { x: x, y: y, w: w, h: h, cx: x + w / 2, cy: y + h / 2 };
  }

  function layout() {
    return {
      skinButton: rect(W - 126, 12, 112, 34),
      debugButton: rect(W - 84, 50, 70, 24),
      bossBar: rect(72, 106, 336, 10)
    };
  }

  function mmss(sec) {
    var s = Math.floor(sec);
    return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2);
  }

  function button(ctx, r, label, opts) {
    opts = opts || {};
    ctx.save();
    Draw.roundRect(ctx, r.x, r.y, r.w, r.h, 8);
    ctx.fillStyle = opts.fill || 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = opts.stroke || 'rgba(255,255,255,0.36)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = opts.color || '#fff';
    ctx.font = '600 ' + (opts.size || 12) + 'px ' + Draw.FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, r.cx, r.cy + 0.5);
    ctx.restore();
  }

  function chip(ctx, x, y, id, count, extra, dim) {
    var spec = Config.BUFFS[id];
    var w = 40;
    var h = 23;
    ctx.save();
    Draw.roundRect(ctx, x, y, w, h, 5);
    ctx.fillStyle = dim ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.13)';
    ctx.fill();
    ctx.strokeStyle = dim ? 'rgba(255,255,255,0.14)' : spec.color;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.globalAlpha = dim ? 0.42 : 1;
    ctx.fillStyle = '#fff';
    ctx.font = '700 13px ' + Draw.FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(spec.glyph, x + 7, y + h / 2 + 0.5);
    ctx.font = '600 10px ' + Draw.FONT;
    ctx.textAlign = 'right';
    var label = extra === undefined || extra === null ? '×' + count : extra;
    ctx.fillText(label, x + w - 5, y + h / 2 + 0.5);
    ctx.restore();
  }

  function draw(ctx, battle, skin, opts) {
    opts = opts || {};
    var pal = skin.palette;
    var L = layout();
    var t = opts.time || 0;
    var st = battle.stats();

    ctx.save();
    var g = ctx.createLinearGradient(0, 0, 0, 118);
    g.addColorStop(0, pal.hud);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 118);

    ctx.fillStyle = pal.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.font = '700 21px ' + Draw.FONT;
    var head = opts.level ? ('第 ' + opts.level.id + ' 关 · ' + opts.level.name)
      : (battle.endless ? '无尽 · 第 ' + battle.wave + ' 波' : ('第 ' + battle.wave + ' 波'));
    ctx.fillText(head, 14, 34);

    ctx.globalAlpha = 0.72;
    ctx.font = '500 11px ' + Draw.FONT;
    var extra = battle.adDoubleUntil > battle.time ? ' · 双倍火力 ' + Math.ceil(battle.adDoubleUntil - battle.time) + 's' : '';
    var best = battle.endless && opts.endlessBest ? (' · 最高 ' + opts.endlessBest + ' 波') : '';
    ctx.fillText('第 ' + battle.wave + (opts.level ? '/' + opts.level.waves : '') + ' 波 · 压力 ' + Config.pressure(battle.wave).toFixed(1) + ' HP/s · 存活 ' + mmss(battle.time) + extra + best, 14, 53);
    ctx.globalAlpha = 0.92;
    ctx.font = '600 12px ' + Draw.FONT;
    var budgetLeft = battle.propBudget
      ? ((battle.propBudget.left || 0) + (battle.propBudget.right || 0))
      : 0;
    var budgetHint = battle.propBudget
      ? (' · 余货 ' + budgetLeft)
      : '';
    ctx.fillText('击破 ' + battle.kills + ' · 道具 ' + battle.propsBroken + budgetHint +
      ' · 评分 ' + battle.score + ' · DPS ' + st.dps.toFixed(1), 14, 68);

    // 生效中的增益：左右各最多 4 个，只显示真的拿到过的
    var leftIds = [];
    var rightIds = [];
    for (var oi = 0; oi < Config.BUFF_ORDER.length; oi++) {
      var oid = Config.BUFF_ORDER[oi];
      if ((battle.stacks[oid] || 0) <= 0) continue;
      if (Config.BUFFS[oid].side === 'left') leftIds.push(oid);
      else rightIds.push(oid);
    }
    var i;
    for (i = 0; i < leftIds.length && i < 4; i++) {
      var lid = leftIds[i];
      chip(ctx, 14 + i * 45, 78, lid, battle.stacks[lid], '×' + battle.stacks[lid], false);
    }
    if (!leftIds.length) chip(ctx, 14, 78, 'fen', 0, '0', true);
    for (i = 0; i < rightIds.length && i < 4; i++) {
      var rid = rightIds[i];
      var reel = battle.stacks[rid];
      if (rid === 'bei' && battle.doubleUntil > battle.time) reel = Math.ceil(battle.doubleUntil - battle.time) + 's';
      chip(ctx, W - 54 - i * 45, 78, rid, battle.stacks[rid], String(reel), false);
    }
    if (!rightIds.length) chip(ctx, W - 54, 78, 'bei', 0, '0', true);

    // 控制类计时器 / 外援存活：直接读 battle 的计时器字段
    var controls = [];
    if (battle.spawnFreezeUntil > battle.time) controls.push('止戈 ' + (battle.spawnFreezeUntil - battle.time).toFixed(1) + 's');
    if (battle.slowFieldUntil > battle.time) controls.push('缓阵 ' + (battle.slowFieldUntil - battle.time).toFixed(1) + 's');
    if (battle.summons && battle.summons.length) controls.push('外援 ×' + battle.summons.length);
    if (controls.length) {
      ctx.globalAlpha = 0.8;
      ctx.fillStyle = '#ffe3a0';
      ctx.font = '600 11px ' + Draw.FONT;
      ctx.textAlign = 'left';
      ctx.fillText(controls.join(' · '), 14, 116);
      ctx.globalAlpha = 1;
    }

    button(ctx, L.skinButton, '切换皮肤 · ' + skin.short, {
      fill: 'rgba(255,255,255,0.14)', stroke: 'rgba(255,255,255,0.45)', size: 12
    });
    button(ctx, L.debugButton, opts.debugOpen ? '收起调试' : '调试', {
      fill: 'rgba(255,255,255,0.10)', stroke: 'rgba(255,255,255,0.28)', size: 11
    });

    // Boss 血条
    var boss = null;
    for (i = 0; i < battle.monsters.length; i++) {
      if (battle.monsters[i].boss) boss = battle.monsters[i];
    }
    if (boss) {
      Draw.hpBar(ctx, L.bossBar.x, L.bossBar.y, L.bossBar.w, L.bossBar.h, boss.hp / boss.maxHp, '#c33a2a', 'rgba(0,0,0,0.55)');
      ctx.font = '700 11px ' + Draw.FONT;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(18,14,10,0.8)';
      ctx.strokeText('魔将 ' + Math.ceil(boss.hp) + ' / ' + Math.ceil(boss.maxHp), W / 2, L.bossBar.y + 25);
      ctx.fillStyle = '#ffe3a0';
      ctx.fillText('魔将 ' + Math.ceil(boss.hp) + ' / ' + Math.ceil(boss.maxHp), W / 2, L.bossBar.y + 25);
    }

    // 护盾 / 双倍火力
    if (battle.shieldUntil > battle.time) {
      ctx.font = '700 12px ' + Draw.FONT;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(20,16,12,0.65)';
      ctx.strokeText('护盾 ' + (battle.shieldUntil - battle.time).toFixed(1) + 's', battle.hero.x, 716);
      ctx.fillStyle = '#9fe8d8';
      ctx.fillText('护盾 ' + (battle.shieldUntil - battle.time).toFixed(1) + 's', battle.hero.x, 716);
    }
    var perkIds = Object.keys(battle.perks || {});
    if (perkIds.length) {
      ctx.textAlign = 'right';
      ctx.fillStyle = 'rgba(255,227,160,0.85)';
      ctx.font = '700 11px ' + Draw.FONT;
      ctx.fillText('奇遇 ×' + perkIds.length, W - 14, 104);
    }

    // 防线告急
    var danger = 0;
    for (i = 0; i < battle.monsters.length; i++) {
      var m = battle.monsters[i];
      var pct = (m.y + m.r - 600) / 200;
      if (pct > danger) danger = pct;
    }
    if (danger > 0.18) {
      var pulse = 0.55 + 0.45 * Math.sin(t * 9);
      var dg = ctx.createLinearGradient(0, 700, 0, 854);
      dg.addColorStop(0, 'rgba(170,32,24,0)');
      dg.addColorStop(1, 'rgba(170,32,24,' + (0.24 + danger * 0.2) + ')');
      ctx.fillStyle = dg;
      ctx.fillRect(0, 700, W, 154);
      ctx.globalAlpha = 0.55 + pulse * 0.45;
      ctx.fillStyle = '#ffd0b8';
      ctx.font = '700 15px ' + Draw.FONT;
      ctx.textAlign = 'center';
      ctx.fillText('防线告急', W / 2, 742);
      ctx.globalAlpha = 1;
    }

    // 波次横幅
    if (battle.waveBannerT > 0) {
      var a = Math.min(1, battle.waveBannerT / 0.4);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.textAlign = 'center';
      ctx.fillStyle = pal.text;
      ctx.font = '700 26px ' + Draw.FONT;
      ctx.fillText('第 ' + battle.wave + ' 波', W / 2, 296);
      if (battle.wave % Config.BATTLE.bossEvery === 0) {
        ctx.fillStyle = '#e2b34a';
        ctx.font = '700 15px ' + Draw.FONT;
        var bossLabel = (opts.level && battle.wave >= opts.level.waves && opts.level.bossName)
          ? (opts.level.bossName + ' 降 临') : '魔 将 降 临';
        ctx.fillText(bossLabel, W / 2, 322);
      }
      ctx.restore();
    }

    ctx.restore();
  }

  return { layout: layout, draw: draw, button: button, mmss: mmss };
}));
