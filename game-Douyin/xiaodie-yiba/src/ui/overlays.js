/** 弹层：规则说明、结算、Mock 广告、Toast */
'use strict';

var theme = require('../render/theme');
var cardRenderer = require('../render/card');
var geometry = require('../engine/geometry');
var gameConfig = require('../config/gameConfig');
var layoutMod = require('./layout');
var adsConfig = require('../ads/adConfig');
var scenes = require('../ads/scenes');
var mockAd = require('../ads/mockAd');
var metaMod = require('../meta');

var C = theme.C;

var QUICK_STEPS = [
  { title: '选牌', body: '从自己牌堆的顶牌或底牌二选一。' },
  { title: '找同形', body: '点棋盘上金色高亮的同形状角标。' },
  { title: '调朝向', body: '用旋转/翻面把预览调成绿色。' },
  { title: '确认', body: '落子覆盖，压住对手的圆点。' },
];

var RULES = [
  { title: '目标', body: '18 张牌全部打完时，桌面露出属于你的圆点最多者获胜。覆盖对手的形状，就能盖住对手的圆点。' },
  {
    title: '同形覆盖',
    body: '把新牌的一个角部形状，精准对齐并压在桌面任意一张牌的同种类形状上。三角形、正方形、长方形必须同形；实心与空心可以互相覆盖。',
  },
  { title: '不能压线压点', body: '除了用来对齐的那一个形状，新牌不能覆盖任何其他形状或圆点；新牌必须与且仅与一张已有牌部分重叠。' },
  { title: '无处可放', body: '如果顶牌和底牌都没有合法位置，可以把其中一张单独放在桌面空白处，不接触任何牌。' },
  {
    title: '计分与叠击',
    body: '终局逐点判定：被更高层卡牌盖住的圆点不计分，露出的圆点每个 1 分。单次落子压住对手圆点会累积「叠击」，结算时获得额外星币，但不影响胜负。',
  },
];

var FAQ = [
  { q: '为什么这张牌放不下？', a: '形状不同、朝向不对、或会压到别的形状/圆点。换一张牌，或点候选位后旋转/翻面。' },
  { q: '提示怎么用？', a: '每局首次免费。提示会直接选好落点与合法朝向，确认即可；之后需要看激励视频。' },
  { q: '星币有什么用？', a: '星币是本地成长货币，只用于展示与成就，不影响对局公平。' },
];

var MEDALS = ['冠', '亚', '季'];

function rulesDemoCard() {
  var sockets = [
    geometry.makeSocket(0, 'triangle', 2, 'solid'),
    geometry.makeSocket(1, 'square', 1, 'hollow'),
    geometry.makeSocket(2, 'rect', 3, 'hollow'),
    geometry.makeSocket(3, 'square', 1, 'solid'),
  ];
  return {
    id: 'rules-demo',
    owner: 0,
    sockets: sockets,
    backSockets: sockets.map(function (s) {
      return { index: s.index, x: -s.x, y: s.y, kind: s.kind, style: s.style, dots: s.dots };
    }),
    totalDots: 7,
  };
}

function drawLines(ctx, lines, x, y, size, color, lineHeight, weight) {
  var cy = y;
  for (var i = 0; i < lines.length; i += 1) {
    theme.text(ctx, lines[i], x, cy, { size: size, weight: weight || 500, color: color });
    cy += lineHeight;
  }
  return cy;
}

