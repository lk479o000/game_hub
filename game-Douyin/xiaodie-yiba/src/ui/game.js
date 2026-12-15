/** 对局界面：顶栏、状态条、新手引导、玩家条、棋盘、操作行、手牌托盘、放置按钮 */
'use strict';

var theme = require('../render/theme');
var cardRenderer = require('../render/card');
var boardRenderer = require('../render/board');
var gameConfig = require('../config/gameConfig');
var layoutMod = require('./layout');

var C = theme.C;

var GUIDE_TIPS = [
  { title: '第一步 · 选牌', body: '从下方「顶牌 / 底牌」里选一张，牌角写着可放几处。' },
  { title: '第二步 · 选落点', body: '点棋盘上金色高亮的形状，它是可以覆盖的同形角标。' },
  { title: '第三步 · 调朝向', body: '用「旋转 / 翻面」把预览调成绿色，再点确认。' },
  { title: '第四步 · 确认放置', body: '点「确认放置」压住对手圆点，压得越多叠击越高。' },
  { title: '无处可放', body: '顶牌和底牌都没位置时，点「单独放置」放到空白处。' },
];

function drawIconButton(ctx, app, id, x, y, size, label, handler) {
  theme.fillRR(ctx, x, y, size, size, size * 0.3, 'rgba(255, 255, 255, 0.04)');
  theme.strokeRR(ctx, x, y, size, size, size * 0.3, C.lineSoft, 1);
  theme.text(ctx, label, x + size / 2, y + size / 2 + 0.5, { size: size * 0.5, weight: 600, color: '#dfe6f5', align: 'center' });
  app.addHotspot(id, x, y, size, size, handler);
}

function guideStepOf(state) {
  if (state.noLegalMoves) return 4;
  if (!state.selectedPile) return 0;
  if (!state.selectedTarget) return 1;
  if (!state.selectedPlacement) return 2;
  return 3;
}

function drawTopBar(ctx, app, L) {
  var state = app.state;
  var s = L.s;
  var bar = L.topBar;
  var size = 32 * s;
  drawIconButton(ctx, app, 'btn-back', bar.x, bar.y + (bar.h - size) / 2, size, '←', function () {
    app.actions.goHome();
  });
  drawIconButton(ctx, app, 'btn-rules-game', bar.x + bar.w - size, bar.y + (bar.h - size) / 2, size, '?', function () {
    app.actions.toggleRules(true);
  });

  var match = state.match;
  var centerX = bar.x + bar.w / 2;
  theme.text(ctx, '小叠一把', centerX, bar.y + 11 * s, { size: 15 * s, weight: 800, color: C.text, align: 'center' });
  var modeInfo = gameConfig.GAME_MODES[app.state.mode] || gameConfig.GAME_MODES.classic;
  theme.text(ctx, modeInfo.name + ' · 第 ' + match.turnCount + ' 手 · 共 ' + match.players.length * (match.deckSize || gameConfig.DECK_SIZE) + ' 张', centerX, bar.y + 26 * s, {
    size: 9 * s,
    weight: 500,
    color: 'rgba(154, 167, 199, 0.8)',
    align: 'center',
  });
}

