/** 首页：漂浮卡组、标题、人数选择、开始对局、数据条 */
'use strict';

var theme = require('../render/theme');
var cardRenderer = require('../render/card');
var geometry = require('../engine/geometry');
var gameConfig = require('../config/gameConfig');
var layoutMod = require('./layout');
var adsConfig = require('../ads/adConfig');
var metaMod = require('../meta');

var C = theme.C;

function demoCard(owner, dots) {
  var kinds = ['triangle', 'square', 'rect', 'square'];
  var sockets = kinds.map(function (kind, i) {
    return geometry.makeSocket(i, kind, dots[i] || 0, i % 2 === 0 ? 'solid' : 'hollow');
  });
  return {
    id: 'demo-' + owner,
    owner: owner,
    sockets: sockets,
    backSockets: sockets.map(function (s) {
      return { index: s.index, x: -s.x, y: s.y, kind: s.kind, style: s.style, dots: s.dots };
    }),
    totalDots: dots.reduce(function (a, b) {
      return a + b;
    }, 0),
  };
}

var DEMOS = [
  { card: demoCard(0, [2, 1, 3, 1]), color: gameConfig.PLAYER_COLORS.blue, x: 26, y: 34, rot: -12, z: 1 },
  { card: demoCard(1, [1, 3, 1, 2]), color: gameConfig.PLAYER_COLORS.red, x: 92, y: 8, rot: 9, z: 2 },
  { card: demoCard(2, [3, 1, 2, 1]), color: gameConfig.PLAYER_COLORS.green, x: 158, y: 40, rot: -5, z: 3 },
];