/** 规则内容，返回占用高度（不含顶部内边距） */
function drawRulesContent(ctx, app, x, y, w, s) {
  var cursor = y;

  // 四步速览
  var colGap = 6 * s;
  var colW = (w - colGap * 3) / 4;
  var quickH = 88 * s;
  for (var i = 0; i < QUICK_STEPS.length; i += 1) {
    var cx = x + i * (colW + colGap);
    theme.fillRR(ctx, cx, cursor, colW, quickH, 10 * s, 'rgba(255, 255, 255, 0.03)');
    theme.strokeRR(ctx, cx, cursor, colW, quickH, 10 * s, 'rgba(255, 255, 255, 0.08)', 1);
    var badge = 16 * s;
    theme.fillRR(ctx, cx + colW / 2 - badge / 2, cursor + 6 * s, badge, badge, 8 * s, 'rgba(74, 168, 255, 0.2)');
    theme.text(ctx, String(i + 1), cx + colW / 2, cursor + 14 * s, { size: 9 * s, weight: 900, color: C.blueSoft, align: 'center' });
    theme.text(ctx, QUICK_STEPS[i].title, cx + colW / 2, cursor + 30 * s, { size: 10 * s, weight: 700, color: C.text, align: 'center' });
    var bodyLines = theme.wrapText(ctx, QUICK_STEPS[i].body, colW - 10 * s, 8 * s, 500).slice(0, 5);
    for (var lineIndex = 0; lineIndex < bodyLines.length; lineIndex += 1) {
      theme.text(ctx, bodyLines[lineIndex], cx + colW / 2, cursor + 44 * s + lineIndex * 11 * s, {
        size: 8 * s,
        weight: 500,
        color: 'rgba(154, 167, 199, 0.9)',
        align: 'center',
      });
    }
  }
  cursor += quickH + 12 * s;

  // 示例卡
  var demoW = 64 * s;
  var demoH = demoW * 1.4;
  theme.fillRR(ctx, x, cursor, w, demoH + 12 * s, 12 * s, 'rgba(255, 255, 255, 0.03)');
  cardRenderer.drawCard(ctx, rulesDemoCard(), gameConfig.PLAYER_COLORS.blue, x + 10 * s + demoW / 2, cursor + 6 * s + demoH / 2, demoW, demoH, {});
  var textX = x + 10 * s + demoW + 12 * s;
  var textW = w - (textX - x) - 10 * s;
  theme.text(ctx, '形状必须同类', textX, cursor + 18 * s, { size: 11 * s, weight: 700, color: C.gold });
  var chips = ['▲ 三角', '■ 方块', '▬ 长条'];
  var chipX = textX;
  for (var c = 0; c < chips.length; c += 1) {
    chipX += theme.pill(ctx, chips[c], chipX, cursor + 28 * s, {
      size: 8 * s,
      padX: 6 * s,
      height: 16 * s,
      bg: 'rgba(74, 168, 255, 0.12)',
      border: 'rgba(74, 168, 255, 0.28)',
      color: C.blueSoft,
    }) + 5 * s;
  }
  var exampleBody = theme.wrapText(ctx, '实心 ■ 与空心 □ 可以互相覆盖；圆点是分数，被盖住就不算。', textW, 8 * s, 500);
  drawLines(ctx, exampleBody, textX, cursor + 52 * s, 8 * s, 'rgba(154, 167, 199, 0.86)', 11 * s, 500);
  cursor += demoH + 12 * s + 12 * s;

  // 规则条目
  for (var r = 0; r < RULES.length; r += 1) {
    theme.text(ctx, RULES[r].title, x, cursor + 4 * s, { size: 11 * s, weight: 700, color: C.gold });
    var lines = theme.wrapText(ctx, RULES[r].body, w, 9 * s, 500);
    cursor = drawLines(ctx, lines, x, cursor + 18 * s, 9 * s, 'rgba(232, 237, 247, 0.78)', 13 * s, 500) + 8 * s;
  }

  // FAQ
  theme.text(ctx, '常见问题', x, cursor + 4 * s, { size: 11 * s, weight: 700, color: C.gold });
  cursor += 18 * s;
  for (var f = 0; f < FAQ.length; f += 1) {
    theme.text(ctx, 'Q：' + FAQ[f].q, x, cursor + 4 * s, { size: 9 * s, weight: 700, color: '#dfe6f5' });
    var answer = theme.wrapText(ctx, 'A：' + FAQ[f].a, w, 9 * s, 500);
    cursor = drawLines(ctx, answer, x, cursor + 17 * s, 9 * s, 'rgba(154, 167, 199, 0.85)', 12 * s, 500) + 6 * s;
  }

  var note = theme.wrapText(ctx, '玩法灵感来自叠放覆盖类桌游；卡面、名称与实现均为本项目独立设计。', w, 8 * s, 500);
  cursor = drawLines(ctx, note, x, cursor + 4 * s, 8 * s, 'rgba(154, 167, 199, 0.55)', 11 * s, 500) + 6 * s;

  return cursor - y;
}