function drawStatus(ctx, app, L) {
  var state = app.state;
  var s = L.s;
  var row = L.status;
  var match = state.match;
  var current = match.players[match.turn];
  var isHumanTurn = !!current && current.isHuman && !match.ended && !state.aiThinking;
  var turnText = match.ended
    ? '本局结束'
    : state.aiThinking || !current || !current.isHuman
      ? (current ? current.name : 'AI') + ' 思考中…'
      : '你的回合';

  var pillH = 20 * s;
  var textW = theme.measure(ctx, turnText, 10 * s, 700) + 18 * s;
  theme.fillRR(ctx, row.x, row.y + (row.h - pillH) / 2, textW, pillH, pillH / 2, isHumanTurn ? 'rgba(61, 220, 151, 0.14)' : 'rgba(245, 196, 81, 0.14)');
  theme.strokeRR(ctx, row.x, row.y + (row.h - pillH) / 2, textW, pillH, pillH / 2, isHumanTurn ? 'rgba(61, 220, 151, 0.42)' : 'rgba(245, 196, 81, 0.35)', 1);
  theme.text(ctx, turnText, row.x + textW / 2, row.y + row.h / 2, {
    size: 10 * s,
    weight: 700,
    color: isHumanTurn ? '#7ff0bf' : C.gold,
    align: 'center',
  });

  var cursor = row.x + textW + 6 * s;
  if (state.combo >= 2) {
    var comboLabel = '叠击 ×' + state.combo;
    var comboW = theme.measure(ctx, comboLabel, 10 * s, 900) + 16 * s;
    theme.fillRR(ctx, cursor, row.y + (row.h - pillH) / 2, comboW, pillH, pillH / 2, theme.linearFill(ctx, cursor, 0, comboW, 0, 'rgba(245, 196, 81, 0.3)', 'rgba(255, 93, 108, 0.25)', true));
    theme.strokeRR(ctx, cursor, row.y + (row.h - pillH) / 2, comboW, pillH, pillH / 2, 'rgba(245, 196, 81, 0.5)', 1);
    theme.text(ctx, comboLabel, cursor + comboW / 2, row.y + row.h / 2, { size: 10 * s, weight: 900, color: '#fff3c4', align: 'center' });
    cursor += comboW + 6 * s;
  }

  theme.textFit(ctx, state.message || '', row.x + row.w, row.y + row.h / 2, Math.max(40, row.x + row.w - cursor), {
    size: 10 * s,
    weight: 500,
    color: 'rgba(154, 167, 199, 0.9)',
    align: 'right',
  });
}

function drawGuide(ctx, app, L) {
  var state = app.state;
  var s = L.s;
  var rect = L.guide;
  var step = guideStepOf(state);
  var tip = GUIDE_TIPS[Math.max(0, Math.min(GUIDE_TIPS.length - 1, step))];

  theme.fillRR(ctx, rect.x, rect.y, rect.w, rect.h, 12 * s, 'rgba(19, 28, 50, 0.92)');
  theme.strokeRR(ctx, rect.x, rect.y, rect.w, rect.h, 12 * s, 'rgba(245, 196, 81, 0.36)', 1);

  var badge = 26 * s;
  theme.fillRR(ctx, rect.x + 8 * s, rect.y + (rect.h - badge) / 2, badge, badge, 8 * s, 'rgba(245, 196, 81, 0.16)');
  theme.text(ctx, step >= 4 ? '提示' : '0' + (step + 1), rect.x + 8 * s + badge / 2, rect.y + rect.h / 2, {
    size: 10 * s,
    weight: 900,
    color: C.gold,
    align: 'center',
  });

  var textX = rect.x + 8 * s + badge + 8 * s;
  var skipW = 34 * s;
  var textW = rect.w - (textX - rect.x) - skipW - 26 * s;
  theme.textFit(ctx, tip.title, textX, rect.y + 15 * s, textW, { size: 11 * s, weight: 700, color: C.gold });
  theme.textFit(ctx, tip.body, textX, rect.y + 31 * s, textW, { size: 9 * s, weight: 500, color: 'rgba(232, 237, 247, 0.72)' });

  var dotX = rect.x + rect.w - skipW - 12 * s - 4 * 7 * s;
  for (var i = 0; i < 4; i += 1) {
    ctx.beginPath();
    ctx.arc(dotX + i * 7 * s, rect.y + 24 * s, 2 * s, 0, Math.PI * 2);
    ctx.fillStyle = step >= i ? C.gold : 'rgba(255, 255, 255, 0.18)';
    ctx.fill();
  }

  var skipX = rect.x + rect.w - skipW - 8 * s;
  theme.fillRR(ctx, skipX, rect.y + (rect.h - 22 * s) / 2, skipW, 22 * s, 11 * s, 'rgba(255, 255, 255, 0.06)');
  theme.text(ctx, '跳过', skipX + skipW / 2, rect.y + rect.h / 2, { size: 9 * s, weight: 600, color: 'rgba(223, 230, 245, 0.8)', align: 'center' });
  app.addHotspot('btn-guide-skip', skipX, rect.y + (rect.h - 22 * s) / 2, skipW, 22 * s, function () {
    app.actions.skipGuide();
  });
}