function draw(ctx, app) {
  var state = app.state;
  var W = app.platform.width;
  var H = app.platform.height;
  var s = layoutMod.scaleOf(W);
  // 内容较多，矮屏时整体等比缩小，避免面板被裁切
  var needed = 6 + 84 + 76 + 356 + 24 + 96;
  var availH = H - app.platform.safeTop - app.platform.safeBottom;
  if (needed * s > availH) s = Math.max(0.66, availH / needed);
  var pad = 14 * s;
  var y = app.platform.safeTop + 6 * s;
  var panelH = 356 * s;
  var titleH = 84 * s;
  var availHero = H - app.platform.safeBottom - y - titleH - 76 * s - panelH - 24 * s;
  var showHero = availHero >= 108 * s;
  var heroH = showHero ? Math.min(196 * s, availHero) : 14 * s;
  var cardH = showHero ? Math.min(120 * s, Math.max(64 * s, availHero - 44 * s)) : 0;
  var cardW = cardH / 1.4;
  var heroScale = cardW / (86 * s);
  var t = app.now() / 1000;
  var cardTop = y + Math.max(0, (heroH - cardH - 44 * s) / 2);
  if (showHero) {
    for (var i = 0; i < DEMOS.length; i += 1) {
      var demo = DEMOS[i];
      var float = Math.sin(t * 1.5 + i * 0.9) * 4 * s;
      cardRenderer.drawCard(
        ctx,
        demo.card,
        demo.color,
        pad + demo.x * s * heroScale + cardW / 2,
        cardTop + demo.y * s * heroScale + cardH / 2 + float,
        cardW,
        cardH,
        { rotation: demo.rot },
      );
    }
  }

  // 右上角标签
  var badgeLabel = '叠放覆盖 · 2–4 人';
  var badgeW = theme.measure(ctx, badgeLabel, 9 * s, 700) + 18 * s;
  theme.fillRR(ctx, W - pad - badgeW, y + 8 * s, badgeW, 20 * s, 10 * s, 'rgba(245, 196, 81, 0.1)');
  theme.strokeRR(ctx, W - pad - badgeW, y + 8 * s, badgeW, 20 * s, 10 * s, 'rgba(245, 196, 81, 0.35)', 1);
  theme.text(ctx, badgeLabel, W - pad - badgeW / 2, y + 18 * s, { size: 9 * s, weight: 700, color: C.goldSoft, align: 'center' });

  y += heroH;

  // 标题
  theme.text(ctx, '小叠一把', W / 2, y + 20 * s, { size: 36 * s, weight: 900, color: '#f4f7ff', align: 'center' });
  theme.text(ctx, '叠住对手，露出自己', W / 2, y + 50 * s, { size: 15 * s, weight: 700, color: C.gold, align: 'center' });
  theme.text(ctx, '旋转 · 翻面 · 同形覆盖，打完牌堆见分晓', W / 2, y + 70 * s, {
    size: 11 * s,
    weight: 500,
    color: 'rgba(232, 237, 247, 0.62)',
    align: 'center',
  });
  y += titleH;

  // 每日挑战卡片
  var daily = metaMod.dailyView(state.profile, app.now());
  var dailyH = 64 * s;
  theme.fillRR(ctx, pad, y, W - pad * 2, dailyH, 14 * s, 'rgba(245, 196, 81, 0.06)');
  theme.strokeRR(ctx, pad, y, W - pad * 2, dailyH, 14 * s, 'rgba(245, 196, 81, 0.28)', 1);
  theme.text(ctx, '每日挑战', pad + 12 * s, y + 17 * s, { size: 11 * s, weight: 800, color: C.goldSoft });
  var dailyBtnW = 84 * s;
  var dailyTextW = W - pad * 2 - 24 * s - dailyBtnW - 8 * s;
  var dailySub = daily.done
    ? daily.key.slice(4, 6) + '/' + daily.key.slice(6, 8) + ' 已完成 · 最佳露点 ' + daily.best
    : daily.key.slice(4, 6) + '/' + daily.key.slice(6, 8) + ' 未挑战 · 同日期同牌序';
  theme.textFit(ctx, dailySub, pad + 12 * s, y + 36 * s, dailyTextW, {
    size: 9 * s,
    weight: 500,
    color: 'rgba(232, 237, 247, 0.72)',
  });
  var streakLabel = daily.best > 0
    ? (daily.tierName ? daily.tierName + ' · ' : '') + '最佳 ' + daily.best + (daily.nextMin > daily.best ? ' · 还差 ' + (daily.nextMin - daily.best) + ' 点到' + daily.nextName : ' · 已达标')
    : '目标：露点 ' + daily.nextMin + ' 起拿' + daily.nextName + '，连续打卡有额外星币';
  theme.textFit(ctx, streakLabel, pad + 12 * s, y + 51 * s, dailyTextW, {
    size: 8 * s,
    weight: 600,
    color: daily.streak > 0 ? C.green : 'rgba(154, 167, 199, 0.85)',
  });
  var dailyBtnH = 32 * s;
  var dailyBtnX = W - pad - 12 * s - dailyBtnW;
  var dailyBtnY = y + (dailyH - dailyBtnH) / 2;
  theme.fillRR(ctx, dailyBtnX, dailyBtnY, dailyBtnW, dailyBtnH, 10 * s, theme.linearFill(ctx, dailyBtnX, 0, dailyBtnW, 0, '#f5c451', '#ffa64d', true));
  theme.text(ctx, daily.done ? '再挑战' : '开始挑战', dailyBtnX + dailyBtnW / 2, dailyBtnY + dailyBtnH / 2, {
    size: 11 * s,
    weight: 800,
    color: '#241505',
    align: 'center',
  });
  app.addHotspot('btn-daily', dailyBtnX, dailyBtnY, dailyBtnW, dailyBtnH, function () {
    app.actions.startDaily();
  });
  y += dailyH + 12 * s;

  // 面板
  var panelX = pad;
  var panelW = W - pad * 2;
  var panelY = y;
  var innerX = panelX + 14 * s;
  var innerW = panelW - 28 * s;
  var cursor = panelY + 14 * s;

  theme.panelRect(ctx, panelX, panelY, panelW, panelH, 20 * s);
  theme.text(ctx, '对局人数', innerX, cursor + 4 * s, { size: 11 * s, weight: 600, color: 'rgba(232, 237, 247, 0.72)' });
  theme.text(ctx, '推荐 3 人局', innerX + innerW, cursor + 4 * s, { size: 9 * s, weight: 500, color: C.gold, align: 'right' });
  cursor += 16 * s;

  var counts = [2, 3, 4];
  var gap = 8 * s;
  var btnW = (innerW - gap * 2) / 3;
  var btnH = 50 * s;
  for (var n = 0; n < counts.length; n += 1) {
    var count = counts[n];
    var bx = innerX + n * (btnW + gap);
    var active = state.playerCount === count;
    theme.fillRR(ctx, bx, cursor, btnW, btnH, 12 * s, active ? 'rgba(61, 220, 151, 0.12)' : 'rgba(255, 255, 255, 0.03)');
    theme.strokeRR(ctx, bx, cursor, btnW, btnH, 12 * s, active ? C.green : 'rgba(255, 255, 255, 0.1)', active ? 1.5 : 1);
    theme.text(ctx, count + ' 人局', bx + btnW / 2, cursor + 20 * s, { size: 13 * s, weight: 700, color: C.text, align: 'center' });
    theme.text(ctx, count === 2 ? '快节奏' : count === 3 ? '推荐' : '更拥挤', bx + btnW / 2, cursor + 36 * s, {
      size: 9 * s,
      weight: 500,
      color: 'rgba(154, 167, 199, 0.9)',
      align: 'center',
    });
    (function (value) {
      app.addHotspot('players-' + value, bx, cursor, btnW, btnH, function () {
        app.actions.setPlayerCount(value);
      });
    }(count));
  }
  cursor += btnH + 12 * s;

  // 模式与 AI 强度
  theme.text(ctx, '对局模式', innerX, cursor + 4 * s, { size: 11 * s, weight: 600, color: 'rgba(232, 237, 247, 0.72)' });
  var aiLevel = gameConfig.aiLevelFor(state.mode, state.profile.matches);
  theme.text(ctx, 'AI ' + gameConfig.AI_LEVEL_LABELS[aiLevel], innerX + innerW, cursor + 4 * s, {
    size: 9 * s,
    weight: 700,
    color: C.blueSoft,
    align: 'right',
  });
  cursor += 16 * s;

  var modeGap = 6 * s;
  var modeW = (innerW - modeGap * 2) / 3;
  var modeH = 52 * s;
  gameConfig.MODE_ORDER.forEach(function (key, idx) {
    var mode = gameConfig.GAME_MODES[key];
    var mx = innerX + idx * (modeW + modeGap);
    var active = state.mode === key;
    theme.fillRR(ctx, mx, cursor, modeW, modeH, 10 * s, active ? 'rgba(74, 168, 255, 0.14)' : 'rgba(255, 255, 255, 0.03)');
    theme.strokeRR(ctx, mx, cursor, modeW, modeH, 10 * s, active ? C.blue : 'rgba(255, 255, 255, 0.1)', active ? 1.5 : 1);
    theme.text(ctx, mode.name, mx + modeW / 2, cursor + 18 * s, {
      size: 12 * s,
      weight: 700,
      color: active ? C.text : 'rgba(223, 230, 245, 0.88)',
      align: 'center',
    });
    theme.textFit(ctx, mode.tag, mx + modeW / 2, cursor + 36 * s, modeW - 8 * s, {
      size: 8 * s,
      weight: 500,
      color: active ? C.blueSoft : 'rgba(154, 167, 199, 0.85)',
      align: 'center',
    });
    app.addHotspot('mode-' + key, mx, cursor, modeW, modeH, function () {
      app.actions.setMode(key);
    });
  });
  cursor += modeH + 12 * s;

  // 开始按钮
  var currentMode = gameConfig.GAME_MODES[state.mode] || gameConfig.GAME_MODES.classic;
  var startH = 48 * s;
  theme.fillRR(ctx, innerX, cursor, innerW, startH, 14 * s, theme.linearFill(ctx, innerX, 0, innerW, 0, C.blue, C.green, true));
  theme.text(ctx, state.starting ? '准备中…' : '开始 · ' + currentMode.name, innerX + innerW / 2, cursor + startH / 2, {
    size: 16 * s,
    weight: 900,
    color: '#04121f',
    align: 'center',
  });
  app.addHotspot('btn-start', innerX, cursor, innerW, startH, function () {
    app.actions.startMatch();
  });
  cursor += startH + 8 * s;

  theme.text(ctx, '第一次玩？进入后会有分步引导', innerX + innerW / 2, cursor + 4 * s, {
    size: 9 * s,
    weight: 500,
    color: 'rgba(154, 167, 199, 0.8)',
    align: 'center',
  });
  cursor += 16 * s;

  // 次级按钮：玩法说明 / 成就 / 关于广告
  var secH = 36 * s;
  var secGap = 6 * s;
  var secW = (innerW - secGap * 2) / 3;
  var unlockedCount = metaMod.unlockedCount(state.profile);
  var secItems = [
    { id: 'btn-rules', label: '玩法说明', run: function () { app.actions.toggleRules(true); } },
    { id: 'btn-achievements', label: '成就 ' + unlockedCount + '/' + metaMod.ACHIEVEMENTS.length, run: function () { app.actions.toggleAchievements(true); } },
    { id: 'btn-about-ad', label: '关于广告', run: function () { app.actions.toast('免费游戏 · 含激励视频'); } },
  ];
  for (var si = 0; si < secItems.length; si += 1) {
    var sx = innerX + si * (secW + secGap);
    theme.fillRR(ctx, sx, cursor, secW, secH, 11 * s, 'rgba(255, 255, 255, 0.02)');
    theme.strokeRR(ctx, sx, cursor, secW, secH, 11 * s, 'rgba(255, 255, 255, 0.12)', 1);
    theme.textFit(ctx, secItems[si].label, sx + secW / 2, cursor + secH / 2, secW - 8 * s, {
      size: 10 * s,
      weight: 500,
      color: '#dfe6f5',
      align: 'center',
    });
    (function (item) {
      app.addHotspot(item.id, sx, cursor, secW, secH, item.run);
    }(secItems[si]));
  }
  cursor += secH + 14 * s;

  // 数据条
  var statsH = 48 * s;
  theme.fillRR(ctx, innerX, cursor, innerW, statsH, 12 * s, 'rgba(255, 255, 255, 0.03)');
  var stats = [
    { value: state.profile.starCoins, label: '星币' },
    { value: state.profile.bestScore, label: '最佳露点' },
    { value: state.profile.bestCombo, label: '最高叠击' },
    { value: state.profile.matches, label: '已玩局数' },
  ];
  var itemW = innerW / 4;
  for (var k = 0; k < stats.length; k += 1) {
    var ix = innerX + k * itemW;
    theme.text(ctx, String(stats[k].value), ix + itemW / 2, cursor + 18 * s, { size: 15 * s, weight: 800, color: C.gold, align: 'center' });
    theme.text(ctx, stats[k].label, ix + itemW / 2, cursor + 34 * s, { size: 8 * s, weight: 500, color: 'rgba(154, 167, 199, 0.85)', align: 'center' });
    if (k > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(ix - 0.5, cursor + 12 * s, 1, 24 * s);
    }
  }
  cursor += statsH + 14 * s;

  // 页脚
  var devNotes = [];
  if (adsConfig.AD_CONFIG.useMock) devNotes.push('Mock 广告');
  if (gameConfig.DEBUG_BRIDGE_ENABLED) devNotes.push('调试桥开启');
  var footer = '灵感来自叠放覆盖桌游 · 独立实现' + (devNotes.length ? ' · 开发环境：' + devNotes.join(' / ') : '');
  var footerY = Math.min(H - app.platform.safeBottom - 14 * s, cursor + 20 * s);
  theme.textFit(ctx, footer, W / 2, footerY, W - pad * 2, {
    size: 8.5 * s,
    weight: 500,
    color: 'rgba(154, 167, 199, 0.52)',
    align: 'center',
  });
}

module.exports = { draw: draw };
