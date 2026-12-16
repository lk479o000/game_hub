/**
 * 新手引导层：三关手势引导（点选 → 下令 → 等结果），节奏参照《墨战》新手关，
 * 但图形与文案全部自绘/自写：宣纸气泡标签、抖动虚线选中圈、细实线指挥圈、
 * 「纸手」指引（白纸手掌 + 墨线勾边 + 指尖涟漪），位置与造型均与参照包不同。
 *
 * 设计约定：
 * - 步骤机（create / tick / poll / skip）不碰 canvas，可在 Node 下直接单测；
 * - 引导期间不压暗战场、不弹文字弹窗，只在战场上方留一条墨条提示 + 目标气泡标签；
 * - 步骤判定接真实战斗状态（选中数 / 出兵令 / 人口 / 层级 / 破城），不造假动画；
 * - 暂停（modal=pause）时 app 不调用 updateBattle，引导计时与步骤自然停住，恢复即续。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pen.js'), require('../core/config.js'));
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Guide = factory(root.InkSiege.Pen, root.InkSiege.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Pen, Config) {
  'use strict';

  var RULE = Config.RULE;

  /* ---------------- 三关步骤（文案自写） ---------------- */

  var FLOWS = {
    1: [
      { id: 'pick', target: 'own', gesture: 'tap', label: '我军', tip: '先点一下自己的兵，把它圈起来' },
      { id: 'order', target: 'neutral', gesture: 'drag', label: '空城', tip: '再点空地，让兵开过去' },
      { id: 'fill', target: 'neutral', gesture: 'wait', label: '填满', tip: '兵走进空城会攒人口，等它填满' }
    ],
    2: [
      { id: 'order', target: 'neutral', gesture: 'drag', label: '空城', tip: '把兵派去旁边的空城' },
      { id: 'fill', target: 'neutral', gesture: 'wait', label: '人口', tip: '人口一格一格涨，满了就归你' },
      { id: 'grow', target: 'own', gesture: 'wait', label: '可升级', tip: '往自己的城再送兵，人口满了自动升一层（不用点升级）' }
    ],
    3: [
      { id: 'pick', target: 'own', gesture: 'tap', label: '主力', tip: '把自己的兵全都圈起来' },
      { id: 'siege', target: 'enemy', gesture: 'drag', label: '敌城', tip: '压到敌城上去，打到破城' },
      { id: 'break', target: 'enemy', gesture: 'wait', label: '破城', tip: '城破即归我，别停手' }
    ]
  };

  /* ---------------- 步骤判定（只看真实状态） ---------------- */

  var CHECKS = {
    pick: function (st, ctx) { return (ctx.selected || 0) > 0; },
    order: function (st, ctx) { return ctx.sim.stats.orders > st.base.orders; },
    fill: function (st, ctx) {
      for (var i = 0; i < ctx.sim.cities.length; i++) {
        var c = ctx.sim.cities[i];
        if (c.owner < 0 && c.pop > 0) return true;
      }
      return ctx.sim.factions[0].cityCount > st.base.cities;
    },
    grow: function (st, ctx) { return ctx.sim.stats.upgrades > st.base.upgrades; },
    siege: function (st, ctx) {
      for (var i = 0; i < ctx.sim.cities.length; i++) {
        var c = ctx.sim.cities[i];
        if (c.owner > 0 && c.hp < c.maxHp * 0.98) return true;
      }
      return false;
    },
    break: function (st, ctx) { return ctx.sim.stats.broken > st.base.broken; }
  };

  /* ---------------- 状态机 ---------------- */

  function flowOf(levelId) {
    return FLOWS[levelId] || null;
  }

  function create(levelId, sim) {
    var flow = flowOf(levelId);
    if (!flow) return null;
    var base = { orders: 0, upgrades: 0, broken: 0, cities: 0 };
    if (sim) {
      base.orders = sim.stats.orders;
      base.upgrades = sim.stats.upgrades;
      base.broken = sim.stats.broken;
      base.cities = sim.factions[0].cityCount;
    }
    return {
      levelId: levelId,
      steps: flow,
      index: 0,
      t: 0,
      stepT: 0,
      done: false,
      skipped: false,
      base: base
    };
  }

  function current(st) {
    if (!st || st.done) return null;
    return st.steps[st.index] || null;
  }

  function tick(st, dt) {
    if (!st || st.done) return;
    st.t += dt;
    st.stepT += dt;
  }

  /** 推进判定：返回 'step'（进入下一步）、'finish'（本关引导走完）或 null。 */
  function poll(st, ctx) {
    if (!st || st.done) return null;
    var step = current(st);
    if (!step) return null;
    var fn = CHECKS[step.id];
    if (!fn || !ctx || !ctx.sim) return null;
    if (!fn(st, ctx)) return null;
    st.index++;
    st.stepT = 0;
    if (st.index >= st.steps.length) {
      st.done = true;
      return 'finish';
    }
    return 'step';
  }

  function skip(st) {
    if (!st) return false;
    st.skipped = true;
    st.done = true;
    return true;
  }

  function summary(st) {
    if (!st) return null;
    return {
      levelId: st.levelId,
      index: st.index,
      total: st.steps.length,
      done: st.done,
      skipped: st.skipped,
      tip: current(st) ? current(st).tip : ''
    };
  }

  /* ---------------- 目标定位（战场世界坐标） ---------------- */

  function resolveTarget(step, sim) {
    if (!step || !sim) return null;
    var mine = [], neutral = [], enemy = [];
    for (var i = 0; i < sim.cities.length; i++) {
      var c = sim.cities[i];
      if (c.owner === 0) mine.push(c);
      else if (c.owner < 0) neutral.push(c);
      else enemy.push(c);
    }
    var home = mine[0] || null;
    var pool = step.target === 'own' ? mine : (step.target === 'neutral' ? neutral : enemy);
    if (!pool.length) return home ? { x: home.x, y: home.y, kind: 'own' } : null;
    if (step.target === 'own') {
      // 己方目标：挑身边己方兵最多的那座（更贴近玩家此刻的重心）
      var best = pool[0], bestN = -1;
      for (var p = 0; p < pool.length; p++) {
        var n = 0;
        for (var u = 0; u < sim.units.length; u++) {
          var un = sim.units[u];
          if (un.dead || un.faction !== 0) continue;
          var dx = un.x - pool[p].x, dy = un.y - pool[p].y;
          if (dx * dx + dy * dy <= RULE.cityRuleRadius * RULE.cityRuleRadius) n++;
        }
        if (n > bestN) { bestN = n; best = pool[p]; }
      }
      return { x: best.x, y: best.y, kind: 'own' };
    }
    var from = home || { x: Config.WORLD.w / 2, y: Config.WORLD.h / 2 };
    var pick = pool[0], bd = Infinity;
    for (var k = 0; k < pool.length; k++) {
      var ddx = pool[k].x - from.x, ddy = pool[k].y - from.y;
      var d = ddx * ddx + ddy * ddy;
      if (d < bd) { bd = d; pick = pool[k]; }
    }
    return { x: pick.x, y: pick.y, kind: step.target };
  }

  function toScreen(field, wx, wy) {
    return { x: field.ox + wx * field.scale, y: field.oy + wy * field.scale };
  }

  /* ---------------- 命中区 ---------------- */

  function skipRect(w, h, safeTop) {
    void h;
    var y = Math.max(28, safeTop || 0) + 54 + 4;
    return { x: w - 50, y: y, w: 42, h: 24 };
  }

  function hitSkip(st, w, h, safeTop, x, y) {
    if (!st || st.done) return false;
    var r = skipRect(w, h, safeTop);
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  function doneRect(w, h, safeTop, safeBottom) {
    void safeTop; void safeBottom;
    var bw = Math.min(200, w * 0.6), bh = 46;
    return { x: (w - bw) / 2, y: h * 0.62 + bh * 0.5, w: bw, h: bh };
  }

  function hitDone(w, h, safeTop, safeBottom, x, y) {
    var r = doneRect(w, h, safeTop, safeBottom);
    return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }

  /* ---------------- 绘制：手套 / 气泡 / 圈 ---------------- */

  /** 胶囊线条：先墨线再纸色，得到带勾边的白纸手指。 */
  function capsule(ctx, x1, y1, x2, y2, r, fill, outline) {
    ctx.save();
    ctx.lineCap = 'round';
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = r * 2 + 3;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.strokeStyle = fill;
    ctx.lineWidth = r * 2;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.restore();
  }

  function disc(ctx, x, y, r, fill, outline) {
    ctx.save();
    if (outline) {
      ctx.fillStyle = outline;
      ctx.beginPath();
      ctx.arc(x, y, r + 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** 自创「纸手」：食指指尖落在 (x,y)，手掌朝右下，袖口一道墨；贴底时翻到上方。 */
  function paperHand(ctx, x, y, t, tapMode, flip) {
    var pulse = tapMode ? 0.5 + 0.5 * Math.sin(t * 4.4) : 0.5;
    var lift = (1 - pulse) * 2.5;
    ctx.save();
    // 指尖涟漪（两圈交替）
    for (var i = 0; i < 2; i++) {
      var k = (t * 0.8 + i * 0.5) % 1;
      ctx.save();
      ctx.globalAlpha = (1 - k) * 0.5;
      ctx.strokeStyle = '#f4ead7';
      ctx.lineWidth = 2.2 * (1 - k) + 0.4;
      ctx.beginPath();
      ctx.arc(x, y, 9 + k * 20, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    ctx.translate(x, y);
    ctx.rotate(-0.22);
    if (flip) ctx.rotate(Math.PI);
    ctx.scale(0.9, 0.9);
    var ink = '#2b2620', paper = '#f8f1e3';
    // 食指
    capsule(ctx, 0, 1 + lift, 12, 30 + lift, 6, paper, ink);
    // 掌背 + 掌根
    disc(ctx, 15, 40 + lift, 11, paper, ink);
    disc(ctx, 25, 51 + lift, 15, paper, ink);
    // 拇指
    capsule(ctx, 9, 41 + lift, 25, 36 + lift, 5, paper, ink);
    // 袖口（墨）
    capsule(ctx, 24, 62 + lift, 30, 68 + lift, 9, ink, null);
    ctx.restore();
  }

  /** 宣纸气泡标签：小尾巴指向目标。 */
  function tagBubble(ctx, x, y, text, tailX, tailY) {
    var fs = 12;
    ctx.save();
    ctx.font = Pen.font(fs, 'bold', true);
    var tw = ctx.measureText(text).width || text.length * fs;
    var bw = tw + 20, bh = 24;
    var bx = x - bw / 2, by = y - bh / 2;
    // 尾巴
    ctx.fillStyle = '#f8f1e3';
    ctx.strokeStyle = '#2b2620';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(tailX - 5, tailY - 4);
    ctx.lineTo(tailX + 5, tailY - 4);
    ctx.lineTo(x, by + bh - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // 纸底 + 墨边
    ctx.fillStyle = '#f8f1e3';
    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.rect(bx + 4, by + 4, bw - 8, bh - 8);
    ctx.stroke();
    ctx.restore();
    Pen.text(ctx, text, x, y + 1, fs, '#241f1b', 'center', 'middle', 'bold', true);
  }

  function circle(ctx, x, y, r, color, t, dashed) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = dashed ? 2 : 1.2;
    ctx.globalAlpha = dashed ? 0.92 : 0.5;
    if (dashed) {
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = -t * 24;
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /* ---------------- 绘制：引导层 ---------------- */

  function draw(ctx, opts) {
    var st = opts.state;
    var sim = opts.sim;
    var field = opts.field;
    var w = opts.w, safeTop = opts.safeTop || 0;
    if (!st || st.done || !sim || !field) return;
    var step = current(st);
    if (!step) return;

    var target = resolveTarget(step, sim);
    var cityR = Math.max(20, 26 * field.scale * 1.5) + 14;

    // 指挥圈：拖动步骤时在己方城画细实线大圆（＝管辖/指挥半径）
    if (step.gesture === 'drag') {
      var home = null;
      for (var i = 0; i < sim.cities.length; i++) if (sim.cities[i].owner === 0) { home = sim.cities[i]; break; }
      if (home) {
        var hp = toScreen(field, home.x, home.y);
        circle(ctx, hp.x, hp.y, RULE.cityRuleRadius * field.scale, '#2f6f8f', st.t, false);
      }
    }

    if (target) {
      var p = toScreen(field, target.x, target.y);
      var r = target.kind === 'own' ? cityR - 2 : cityR;
      var color = target.kind === 'enemy' ? '#a5352c' : (target.kind === 'neutral' ? '#7d7466' : '#c8a45c');
      circle(ctx, p.x, p.y, r, color, st.t, true);
      var tagY = p.y - r - 22;
      if (tagY < field.field.y + 54) tagY = p.y + r + 22;
      tagBubble(ctx, Math.max(46, Math.min(w - 46, p.x)), tagY, step.label, p.x, p.y - (tagY < p.y ? -r : r));
      var nearBottom = p.y > field.field.y + field.field.h - 96;
      paperHand(ctx, p.x + (nearBottom ? -20 : 20), p.y + (nearBottom ? -12 : 14), st.t,
        step.gesture !== 'wait', nearBottom);
    }

    // 上方墨条提示（一条，不挡战场；左端留给 HUD 的新手关标签，右端留给「跳过」）
    var tip = step.tip;
    ctx.save();
    ctx.globalAlpha = 0.92;
    var bx = 118;
    var bw = Math.max(120, w - bx - 52);
    var by = field.field.y + 4;
    Pen.inkBanner(ctx, bx, by, bw, 24, 'guide' + step.id, 0.82);
    Pen.text(ctx, tip, bx + bw / 2 - 6, by + 13, bw < 190 ? 10 : 11, '#f3e9d6', 'center', 'middle', 'bold');
    // 步骤点：三颗，当前填实
    var dots = st.steps.length;
    var dx0 = bx + bw - 10 - (dots - 1) * 9;
    for (var d = 0; d < dots; d++) {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = d <= st.index ? '#c8a45c' : 'rgba(243,233,214,0.35)';
      ctx.beginPath();
      ctx.arc(dx0 + d * 9, by + 13, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 跳过（参照包没有，我们补的）
    var sr = skipRect(w, opts.h, safeTop);
    ctx.save();
    ctx.globalAlpha = 0.78;
    Pen.text(ctx, '跳过', sr.x + sr.w / 2, sr.y + 10, 10, '#3b352d', 'center', 'middle', 'normal', true);
    ctx.globalAlpha = 0.45;
    ctx.strokeStyle = '#3b352d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(sr.x + 10, sr.y + 18);
    ctx.lineTo(sr.x + sr.w - 10, sr.y + 18);
    ctx.stroke();
    ctx.restore();
  }

  /** 关卡完成页：压暗 + 金色「任务达成」+ 一个按钮（与参照一致：不给奖励）。 */
  function renderDone(ctx, opts) {
    var w = opts.w, h = opts.h;
    ctx.save();
    ctx.fillStyle = 'rgba(14,12,10,0.72)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.22;
    Pen.inkBlob(ctx, w / 2, h * 0.4, 120, '#0f0d0b', 'guideDone', 1, 0.2);
    ctx.restore();

    Pen.text(ctx, '任务达成', w / 2, h * 0.4, Math.min(46, w * 0.13), '#c8a45c', 'center', 'middle', 'bold');
    Pen.seal(ctx, w / 2 + Math.min(120, w * 0.3), h * 0.4 - 30, 22, '成');
    if (opts.sub) Pen.text(ctx, opts.sub, w / 2, h * 0.4 + Math.min(40, w * 0.11), 12, 'rgba(240,230,212,0.72)', 'center', 'middle', 'bold', true);

    var r = doneRect(w, h, opts.safeTop, opts.safeBottom);
    ctx.save();
    ctx.fillStyle = '#f2e9d8';
    ctx.strokeStyle = '#2b2620';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.rect(r.x, r.y, r.w, r.h);
    ctx.fill();
    ctx.stroke();
    ctx.globalAlpha = 0.3;
    ctx.beginPath();
    ctx.rect(r.x + 5, r.y + 5, r.w - 10, r.h - 10);
    ctx.stroke();
    ctx.restore();
    Pen.text(ctx, opts.button || '下一关', r.x + r.w / 2, r.y + r.h / 2, 16, '#241f1b', 'center', 'middle', 'bold');
  }

  return {
    FLOWS: FLOWS,
    flowOf: flowOf,
    create: create,
    tick: tick,
    poll: poll,
    current: current,
    skip: skip,
    summary: summary,
    resolveTarget: resolveTarget,
    skipRect: skipRect,
    hitSkip: hitSkip,
    doneRect: doneRect,
    hitDone: hitDone,
    draw: draw,
    renderDone: renderDone
  };
}));