function drawRules(ctx, app) {
  var state = app.state;
  var W = app.platform.width;
  var H = app.platform.height;
  var s = layoutMod.scaleOf(W);
  var pad = 12 * s;

  ctx.fillStyle = C.mask;
  ctx.fillRect(0, 0, W, H);
  app.addHotspot('rules-mask', 0, 0, W, H, function () {
    app.actions.toggleRules(false);
  });

  var panelX = pad;
  var panelY = app.platform.safeTop + 16 * s;
  var panelW = W - pad * 2;
  var panelH = H - panelY - app.platform.safeBottom - 16 * s;
  theme.fillRR(ctx, panelX, panelY, panelW, panelH, 18 * s, '#101728');
  theme.strokeRR(ctx, panelX, panelY, panelW, panelH, 18 * s, C.line, 1);

  var innerX = panelX + 14 * s;
  var innerW = panelW - 28 * s;

  theme.text(ctx, '30 秒上手', innerX, panelY + 24 * s, { size: 18 * s, weight: 900, color: C.text });
  theme.text(ctx, '叠住对手，露出自己', innerX, panelY + 44 * s, { size: 10 * s, weight: 600, color: C.gold });

  var footerH = 44 * s * 2 + 14 * s;
  var viewTop = panelY + 58 * s;
  var viewH = panelH - 58 * s - footerH;
  var contentH = state.rulesContentH || 600 * s;

  ctx.save();
  theme.roundRect(ctx, panelX + 1, viewTop, panelW - 2, viewH, 10 * s);
  ctx.clip();
  var drawnH = drawRulesContent(ctx, app, innerX, viewTop + 4 * s + (state.rulesScroll || 0), innerW, s);
  state.rulesContentH = drawnH;
  ctx.restore();

  // 内容超出时的底部渐隐（用多条半透明横带叠加，兼容各端 canvas 对渐变的支持差异）
  if (drawnH > viewH) {
    var strips = 8;
    var bandH = (30 * s) / strips;
    for (var si = 0; si < strips; si += 1) {
      ctx.fillStyle = 'rgba(16, 23, 40, ' + (0.06 + (si / strips) * 0.16).toFixed(3) + ')';
      ctx.fillRect(panelX + 1, viewTop + viewH - 30 * s + si * bandH, panelW - 2, bandH + 0.5);
    }
    ctx.fillStyle = 'rgba(16, 23, 40, 1)';
    ctx.fillRect(panelX + 1, viewTop + viewH - 2 * s, panelW - 2, 2 * s);
    theme.text(ctx, '上下滑动查看', innerX + innerW, panelY + 44 * s, {
      size: 8 * s,
      weight: 600,
      color: 'rgba(154, 167, 199, 0.75)',
      align: 'right',
    });
  }

  var maxScroll = Math.max(0, drawnH - viewH + 12 * s);
  if (state.rulesScroll < -maxScroll) state.rulesScroll = -maxScroll;
  if (state.rulesScroll > 0) state.rulesScroll = 0;
  state.rulesMaxScroll = maxScroll;

  // 教学局
  var tutorialY = panelY + panelH - footerH + 6 * s;
  var tutorialH = 42 * s;
  theme.fillRR(ctx, innerX, tutorialY, innerW, tutorialH, 12 * s, theme.linearFill(ctx, innerX, 0, innerW, 0, C.blue, C.green, true));
  theme.text(ctx, '开始教学局 · 边玩边学', innerX + innerW / 2, tutorialY + tutorialH / 2, {
    size: 13 * s,
    weight: 800,
    color: '#05111f',
    align: 'center',
  });
  app.addHotspot('btn-rules-tutorial', innerX, tutorialY, innerW, tutorialH, function () {
    app.actions.toggleRules(false);
    app.actions.restartGuide();
    app.actions.startMatch();
  });

  var closeY = tutorialY + tutorialH + 8 * s;
  var closeH = 40 * s;
  theme.fillRR(ctx, innerX, closeY, innerW, closeH, 12 * s, 'rgba(255, 255, 255, 0.04)');
  theme.strokeRR(ctx, innerX, closeY, innerW, closeH, 12 * s, C.line, 1);
  theme.text(ctx, '我知道了', innerX + innerW / 2, closeY + closeH / 2, { size: 13 * s, weight: 600, color: '#dfe6f5', align: 'center' });
  app.addHotspot('btn-rules-close', innerX, closeY, innerW, closeH, function () {
    app.actions.toggleRules(false);
  });
}