function drawPlayerBar(ctx, app, L) {
  var state = app.state;
  var s = L.s;
  var bar = L.playerBar;
  var match = state.match;
  var scores = state.visibleScores || [];
  var maxScore = Math.max.apply(null, [0].concat(scores));
  var gap = 6 * s;
  var count = match.players.length;
  var chipW = (bar.w - gap * (count - 1)) / count;
  var chipH = bar.h;

  for (var i = 0; i < count; i += 1) {
    var player = match.players[i];
    var color = gameConfig.PLAYER_COLORS[player.color];
    var active = match.turn === player.index && !match.ended;
    var score = scores[player.index] || 0;
    var leading = maxScore > 0 && score === maxScore;
    var x = bar.x + i * (chipW + gap);

    theme.fillRR(ctx, x, bar.y, chipW, chipH, 10 * s, 'rgba(255, 255, 255, 0.03)');
    theme.strokeRR(ctx, x, bar.y, chipW, chipH, 10 * s, active ? color.hex : 'rgba(255, 255, 255, 0.08)', active ? 1.5 : 1);
    theme.fillRR(ctx, x, bar.y, 3 * s, chipH, 2 * s, color.hex);

    ctx.beginPath();
    ctx.arc(x + 10 * s, bar.y + 12 * s, 3 * s, 0, Math.PI * 2);
    ctx.fillStyle = color.hex;
    ctx.fill();

    theme.textFit(ctx, player.name, x + 16 * s, bar.y + 12 * s, chipW - (player.isHuman ? 46 : 24) * s, {
      size: 10 * s,
      weight: 700,
      color: active ? color.light : '#dfe6f5',
    });

    if (player.isHuman) {
      var youX = x + chipW - 18 * s;
      theme.fillRR(ctx, youX, bar.y + 5 * s, 14 * s, 13 * s, 4 * s, 'rgba(245, 196, 81, 0.22)');
      theme.text(ctx, '你', youX + 7 * s, bar.y + 11.5 * s, { size: 8 * s, weight: 700, color: C.gold, align: 'center' });
    }
    if (leading) {
      theme.text(ctx, '♛', x + chipW - 7 * s, bar.y + 11 * s, { size: 11 * s, weight: 700, color: C.gold, align: 'center' });
    }

    theme.text(ctx, '牌 ' + player.deck.length, x + 8 * s, bar.y + 30 * s, { size: 9 * s, weight: 500, color: 'rgba(154, 167, 199, 0.85)' });
    theme.text(ctx, String(score), x + chipW - 18 * s, bar.y + 30 * s, { size: 12 * s, weight: 800, color: color.hex, align: 'right' });
    theme.text(ctx, '露', x + chipW - 7 * s, bar.y + 30.5 * s, { size: 8 * s, weight: 500, color: 'rgba(154, 167, 199, 0.85)', align: 'center' });
  }
}

