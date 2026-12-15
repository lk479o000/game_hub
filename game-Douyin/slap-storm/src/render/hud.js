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

    // 新手 3 步：在第 1 关顶部常驻当前目标与进度，完成即发金币
    this.renderTutorialHud(game, state);

    // 新手前 12 秒：把“可以点地台”直接放到落点区域
    if (game.level && game.level.id === 1 && !game.progress.cleared[1] && game.levelTime < 12) {
      var hintY = L.arena.y + L.arena.h - 34;
      var hintPulse = 0.5 + 0.5 * Math.sin((state.time || 0) * 4);
      ctx.fillStyle = 'rgba(10,12,24,' + (0.55 + hintPulse * 0.2) + ')';
      roundRect(ctx, L.width / 2 - 78, hintY - 12, 156, 25, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,200,120,' + (0.35 + hintPulse * 0.3) + ')';
      ctx.lineWidth = 1;
      ctx.stroke();
      this.text('点地台补掌 · 长按 0.3 秒重掌', L.width / 2, hintY + 1, 8.5, '#ffe2b0', 'center', 600);
    }
  };

  // 新手 3 步：只占顶部一条 20px 提示，不遮挡地台，也不和 Toast 抢位置
  HUD.prototype.renderTutorialHud = function (game, state) {
    if (game.mode !== 'level' || !game.level || game.level.id !== 1) return;
    var status = game.tutorialStatus();
    if (status.complete || !status.next) return;
    var ctx = this.ctx;
    var L = this.layout;
    var x = 8;
    var w = Math.min(228, L.width - 108);
    var h = 20;
    var y = L.arena.y + 4;
    var pulse = 0.5 + 0.5 * Math.sin((state.time || 0) * 3.2);

    ctx.fillStyle = 'rgba(12,16,30,0.82)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,207,92,' + (0.3 + pulse * 0.35) + ')';
    ctx.lineWidth = 1;
    ctx.stroke();

    for (var i = 0; i < status.total; i++) {
      ctx.fillStyle = i < status.done ? '#ffd45e' : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.arc(x + 12 + i * 9, y + h / 2, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
    this.text('新手 ' + (status.done + 1) + '/' + status.total + ' · ' + status.next.desc +
      ' +' + status.next.reward,
      x + 8 + status.total * 9 + 6, y + h / 2 + 0.5, 8.5, '#ffe6b8', 'left', 600);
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
    var rec = Economy.recommend(game.upgrades, game.gold);
    this.recommendKey = rec ? rec.key : null;
    this.text(rec ? '推荐：' + Economy.get(rec.key).name : '点击购买 · 长按连升',
      51, P.y + 15, 9, rec ? 'rgba(255,214,140,0.9)' : 'rgba(160,178,215,0.7)', 'left', 500);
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
    var isRec = this.recommendKey === key;
    this.text(def.name, tx, r.y + r.h * 0.36, 12, maxed ? 'rgba(210,215,230,0.65)' : '#eef3ff', 'left', 700);
    this.text('Lv.' + level, tx + 76, r.y + r.h * 0.36, 9, maxed ? 'rgba(200,200,210,0.5)' : rgba(def.tone, 0.95), 'left', 700);
    this.text(maxed ? '已达到最高等级' : def.effect(level) + '  →  ' + def.nextEffect(level),
      tx, r.y + r.h * 0.7, 9, maxed ? 'rgba(170,175,190,0.45)' : 'rgba(168,184,220,0.78)', 'left', 500);

    if (isRec && !maxed) {
      var badgeX = tx + 106;
      var badgeY = r.y + r.h * 0.36 - 7;
      ctx.fillStyle = 'rgba(255,207,92,0.92)';
      roundRect(ctx, badgeX, badgeY, 26, 14, 7);
      ctx.fill();
      this.text('推荐', badgeX + 13, badgeY + 7.5, 8, '#4a2c05', 'center', 800);
    }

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
      this.text(Economy.formatNumber(price), bx + 23, by + (can ? bh * 0.5 : bh * 0.37) + 0.5,
        can ? 12 : 11, can ? '#5b3200' : 'rgba(210,220,245,0.55)', 'left', 800);
      if (!can) {
        this.text('差 ' + Economy.formatNumber(price - game.gold), bx + bw / 2, by + bh * 0.76,
          8, 'rgba(255,186,150,0.85)', 'center', 600);
        // 购买力进度：不用点开就知道还差多少
        var pct = Math.max(0, Math.min(1, game.gold / price));
        var pbX = r.x + 10;
        var pbW = r.w - 20;
        ctx.fillStyle = 'rgba(255,255,255,0.07)';
        roundRect(ctx, pbX, r.y + r.h - 4, pbW, 2.5, 1.25);
        ctx.fill();
        if (pct > 0.01) {
          ctx.fillStyle = rgba(def.tone, 0.6);
          roundRect(ctx, pbX, r.y + r.h - 4, Math.max(3, pbW * pct), 2.5, 1.25);
          ctx.fill();
        }
      }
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

  HUD.prototype.renderHome = function (game, state) {
    var ctx = this.ctx;
    var L = this.layout;
    var W = L.width;
    var H = L.height;
    var t = state.time || 0;
    var top = L.safeTop + 10;

    var banner = L.home ? L.home.banner : { x: 12, y: H - L.safeBottom - 56, w: W - 24, h: 48 };
    var bottom = H - L.safeBottom - 8;
    var secH = 44;
    var secY = banner.y - 8 - secH;
    var ctaH = 56;
    var ctaY = secY - 9 - ctaH;
    var dailyH = 66;
    var dailyY = ctaY - 9 - dailyH;

    // 上下渐隐：保留中间的立体小场景作为动态背景
    var topScrim = ctx.createLinearGradient(0, 0, 0, dailyY - 20);
    topScrim.addColorStop(0, 'rgba(4,6,16,0.95)');
    topScrim.addColorStop(0.55, 'rgba(5,7,18,0.72)');
    topScrim.addColorStop(1, 'rgba(5,7,18,0)');
    ctx.fillStyle = topScrim;
    ctx.fillRect(0, 0, W, dailyY - 20);

    var bottomScrim = ctx.createLinearGradient(0, dailyY - 46, 0, H);
    bottomScrim.addColorStop(0, 'rgba(4,5,14,0)');
    bottomScrim.addColorStop(0.42, 'rgba(4,5,14,0.82)');
    bottomScrim.addColorStop(1, 'rgba(3,4,12,0.97)');
    ctx.fillStyle = bottomScrim;
    ctx.fillRect(0, dailyY - 46, W, H - dailyY + 46);

    // 中段暖光，让立体小人 / 巴掌从暗背景里跳出来
    var sceneGlow = ctx.createRadialGradient(W / 2, (top + 120 + dailyY) / 2, 10, W / 2, (top + 120 + dailyY) / 2, Math.min(W, dailyY) * 0.7);
    sceneGlow.addColorStop(0, 'rgba(255,150,130,0.13)');
    sceneGlow.addColorStop(1, 'rgba(255,150,130,0)');
    ctx.fillStyle = sceneGlow;
    ctx.fillRect(0, top + 108, W, Math.max(0, dailyY - top - 108));

    // LOGO：脉冲光晕 + 主标题
    var glow = ctx.createRadialGradient(W / 2, top + 24, 4, W / 2, top + 24, Math.min(150, W * 0.46));
    glow.addColorStop(0, 'rgba(255,150,190,0.28)');
    glow.addColorStop(0.55, 'rgba(255,120,170,0.08)');
    glow.addColorStop(1, 'rgba(255,120,170,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, top + 110);

    var logoSize = Math.min(34, W * 0.098);
    ctx.save();
    ctx.shadowColor = 'rgba(255,120,170,' + (0.45 + 0.18 * Math.sin(t * 2.4)) + ')';
    ctx.shadowBlur = 18 + 6 * Math.sin(t * 2.4);
    this.text('巴 掌 风 暴', W / 2, top + 24, logoSize, '#fff4dc', 'center', 900);
    ctx.restore();
    this.text('P A L M   S T O R M', W / 2, top + 47, 8.5, 'rgba(255,205,150,0.82)', 'center', 700);
    this.text('一 巴 掌 · 拍 出 金 币 风 暴', W / 2, top + 64, Math.max(8.5, Math.min(10.5, W * 0.026)),
      'rgba(228,234,252,0.8)', 'center', 500);

    this.drawIconButton(W - 50, top - 2, 40, '设', 'homeSettings', 'open', 'open:settings');

    // 资源 / 进度条
    var chipY = top + 78;
    var chipH = 30;
    var gap = 6;
    var avail = W - 20 - gap * 2;
    var goldW = Math.floor(avail * 0.46);
    var starW = Math.floor(avail * 0.28);
    var streakW = avail - goldW - starW;
    var daily = game.dailyStatus(state.nowMs || Date.now());
    this.homeChip(10, chipY, goldW, chipH, '金币', Economy.formatNumber(game.gold), '#ffd45e');
    this.homeChip(10 + goldW + gap, chipY, starW, chipH, '星星', game.starsTotal() + '/45', '#ffb0d0');
    this.homeChip(10 + goldW + starW + gap * 2, chipY, streakW, chipH, '连签', daily.streak + ' 天', '#8fffd8');

    var index = Math.min(Levels.count - 1, Math.max(0, game.progress.unlocked - 1));
    var lv = Levels.get(index);
    var entry = lv ? game.progress.cleared[lv.id] : null;
    var firstReward = lv ? (lv.first + lv.reward) : 0;
    var cleared = !!entry;
    var goalText = '';
    if (lv) {
      goalText = lv.kind === 'boss' ? '击败 Boss'
        : (lv.goal.type === 'gold' ? '限时赚 ' + Economy.formatNumber(game.goalTarget()) + ' 金币'
          : '拍扁 ' + game.goalTarget() + ' 个小人');
    }

    // 世界里漂浮的“首胜”钩子
    if (lv && !cleared) {
      var bob = Math.sin(t * 2.2) * 3;
      var tagW = 118;
      var tagH = 36;
      var tagX = W - tagW - 12;
      var tagY = chipY + 44 + bob;
      ctx.save();
      ctx.translate(tagX + tagW / 2, tagY + tagH / 2);
      ctx.rotate(-0.045);
      ctx.shadowColor = 'rgba(255,180,90,0.5)';
      ctx.shadowBlur = 14 + 5 * Math.sin(t * 3);
      ctx.fillStyle = 'rgba(58,38,22,0.92)';
      roundRect(ctx, -tagW / 2, -tagH / 2, tagW, tagH, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,205,110,0.8)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
      this.text('首胜 +' + Economy.formatNumber(firstReward), tagX + 10, tagY + 13, 10, '#ffe28a', 'left', 800);
      this.text('第 ' + lv.id + ' 关 · ' + lv.name, tagX + 10, tagY + 27, 7.5,
        'rgba(225,220,200,0.7)', 'left', 500);
    }

    // 每日登录
    this.panelBg(10, dailyY, W - 20, dailyH, 14, 'rgba(36,32,48,0.96)', 'rgba(16,16,30,0.97)');
    ctx.strokeStyle = daily.claimable ? 'rgba(255,207,92,0.55)' : 'rgba(170,190,240,0.16)';
    ctx.lineWidth = daily.claimable ? 1.3 : 1;
    roundRect(ctx, 10, dailyY, W - 20, dailyH, 14);
    ctx.stroke();
    this.text('连续登录 ' + daily.streak + ' 天', 22, dailyY + 18, 11, '#fff0d0', 'left', 800);
    this.text('第 ' + daily.cycleDay + ' 天 · ' + daily.label,
      22, dailyY + 34, 8.5, 'rgba(205,210,232,0.68)', 'left', 500);
    for (var d = 0; d < daily.cycleLength; d++) {
      var on = d < daily.cycleDay;
      ctx.fillStyle = on ? 'rgba(255,207,92,0.9)' : 'rgba(255,255,255,0.13)';
      ctx.beginPath();
      ctx.arc(23 + d * 11, dailyY + 50, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    var claimW = 88;
    var claimX = W - 10 - claimW - 10;
    var claimY = dailyY + (dailyH - 40) / 2;
    var claimBg = ctx.createLinearGradient(claimX, claimY, claimX, claimY + 40);
    if (daily.claimable) {
      claimBg.addColorStop(0, '#ffd77a');
      claimBg.addColorStop(1, '#f0a93c');
    } else {
      claimBg.addColorStop(0, 'rgba(70,76,98,0.9)');
      claimBg.addColorStop(1, 'rgba(44,48,64,0.9)');
    }
    ctx.fillStyle = claimBg;
    roundRect(ctx, claimX, claimY, claimW, 40, 11);
    ctx.fill();
    this.text(daily.claimable ? '领取 +' + daily.reward : '已领取',
      claimX + claimW / 2, claimY + 20, daily.claimable ? 10.5 : 9.5,
      daily.claimable ? '#4a2c05' : 'rgba(210,216,232,0.55)', 'center', 800);
    if (daily.claimable) this.hit('homeDaily', claimX - 2, claimY - 2, claimW + 4, 44, false, 'claimDaily', null);

    // 主按钮：继续当前关
    var bx = 14;
    var bw = W - 28;
    var pulse = 0.5 + 0.5 * Math.sin(t * 2.8);
    ctx.save();
    ctx.shadowColor = 'rgba(255,120,170,' + (0.32 + pulse * 0.3) + ')';
    ctx.shadowBlur = 16 + pulse * 12;
    var g = ctx.createLinearGradient(bx, ctaY, bx + bw, ctaY + ctaH);
    g.addColorStop(0, '#ff9fbe');
    g.addColorStop(0.55, '#ff7fa9');
    g.addColorStop(1, '#ffc25e');
    ctx.fillStyle = g;
    roundRect(ctx, bx, ctaY, bw, ctaH, 26);
    ctx.fill();
    ctx.restore();
    ctx.save();
    roundRect(ctx, bx, ctaY, bw, ctaH, 26);
    ctx.clip();
    var shineX = bx - 70 + ((t * 90) % (bw + 140));
    var shine = ctx.createLinearGradient(shineX, 0, shineX + 54, 0);
    shine.addColorStop(0, 'rgba(255,255,255,0)');
    shine.addColorStop(0.5, 'rgba(255,255,255,0.3)');
    shine.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = shine;
    ctx.fillRect(shineX, ctaY, 54, ctaH);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,245,220,0.8)';
    ctx.lineWidth = 1.3;
    roundRect(ctx, bx, ctaY, bw, ctaH, 26);
    ctx.stroke();

    ctx.fillStyle = 'rgba(80,20,42,0.24)';
    ctx.beginPath();
    ctx.arc(bx + 30, ctaY + ctaH / 2, 17, 0, Math.PI * 2);
    ctx.fill();
    this.text('掌', bx + 30, ctaY + ctaH / 2 + 0.5, 14, '#ffe8ef', 'center', 800);

    var ctaLabel = game.stats.clears === 0 ? '开 始 第 1 关' : (cleared ? '再 战 第 ' + lv.id + ' 关' : '继 续 第 ' + lv.id + ' 关');
    this.text(ctaLabel, bx + 52, ctaY + 20, 15, '#3b1522', 'left', 900);
    var ctaSub = (cleared ? '最佳 ' + entry.stars + ' 星 · ' : '首胜 +' + Economy.formatNumber(firstReward) + ' · ') +
      goalText;
    this.text(ctaSub, bx + 52, ctaY + 39, 8.5, 'rgba(72,26,38,0.78)', 'left', 600);
    this.hit('homeStart', bx, ctaY, bw, ctaH, false, 'homeStart', null);

    // 二级入口
    var secGap = 6;
    var secW = (W - 28 - secGap * 3) / 4;
    var road = game.starRoadStatus();
    var entries = [
      { label: '关卡', value: Object.keys(game.progress.cleared).length + '/' + Levels.count, action: 'toLevels' },
      { label: '星途', value: road.claimed + '/' + road.total, action: 'open', data: 'open:starRoad', badge: road.claimable > 0 },
      { label: '皮肤', value: game.starsTotal() + '★', action: 'open', data: 'open:skins' },
      { label: '成就', value: Object.keys(game.achievements).length + '/' + CONFIG.achievements.length, action: 'open', data: 'open:achievements' }
    ];
    for (var e = 0; e < entries.length; e++) {
      var ex = 14 + e * (secW + secGap);
      ctx.fillStyle = 'rgba(30,36,58,0.92)';
      roundRect(ctx, ex, secY, secW, secH, 13);
      ctx.fill();
      ctx.strokeStyle = entries[e].badge ? 'rgba(255,207,92,0.6)' : 'rgba(170,190,240,0.2)';
      ctx.lineWidth = entries[e].badge ? 1.2 : 1;
      ctx.stroke();
      this.text(entries[e].label, ex + secW / 2, secY + 15, 10, '#e9efff', 'center', 700);
      this.text(entries[e].value, ex + secW / 2, secY + 31, 9.5,
        e === 2 ? '#ffb0d0' : (e === 3 ? '#8fffd8' : GOLD), 'center', 600);
      if (entries[e].badge) {
        ctx.fillStyle = '#ff6f86';
        ctx.beginPath();
        ctx.arc(ex + secW - 9, secY + 9, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
      this.hit('home:' + entries[e].label, ex, secY, secW, secH, false,
        entries[e].action, entries[e].data || null);
    }

    // Banner 预留位：Mock 时明确标注，真机由 tt.createBannerAd 覆盖
    if (!state.ad || state.ad.mode !== 'tt') {
      ctx.save();
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = 'rgba(150,170,210,0.28)';
      ctx.lineWidth = 1;
      roundRect(ctx, banner.x, banner.y, banner.w, banner.h, 9);
      ctx.stroke();
      ctx.restore();
      this.text('广告位 · Banner（模拟 · 未发布）', W / 2, banner.y + 19, 9,
        'rgba(175,190,220,0.62)', 'center', 600);
      this.text('真机走 tt.createBannerAd，不遮挡操作区', W / 2, banner.y + 33, 7.5,
        'rgba(150,165,195,0.45)', 'center', 500);
    }
  };

  HUD.prototype.renderTitle = function (game, state) {
    this.renderHome(game, state);
  };

  HUD.prototype.homeChip = function (x, y, w, h, label, value, color) {
    var ctx = this.ctx;
    ctx.fillStyle = 'rgba(24,28,46,0.9)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(170,190,240,0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();
    this.text(label, x + 9, y + h / 2, 8, 'rgba(170,185,215,0.6)', 'left', 500);
    this.text(value, x + w - 9, y + h / 2 + 0.5, 11.5, color, 'right', 800);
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
    var card = this.modalCard('巴掌皮肤', 348, '星级越高，巴掌越贵气（共 ' + game.starsTotal() + ' ★）');
    var y = card.y + 66;
    for (var i = 0; i < CONFIG.skins.length; i++) {
      var skin = CONFIG.skins[i];
      var unlocked = game.starsTotal() >= skin.unlockStars;
      var selected = game.skin === skin.id;
      var trial = game.trialSkin === skin.id;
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
        : (trial ? '试用中 · 本关结束失效' : skin.unlockStars + ' 星解锁（还差 ' + (skin.unlockStars - game.starsTotal()) + '）'),
        card.x + 74, y + 42, 8.5, unlocked ? 'rgba(170,230,210,0.75)' : (trial ? '#8fffd8' : 'rgba(170,180,205,0.55)'), 'left', 500);

      var bw = 82;
      var bh = 30;
      var bx = card.x + card.w - bw - 20;
      var by = y + (rowH - bh) / 2;
      this.ctx.fillStyle = selected ? 'rgba(120,255,200,0.16)' : (unlocked ? 'rgba(255,200,120,0.85)' : 'rgba(255,190,120,0.16)');
      roundRect(this.ctx, bx, by, bw, bh, 8);
      this.ctx.fill();
      if (!unlocked) {
        this.ctx.strokeStyle = 'rgba(255,200,120,0.55)';
        this.ctx.lineWidth = 1;
        this.ctx.stroke();
      }
      this.text(selected ? '使用中' : (unlocked ? '装备' : '看广告试用'), bx + bw / 2, by + bh / 2 + 0.5, unlocked ? 9.5 : 8.5,
        selected ? '#8fffd8' : (unlocked ? '#4a2c05' : '#ffd9a8'), 'center', 700);
      this.hit('skin:' + skin.id, bx, by, bw, Math.max(44, bh), unlocked && selected,
        unlocked ? 'skin' : 'skinTrial', skin.id);
      y += rowH + 7;
    }
    this.text('未解锁皮肤可看广告试用 1 关，不会永久解锁', card.x + 20, card.y + card.h - 20, 8,
      'rgba(170,185,215,0.5)', 'left', 500);
    this.closeButton(card);
  };

  HUD.prototype.renderStarRoad = function (game, state) {
    this.buttons = [];
    var road = game.starRoadStatus();
    var card = this.modalCard('星 途', 406, '星星总数 ' + road.stars + ' / 45 · 每档只领一次');
    var y = card.y + 66;
    var rowH = 56;
    for (var i = 0; i < road.list.length; i++) {
      var m = road.list[i];
      var can = m.unlocked && !m.claimed;
      this.ctx.fillStyle = m.claimed
        ? 'rgba(120,255,210,0.08)'
        : (can ? 'rgba(255,207,92,0.13)' : 'rgba(255,255,255,0.035)');
      roundRect(this.ctx, card.x + 14, y, card.w - 28, rowH, 12);
      this.ctx.fill();
      if (can) {
        this.ctx.strokeStyle = 'rgba(255,207,92,0.6)';
        this.ctx.lineWidth = 1.2;
        this.ctx.stroke();
      }

      this.text(m.stars + '★', card.x + 26, y + 18, 12,
        m.unlocked ? '#ffd45e' : 'rgba(190,200,225,0.5)', 'left', 800);
      this.text(m.name, card.x + 72, y + 18, 10.5,
        m.unlocked ? '#f2f6ff' : 'rgba(200,210,232,0.55)', 'left', 700);
      this.text(m.claimed ? '已领取' : (m.unlocked ? '已达成 · 可领取' : '还差 ' + m.gap + ' 星'),
        card.x + 26, y + 38, 8.5,
        m.claimed ? 'rgba(140,255,212,0.75)' : (can ? '#ffe0a0' : 'rgba(175,190,220,0.55)'), 'left', 500);

      var bw = 72;
      var bh = 32;
      var bx = card.x + card.w - bw - 16;
      var by = y + (rowH - bh) / 2;
      this.text('+' + Economy.formatNumber(m.gold), bx - 10, y + 18, 11.5, GOLD, 'right', 800);
      this.text('金币', bx - 10, y + 36, 8, 'rgba(255,225,170,0.6)', 'right', 500);

      this.ctx.fillStyle = m.claimed ? 'rgba(60,70,88,0.85)' : (can ? 'rgba(255,207,92,0.95)' : 'rgba(255,207,92,0.14)');
      roundRect(this.ctx, bx, by, bw, bh, 9);
      this.ctx.fill();
      if (can) {
        this.ctx.strokeStyle = 'rgba(255,245,200,0.55)';
        this.ctx.lineWidth = 1;
        this.ctx.stroke();
      }
      this.text(m.claimed ? '已领取' : (can ? '领取' : '未达成'), bx + bw / 2, by + bh / 2 + 0.5, 9.5,
        m.claimed ? 'rgba(210,220,238,0.55)' : (can ? '#4a2c05' : 'rgba(255,215,150,0.6)'), 'center', 700);
      this.hit('star:' + m.stars, bx, by, bw, Math.max(44, bh), !can, 'claimStar', m.stars);
      y += rowH + 8;
    }
    this.text('星星来自关卡评价：越快越稳越多星', card.x + 20, card.y + card.h - 18, 8,
      'rgba(170,185,215,0.5)', 'left', 500);
    this.closeButton(card);
  };

  HUD.prototype.renderClear = function (game, state) {
    this.buttons = [];
    var r = state.levelResult || game.lastClear || {};
    var lv = r.level || game.level;
    var subtitle = lv ? ('第 ' + lv.id + ' 关 · ' + lv.name) : '';
    if (r.first) subtitle += '  ·  首通奖励已解锁';
    var card = this.modalCard('通 关', 404, subtitle);
    var stars = r.stars || 1;

    this.stars(card.x + card.w / 2, card.y + 92, stars, 34, 'center');
    var statusLine = (stars === 3 ? '完美收官' : (stars === 2 ? '干净利落' : '惊险过关')) +
      (r.unlockSkin ? ' · 解锁 ' + r.unlockSkin : '');
    if (r.tutorial) {
      statusLine += ' · 新手任务全清 +' + Economy.formatNumber(r.tutorial.reward || 0);
    }
    this.text(statusLine, card.x + card.w / 2, card.y + 124, r.tutorial ? 9.5 : 11,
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
    var adY = card.y + 240;
    var doubled = !!r.adDoubled;
    this.bigButton(card.x + 24, adY, bw, 42,
      doubled ? '已领取广告奖励（+' + Economy.formatNumber(r.reward || 0) + '）' : '看广告 · 奖励 ×2（+' + Economy.formatNumber(r.reward || 0) + '）',
      'adDouble', false, doubled);
    this.text('激励视频 · 未看完不发奖；广告不可用不影响通关', card.x + card.w / 2, adY + 51, 7.5,
      'rgba(170,185,215,0.5)', 'center', 500);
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
    var card = this.modalCard('挑战失败', 340, lv ? ('第 ' + lv.id + ' 关 · ' + lv.name) : '');
    var reason = r.reason === 'bossEscaped' ? 'Boss 走到了台前，溜了。' :
      (r.reason === 'timeout' ? '时间到，目标没完成。' : '差一点点。');
    this.text(reason, card.x + card.w / 2, card.y + 86, 11.5, '#ffb0c0', 'center', 600);

    var goal = lv ? lv.goal.type : 'kills';
    var target = game.goalTarget();
    var done = goal === 'gold' ? (r.levelGold || 0) : (r.progress || 0);
    var pct = target > 0 ? Math.min(1, done / target) : 0;
    var gapText = '';
    if (goal === 'boss') {
      var maxHp = r.bossMaxHp || (lv && lv.boss ? lv.boss.hp : target);
      var hp = r.bossHp || 0;
      pct = maxHp > 0 ? Math.max(0, Math.min(1, 1 - hp / maxHp)) : 0;
      gapText = hp > 0 ? '还差 ' + Math.ceil(hp) + ' 点伤害 · 完成 ' + Math.round(pct * 100) + '%' : 'Boss 未击破';
    } else if (goal === 'gold') {
      gapText = '差 ' + Economy.formatNumber(Math.max(0, target - done)) + ' 金币 · 完成 ' + Math.round(pct * 100) + '%';
    } else {
      gapText = '差 ' + Math.max(0, target - done) + ' 个 · 完成 ' + Math.round(pct * 100) + '%';
    }
    this.text(goal === 'boss' ? 'Boss 未击破' :
      (goal === 'gold' ? '金币 ' + Economy.formatNumber(done) + ' / ' + Economy.formatNumber(target)
        : '拍扁 ' + done + ' / ' + target),
      card.x + card.w / 2, card.y + 110, 10, 'rgba(205,218,245,0.8)', 'center', 500);

    var barX = card.x + 26;
    var barY = card.y + 126;
    var barW = card.w - 52;
    this.ctx.fillStyle = 'rgba(255,255,255,0.08)';
    roundRect(this.ctx, barX, barY, barW, 6, 3);
    this.ctx.fill();
    this.ctx.fillStyle = 'rgba(255,170,120,0.9)';
    roundRect(this.ctx, barX, barY, Math.max(2, barW * pct), 6, 3);
    this.ctx.fill();

    this.text(gapText, card.x + card.w / 2, card.y + 148, 11,
      pct >= 0.7 ? '#ffd37a' : 'rgba(255,190,200,0.9)', 'center', 700);
    this.text(pct >= 0.7 ? '就差一点！升级一巴掌再回来' : '调整节奏：重掌留给扎堆的小人',
      card.x + card.w / 2, card.y + 166, 9, pct >= 0.7 ? '#ffcf8a' : 'rgba(180,195,225,0.62)', 'center', 600);

    this.text('提示：长按蓄力重掌，优先拍前排扎堆的小人；', card.x + 26, card.y + 190, 8.5,
      'rgba(180,195,225,0.62)', 'left', 500);
    this.text('限时关可以留着喘息波再收割金币。', card.x + 26, card.y + 206, 8.5,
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
    var card = this.modalCard('玩法说明', 444);
    var lines = [
      '自动巴掌每隔一段时间落下，拍扁小人换金币。',
      '点按地台补轻掌；长按 0.28 秒蓄力，松开打重掌。',
      '掌力共 3 格，用掉会慢慢恢复，别一次打空。',
      '重掌伤害 2、范围更大，还额外 +12% 暴击率。',
      '连击不断档时金币倍率上涨，10 / 25 / 50 连有里程碑。',
      '每关分波次：喘息波金币 ×1.45，爆发波更密更快。',
      '限时关按金币结算，Boss 关要让 Boss 死在台前。',
      '星星解锁皮肤：8★ 玄铁掌，20★ 熔金掌。',
      '新手 3 步：轻掌 +100、重掌 +150、首通 +250。',
      '星途：8 / 16 / 24 / 32 / 45 星各领一次性金币。',
      '首页每日登录 7 天循环；看广告可翻倍结算 / 离线收益。',
      '广告未看完不发奖；广告不可用也不会阻断继续游戏。'
    ];
    for (var i = 0; i < lines.length; i++) {
      this.text(lines[i], card.x + 24, card.y + 78 + i * 25, 9.5, 'rgba(215,225,245,0.82)', 'left', 500);
    }
    var bw = card.w - 48;
    this.bigButton(card.x + 24, card.y + card.h - 54, bw, 44, '知道了', 'close', false, true);
    this.closeButton(card);
  };

  HUD.prototype.renderSettings = function (game, state) {
    this.buttons = [];
    var card = this.modalCard('设置', 292, '音频 / 玩法 / 清档都在这里');
    var bw = card.w - 48;
    var bx = card.x + 24;
    var y = card.y + 72;
    this.bigButton(bx, y, bw, 44, state.mute ? '音效：已关闭（点击开启）' : '音效：已开启（点击静音）', 'mute', false, state.mute);
    this.bigButton(bx, y + 50, bw, 44, '玩法说明', 'help', false, true);
    this.bigButton(bx, y + 100, bw, 44, '关卡地图', 'toLevels', false, true);
    this.bigButton(bx, y + 150, bw, 44, '重新开始（清空进度）', 'reset', true);
    this.closeButton(card);
  };

  HUD.prototype.renderAd = function (state) {
    var ctx = this.ctx;
    var L = this.layout;
    var W = L.width;
    var H = L.height;
    var ad = state.ad;
    if (!ad || !ad.active) return;

    ctx.fillStyle = 'rgba(3,4,12,0.93)';
    ctx.fillRect(0, 0, W, H);

    var rewarded = ad.rewarded;
    var w = Math.min(W - 34, 330);
    var h = rewarded ? 236 : 156;
    var x = (W - w) / 2;
    var y = (H - h) / 2 - 10;

    var g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, 'rgba(34,38,62,0.99)');
    g.addColorStop(1, 'rgba(12,14,28,0.99)');
    ctx.fillStyle = g;
    roundRect(ctx, x, y, w, h, 20);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,207,120,0.4)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    this.text('模拟广告 · 未发布', W / 2, y + 26, 10, '#ffd37a', 'center', 800);
    this.text(rewarded ? (rewarded.title || '激励视频') : '插屏广告', W / 2, y + 52, 16, '#fff2dc', 'center', 800);
    if (rewarded) {
      if (rewarded.rewardText) this.text(rewarded.rewardText, W / 2, y + 78, 12, '#8fffd8', 'center', 700);
      this.text('真机将调用 tt.createRewardedVideoAd', W / 2, y + 100, 8.5, 'rgba(170,185,215,0.6)', 'center', 500);
      this.text('未看完 / 中途关闭不会发奖', W / 2, y + 116, 8.5, 'rgba(170,185,215,0.6)', 'center', 500);

      var barX = x + 34;
      var barW = w - 68;
      var barY = y + 142;
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      roundRect(ctx, barX, barY, barW, 8, 4);
      ctx.fill();
      var p = rewarded.progress || 0;
      var pg = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      pg.addColorStop(0, '#ff9fbe');
      pg.addColorStop(1, '#ffc25e');
      ctx.fillStyle = pg;
      roundRect(ctx, barX, barY, Math.max(4, barW * p), 8, 4);
      ctx.fill();
      this.text('模拟播放中 ' + Math.max(0, Math.ceil(rewarded.left)) + 's', W / 2, y + 166, 9.5,
        'rgba(220,228,250,0.75)', 'center', 500);
      this.text('Web / 未发布环境使用 Mock，不产生真实广告收益', W / 2, y + 184, 7.5,
        'rgba(160,175,205,0.5)', 'center', 500);
      this.hit('adCancel', W / 2 - 40, y + h - 48, 80, 44, false, 'adCancel', null);
      this.text('取消', W / 2, y + h - 27, 9, 'rgba(190,200,225,0.55)', 'center', 500);
    } else {
      this.text('结算后的轻量插屏 · 1 秒后自动返回', W / 2, y + 84, 9, 'rgba(170,185,215,0.65)', 'center', 500);
      var p2 = ad.interstitial ? ad.interstitial.progress : 0;
      var ibX = x + 34;
      var ibW = w - 68;
      ctx.fillStyle = 'rgba(255,255,255,0.09)';
      roundRect(ctx, ibX, y + 108, ibW, 8, 4);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,180,120,0.85)';
      roundRect(ctx, ibX, y + 108, Math.max(4, ibW * p2), 8, 4);
      ctx.fill();
    }
  };

  HUD.prototype.renderOffline = function (game, state) {
    this.buttons = [];
    var reward = state.offline;
    if (!reward) {
      state.modal = null;
      return;
    }
    var card = this.modalCard('离线收益', 320, '巴掌在你离开时也没闲着');
    var mins = Math.floor(reward.seconds / 60);
    var hours = Math.floor(mins / 60);
    var timeText = hours > 0 ? (hours + ' 小时 ' + (mins % 60) + ' 分钟') : (mins + ' 分钟');
    this.text('离开时长', card.x + 26, card.y + 84, 10, 'rgba(190,205,235,0.65)', 'left', 500);
    this.text(timeText, card.x + card.w - 26, card.y + 84, 12, '#e8eeff', 'right', 700);
    this.text('离线效率 40%   ·   上限 2 小时', card.x + 26, card.y + 110, 9, 'rgba(170,185,220,0.55)', 'left', 500);

    var doubled = !!state.offlineDoubled;
    var showGold = doubled ? reward.gold * 2 : reward.gold;
    this.text('+' + Economy.formatNumber(showGold), card.x + card.w / 2, card.y + 162, 36, '#ffe28a', 'center', 900);
    this.text(doubled ? '金币（已翻倍）' : '金币', card.x + card.w / 2, card.y + 192, 10,
      'rgba(255,225,170,0.7)', 'center', 500);
    if (reward.capped) {
      this.text('已达 2 小时上限，超出部分不再累积', card.x + card.w / 2, card.y + 210, 8.5, 'rgba(255,170,190,0.7)', 'center', 500);
    }
    var bw = card.w - 48;
    if (!doubled) {
      this.bigButton(card.x + 24, card.y + 220, bw, 40, '看广告 · 离线收益 ×2', 'adOffline', false);
      this.bigButton(card.x + 24, card.y + card.h - 56, bw, 44, '直接收下', 'collect', false, true);
    } else {
      this.bigButton(card.x + 24, card.y + card.h - 58, bw, 44, '收下金币（含翻倍）', 'collect');
    }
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

  HUD.prototype.renderComboBanner = function (state) {
    var b = state.comboBanner;
    if (!b) return;
    var ctx = this.ctx;
    var L = this.layout;
    var t = b.t || 0;
    var inT = Math.min(1, t / 0.08);
    var outT = Math.min(1, Math.max(0, ((b.life || 1.6) - t) / 0.3));
    var alpha = Math.max(0, Math.min(inT, outT));
    var scale = 0.86 + 0.14 * Math.min(1, t / 0.16) + 0.02 * Math.sin(t * 18);
    var cy = L.arena.y + L.arena.h * 0.42;
    var w = Math.min(L.width - 48, 292);
    var h = 62;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(L.width / 2, cy);
    ctx.scale(scale, scale);
    ctx.shadowColor = 'rgba(255,120,170,0.5)';
    ctx.shadowBlur = 18;
    var g = ctx.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
    g.addColorStop(0, 'rgba(52,20,36,0.96)');
    g.addColorStop(0.5, 'rgba(34,16,40,0.97)');
    g.addColorStop(1, 'rgba(20,14,40,0.97)');
    ctx.fillStyle = g;
    roundRect(ctx, -w / 2, -h / 2, w, h, 16);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,214,150,0.9)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    this.text('连击里程碑 · x' + b.combo, 0, -h / 2 + 16, 10, '#ffd9a0', 'center', 700);
    this.text(b.title, 0, -1, 23, '#fff6e4', 'center', 900);
    this.text(b.sub, 0, h / 2 - 12, 9, 'rgba(255,225,190,0.9)', 'center', 600);
    ctx.restore();
  };

  HUD.prototype.render = function (game, state) {
    var hasModal = !!state.modal;
    this.buttons = [];

    if (state.screen === 'levels') {
      this.renderLevels(game, state);
    } else if (state.screen === 'home' || state.screen === 'title') {
      this.renderHome(game, state);
    } else if (state.screen === 'play' && !hasModal) {
      this.renderTop(game, state);
      this.renderPanel(game, state);
      this.renderEnergy(game);
      this.renderComboBanner(state);
    }

    if (state.modal === 'achievements') this.renderAchievements(game, state);
    else if (state.modal === 'skins') this.renderSkins(game, state);
    else if (state.modal === 'starRoad') this.renderStarRoad(game, state);
    else if (state.modal === 'pause') this.renderPause(game, state);
    else if (state.modal === 'help') this.renderHelp(game, state);
    else if (state.modal === 'settings') this.renderSettings(game, state);
    else if (state.modal === 'offline') this.renderOffline(game, state);
    else if (state.modal === 'reset') this.renderResetConfirm(game, state);
    else if (state.modal === 'clear') this.renderClear(game, state);
    else if (state.modal === 'fail') this.renderFail(game, state);

    if (!hasModal) this.renderToasts(state);
    if (state.ad && state.ad.active) this.renderAd(state);
  };

  return HUD;
}));