function drawResult(ctx, app) {
  var state = app.state;
  var result = state.result;
  var W = app.platform.width;
  var H = app.platform.height;
  var s = layoutMod.scaleOf(W);
  var humanWon = result.winnerIndexes.indexOf(0) >= 0;
  var title = result.isDraw ? '平局' : humanWon ? '胜利！' : '惜败';
  var maxScore = Math.max.apply(null, [1].concat(result.scores.map(function (item) {
    return item.dots;
  })));
  var canRevive = !humanWon && state.reviveCount < gameConfig.REVIVE_MAX_PER_MATCH && state.history.length > 0;
  var reviveUsed = state.reviveCount >= gameConfig.REVIVE_MAX_PER_MATCH;
  var showRevive = !humanWon && (canRevive || reviveUsed);
  var totalReward = state.lastReward * (state.rewardDoubled ? 2 : 1);

  var rowH = 24 * s;
  var listH = result.ranking.length * rowH + 10 * s;
  var panelW = W - 28 * s;
  var extraH = (state.dailyReport ? 16 * s : 0) + (state.unlocked && state.unlocked.length ? 18 * s : 0);
  var panelH =
    16 * s +
    (38 * s + 14 * s) +
    26 * s +
    18 * s +
    (44 * s + 12 * s) +
    (listH + 10 * s) +
    66 * s +
    extraH +
    (showRevive ? 38 * s + 8 * s : 0) +
    (30 * s + 6 * s) +
    14 * s +
    40 * s +
    16 * s;
  var panelX = (W - panelW) / 2;
  var panelY = Math.max(app.platform.safeTop + 10 * s, (H - panelH) / 2);
  var enterAge = app.now() - (state.resultShownAt || 0);
  var enterT = enterAge >= 0 && enterAge < 220 ? enterAge / 220 : 1;
  var enterEase = 1 - Math.pow(1 - enterT, 3);
  panelY += (1 - enterEase) * 16 * s;

  // 遮罩始终实心，只让面板做淡入上滑，避免中途画面透出棋盘
  ctx.fillStyle = C.mask;
  ctx.fillRect(0, 0, W, H);
  app.addHotspot('result-mask', 0, 0, W, H, function () {});
  ctx.save();
  ctx.globalAlpha = 0.5 + 0.5 * enterEase;
  theme.fillRR(ctx, panelX, panelY, panelW, panelH, 18 * s, '#101728');
  theme.strokeRR(ctx, panelX, panelY, panelW, panelH, 18 * s, 'rgba(245, 196, 81, 0.28)', 1);

  var cx = W / 2;
  var cursor = panelY + 16 * s;

  // 徽记
  var emblem = 38 * s;
  ctx.beginPath();
  ctx.arc(cx, cursor + emblem / 2, emblem / 2, 0, Math.PI * 2);
  ctx.fillStyle = humanWon ? 'rgba(245, 196, 81, 0.18)' : 'rgba(74, 168, 255, 0.14)';
  ctx.fill();
  ctx.strokeStyle = humanWon ? 'rgba(245, 196, 81, 0.6)' : 'rgba(74, 168, 255, 0.4)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  theme.text(ctx, humanWon ? '♛' : '叠', cx, cursor + emblem / 2 + 0.5, {
    size: 18 * s,
    weight: 900,
    color: humanWon ? C.gold : C.blueSoft,
    align: 'center',
  });
  cursor += emblem + 14 * s;

  theme.text(ctx, title, cx, cursor + 8 * s, { size: 20 * s, weight: 900, color: C.text, align: 'center' });
  cursor += 26 * s;
  theme.text(ctx, '你露出 ' + result.humanScore + ' 个圆点 · 第 ' + result.humanRank + ' 名', cx, cursor + 6 * s, {
    size: 10 * s,
    weight: 500,
    color: 'rgba(154, 167, 199, 0.9)',
    align: 'center',
  });
  cursor += 18 * s;

  // 高亮三项
  var hlX = panelX + 14 * s;
  var hlW = panelW - 28 * s;
  theme.fillRR(ctx, hlX, cursor, hlW, 44 * s, 10 * s, 'rgba(255, 255, 255, 0.03)');
  var hl = [
    { value: result.humanScore, label: '本局露点' },
    { value: state.bestCombo, label: '最高叠击' },
    { value: state.profile.bestScore, label: '历史最佳' },
  ];
  for (var i = 0; i < hl.length; i += 1) {
    var itemW = hlW / 3;
    var ix = hlX + i * itemW;
    theme.text(ctx, String(hl[i].value), ix + itemW / 2, cursor + 20 * s, { size: 15 * s, weight: 800, color: C.gold, align: 'center' });
    theme.text(ctx, hl[i].label, ix + itemW / 2, cursor + 34 * s, { size: 8 * s, weight: 500, color: 'rgba(154, 167, 199, 0.85)', align: 'center' });
    if (i > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fillRect(ix - 0.5, cursor + 10 * s, 1, 24 * s);
    }
  }
  cursor += 44 * s + 12 * s;

  // 排名
  theme.fillRR(ctx, hlX, cursor, hlW, listH, 10 * s, 'rgba(255, 255, 255, 0.02)');
  var rowY = cursor + 8 * s;
  for (var r = 0; r < result.ranking.length; r += 1) {
    var entry = result.ranking[r];
    var color = gameConfig.PLAYER_COLORS[entry.color];
    var medal = MEDALS[r] || String(r + 1);
    var medalW = 16 * s;
    theme.fillRR(ctx, hlX + 8 * s, rowY - 7 * s, medalW, 14 * s, 4 * s, r === 0 ? 'rgba(245, 196, 81, 0.28)' : 'rgba(255, 255, 255, 0.06)');
    theme.text(ctx, medal, hlX + 8 * s + medalW / 2, rowY, { size: 8 * s, weight: 900, color: r === 0 ? C.gold : 'rgba(223, 230, 245, 0.8)', align: 'center' });

    ctx.beginPath();
    ctx.arc(hlX + 32 * s, rowY, 3 * s, 0, Math.PI * 2);
    ctx.fillStyle = color.hex;
    ctx.fill();

    var nameLabel = entry.name + (entry.isHuman && entry.name !== '你' ? '（你）' : '');
    theme.textFit(ctx, nameLabel, hlX + 39 * s, rowY, 62 * s, {
      size: 10 * s,
      weight: 600,
      color: entry.isHuman ? color.light : '#dfe6f5',
    });

    var barX = hlX + 104 * s;
    var barW = hlW - 104 * s - 40 * s;
    theme.fillRR(ctx, barX, rowY - 2.5 * s, barW, 5 * s, 2.5 * s, 'rgba(255, 255, 255, 0.08)');
    theme.fillRR(ctx, barX, rowY - 2.5 * s, barW * Math.max(0.06, entry.dots / maxScore), 5 * s, 2.5 * s, color.hex);
    theme.text(ctx, String(entry.dots), hlX + hlW - 10 * s, rowY, { size: 11 * s, weight: 800, color: color.hex, align: 'right' });
    rowY += rowH;
  }
  cursor += listH + 10 * s;

  // 奖励
  theme.fillRR(ctx, hlX, cursor, hlW, 56 * s, 10 * s, 'rgba(245, 196, 81, 0.08)');
  var rewardRows = [
    { label: '本局星币', value: '+' + totalReward, color: C.gold },
    { label: '叠击加成', value: '最高连击 ×' + state.bestCombo, color: 'rgba(232, 237, 247, 0.82)' },
    { label: '星币余额', value: String(state.profile.starCoins), color: 'rgba(232, 237, 247, 0.82)' },
  ];
  for (var k = 0; k < rewardRows.length; k += 1) {
    var ry = cursor + 12 * s + k * 16 * s;
    theme.text(ctx, rewardRows[k].label, hlX + 10 * s, ry, { size: 9 * s, weight: 500, color: 'rgba(154, 167, 199, 0.9)' });
    theme.text(ctx, rewardRows[k].value, hlX + hlW - 10 * s, ry, { size: 9 * s, weight: 700, color: rewardRows[k].color, align: 'right' });
  }
  if (state.rewardDoubled) {
    theme.pill(ctx, '已翻倍', hlX + 10 * s, cursor + 38 * s, {
      size: 8 * s,
      padX: 6 * s,
      height: 14 * s,
      bg: 'rgba(61, 220, 151, 0.18)',
      border: 'rgba(61, 220, 151, 0.5)',
      color: C.green,
    });
  }
  cursor += 66 * s;

  // 每日挑战战报
  if (state.dailyReport) {
    var dailyParts = ['每日挑战'];
    if (state.dailyReport.tierName) dailyParts.push(state.dailyReport.tierName);
    dailyParts.push('最佳 ' + state.dailyReport.best);
    dailyParts.push('连续 ' + state.dailyReport.streak + ' 天');
    if (state.dailyReport.tierBonus > 0) dailyParts.push('段位 +' + state.dailyReport.tierBonus);
    if (state.dailyReport.streakBonus > 0) dailyParts.push('连签 +' + state.dailyReport.streakBonus);
    theme.textFit(
      ctx,
      dailyParts.join(' · '),
      cx,
      cursor + 6 * s,
      panelW - 28 * s,
      { size: 9 * s, weight: 700, color: C.goldSoft, align: 'center' },
    );
    cursor += 16 * s;
  }

  // 新解锁成就
  if (state.unlocked && state.unlocked.length > 0) {
    var names = state.unlocked.map(function (item) {
      return item.name;
    }).join(' · ');
    theme.textFit(ctx, '解锁成就：' + names, cx, cursor + 7 * s, panelW - 28 * s, {
      size: 9 * s,
      weight: 700,
      color: C.green,
      align: 'center',
    });
    cursor += 18 * s;
  }

  if (showRevive) {
    var reviveH = 38 * s;
    var disabled = reviveUsed || state.adBusy || !canRevive;
    ctx.save();
    if (disabled) ctx.globalAlpha = 0.5;
    theme.fillRR(ctx, hlX, cursor, hlW, reviveH, 10 * s, 'rgba(255, 93, 108, 0.14)');
    theme.strokeRR(ctx, hlX, cursor, hlW, reviveH, 10 * s, 'rgba(255, 93, 108, 0.45)', 1);
    theme.pill(ctx, '广告', hlX + 8 * s, cursor + (reviveH - 14 * s) / 2, {
      size: 8 * s,
      padX: 5 * s,
      height: 14 * s,
      bg: 'rgba(255, 93, 108, 0.3)',
      color: '#ffd7db',
    });
    theme.text(ctx, reviveUsed ? '本局已使用回溯' : state.adBusy ? '广告加载中…' : '看广告 · 回溯一手', hlX + 40 * s, cursor + 14 * s, {
      size: 11 * s,
      weight: 700,
      color: '#ffd7db',
    });
    theme.text(ctx, '回到你上一手之前，重新出牌', hlX + 40 * s, cursor + 28 * s, {
      size: 8 * s,
      weight: 500,
      color: 'rgba(255, 215, 219, 0.72)',
    });
    ctx.restore();
    if (!disabled) {
      app.addHotspot('btn-revive', hlX, cursor, hlW, reviveH, function () {
        app.actions.reviveWithAd();
      });
    }
    cursor += reviveH + 8 * s;
  }

  // 翻倍
  var doubleH = 30 * s;
  var doubleDisabled = state.rewardDoubled || state.adBusy;
  ctx.save();
  if (doubleDisabled) ctx.globalAlpha = 0.5;
  theme.fillRR(ctx, hlX, cursor, hlW, doubleH, 10 * s, 'rgba(245, 196, 81, 0.12)');
  theme.strokeRR(ctx, hlX, cursor, hlW, doubleH, 10 * s, 'rgba(245, 196, 81, 0.4)', 1);
  theme.pill(ctx, '广告', hlX + 8 * s, cursor + (doubleH - 14 * s) / 2, {
    size: 8 * s,
    padX: 5 * s,
    height: 14 * s,
    bg: 'rgba(245, 196, 81, 0.28)',
    color: C.goldSoft,
  });
  theme.text(ctx, state.rewardDoubled ? '已翻倍' : state.adBusy ? '广告加载中…' : '看广告 · 星币翻倍 +' + state.lastReward, hlX + 40 * s, cursor + doubleH / 2, {
    size: 10 * s,
    weight: 700,
    color: C.goldSoft,
  });
  ctx.restore();
  if (!doubleDisabled) {
    app.addHotspot('btn-double', hlX, cursor, hlW, doubleH, function () {
      app.actions.doubleReward();
    });
  }
  cursor += doubleH + 6 * s;

  if (adsConfig.AD_CONFIG.useMock) {
    theme.textFit(ctx, '开发环境：以上为模拟激励视频流程，不产生真实收益', cx, cursor + 4 * s, panelW - 28 * s, {
      size: 8 * s,
      weight: 500,
      color: 'rgba(154, 167, 199, 0.6)',
      align: 'center',
    });
  }
  cursor += 14 * s;

  // 操作
  var actionsH = 40 * s;
  var primaryW = (hlW - 8 * s) * 0.56;
  theme.fillRR(ctx, hlX, cursor, primaryW, actionsH, 12 * s, theme.linearFill(ctx, hlX, 0, primaryW, 0, C.blue, C.green, true));
  theme.text(ctx, '再来一局', hlX + primaryW / 2, cursor + actionsH / 2, { size: 14 * s, weight: 900, color: '#05111f', align: 'center' });
  app.addHotspot('btn-again', hlX, cursor, primaryW, actionsH, function () {
    app.actions.nextMatch();
  });

  var ghostX = hlX + primaryW + 8 * s;
  var ghostW = hlW - primaryW - 8 * s;
  theme.fillRR(ctx, ghostX, cursor, ghostW, actionsH, 12 * s, 'rgba(255, 255, 255, 0.03)');
  theme.strokeRR(ctx, ghostX, cursor, ghostW, actionsH, 12 * s, C.line, 1);
  theme.text(ctx, '返回首页', ghostX + ghostW / 2, cursor + actionsH / 2, { size: 13 * s, weight: 600, color: '#dfe6f5', align: 'center' });
  app.addHotspot('btn-home', ghostX, cursor, ghostW, actionsH, function () {
    app.actions.goHome();
  });
  ctx.restore();
}