function drawActionRow(ctx, app, L) {
  var state = app.state;
  var s = L.s;
  var row = L.actionRow;
  var gap = 6 * s;
  var ghostW = 46 * s;
  var btnW = (row.w - gap * 3 - ghostW) / 3;
  var canAdjust = state.previewOptions.length > 0;
  var current = state.match.players[state.match.turn];
  var isHumanTurn = !!current && current.isHuman && !state.match.ended && !state.aiThinking;

  function actionBtn(id, x, w, icon, label, accent, disabled, handler) {
    var bg = accent === 'gold' ? 'rgba(245, 196, 81, 0.1)' : 'rgba(74, 168, 255, 0.08)';
    var border = accent === 'gold' ? 'rgba(245, 196, 81, 0.4)' : 'rgba(74, 168, 255, 0.3)';
    ctx.save();
    if (disabled) ctx.globalAlpha = 0.35;
    theme.fillRR(ctx, x, row.y, w, row.h, 10 * s, bg);
    theme.strokeRR(ctx, x, row.y, w, row.h, 10 * s, border, 1);
    var iconW = theme.measure(ctx, icon, 12 * s, 600);
    var labelW = theme.measure(ctx, label, 10 * s, 600);
    var contentW = iconW + labelW + 3 * s;
    var startX = x + (w - contentW) / 2;
    theme.text(ctx, icon, startX + iconW / 2, row.y + row.h / 2, {
      size: 12 * s,
      weight: 600,
      color: accent === 'gold' ? C.gold : C.blueSoft,
      align: 'center',
    });
    theme.text(ctx, label, startX + iconW + 3 * s, row.y + row.h / 2, { size: 10 * s, weight: 600, color: '#dfe6f5' });
    ctx.restore();
    if (!disabled) app.addHotspot(id, x, row.y, w, row.h, handler);
  }

  actionBtn('btn-rotate', row.x, btnW, '↻', '旋转', 'blue', !canAdjust, function () {
    app.actions.cycleRotation();
  });
  actionBtn('btn-flip', row.x + btnW + gap, btnW, '⇋', '翻面', 'blue', !canAdjust, function () {
    app.actions.flipPreview();
  });
  var freeBudget = state.profile.matches < gameConfig.NEW_PLAYER_MATCHES ? gameConfig.NEW_PLAYER_FREE_HINTS : 1;
  var freeLeft = Math.max(0, freeBudget - (state.hintFreeUsed || 0));
  var hintLabel = state.adBusy ? '广告…' : freeLeft > 0 ? '提示 · 免费' + freeLeft : '提示 · 广告';
  actionBtn('btn-hint', row.x + (btnW + gap) * 2, btnW, '✦', hintLabel, 'gold', !isHumanTurn || state.adBusy, function () {
    app.actions.requestHint();
  });

  var ghostX = row.x + row.w - ghostW;
  theme.fillRR(ctx, ghostX, row.y, ghostW, row.h, 10 * s, 'rgba(255, 255, 255, 0.02)');
  theme.strokeRR(ctx, ghostX, row.y, ghostW, row.h, 10 * s, C.lineSoft, 1);
  theme.text(ctx, '规则', ghostX + ghostW / 2, row.y + row.h / 2, { size: 10 * s, weight: 500, color: 'rgba(223, 230, 245, 0.8)', align: 'center' });
  app.addHotspot('btn-rules-action', ghostX, row.y, ghostW, row.h, function () {
    app.actions.toggleRules(true);
  });
}

