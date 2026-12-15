/**
 * HUD / 章节选关 / 升级面板 / 结算 / 弹窗。只读取游戏状态，点击热区通过 this.buttons 交给 app。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('../core/config.js'), require('../core/economy.js'),
      require('../core/levels.js'), require('./geom.js')
    );
  } else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.HUD = factory(
      root.SlapStorm.Config, root.SlapStorm.Economy, root.SlapStorm.Levels, root.SlapStorm.Geom
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (CONFIG, Economy, Levels, Geom) {
  'use strict';

  var FONT = '"PingFang SC", "Noto Sans CJK SC", "Microsoft YaHei", system-ui, sans-serif';
  var GOLD = '#ffcf5c';

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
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

  function hexToRgb(hex) {
    var h = String(hex || '#ffffff').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    return {
      r: parseInt(h.slice(0, 2), 16) || 255,
      g: parseInt(h.slice(2, 4), 16) || 255,
      b: parseInt(h.slice(4, 6), 16) || 255
    };
  }

  function rgba(hex, a) {
    var c = hexToRgb(hex);
    return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')';
  }

  function HUD(platform, layout) {
    this.ctx = platform.ctx;
    this.platform = platform;
    this.layout = layout;
    this.buttons = [];
    this.toastRects = [];
  }

  HUD.prototype.resize = function (layout) {
    this.layout = layout;
  };

  HUD.prototype.text = function (text, x, y, size, color, align, weight) {
    var ctx = this.ctx;
    // 小屏上不要把标注压到不可读；画布按 CSS 像素绘制，最小字号 8.5px。
    if (size < 8.5) size = 8.5;
    ctx.font = (weight || 400) + ' ' + size + 'px ' + FONT;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  };

  HUD.prototype.hit = function (id, x, y, w, h, disabled, action, data) {
    this.buttons.push({
      id: id,
      x: x,
      y: y,
      w: w,
      h: h,
      disabled: !!disabled,
      action: action,
      data: data === undefined ? null : data
    });
  };

  HUD.prototype.panelBg = function (x, y, w, h, r, topColor, bottomColor) {
    var ctx = this.ctx;
    var g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, topColor || 'rgba(26,32,54,0.94)');
    g.addColorStop(1, bottomColor || 'rgba(10,14,28,0.96)');
    ctx.fillStyle = g;
    roundRect(ctx, x, y, w, h, r);
    ctx.fill();
    ctx.strokeStyle = 'rgba(180,200,255,0.13)';
    ctx.lineWidth = 1;
    ctx.stroke();
  };

  HUD.prototype.stars = function (x, y, count, size, align) {
    var ctx = this.ctx;
    var gap = size * 1.35;
    var start = align === 'center' ? x - gap : (align === 'right' ? x - gap * 2 : x);
    for (var i = 0; i < 3; i++) {
      var on = i < count;
      this.text('★', start + i * gap, y, size, on ? '#ffd45e' : 'rgba(150,160,190,0.28)', 'center', 700);
    }
    return gap * 3;
  };

  /* ------------------------------------------------------------------ *
   * 顶部 HUD
   * ------------------------------------------------------------------ */

  HUD.prototype.renderTop = function (game, state) {
    var ctx = this.ctx;
    var L = this.layout;
    var box = L.hud.gold;
    this.toastRects = [];

    // 顶部遮罩：避免游戏世界里的巴掌 / 粒子穿透到 HUD 文字上
    var mask = ctx.createLinearGradient(0, 0, 0, L.arena.y);
    mask.addColorStop(0, 'rgba(6,8,18,0.94)');
    mask.addColorStop(0.68, 'rgba(6,8,18,0.78)');
    mask.addColorStop(1, 'rgba(6,8,18,0)');
    ctx.fillStyle = mask;
    ctx.fillRect(0, 0, L.width, L.arena.y);

    var g = ctx.createLinearGradient(box.x, box.y, box.x + box.w, box.y + box.h);
    g.addColorStop(0, 'rgba(48,42,36,0.94)');
    g.addColorStop(1, 'rgba(24,22,30,0.94)');
    ctx.fillStyle = g;
    roundRect(ctx, box.x, box.y, box.w, box.h, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,207,92,0.5)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    var cx = box.x + 20;
    var cy = box.y + 17;
    var coin = ctx.createRadialGradient(cx - 3, cy - 3, 1, cx, cy, 11);
    coin.addColorStop(0, '#fff4b8');
    coin.addColorStop(0.5, '#ffd45e');
    coin.addColorStop(1, '#c98213');
    ctx.fillStyle = coin;
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,0,0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    this.text('$', cx, cy + 0.5, 11, '#7a4a05', 'center', 800);

    this.text(Economy.formatNumber(game.gold), box.x + 36, box.y + 15, 19, '#ffe7a6', 'left', 800);
    this.text('每秒 +' + Economy.formatRate(game.rate), box.x + 36, box.y + 32, 9.5, 'rgba(255,225,180,0.65)', 'left', 500);

    var a = L.hud.actions;
    var specs = [
      { id: 'open:achievements', label: '勋', action: 'open', data: 'open:achievements' },
      { id: 'mute', label: state.mute ? '静' : '音', action: 'mute', data: null },
      { id: 'open:pause', label: '停', action: 'open', data: 'open:pause' }
    ];
    for (var i = 0; i < specs.length; i++) {
      var x = L.width - a.right - (specs.length - i) * a.size - (specs.length - 1 - i) * a.gap;
      this.drawIconButton(x, a.y, a.size, specs[i].label, specs[i].id, specs[i].action, specs[i].data);
    }

    if (game.mode === 'level' && game.level) this.renderLevelBar(game, state);

    var c = L.hud.combo;
    var pct = game.combo > 0 ? Math.max(0, Math.min(1, game.comboTimer / CONFIG.combo.window)) : 0;
    ctx.fillStyle = 'rgba(18,18,32,0.6)';
    roundRect(ctx, c.x, c.y, c.w, c.h, 6);
    ctx.fill();
    if (game.combo > 0) {
      var cg = ctx.createLinearGradient(c.x, c.y, c.x + c.w, c.y);
      cg.addColorStop(0, 'rgba(255,140,90,0.85)');
      cg.addColorStop(0.55, 'rgba(255,105,160,0.9)');
      cg.addColorStop(1, 'rgba(150,120,255,0.9)');
      ctx.fillStyle = cg;
      roundRect(ctx, c.x, c.y, Math.max(6, c.w * pct), c.h, 6);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(140,160,200,0.16)';
      roundRect(ctx, c.x, c.y, c.w, c.h, 6);
      ctx.fill();
    }
    var comboText = game.combo > 0
      ? '连击 x' + game.combo + '  ·  金币 x' + game.comboMultiplier().toFixed(2) +
        (game.combo >= CONFIG.crit.comboThreshold ? '  ·  暴击率 +10%' : '')
      : '连续拍扁小人，金币倍率会上涨';
    this.text(comboText, c.x + 8, c.y + c.h / 2 + 0.5, 9.5, game.combo > 0 ? '#fff1d6' : 'rgba(190,205,235,0.65)', 'left', 600);

    if (game.combo >= 10) {
      var badge = Math.min(1, game.combo / 40);
      ctx.fillStyle = 'rgba(255,120,160,' + (0.12 + badge * 0.15) + ')';
      ctx.beginPath();
      ctx.arc(c.x + c.w - 16, c.y - 2, 15 + badge * 3, 0, Math.PI * 2);
      ctx.fill();
      this.text('x' + game.combo, c.x + c.w - 16, c.y - 1, 10, '#ffd9e6', 'center', 800);
    }
  };

  HUD.prototype.renderLevelBar = function (game, state) {
    var ctx = this.ctx;
    var L = this.layout;
    var b = L.hud.level;
    var lv = game.level;
    var boss = game.boss;
    var goal = lv.goal;
    var target = game.goalTarget();
    var progress = goal.type === 'kills' ? game.goalProgress : game.levelGold;
    var pct = target > 0 ? Math.max(0, Math.min(1, progress / target)) : 0;
    var timeLeft = Math.max(0, game.levelDuration - game.levelTime);

    ctx.fillStyle = 'rgba(14,16,30,0.78)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fill();
    ctx.strokeStyle = lv.kind === 'boss' ? 'rgba(255,120,140,0.45)' : 'rgba(170,190,240,0.2)';
    ctx.lineWidth = 1;
    ctx.stroke();

    var kindText = lv.kind === 'boss' ? 'BOSS' : (lv.kind === 'challenge' ? '限时' : '常规');
    this.text('第 ' + lv.id + ' 关 · ' + lv.name, b.x + 8, b.y + 9, 9.5, '#eef3ff', 'left', 700);
    this.text(kindText, b.x + 8, b.y + 20, 7.5,
      lv.kind === 'boss' ? '#ff9fb0' : (lv.kind === 'challenge' ? '#ffd37a' : '#9fd8ff'), 'left', 600);

    var sec = Math.ceil(timeLeft);
    var timeColor = sec <= 8 ? '#ff8fa8' : '#d9e4ff';
    this.text(('0' + Math.floor(sec / 60)).slice(-2) + ':' + ('0' + (sec % 60)).slice(-2),
      b.x + b.w - 8, b.y + 9, 11, timeColor, 'right', 800);

    var goalText;
    if (goal.type === 'boss') {
      var hp = boss ? boss.hp : 0;
      var maxHp = boss ? boss.maxHp : target;
      goalText = boss ? 'BOSS ' + Math.ceil(hp) + ' / ' + maxHp : 'BOSS 已击破';
      pct = boss ? Math.max(0, Math.min(1, hp / maxHp)) : 1;
    } else if (goal.type === 'gold') {
      goalText = '金币 ' + Economy.formatNumber(progress) + ' / ' + Economy.formatNumber(target);
    } else {
      goalText = '拍扁 ' + progress + ' / ' + target;
    }
    this.text(goalText, b.x + b.w - 8, b.y + 20, 7.5, 'rgba(200,214,240,0.75)', 'right', 500);

    var barX = b.x + 62;
    var barW = b.w - 156;
    if (barW > 20) {
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      roundRect(ctx, barX, b.y + 15, barW, 4, 2);
      ctx.fill();
      var gg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      if (goal.type === 'boss') {
        gg.addColorStop(0, '#ff7f9f');
        gg.addColorStop(1, '#ffc25e');
      } else if (lv.kind === 'challenge') {
        gg.addColorStop(0, '#ffd37a');
        gg.addColorStop(1, '#7fffe0');
      } else {
        gg.addColorStop(0, '#7fc8ff');
        gg.addColorStop(1, '#b795ff');
      }
      ctx.fillStyle = gg;
      roundRect(ctx, barX, b.y + 15, Math.max(3, barW * pct), 4, 2);
      ctx.fill();
    }
  };

  HUD.prototype.renderEnergy = function (game) {
    var ctx = this.ctx;
    var L = this.layout;
    var n = CONFIG.manual.maxEnergy;
    var gap = 13;
    var x = L.width - 14 - n * gap - 26;
    var y = L.arena.y + 10;
    for (var i = 0; i < n; i++) {
      var filled = i < Math.floor(game.manualEnergy);
      var px = x + i * gap;
      ctx.fillStyle = filled ? 'rgba(127,255,224,0.85)' : 'rgba(120,140,180,0.22)';
      ctx.beginPath();
      ctx.arc(px, y, 4, 0, Math.PI * 2);
      ctx.fill();
      if (filled) {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.arc(px - 1, y - 1, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    this.text('掌力', x + n * gap + 1, y, 7.5, 'rgba(170,210,220,0.7)', 'left', 600);
  };

  HUD.prototype.drawIconButton = function (x, y, size, label, id, action, data) {
    var ctx = this.ctx;
    var g = ctx.createLinearGradient(x, y, x, y + size);
    g.addColorStop(0, 'rgba(42,48,72,0.92)');
    g.addColorStop(1, 'rgba(20,24,40,0.92)');
    ctx.fillStyle = g;
    roundRect(ctx, x, y, size, size, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(170,190,240,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
    this.text(label, x + size / 2, y + size / 2 + 0.5, 15, '#e8eeff', 'center', 700);
    this.hit(id, x - 2, y - 2, size + 4, size + 4, false, action, data);
  };

  /* ------------------------------------------------------------------ *
   * 升级面板
   * ------------------------------------------------------------------ */

  HUD.prototype.renderPanel = function (game, state) {
    var ctx = this.ctx;
    var L = this.layout;
    var P = L.panel;

    var bg = ctx.createLinearGradient(0, P.y, 0, P.y + P.h);
    bg.addColorStop(0, 'rgba(22,27,48,0.97)');
    bg.addColorStop(0.5, 'rgba(14,18,34,0.98)');
    bg.addColorStop(1, 'rgba(8,10,22,0.99)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(0, P.y + 18);
    ctx.quadraticCurveTo(0, P.y, 18, P.y);
    ctx.lineTo(L.width - 18, P.y);
    ctx.quadraticCurveTo(L.width, P.y, L.width, P.y + 18);
    ctx.lineTo(L.width, L.height);
    ctx.lineTo(0, L.height);
    ctx.closePath();
    ctx.fill();

    var topLine = ctx.createLinearGradient(0, 0, L.width, 0);
    topLine.addColorStop(0, 'rgba(255,150,190,0)');
    topLine.addColorStop(0.5, 'rgba(255,180,210,0.55)');
    topLine.addColorStop(1, 'rgba(255,150,190,0)');
    ctx.strokeStyle = topLine;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, P.y + 0.5);
    ctx.lineTo(L.width, P.y + 0.5);
    ctx.stroke();

    this.text('升级', 12, P.y + 15, 13, '#f1f5ff', 'left', 800);
    this.text('点击购买 · 长按连升', 51, P.y + 15, 9, 'rgba(160,178,215,0.7)', 'left', 500);
    this.text('金币 ' + Economy.formatNumber(game.gold), L.width - 12, P.y + 15, 9.5, GOLD, 'right', 700);

    for (var i = 0; i < Economy.ORDER.length; i++) {
      this.renderUpgradeRow(game, state, Economy.ORDER[i], i);
    }
  };

  HUD.prototype.renderUpgradeRow = function (game, state, key, index) {
    var ctx = this.ctx;
    var L = this.layout;
    var def = Economy.get(key);
    var level = game.upgrades[key];
    var maxed = Economy.isMax(key, level);
    var price = Economy.cost(key, level);
    var can = game.gold >= price && !maxed;
    var r = Geom.rowRect(L, index);
    var pressed = state.pressedId === 'buy:' + key;

    ctx.save();
    if (pressed) {
      ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
      ctx.scale(0.985, 0.985);
      ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2));
    }

    var bg = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
    if (maxed) {
      bg.addColorStop(0, 'rgba(40,42,52,0.7)');
      bg.addColorStop(1, 'rgba(22,24,34,0.72)');
    } else if (can) {
      bg.addColorStop(0, rgba(def.tone, 0.17));
      bg.addColorStop(1, 'rgba(22,27,44,0.9)');
    } else {
      bg.addColorStop(0, 'rgba(32,38,58,0.62)');
      bg.addColorStop(1, 'rgba(17,21,36,0.72)');
    }
    ctx.fillStyle = bg;
    roundRect(ctx, r.x, r.y, r.w, r.h, 11);
    ctx.fill();
    ctx.strokeStyle = can ? rgba(def.tone, 0.55) : (maxed ? 'rgba(160,165,180,0.16)' : 'rgba(120,140,190,0.18)');
    ctx.lineWidth = can ? 1.4 : 1;
    ctx.stroke();

    var ir = Math.min(15, r.h * 0.34);
    var icx = r.x + 10 + ir;
    var icy = r.y + r.h / 2;
    ctx.fillStyle = rgba(def.tone, can ? 0.26 : 0.13);
    ctx.beginPath();
    ctx.arc(icx, icy, ir, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(def.tone, can ? 0.7 : 0.3);
    ctx.lineWidth = 1;
    ctx.stroke();
    this.text(def.icon, icx, icy + 0.5, ir * 0.95, can ? def.tone : 'rgba(200,210,235,0.55)', 'center', 800);

    var tx = icx + ir + 8;
    this.text(def.name, tx, r.y + r.h * 0.36, 11.5, maxed ? 'rgba(210,215,230,0.65)' : '#eef3ff', 'left', 700);
    this.text('Lv.' + level, tx + 76, r.y + r.h * 0.36, 9, maxed ? 'rgba(200,200,210,0.5)' : rgba(def.tone, 0.95), 'left', 700);
    this.text(maxed ? '已达到最高等级' : def.effect(level) + '  →  ' + def.nextEffect(level),
      tx, r.y + r.h * 0.7, 9, maxed ? 'rgba(170,175,190,0.45)' : 'rgba(168,184,220,0.78)', 'left', 500);

    var bw = 78;
    var bh = Math.max(28, r.h - 12);
    var bx = r.x + r.w - bw - 7;
    var by = r.y + (r.h - bh) / 2;
    var pg = ctx.createLinearGradient(bx, by, bx, by + bh);
    if (maxed) {
      pg.addColorStop(0, 'rgba(58,60,72,0.9)');
      pg.addColorStop(1, 'rgba(34,36,46,0.9)');
    } else if (can) {
      pg.addColorStop(0, '#ffe28a');
      pg.addColorStop(0.5, '#ffc94e');
      pg.addColorStop(1, '#e8a326');
    } else {
      pg.addColorStop(0, 'rgba(66,72,92,0.85)');
      pg.addColorStop(1, 'rgba(38,42,58,0.9)');
    }
    ctx.fillStyle = pg;
    roundRect(ctx, bx, by, bw, bh, 9);
    ctx.fill();
    if (can) {
      ctx.strokeStyle = 'rgba(255,245,200,' + (0.4 + 0.3 * Math.sin((state.time || 0) * 5 + index)) + ')';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    if (maxed) {
      this.text('已满级', bx + bw / 2, by + bh / 2 + 0.5, 10, 'rgba(220,225,240,0.6)', 'center', 700);
    } else {
      ctx.fillStyle = can ? 'rgba(120,72,0,0.75)' : 'rgba(210,220,245,0.45)';
      ctx.beginPath();
      ctx.arc(bx + 14, by + bh / 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = can ? 'rgba(120,72,0,0.6)' : 'rgba(210,220,245,0.3)';
      ctx.lineWidth = 1;
      ctx.stroke();
      this.text(Economy.formatNumber(price), bx + 23, by + bh / 2 + 0.5, 12, can ? '#5b3200' : 'rgba(210,220,245,0.5)', 'left', 800);
    }

    var flash = state.flash && state.flash[key];
    if (flash > 0) {
      ctx.fillStyle = 'rgba(150,255,210,' + Math.min(0.32, flash * 0.9) + ')';
      roundRect(ctx, r.x, r.y, r.w, r.h, 11);
      ctx.fill();
    }
    ctx.restore();

    this.hit('buy:' + key, r.x, r.y, r.w, r.h, !can, 'buy', key);
  };

  /* ------------------------------------------------------------------ *
   * 标题 / 章节选关
   * ------------------------------------------------------------------ */

  HUD.prototype.renderTitle = function (game, state) {
    var ctx = this.ctx;
    var L = this.layout;
    var W = L.width;
    var H = L.height;

    var dim = ctx.createLinearGradient(0, 0, 0, H);
    dim.addColorStop(0, 'rgba(5,7,18,0.82)');
    dim.addColorStop(0.28, 'rgba(6,8,20,0.28)');
    dim.addColorStop(0.62, 'rgba(6,6,18,0.36)');
    dim.addColorStop(1, 'rgba(4,4,12,0.9)');
    ctx.fillStyle = dim;
    ctx.fillRect(0, 0, W, H);

    var top = L.safeTop + 34;
    this.text('巴 掌 风 暴', W / 2, top + 8, Math.min(36, W * 0.096), '#fff4dc', 'center', 900);
    this.text('P A L M   S T O R M', W / 2, top + 36, 9, 'rgba(255,205,150,0.8)', 'center', 600);
    this.text('拍扁小人 · 金币滚雪球', W / 2, top + 56, 10.5, 'rgba(225,230,250,0.82)', 'center', 500);

    this.text('最高连击 ' + game.stats.bestCombo + '   ·   累计拍扁 ' + Economy.formatNumber(game.stats.kills) +
      '   ·   星星 ' + game.starsTotal() + '/45',
      W / 2, top + 78, 8.5, 'rgba(200,212,240,0.55)', 'center', 500);

    var cardW = Math.min(W - 24, 358);
    var cardH = Math.min(306, Math.max(238, H * 0.36));
    var cardX = (W - cardW) / 2;
    var cardY = H - L.safeBottom - cardH - 18;
    var card = ctx.createLinearGradient(cardX, cardY, cardX, cardY + cardH);
    card.addColorStop(0, 'rgba(28,33,56,0.9)');
    card.addColorStop(1, 'rgba(9,11,24,0.94)');
    ctx.fillStyle = card;
    roundRect(ctx, cardX, cardY, cardW, cardH, 20);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,190,210,0.22)';
    ctx.lineWidth = 1.1;
    ctx.stroke();

    this.text('三 步 开 拍', cardX + 18, cardY + 22, 11, 'rgba(255,220,180,0.9)', 'left', 700);

    var steps = [
      { n: '1', title: '自动巴巴掌打底', sub: '每 1 秒一只，拍扁小人换金币' },
      { n: '2', title: '点按 / 长按补掌', sub: '轻掌 1 格掌力，重掌 2 格带暴击' },
      { n: '3', title: '15 关战役', sub: '常规 / 限时 / Boss，星级解锁皮肤' }
    ];
    var sy = cardY + 44;
    for (var i = 0; i < steps.length; i++) {
      var cy = sy + i * 43;
      ctx.fillStyle = 'rgba(255,170,200,0.12)';
      ctx.beginPath();
      ctx.arc(cardX + 30, cy + 12, 12, 0, Math.PI * 2);
      ctx.fill();
      this.text(steps[i].n, cardX + 30, cy + 12.5, 11, '#ffbcd2', 'center', 800);
      this.text(steps[i].title, cardX + 50, cy + 5, 10.5, '#f2f5ff', 'left', 700);
      this.text(steps[i].sub, cardX + 50, cy + 21, 8.5, 'rgba(174,190,222,0.68)', 'left', 500);
    }

    var bw = cardW - 36;
    var bh = 48;
    var bx = cardX + 18;
    var by = cardY + cardH - bh - 16;
    var pulse = 0.5 + 0.5 * Math.sin((state.time || 0) * 3);
    ctx.save();
    ctx.shadowColor = 'rgba(255,120,170,0.45)';
    ctx.shadowBlur = 16 + pulse * 10;
    var g = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    g.addColorStop(0, '#ff9fbe');
    g.addColorStop(0.55, '#ff7fa9');
    g.addColorStop(1, '#ffc25e');
    ctx.fillStyle = g;
    roundRect(ctx, bx, by, bw, bh, 24);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,245,220,0.75)';
    ctx.lineWidth = 1.3;
    roundRect(ctx, bx, by, bw, bh, 24);
    ctx.stroke();
    this.text('进 入 战 役', W / 2, by + bh / 2 + 1, 15, '#3b1522', 'center', 900);
    this.text('已通关 ' + game.stats.clears + ' / ' + Levels.count + ' 关', W / 2, by - 10, 8.5,
      'rgba(220,228,250,0.6)', 'center', 500);

    this.hit('start', bx, by, bw, bh, false, 'start', null);
  };

  HUD.prototype.renderLevels = function (game, state) {
    var ctx = this.ctx;
    var L = this.layout;
    var W = L.width;
    var H = L.height;
    var top = L.safeTop + 10;
    var bottom = H - L.safeBottom - 10;

    var bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, 'rgba(7,9,20,0.93)');
    bg.addColorStop(0.5, 'rgba(10,12,26,0.9)');
    bg.addColorStop(1, 'rgba(6,6,16,0.95)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 返回标题
    this.drawIconButton(10, top + 2, 40, '‹', 'backTitle', 'backTitle', null);
    this.text('巴 掌 战 役', W / 2, top + 13, 18, '#fff2dc', 'center', 900);
    this.text('5 章 · 15 关 · 星星 ' + game.starsTotal() + ' / 45', W / 2, top + 34, 9,
      'rgba(205,218,245,0.62)', 'center', 500);

    // 金币
    var chipW = 96;
    var chipX = W - chipW - 10;
    ctx.fillStyle = 'rgba(46,40,32,0.9)';
    roundRect(ctx, chipX, top + 2, chipW, 30, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,207,92,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffd45e';
    ctx.beginPath();
    ctx.arc(chipX + 15, top + 17, 7, 0, Math.PI * 2);
    ctx.fill();
    this.text(Economy.formatNumber(game.gold), chipX + 27, top + 17, 12, '#ffe7a6', 'left', 800);

    var listTop = top + 50;
    var gap = 7;
    var listBottom = bottom - 56;
    var blockH = (listBottom - listTop - gap * (Levels.CHAPTERS.length - 1)) / Levels.CHAPTERS.length;
    var unlocked = game.progress.unlocked;

    for (var c = 0; c < Levels.CHAPTERS.length; c++) {
      var chapter = Levels.CHAPTERS[c];
      var by = listTop + c * (blockH + gap);
      ctx.fillStyle = 'rgba(22,27,46,0.86)';
      roundRect(ctx, 10, by, W - 20, blockH, 14);
      ctx.fill();
      ctx.strokeStyle = rgba(chapter.tone, 0.28);
      ctx.lineWidth = 1;
      ctx.stroke();

      ctx.fillStyle = rgba(chapter.tone, 0.9);
      roundRect(ctx, 10, by, 3, blockH, 2);
      ctx.fill();
      this.text('第 ' + chapter.id + ' 章 · ' + chapter.name, 20, by + 12, 10.5, '#f2f6ff', 'left', 700);
      this.text(chapter.subtitle, 20, by + 26, 8, 'rgba(178,192,224,0.6)', 'left', 500);

      var nodeGap = 6;
      var nodeTop = by + 36;
      var nodeH = Math.max(44, blockH - 42);
      var nodeW = (W - 20 - 20 - nodeGap * 2) / 3;
      for (var n = 0; n < 3; n++) {
        var index = c * 3 + n;
        var lv = Levels.get(index);
        if (!lv) continue;
        var nx = 20 + n * (nodeW + nodeGap);
        var isUnlocked = lv.id <= unlocked;
        var entry = game.progress.cleared[lv.id];
        var isBoss = lv.kind === 'boss';
        var isChallenge = lv.kind === 'challenge';
        var tone = isBoss ? '#ff8fa8' : (isChallenge ? '#ffd37a' : '#8fd0ff');

        ctx.fillStyle = isUnlocked
          ? (isBoss ? 'rgba(255,120,150,0.16)' : (isChallenge ? 'rgba(255,200,110,0.13)' : 'rgba(120,180,255,0.12)'))
          : 'rgba(60,66,90,0.35)';
        roundRect(ctx, nx, nodeTop, nodeW, nodeH, 10);
        ctx.fill();
        ctx.strokeStyle = isUnlocked ? rgba(tone, 0.55) : 'rgba(120,130,160,0.18)';
        ctx.lineWidth = isUnlocked ? 1.2 : 1;
        ctx.stroke();

        this.text(isUnlocked ? lv.id - (chapter.id - 1) * 3 + '' : '锁',
          nx + 9, nodeTop + nodeH * 0.3, 11, isUnlocked ? '#f4f8ff' : 'rgba(180,190,215,0.5)', 'left', 800);
        this.text(isBoss ? 'BOSS' : (isChallenge ? '限时' : '常规'),
          nx + nodeW - 8, nodeTop + nodeH * 0.3, 7, isUnlocked ? tone : 'rgba(160,170,195,0.4)', 'right', 600);
        this.text(lv.name.replace(/^BOSS·|^限时·/, ''), nx + 9, nodeTop + nodeH * 0.56, 8,
          isUnlocked ? 'rgba(220,230,250,0.85)' : 'rgba(160,170,195,0.35)', 'left', 500);

        if (isUnlocked) {
          this.stars(nx + 9, nodeTop + nodeH * 0.82, entry ? entry.stars : 0, 8, 'left');
        } else {
          this.text('通关上一关解锁', nx + 9, nodeTop + nodeH * 0.82, 6.5, 'rgba(160,170,195,0.4)', 'left', 500);
        }
        this.hit('level:' + index, nx, nodeTop, nodeW, nodeH, !isUnlocked, 'level', index);
      }
    }

    // 成就 / 皮肤入口
    var bw = (W - 32) / 2;
    this.bigButton(12, bottom - 44, bw, 44, '成就 ' + Object.keys(game.achievements).length + '/' + CONFIG.achievements.length,
      'open', false, false, 'open:achievements');
    this.bigButton(20 + bw, bottom - 44, bw, 44, '皮肤 ' + game.starsTotal() + '★', 'open', false, false, 'open:skins');
  };

  /* ------------------------------------------------------------------ *
   * 弹窗
   * ------------------------------------------------------------------ */

  HUD.prototype.modalCard = function (title, contentH, subtitle) {
    var ctx = this.ctx;
    var L = this.layout;
    var W = L.width;
    var H = L.height;
    var w = Math.min(W - 34, 340);
    var h = contentH;
    var x = (W - w) / 2;
    var y = Math.max(L.safeTop + 20, (H - h) / 2);

    ctx.fillStyle = 'rgba(4,5,14,0.74)';
    ctx.fillRect(0, 0, W, H);

    var g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(30,36,60,0.99)');
    g.addColorStop(1, 'rgba(12,15,30,0.99)');
    ctx.fillStyle = g;
    roundRect(ctx, x, y, w, h, 20);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,205,255,0.25)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    this.text(title, x + 20, y + 28, 17, '#fff2dc', 'left', 800);
    if (subtitle) this.text(subtitle, x + 20, y + 50, 9.5, 'rgba(190,205,235,0.65)', 'left', 500);
    return { x: x, y: y, w: w, h: h };
  };

  HUD.prototype.closeButton = function (card) {
    var ctx = this.ctx;
    var size = 36;
    var x = card.x + card.w - size - 10;
    var y = card.y + 10;
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(ctx, x, y, size, size, 10);
    ctx.fill();
    this.text('×', x + size / 2, y + size / 2 + 0.5, 18, '#dce4ff', 'center', 500);
    // 视觉 36px，热区补到 44px
    this.hit('close', x - 4, y - 4, 44, 44, false, 'close', null);
  };

  HUD.prototype.renderAchievements = function (game, state) {
    this.buttons = [];
    var count = CONFIG.achievements.length;
    var rowH = 42;
    var h = Math.min(this.layout.height - this.layout.safeTop - this.layout.safeBottom - 20,
      72 + count * (rowH + 6) + 12);
    var card = this.modalCard('成就', h, '击杀 / 通关 / Boss / 挑战 / 星星，永久加金币');
    var y = card.y + 66;
    for (var i = 0; i < count; i++) {
      var a = CONFIG.achievements[i];
      var unlocked = !!game.achievements[a.id];
      var value = game.achievementValue(a.type);
      var pct = Math.max(0, Math.min(1, value / a.target));
      this.ctx.fillStyle = unlocked ? 'rgba(120,255,210,0.09)' : 'rgba(255,255,255,0.035)';
      roundRect(this.ctx, card.x + 14, y, card.w - 28, rowH, 10);
      this.ctx.fill();
      this.text(a.name, card.x + 26, y + 13, 10.5, unlocked ? '#8fffd8' : '#e8eeff', 'left', 700);
      this.text('+' + Math.round(a.bonus * 100) + '% 金币', card.x + card.w - 26, y + 13, 9.5, GOLD, 'right', 700);
      this.text(a.desc, card.x + 26, y + 27, 8, 'rgba(180,195,225,0.6)', 'left', 500);

      var barX = card.x + 26;
      var barY = y + 35;
      var barW = card.w - 52;
      this.ctx.fillStyle = 'rgba(255,255,255,0.07)';
      roundRect(this.ctx, barX, barY, barW, 3, 1.5);
      this.ctx.fill();
      if (pct > 0) {
        this.ctx.fillStyle = unlocked ? '#7fffd4' : 'rgba(255,160,190,0.85)';
        roundRect(this.ctx, barX, barY, barW * pct, 3, 1.5);
        this.ctx.fill();
      }
      this.text(unlocked ? '已达成' : Economy.formatNumber(value) + ' / ' + Economy.formatNumber(a.target),
        card.x + card.w - 26, y + 29, 7, 'rgba(180,195,225,0.55)', 'right', 500);
      y += rowH + 6;
    }
    this.closeButton(card);
  };

  HUD.prototype.renderSkins = function (game, state) {
    this.buttons = [];
    var card = this.modalCard('巴掌皮肤', 316, '星级越高，巴掌越贵气（共 ' + game.starsTotal() + ' ★）');
    var y = card.y + 66;
    for (var i = 0; i < CONFIG.skins.length; i++) {
      var skin = CONFIG.skins[i];
      var unlocked = game.starsTotal() >= skin.unlockStars;
      var selected = game.skin === skin.id;
      var rowH = 66;
      this.ctx.fillStyle = selected ? 'rgba(255,190,210,0.13)' : 'rgba(255,255,255,0.04)';
      roundRect(this.ctx, card.x + 14, y, card.w - 28, rowH, 12);
      this.ctx.fill();
      if (selected) {
        this.ctx.strokeStyle = 'rgba(255,170,200,0.6)';
        this.ctx.lineWidth = 1.2;
        this.ctx.stroke();
      }

      var c = this.ctx.createRadialGradient(card.x + 43, y + 27, 2, card.x + 43, y + 33, 22);
      c.addColorStop(0, skin.palmLight);
      c.addColorStop(0.6, skin.palm);
      c.addColorStop(1, skin.palmDark);
      this.ctx.fillStyle = c;
      this.ctx.beginPath();
      this.ctx.arc(card.x + 43, y + 33, 20, 0, Math.PI * 2);
      this.ctx.fill();
      this.ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      this.ctx.lineWidth = 1;
      this.ctx.stroke();

      this.text(skin.name, card.x + 74, y + 22, 12, unlocked ? '#f3f6ff' : 'rgba(210,215,235,0.55)', 'left', 700);
      this.text(unlocked
        ? (selected ? '当前装备' : '已解锁 · 点击装备')
        : skin.unlockStars + ' 星解锁（还差 ' + (skin.unlockStars - game.starsTotal()) + '）',
        card.x + 74, y + 42, 8.5, unlocked ? 'rgba(170,230,210,0.75)' : 'rgba(170,180,205,0.55)', 'left', 500);

      var bw = 66;
      var bh = 28;
      var bx = card.x + card.w - bw - 20;
      var by = y + (rowH - bh) / 2;
      this.ctx.fillStyle = selected ? 'rgba(120,255,200,0.16)' : (unlocked ? 'rgba(255,200,120,0.85)' : 'rgba(80,86,108,0.6)');
      roundRect(this.ctx, bx, by, bw, bh, 8);
      this.ctx.fill();
      this.text(selected ? '使用中' : (unlocked ? '装备' : '未解锁'), bx + bw / 2, by + bh / 2 + 0.5, 9.5,
        selected ? '#8fffd8' : (unlocked ? '#4a2c05' : 'rgba(210,215,230,0.5)'), 'center', 700);
      this.hit('skin:' + skin.id, bx, by, bw, bh, !unlocked || selected, 'skin', skin.id);
      y += rowH + 7;
    }
    this.closeButton(card);
  };

  HUD.prototype.renderClear = function (game, state) {
    this.buttons = [];
    var r = state.levelResult || game.lastClear || {};
    var lv = r.level || game.level;
    var card = this.modalCard('通 关', 356, lv ? ('第 ' + lv.id + ' 关 · ' + lv.name) : '');
    var stars = r.stars || 1;

    this.stars(card.x + card.w / 2, card.y + 92, stars, 34, 'center');
    this.text(stars === 3 ? '完美收官' : (stars === 2 ? '干净利落' : '惊险过关'),
      card.x + card.w / 2, card.y + 124, 11,
      stars >= 2 ? '#8fffd8' : 'rgba(230,220,180,0.85)', 'center', 600);

    var rows = [
      ['用时', (r.time || 0).toFixed(1) + ' 秒'],
      ['拍扁金币', Economy.formatNumber(r.killGold || 0)],
      ['最高连击', 'x' + (r.bestCombo || 0)],
      ['通关奖励', '+' + Economy.formatNumber(r.reward || 0) + (r.first ? '（首通）' : '')]
    ];
    for (var i = 0; i < rows.length; i++) {
      var y = card.y + 150 + i * 26;
      this.text(rows[i][0], card.x + 26, y, 10, 'rgba(190,205,235,0.68)', 'left', 500);
      this.text(rows[i][1], card.x + card.w - 26, y, 11,
        i === 3 ? GOLD : '#eef3ff', 'right', 700);
    }

    var hasNext = lv && r.index !== undefined && r.index < Levels.count - 1 &&
      game.progress.unlocked > r.index + 1;
    var bw = card.w - 48;
    var by = card.y + card.h - 104;
    this.bigButton(card.x + 24, by, bw, 44, hasNext ? '下一关 →' : '回到选关', hasNext ? 'next' : 'toLevels', false);
    var half = (card.w - 58) / 2;
    this.bigButton(card.x + 24, by + 52, half, 44, '重打本关', 'retry', false, true);
    this.bigButton(card.x + 34 + half, by + 52, half, 44, '选关', 'toLevels', false, true);
  };

  HUD.prototype.renderFail = function (game, state) {
    this.buttons = [];
    var r = state.levelResult || {};
    var lv = r.level || game.level;
    var card = this.modalCard('挑战失败', 300, lv ? ('第 ' + lv.id + ' 关 · ' + lv.name) : '');
    var reason = r.reason === 'bossEscaped' ? 'Boss 走到了台前，溜了。' :
      (r.reason === 'timeout' ? '时间到，目标没完成。' : '差一点点。');
    this.text(reason, card.x + card.w / 2, card.y + 86, 11.5, '#ffb0c0', 'center', 600);

    var goal = lv ? lv.goal.type : 'kills';
    var target = game.goalTarget();
    var done = goal === 'gold' ? (r.levelGold || 0) : (r.progress || 0);
    var pct = target > 0 ? Math.min(1, done / target) : 0;
    this.text(goal === 'boss' ? 'Boss 未击破' :
      (goal === 'gold' ? '金币 ' + Economy.formatNumber(done) + ' / ' + Economy.formatNumber(target)
        : '拍扁 ' + done + ' / ' + target),
      card.x + card.w / 2, card.y + 116, 10, 'rgba(205,218,245,0.8)', 'center', 500);

    var barX = card.x + 26;
    var barY = card.y + 132;
    var barW = card.w - 52;
    this.ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(this.ctx, barX, barY, barW, 5, 2.5);
    this.ctx.fill();
    this.ctx.fillStyle = 'rgba(255,150,170,0.85)';
    roundRect(this.ctx, barX, barY, Math.max(2, barW * pct), 5, 2.5);
    this.ctx.fill();

    this.text('提示：长按蓄力重掌，优先拍前排扎堆的小人；', card.x + 26, card.y + 162, 8.5,
      'rgba(180,195,225,0.62)', 'left', 500);
    this.text('金币目标关卡可以留着喘息波再收割。', card.x + 26, card.y + 178, 8.5,
      'rgba(180,195,225,0.62)', 'left', 500);

    var bw = card.w - 48;
    this.bigButton(card.x + 24, card.y + card.h - 104, bw, 44, '再来一次', 'retry', false);
    this.bigButton(card.x + 24, card.y + card.h - 52, bw, 44, '回到选关', 'toLevels', false, true);
  };

  HUD.prototype.renderPause = function (game, state) {
    this.buttons = [];
    var inLevel = game.mode === 'level' && game.level;
    var card = this.modalCard('暂停', inLevel ? 324 : 270, inLevel ? '这一关的倒计时也停住了' : '巴巴掌也会喘口气');
    var bw = card.w - 48;
    var bx = card.x + 24;
    var y = card.y + 74;
    if (inLevel) {
      this.bigButton(bx, y, bw, 44, '继续拍打', 'resume');
      this.bigButton(bx, y + 50, bw, 44, '重打本关', 'retry', false, true);
      this.bigButton(bx, y + 96, bw, 44, '关卡地图', 'toLevels', false, true);
      this.bigButton(bx, y + 142, bw, 44, '玩法说明', 'help', false, true);
      this.bigButton(bx, y + 188, bw, 44, '重新开始（清档）', 'reset', true, false);
    } else {
      this.bigButton(bx, y, bw, 44, '继续拍打', 'resume');
      this.bigButton(bx, y + 50, bw, 44, '关卡地图', 'toLevels', false, true);
      this.bigButton(bx, y + 96, bw, 44, '玩法说明', 'help', false, true);
      this.bigButton(bx, y + 142, bw, 44, '重新开始（清档）', 'reset', true, false);
    }
    this.closeButton(card);
  };

  HUD.prototype.renderHelp = function (game, state) {
    this.buttons = [];
    var card = this.modalCard('玩法说明', 336);
    var lines = [
      '自动巴掌每隔一段时间落下，拍扁小人换金币。',
      '点按地台补轻掌；长按 0.28 秒蓄力，松开打重掌。',
      '掌力共 3 格，用掉会慢慢恢复，别一次打空。',
      '重掌伤害 2、范围更大，还额外 +12% 暴击率。',
      '连击不断档时金币倍率上涨，连击 30 后暴击率 +10%。',
      '每关分波次：喘息波金币 ×1.45，爆发波更密更快。',
      '限时关按金币结算，Boss 关要让 Boss 死在台前。',
      '星级解锁皮肤：8★ 玄铁掌，20★ 熔金掌。'
    ];
    for (var i = 0; i < lines.length; i++) {
      this.text(lines[i], card.x + 24, card.y + 80 + i * 27, 9.5, 'rgba(215,225,245,0.82)', 'left', 500);
    }
    var bw = card.w - 48;
    this.bigButton(card.x + 24, card.y + card.h - 54, bw, 44, '知道了', 'close', false, true);
    this.closeButton(card);
  };

  HUD.prototype.renderOffline = function (game, state) {
    this.buttons = [];
    var reward = state.offline;
    if (!reward) {
      state.modal = null;
      return;
    }
    var card = this.modalCard('离线收益', 268, '巴掌在你离开时也没闲着');
    var mins = Math.floor(reward.seconds / 60);
    var hours = Math.floor(mins / 60);
    var timeText = hours > 0 ? (hours + ' 小时 ' + (mins % 60) + ' 分钟') : (mins + ' 分钟');
    this.text('离开时长', card.x + 26, card.y + 84, 10, 'rgba(190,205,235,0.65)', 'left', 500);
    this.text(timeText, card.x + card.w - 26, card.y + 84, 12, '#e8eeff', 'right', 700);
    this.text('离线效率 40%   ·   上限 2 小时', card.x + 26, card.y + 110, 9, 'rgba(170,185,220,0.55)', 'left', 500);

    this.text('+' + Economy.formatNumber(reward.gold), card.x + card.w / 2, card.y + 164, 36, '#ffe28a', 'center', 900);
    this.text('金币', card.x + card.w / 2, card.y + 194, 10, 'rgba(255,225,170,0.7)', 'center', 500);
    if (reward.capped) {
      this.text('已达 2 小时上限，超出部分不再累积', card.x + card.w / 2, card.y + 214, 8.5, 'rgba(255,170,190,0.7)', 'center', 500);
    }
    var bw = card.w - 48;
    this.bigButton(card.x + 24, card.y + card.h - 58, bw, 44, '收下金币', 'collect');
  };

  HUD.prototype.renderResetConfirm = function () {
    this.buttons = [];
    var card = this.modalCard('重新开始', 226, '当前金币、升级、关卡进度会清空');
    this.text('累计拍扁、星级与成就也会一起重置，确定吗？', card.x + card.w / 2, card.y + 92, 10,
      'rgba(210,220,240,0.75)', 'center', 500);
    var bw = (card.w - 58) / 2;
    this.bigButton(card.x + 24, card.y + 142, bw, 44, '取消', 'cancelReset', false, true);
    this.bigButton(card.x + 34 + bw, card.y + 142, bw, 44, '确定清空', 'confirmReset', true);
  };

  HUD.prototype.bigButton = function (x, y, w, h, label, action, danger, dim, data) {
    var ctx = this.ctx;
    var g = ctx.createLinearGradient(x, y, x, y + h);
    if (danger) {
      g.addColorStop(0, '#ffb27a');
      g.addColorStop(1, '#e06a4a');
    } else if (dim) {
      g.addColorStop(0, 'rgba(70,76,98,0.9)');
      g.addColorStop(1, 'rgba(42,46,62,0.9)');
    } else {
      g.addColorStop(0, 'rgba(255,210,120,0.95)');
      g.addColorStop(1, 'rgba(240,170,60,0.95)');
    }
    ctx.fillStyle = g;
    roundRect(ctx, x, y, w, h, 12);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,245,220,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    this.text(label, x + w / 2, y + h / 2 + 0.5, 12,
      danger ? '#3b130c' : (dim ? '#dbe4f7' : '#4a2c05'), 'center', 800);
    var id = action;
    if (typeof data === 'string' && data.indexOf('open:') === 0) id = data;
    this.hit(id, x, y, w, h, false, action, data === undefined ? null : data);
  };

  HUD.prototype.renderToasts = function (state) {
    var ctx = this.ctx;
    var L = this.layout;
    var list = state.toasts || [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      var alpha = t.t < 0.15 ? t.t / 0.15 : Math.max(0, 1 - (t.t - 0.15) / Math.max(0.01, t.life - 0.15));
      var w = Math.min(L.width - 48, 250);
      var h = t.sub ? 46 : 32;
      var x = (L.width - w) / 2;
      var y = L.arena.y + 24 + i * (h + 6) - (1 - alpha) * 8;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(18,22,40,0.94)';
      roundRect(ctx, x, y, w, h, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,210,140,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      this.text(t.text, L.width / 2, y + (t.sub ? 17 : 16), 11, '#ffe9b0', 'center', 700);
      if (t.sub) this.text(t.sub, L.width / 2, y + 33, 8.5, 'rgba(210,220,240,0.7)', 'center', 500);
      ctx.globalAlpha = 1;
    }
  };

  HUD.prototype.render = function (game, state) {
    var hasModal = !!state.modal;
    this.buttons = [];

    if (state.screen === 'levels') {
      this.renderLevels(game, state);
    } else if (state.screen === 'title') {
      this.renderTitle(game, state);
    } else if (state.screen === 'play' && !hasModal) {
      this.renderTop(game, state);
      this.renderPanel(game, state);
      this.renderEnergy(game);
    }

    if (state.modal === 'achievements') this.renderAchievements(game, state);
    else if (state.modal === 'skins') this.renderSkins(game, state);
    else if (state.modal === 'pause') this.renderPause(game, state);
    else if (state.modal === 'help') this.renderHelp(game, state);
    else if (state.modal === 'offline') this.renderOffline(game, state);
    else if (state.modal === 'reset') this.renderResetConfirm(game, state);
    else if (state.modal === 'clear') this.renderClear(game, state);
    else if (state.modal === 'fail') this.renderFail(game, state);

    if (!hasModal) this.renderToasts(state);
  };

  return HUD;
}));