/** 点击涟漪：任意点击都有即时反馈，避免「点了没反应」的错觉 */
function drawTapFx(ctx, app) {
  var fx = app.state.tapFx;
  if (!fx) return;
  var age = app.now() - fx.at;
  if (age < 0 || age > 260) {
    app.state.tapFx = null;
    return;
  }
  var t = age / 260;
  var s = layoutMod.scaleOf(app.platform.width);
  ctx.beginPath();
  ctx.arc(fx.x, fx.y, (10 + t * 26) * s, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, ' + (0.38 * (1 - t)).toFixed(3) + ')';
  ctx.lineWidth = 2 * s;
  ctx.stroke();
}

function drawMockAd(ctx, app) {
  var request = mockAd.getMockAd();
  if (!request) return;
  var W = app.platform.width;
  var H = app.platform.height;
  var s = layoutMod.scaleOf(W);
  var panelW = W - 48 * s;
  var panelH = 268 * s;
  var panelX = (W - panelW) / 2;
  var panelY = (H - panelH) / 2;
  var cx = W / 2;

  ctx.fillStyle = 'rgba(2, 4, 10, 0.82)';
  ctx.fillRect(0, 0, W, H);
  app.addHotspot('mock-ad-mask', 0, 0, W, H, function () {});
  theme.fillRR(ctx, panelX, panelY, panelW, panelH, 18 * s, '#101728');
  theme.strokeRR(ctx, panelX, panelY, panelW, panelH, 18 * s, 'rgba(245, 196, 81, 0.3)', 1);

  var tagW = theme.measure(ctx, '开发环境', 9 * s, 700) + 16 * s;
  theme.pill(ctx, '开发环境', cx - tagW / 2, panelY + 14 * s, { size: 9 * s, padX: 8 * s, height: 18 * s, bg: 'rgba(245, 196, 81, 0.16)', color: C.goldSoft });
  theme.text(ctx, '模拟激励视频', cx, panelY + 50 * s, { size: 18 * s, weight: 800, color: C.text, align: 'center' });
  theme.text(ctx, '场景：' + (scenes.AD_SCENE_LABEL[request.scene] || request.scene), cx, panelY + 72 * s, {
    size: 10 * s,
    weight: 500,
    color: 'rgba(154, 167, 199, 0.9)',
    align: 'center',
  });

  var boxX = panelX + 16 * s;
  var boxW = panelW - 32 * s;
  theme.fillRR(ctx, boxX, panelY + 86 * s, boxW, 54 * s, 10 * s, 'rgba(255, 255, 255, 0.03)');
  theme.text(ctx, '完整观看可得', cx, panelY + 98 * s, { size: 9 * s, weight: 500, color: 'rgba(154, 167, 199, 0.9)', align: 'center' });
  theme.text(ctx, scenes.AD_SCENE_REWARD[request.scene] || '', cx, panelY + 118 * s, { size: 11 * s, weight: 700, color: C.gold, align: 'center' });

  theme.fillRR(ctx, boxX, panelY + 148 * s, boxW, 52 * s, 10 * s, 'rgba(74, 168, 255, 0.06)');
  theme.strokeRR(ctx, boxX, panelY + 148 * s, boxW, 52 * s, 10 * s, 'rgba(74, 168, 255, 0.2)', 1);
  theme.text(ctx, '▶', boxX + 26 * s, panelY + 174 * s, { size: 18 * s, weight: 700, color: C.blueSoft, align: 'center' });
  theme.text(ctx, 'Mock 广告 · 不产生真实收益', boxX + 46 * s, panelY + 166 * s, { size: 10 * s, weight: 600, color: '#dfe6f5' });
  theme.text(ctx, '真机环境将调用 tt.createRewardedVideoAd', boxX + 46 * s, panelY + 182 * s, {
    size: 8 * s,
    weight: 500,
    color: 'rgba(154, 167, 199, 0.8)',
  });

  var btnY = panelY + panelH - 14 * s - 40 * s;
  var btnW = (boxW - 10 * s) / 2;
  theme.fillRR(ctx, boxX, btnY, btnW, 40 * s, 11 * s, 'rgba(255, 255, 255, 0.04)');
  theme.strokeRR(ctx, boxX, btnY, btnW, 40 * s, 11 * s, C.line, 1);
  theme.text(ctx, '跳过', boxX + btnW / 2, btnY + 20 * s, { size: 12 * s, weight: 600, color: '#dfe6f5', align: 'center' });
  app.addHotspot('mock-ad-skip', boxX, btnY, btnW, 40 * s, function () {
    mockAd.completeMockAd(false);
  });

  var completeX = boxX + btnW + 10 * s;
  theme.fillRR(ctx, completeX, btnY, btnW, 40 * s, 11 * s, theme.linearFill(ctx, completeX, 0, btnW, 0, C.blue, C.green, true));
  theme.text(ctx, '观看完成', completeX + btnW / 2, btnY + 20 * s, { size: 12 * s, weight: 800, color: '#05111f', align: 'center' });
  app.addHotspot('mock-ad-complete', completeX, btnY, btnW, 40 * s, function () {
    mockAd.completeMockAd(true);
  });
}