function drawHandTray(ctx, app, L) {
  var state = app.state;
  var s = L.s;
  var tray = L.tray;
  var player = state.match.players[0];
  var color = gameConfig.PLAYER_COLORS[player.color];
  var disabled = !(state.match.players[state.match.turn] && state.match.players[state.match.turn].isHuman) || state.aiThinking || state.showResult;

  // 头部
  ctx.beginPath();
  ctx.arc(tray.x + 7 * s, tray.y + 8 * s, 4 * s, 0, Math.PI * 2);
  ctx.fillStyle = color.hex;
  ctx.fill();
  theme.text(ctx, player.name, tray.x + 15 * s, tray.y + 8 * s, { size: 12 * s, weight: 700, color: C.text });
  var tagX = tray.x + 15 * s + theme.measure(ctx, player.name, 12 * s, 700) + 6 * s;
  theme.fillRR(ctx, tagX, tray.y + 1.5 * s, 52 * s, 14 * s, 4 * s, C.gold);
  theme.text(ctx, '你的手牌', tagX + 26 * s, tray.y + 8.5 * s, { size: 8 * s, weight: 700, color: C.bg, align: 'center' });

  var remainW = 88 * s;
  var remainX = tray.x + tray.w - remainW;
  theme.text(ctx, '剩余 ' + player.deck.length + ' 张', remainX + remainW, tray.y + 5 * s, { size: 9 * s, weight: 500, color: 'rgba(154, 167, 199, 0.9)', align: 'right' });
  var barY = tray.y + 13 * s;
  theme.fillRR(ctx, remainX, barY, remainW, 3 * s, 2 * s, 'rgba(255, 255, 255, 0.1)');
  theme.fillRR(ctx, remainX, barY, remainW * Math.max(0, Math.min(1, player.deck.length / (state.match.deckSize || gameConfig.DECK_SIZE))), 3 * s, 2 * s, color.hex);

  var cardW = tray.cardW;
  var cardH = tray.cardH;
  var rowY = tray.y + 20 * s;
  var wrapPad = 4 * s;
  var wrapW = cardW + wrapPad * 2;
  var wrapH = 16 * s + cardH + wrapPad * 2;

  function handCard(pile, x, label) {
    var card = pile === 'top' ? player.deck[0] : player.deck[player.deck.length - 1];
    var selected = state.selectedPile === pile;
    var counts = state.pileLegalCounts || { top: 0, bottom: 0 };
    var showCount = !disabled && state.match.players[state.match.turn].isHuman;
    var count = counts[pile];

    ctx.save();
    if (disabled) ctx.globalAlpha = 0.55;
    theme.fillRR(ctx, x, rowY, wrapW, wrapH, 12 * s, selected ? 'rgba(61, 220, 151, 0.1)' : 'rgba(255, 255, 255, 0.03)');
    if (selected) theme.strokeRR(ctx, x, rowY, wrapW, wrapH, 12 * s, C.green, 2 * s);
    theme.text(ctx, label, x + wrapPad + 2 * s, rowY + 8 * s, { size: 10 * s, weight: 700, color: '#e8edf7' });
    theme.text(ctx, card ? card.totalDots + ' 点' : '—', x + wrapW - wrapPad - 2 * s, rowY + 8 * s, {
      size: 9 * s,
      weight: 600,
      color: C.gold,
      align: 'right',
    });

    if (!card) {
      theme.strokeRR(ctx, x + wrapPad, rowY + 16 * s, cardW, cardH, 10 * s, 'rgba(255, 255, 255, 0.16)', 1);
      theme.text(ctx, '已出完', x + wrapPad + cardW / 2, rowY + 16 * s + cardH / 2, {
        size: 11 * s,
        weight: 500,
        color: 'rgba(154, 167, 199, 0.7)',
        align: 'center',
      });
    } else {
      cardRenderer.drawCard(ctx, card, color, x + wrapW / 2, rowY + 16 * s + cardH / 2, cardW, cardH, { highlight: selected });
    }
    ctx.restore();

    if (showCount && card) {
      var badgeLabel = count === 0 ? '无解' : '可放 ' + count;
      var badgeW = theme.measure(ctx, badgeLabel, 8 * s, 700) + 12 * s;
      var bx = x + wrapW - badgeW - 2 * s;
      var by = rowY + 16 * s + cardH - 11 * s;
      theme.fillRR(ctx, bx, by, badgeW, 14 * s, 6 * s, count === 0 ? 'rgba(46, 18, 22, 0.92)' : 'rgba(9, 30, 22, 0.92)');
      theme.strokeRR(ctx, bx, by, badgeW, 14 * s, 6 * s, count === 0 ? 'rgba(255, 93, 108, 0.55)' : 'rgba(61, 220, 151, 0.6)', 1);
      theme.text(ctx, badgeLabel, bx + badgeW / 2, by + 7 * s, { size: 8 * s, weight: 700, color: '#d7fbe8', align: 'center' });
    }

    if (!disabled) {
      app.addHotspot(pile === 'top' ? 'hand-top' : 'hand-bottom', x, rowY, wrapW, wrapH, function () {
        app.actions.selectPile(pile);
      });
    }
  }

  handCard('top', tray.x + 2 * s, '顶牌');
  if (player.deck.length > 1) {
    handCard('bottom', tray.x + 2 * s + wrapW + 10 * s, '底牌');
  } else if (player.deck.length === 1) {
    theme.text(ctx, '最后一张', tray.x + 2 * s + wrapW + 12 * s, rowY + wrapH - 16 * s, {
      size: 10 * s,
      weight: 500,
      color: 'rgba(154, 167, 199, 0.75)',
    });
  }

  // 规则提示
  var hintX = tray.x + tray.w - 2 * s;
  var hintY = rowY + wrapH - 8 * s;
  theme.text(ctx, '出牌规则', hintX, hintY - 20 * s, { size: 9 * s, weight: 700, color: 'rgba(245, 196, 81, 0.85)', align: 'right' });
  theme.text(ctx, '顶牌 / 底牌二选一', hintX, hintY - 8 * s, { size: 8 * s, weight: 500, color: 'rgba(154, 167, 199, 0.8)', align: 'right' });
  theme.text(ctx, '同形状才能覆盖', hintX, hintY + 4 * s, { size: 8 * s, weight: 500, color: 'rgba(154, 167, 199, 0.8)', align: 'right' });
}

function drawButtons(ctx, app, L) {
  var state = app.state;
  var s = L.s;
  var rect = L.buttons;
  if (!rect) return;

  if (L.showFree) {
    theme.fillRR(ctx, rect.x, rect.y, rect.w, rect.h, 12 * s, 'rgba(255, 166, 77, 0.12)');
    theme.strokeRR(ctx, rect.x, rect.y, rect.w, rect.h, 12 * s, 'rgba(255, 166, 77, 0.45)', 1);
    theme.text(ctx, '无处可放 · 单独放置', rect.x + rect.w / 2, rect.y + rect.h / 2, { size: 13 * s, weight: 700, color: '#ffd6a6', align: 'center' });
    app.addHotspot('btn-free', rect.x, rect.y, rect.w, rect.h, function () {
      app.actions.freePlace();
    });
    return;
  }

  var legal = !!state.selectedPlacement;
  if (legal) {
    theme.fillRR(ctx, rect.x, rect.y, rect.w, rect.h, 12 * s, theme.linearFill(ctx, rect.x, 0, rect.w, 0, C.green, C.blue, true));
  } else {
    theme.fillRR(ctx, rect.x, rect.y, rect.w, rect.h, 12 * s, 'rgba(255, 93, 108, 0.18)');
    theme.strokeRR(ctx, rect.x, rect.y, rect.w, rect.h, 12 * s, 'rgba(255, 93, 108, 0.35)', 1);
  }
  theme.text(ctx, legal ? '确认放置' : '该朝向不合法，请旋转/翻面', rect.x + rect.w / 2, rect.y + rect.h / 2, {
    size: 13 * s,
    weight: 900,
    color: legal ? '#05111f' : '#ffd3d7',
    align: 'center',
  });
  app.addHotspot('btn-confirm', rect.x, rect.y, rect.w, rect.h, function () {
    if (state.selectedPlacement) app.actions.confirmPlacement();
  });
}

function drawCoverFx(ctx, app, L) {
  var state = app.state;
  var s = L.s;
  var now = app.now();
  var fx = state.coverFx;
  if (fx && now - (state.coverFxAt || 0) < 1250) {
    var t = Math.max(0, Math.min(1, (now - (state.coverFxAt || 0)) / 1250));
    var alpha = t < 0.2 ? t / 0.2 : t > 0.7 ? Math.max(0, 1 - (t - 0.7) / 0.3) : 1;
    var rise = t * 34 * s;
    var popT = Math.min(1, (now - (state.coverFxAt || 0)) / 240);
    var pop = 1 + 0.22 * (1 - popT * popT);
    ctx.save();
    ctx.globalAlpha = alpha;
    var cx = L.board.x + L.board.w / 2;
    var cy = L.board.y + L.board.h * 0.26 - rise;
    ctx.translate(cx, cy);
    ctx.scale(pop, pop);
    theme.text(ctx, '压制 +' + fx.dots, 0, 0, { size: 26 * s, weight: 900, color: '#ffe08a', align: 'center' });
    if (fx.combo >= 2) {
      theme.text(ctx, '叠击 ×' + fx.combo, 0, 20 * s, { size: 13 * s, weight: 900, color: '#ff9f6b', align: 'center' });
    }
    ctx.restore();
  }

  if (state.combo >= 2) {
    var label = '叠击中 ×' + state.combo;
    var w = theme.measure(ctx, label, 9 * s, 800) + 18 * s;
    var x = L.board.x + L.board.w - 10 * s - w;
    var y = L.board.y + 44 * s;
    theme.fillRR(ctx, x, y, w, 18 * s, 9 * s, 'rgba(245, 196, 81, 0.16)');
    theme.strokeRR(ctx, x, y, w, 18 * s, 9 * s, 'rgba(245, 196, 81, 0.4)', 1);
    theme.text(ctx, label, x + w / 2, y + 9 * s, { size: 9 * s, weight: 800, color: C.goldSoft, align: 'center' });
  }
}