function drawToast(ctx, app) {
  var toast = app.state.toast;
  if (!toast) return;
  var W = app.platform.width;
  var s = layoutMod.scaleOf(W);
  if (app.now() > toast.until) {
    app.state.toast = null;
    return;
  }
  var label = toast.text;
  var maxW = W - 80 * s;
  var w = Math.min(maxW, theme.measure(ctx, label, 11 * s, 600) + 32 * s);
  var h = 32 * s;
  var x = (W - w) / 2;
  var y = app.platform.safeTop + app.platform.height * 0.16;
  theme.fillRR(ctx, x, y, w, h, 10 * s, 'rgba(8, 12, 24, 0.92)');
  theme.strokeRR(ctx, x, y, w, h, 10 * s, C.line, 1);
  theme.textFit(ctx, label, W / 2, y + h / 2, w - 20 * s, { size: 11 * s, weight: 600, color: '#f4f7ff', align: 'center' });
}

function drawAchievements(ctx, app) {
  var state = app.state;
  var W = app.platform.width;
  var H = app.platform.height;
  var s = layoutMod.scaleOf(W);
  var list = metaMod.achievementList(state.profile);
  var unlocked = metaMod.unlockedCount(state.profile);

  ctx.fillStyle = C.mask;
  ctx.fillRect(0, 0, W, H);
  app.addHotspot('achievements-mask', 0, 0, W, H, function () {
    app.actions.toggleAchievements(false);
  });

  var panelW = W - 36 * s;
  var rowH = 46 * s;
  var panelH = Math.min(H - app.platform.safeTop - app.platform.safeBottom - 40 * s, 74 * s + list.length * rowH + 52 * s);
  var panelX = (W - panelW) / 2;
  var panelY = Math.max(app.platform.safeTop + 16 * s, (H - panelH) / 2);

  theme.fillRR(ctx, panelX, panelY, panelW, panelH, 18 * s, '#101728');
  theme.strokeRR(ctx, panelX, panelY, panelW, panelH, 18 * s, 'rgba(245, 196, 81, 0.28)', 1);

  var innerX = panelX + 14 * s;
  var innerW = panelW - 28 * s;
  theme.text(ctx, '成就', innerX, panelY + 24 * s, { size: 17 * s, weight: 900, color: C.text });
  theme.text(ctx, unlocked + ' / ' + list.length + ' 已解锁', innerX + innerW, panelY + 24 * s, {
    size: 10 * s,
    weight: 700,
    color: C.gold,
    align: 'right',
  });
  theme.text(ctx, '纯本地里程碑，不影响对局公平与匹配', innerX, panelY + 44 * s, {
    size: 9 * s,
    weight: 500,
    color: 'rgba(154, 167, 199, 0.8)',
  });

  var listY = panelY + 60 * s;
  for (var i = 0; i < list.length; i += 1) {
    var item = list[i];
    var y = listY + i * rowH;
    var done = item.unlockedAt > 0;
    theme.fillRR(ctx, innerX, y, innerW, rowH - 6 * s, 10 * s, done ? 'rgba(61, 220, 151, 0.08)' : 'rgba(255, 255, 255, 0.03)');
    theme.strokeRR(ctx, innerX, y, innerW, rowH - 6 * s, 10 * s, done ? 'rgba(61, 220, 151, 0.32)' : 'rgba(255, 255, 255, 0.08)', 1);

    var iconR = 11 * s;
    var iconX = innerX + 18 * s;
    var iconY = y + (rowH - 6 * s) / 2;
    ctx.beginPath();
    ctx.arc(iconX, iconY, iconR, 0, Math.PI * 2);
    ctx.fillStyle = done ? 'rgba(61, 220, 151, 0.22)' : 'rgba(255, 255, 255, 0.05)';
    ctx.fill();
    theme.text(ctx, done ? '✓' : '·', iconX, iconY + 0.5, {
      size: 11 * s,
      weight: 900,
      color: done ? C.green : 'rgba(154, 167, 199, 0.7)',
      align: 'center',
    });
    theme.text(ctx, item.name, innerX + 36 * s, y + 15 * s, {
      size: 11 * s,
      weight: 700,
      color: done ? C.text : 'rgba(223, 230, 245, 0.66)',
    });
    theme.textFit(ctx, item.desc, innerX + 36 * s, y + 30 * s, innerW - 48 * s, {
      size: 9 * s,
      weight: 500,
      color: 'rgba(154, 167, 199, 0.85)',
    });
    if (done) {
      theme.text(ctx, '已解锁', innerX + innerW - 10 * s, y + (rowH - 6 * s) / 2, {
        size: 9 * s,
        weight: 700,
        color: C.green,
        align: 'right',
      });
    }
  }

  var closeH = 38 * s;
  var closeY = panelY + panelH - closeH - 14 * s;
  theme.fillRR(ctx, innerX, closeY, innerW, closeH, 11 * s, 'rgba(255, 255, 255, 0.04)');
  theme.strokeRR(ctx, innerX, closeY, innerW, closeH, 11 * s, C.line, 1);
  theme.text(ctx, '知道了', innerX + innerW / 2, closeY + closeH / 2, { size: 12 * s, weight: 600, color: '#dfe6f5', align: 'center' });
  app.addHotspot('btn-achievements-close', innerX, closeY, innerW, closeH, function () {
    app.actions.toggleAchievements(false);
  });
}

module.exports = {
  drawRules: drawRules,
  drawResult: drawResult,
  drawAchievements: drawAchievements,
  drawMockAd: drawMockAd,
  drawToast: drawToast,
  drawTapFx: drawTapFx,
};