/** 新手引导：用脉冲描边指出「下一步该点哪里」（文案已在引导条里，避免叠加遮挡） */
function drawGuideHighlight(ctx, app, L) {
  var state = app.state;
  var s = L.s;
  var step = guideStepOf(state);
  var rect = null;
  if (step === 0) {
    rect = { x: L.tray.x, y: L.tray.y + 18 * s, w: L.tray.w, h: L.tray.h - 18 * s };
  } else if (step === 1) {
    rect = { x: L.board.x, y: L.board.y, w: L.board.w, h: L.board.h };
  } else if (step === 2) {
    rect = { x: L.actionRow.x, y: L.actionRow.y, w: L.actionRow.w, h: L.actionRow.h };
  } else if (step === 3 && L.buttons) {
    rect = { x: L.buttons.x, y: L.buttons.y, w: L.buttons.w, h: L.buttons.h };
  }
  if (!rect) return;

  var pulse = 0.5 + 0.35 * (0.5 + 0.5 * Math.sin(app.now() / 260));
  ctx.save();
  if (ctx.setLineDash) ctx.setLineDash([6 * s, 5 * s]);
  theme.roundRect(ctx, rect.x - 2 * s, rect.y - 2 * s, rect.w + 4 * s, rect.h + 4 * s, 12 * s);
  ctx.strokeStyle = 'rgba(245, 196, 81, ' + pulse.toFixed(2) + ')';
  ctx.lineWidth = 2 * s;
  ctx.stroke();
  if (ctx.setLineDash) ctx.setLineDash([]);
  ctx.restore();
}

function draw(ctx, app) {
  var L = layoutMod.layoutGame({ width: app.platform.width, height: app.platform.height, safeTop: app.platform.safeTop, safeBottom: app.platform.safeBottom, state: app.state });
  app.gameLayout = L;
  var state = app.state;

  if (!state.match) {
    theme.text(ctx, '对局不存在', app.platform.width / 2, app.platform.height / 2 - 20 * L.s, {
      size: 15 * L.s,
      weight: 700,
      color: '#dfe6f5',
      align: 'center',
    });
    var bw = 120 * L.s;
    var bh = 40 * L.s;
    var bx = app.platform.width / 2 - bw / 2;
    var by = app.platform.height / 2 + 6 * L.s;
    theme.fillRR(ctx, bx, by, bw, bh, 12 * L.s, theme.linearFill(ctx, bx, 0, bw, 0, C.blue, C.green, true));
    theme.text(ctx, '返回首页', bx + bw / 2, by + bh / 2, { size: 14 * L.s, weight: 800, color: '#05111f', align: 'center' });
    app.addHotspot('btn-empty-home', bx, by, bw, bh, function () {
      app.actions.goHome();
    });
    return;
  }

  drawTopBar(ctx, app, L);
  drawStatus(ctx, app, L);
  if (L.guide) drawGuide(ctx, app, L);
  drawPlayerBar(ctx, app, L);
  boardRenderer.draw(ctx, app, L.board, L.s);
  drawActionRow(ctx, app, L);
  drawHandTray(ctx, app, L);
  drawButtons(ctx, app, L);
  drawCoverFx(ctx, app, L);
  if (state.guideVisible && !state.match.ended && !state.showResult) drawGuideHighlight(ctx, app, L);
}

module.exports = { draw: draw, layout: layoutMod.layoutGame, GUIDE_TIPS: GUIDE_TIPS };
