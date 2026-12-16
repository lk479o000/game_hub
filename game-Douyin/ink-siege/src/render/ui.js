/**
 * 非战斗界面：题名、主页、关卡、匹配、两军对战、暂停、结算、每日奖励、设置、战报。
 * 每个界面都提供 build*Layout（几何）与 render*（绘制），app 用同一份几何做点击命中。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./pen.js'), require('./units.js'), require('../core/config.js'));
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Ui = factory(root.InkSiege.Pen, root.InkSiege.Units, root.InkSiege.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Pen, Units, Config) {
  'use strict';

  var INK = '#221d19';
  var RED = '#a5352c';
  var GOLD = '#c8a45c';
  var CREAM = '#f0e7d4';

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  var bgCache = {};
  function bgFor(platform, w, h, tone) {
    var styleId = (Pen.palette && Pen.palette().name) || 'mo';
    var key = tone + ':' + Math.round(w) + 'x' + Math.round(h) + ':' + styleId;
    if (bgCache[key]) return bgCache[key];
    var c = platform.createCanvas(w, h);
    var ctx = c.getContext('2d');
    var paper = Pen.paperTile(platform, w, h, tone);
    ctx.drawImage(paper, 0, 0, w, h);
    if (tone === 'dark') {
      Pen.mountains(ctx, w, h * 1.5, 'dark', { layers: 3, baseY: h * 0.62, color: 'rgba(168,158,140,' });
      Pen.wash(ctx, w * 0.5, h * 0.98, w * 0.9, 'rgba(0,0,0,ALPHA)', 0.35, 'gdark');
    } else {
      Pen.mountains(ctx, w, h, 'home', { layers: 3, baseY: h * 0.46, color: 'rgba(78,70,58,' });
      Pen.wash(ctx, w * 0.5, h * 0.62, w * 0.85, 'rgba(255,250,235,ALPHA)', 0.35, 'lake');
      Pen.wash(ctx, w * 0.5, h * 0.74, w * 0.7, 'rgba(120,110,92,ALPHA)', 0.1, 'lakeline');
    }
    bgCache[key] = c;
    return c;
  }

  function button(ctx, rect, label, opts) {
    opts = opts || {};
    var x = rect.x, y = rect.y, w = rect.w, h = rect.h;
    var r = Math.min(h / 2, 14);
    ctx.save();
    ctx.globalAlpha = opts.disabled ? 0.55 : 1;
    // 底
    ctx.shadowColor = 'rgba(20,16,12,0.3)';
    ctx.shadowBlur = opts.primary ? 10 : 4;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = opts.fill || (opts.primary ? '#3f7d4a' : (opts.dark ? '#2d2925' : '#e9e0cd'));
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = opts.stroke || (opts.primary ? '#244a2b' : 'rgba(44,37,30,0.75)');
    ctx.lineWidth = opts.primary ? 2 : 1.4;
    ctx.stroke();
    // 内描边
    ctx.globalAlpha *= 0.4;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x + 4, y + 4, w - 8, h - 8, Math.max(2, r - 4));
    else ctx.rect(x + 4, y + 4, w - 8, h - 8);
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.globalAlpha = opts.disabled ? 0.55 : 1;
    // 文本
    Pen.text(ctx, label, x + w / 2, y + h / 2 + 0.5, opts.size || Math.min(17, h * 0.42),
      opts.color || (opts.primary ? '#f4f0e2' : (opts.dark ? '#f0e7d4' : '#241f1b')), 'center', 'middle', 'bold', opts.sans !== false);
    if (opts.sub) {
      Pen.text(ctx, opts.sub, x + w / 2, y + h / 2 + h * 0.28, Math.max(8, h * 0.18), opts.subColor || 'rgba(45,38,30,0.65)', 'center', 'middle', 'normal', true);
    }
    if (opts.lock) {
      // 小锁
      var lx = x + 18, ly = y + h / 2;
      ctx.strokeStyle = 'rgba(45,38,30,0.7)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(lx, ly - 3, 4.2, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = 'rgba(45,38,30,0.7)';
      ctx.fillRect(lx - 5.6, ly - 3, 11.2, 8.6);
    }
    ctx.restore();
  }

  function roundButton(ctx, x, y, r, label, opts) {
    opts = opts || {};
    ctx.save();
    ctx.shadowColor = 'rgba(20,16,12,0.3)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = opts.fill || '#efe7d6';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = opts.stroke || 'rgba(44,37,30,0.8)';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.arc(x, y, r - 4, 0, Math.PI * 2);
    ctx.lineWidth = 0.9;
    ctx.stroke();
    ctx.restore();
    if (label) Pen.text(ctx, label, x, y + 1, opts.size || r * 0.66, opts.color || INK, 'center', 'middle', 'bold');
  }

  /* ---------------- 标题 ---------------- */

  function buildTitle(w, h, safeTop, safeBottom) {
    return {
      w: w, h: h,
      start: { x: w / 2, y: h - Math.max(70, safeBottom + 64), r: Math.min(40, w * 0.1) },
      titleY: h * 0.36
    };
  }

  function renderTitle(ctx, lay, state, time) {
    var w = lay.w, h = lay.h;
    ctx.drawImage(bgFor(state.platform, w, h, 'dark'), 0, 0, w, h);
    // 两军墨迹：左红右黑
    ctx.save();
    ctx.globalAlpha = 0.5;
    Pen.wash(ctx, w * 0.22, h * 0.44, w * 0.24, 'rgba(190,58,44,ALPHA)', 0.13, 'tred');
    Pen.wash(ctx, w * 0.74, h * 0.5, w * 0.28, 'rgba(0,0,0,ALPHA)', 0.18, 'tink');
    ctx.restore();
    // 散兵剪影
    for (var i = 0; i < 16; i++) {
      var side = i % 3 === 0 ? 'red' : 'blue';
      var bx = (side === 'red' ? 0.32 : 0.62) * w + (Pen.rnd('tb', i) - 0.5) * w * 0.3;
      var by = h * (0.3 + Pen.rnd('tc', i) * 0.42) + Math.sin(time * 0.8 + i) * 3;
      Units.soldier(ctx, {
        cls: ['spear', 'bow', 'shield', 'cav'][i % 4],
        x: bx, y: by, size: 0.62, color: side === 'red' ? '#8d2a22' : '#14110f',
        t: time + i, moving: true, engaged: false, ratio: 1
      });
    }
    // 主标题
    var titleW = Math.min(w * 0.78, 330);
    Pen.inkBanner(ctx, w / 2 - titleW / 2, lay.titleY - 46, titleW, 92, 'title', 0.95);
    Pen.text(ctx, '墨临城下', w / 2 - 6, lay.titleY - 8, Math.min(52, w * 0.14), '#f5ecda', 'center', 'middle', 'bold');
    Pen.seal(ctx, w / 2 + titleW * 0.34, lay.titleY - 48, 26, '攻', { rotate: 0.06 });
    Pen.text(ctx, '水墨 · 城池 · 多人攻防', w / 2, lay.titleY + 58, 12, 'rgba(232,222,200,0.82)', 'center', 'middle', 'normal', true);
    Pen.text(ctx, '黑墨与红墨相溶即散', w / 2, lay.titleY + 78, 11, 'rgba(232,222,200,0.55)', 'center', 'middle', 'normal', true);

    // 开始
    var pulse = 1 + Math.sin(time * 2.2) * 0.02;
    ctx.save();
    ctx.translate(lay.start.x, lay.start.y);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.arc(0, 0, lay.start.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f0e5cf';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, lay.start.r - 5, 0, Math.PI * 2);
    ctx.stroke();
    Pen.text(ctx, '入', 0, 1, lay.start.r * 0.82, '#fdf4e2', 'center', 'middle', 'bold');
    ctx.restore();
    Pen.text(ctx, '点击入局', lay.start.x, lay.start.y + lay.start.r + 18, 11, 'rgba(232,222,200,0.6)', 'center', 'middle', 'normal', true);
    Pen.text(ctx, 'v1.0 · 自研水墨', 14, h - Math.max(14, lay.safeBottom || 14) - 4, 9, 'rgba(220,210,190,0.35)', 'left', 'middle', 'normal', true);
  }

  /* ---------------- 主页 ---------------- */

  function buildHome(w, h, safeTop, safeBottom, save, level) {
    var top = Math.max(24, safeTop || 0);
    var sideBtns = [];
    for (var i = 0; i < 3; i++) {
      sideBtns.push({ id: ['settings', 'log', 'rank'][i], x: 12, y: top + 96 + i * 66, w: 58, h: 50, label: ['设置', '战报', '排行'][i], char: ['设', '报', '榜'][i] });
    }
    var stage = { x: w / 2, y: h * 0.56, r: Math.min(56, w * 0.14) };
    return {
      w: w, h: h, safeTop: top, safeBottom: safeBottom || 0,
      title: { x: w / 2, y: top + 50 },
      sideBtns: sideBtns,
      stage: stage,
      start: { x: w - Math.min(74, w * 0.19), y: h - Math.max(84, safeBottom + 80), r: Math.min(45, w * 0.115) },
      resource: { x: w - 96, y: top + 94, w: 84, h: 26 },
      daily: { x: 14, y: h - Math.max(58, safeBottom + 52), w: 74, h: 34 },
      video: { x: 14, y: h - Math.max(100, safeBottom + 94), w: 74, h: 34 },
      art: { x: 14, y: h - Math.max(142, safeBottom + 136), w: 74, h: 34 },
      level: level
    };
  }

  function renderHome(ctx, lay, state, time) {
    var w = lay.w, h = lay.h;
    ctx.drawImage(bgFor(state.platform, w, h, 'light'), 0, 0, w, h);
    // 顶部城墙影
    ctx.save();
    ctx.globalAlpha = 0.14;
    Pen.cityWall(ctx, w * 0.12, lay.safeTop + 96, w * 0.76, 22, { dark: false });
    ctx.restore();

    // 标题
    var tw = Math.min(w * 0.66, 276);
    Pen.inkBanner(ctx, w / 2 - tw / 2, lay.title.y - 26, tw, 56, 'home', 0.95);
    Pen.text(ctx, '墨临城下', w / 2 - 6, lay.title.y + 1, Math.min(33, w * 0.086), '#f5ecda', 'center', 'middle', 'bold');
    Pen.seal(ctx, w / 2 + tw * 0.35, lay.title.y - 18, 19, '战');

    // 资源
    var r = lay.resource;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = 'rgba(240,232,216,0.85)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2);
    else ctx.rect(r.x, r.y, r.w, r.h);
    ctx.fill();
    ctx.strokeStyle = 'rgba(44,37,30,0.45)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    Pen.text(ctx, '墨  ' + (state.save.data.ink || 97), r.x + r.w / 2, r.y + r.h / 2, 12, '#2b2620', 'center', 'middle', 'bold', true);

    // 左侧按钮
    for (var i = 0; i < lay.sideBtns.length; i++) {
      var b = lay.sideBtns[i];
      roundButton(ctx, b.x + b.w / 2, b.y + 18, 17, b.char, { fill: '#2c2823', color: CREAM, stroke: 'rgba(240,230,210,0.5)', size: 15 });
      Pen.text(ctx, b.label, b.x + b.w / 2, b.y + 43, 10, '#2b2620', 'center', 'middle', 'bold', true);
    }

    // 中央据点（关卡入口）
    var st = lay.stage;
    ctx.save();
    Pen.dashRing(ctx, st.x, st.y, st.r * 1.5, INK, [5, 6], 1.4, 0.45);
    Pen.dashRing(ctx, st.x, st.y, st.r * 1.75, INK, [2, 8], 1, 0.2);
    Pen.inkBlob(ctx, st.x, st.y, st.r, '#f6efdf', 'homeNode', 0.96, 0.1);
    Pen.inkBlob(ctx, st.x, st.y, st.r * 0.82, '#e6dcc6', 'homeNode2', 0.6, 0.16);
    Pen.inkBlob(ctx, st.x, st.y, st.r * 0.36, '#221d19', 'homeNode3', 0.9, 0.14);
    Pen.text(ctx, '荆州', st.x, st.y - st.r * 0.05, Math.max(12, st.r * 0.4), CREAM, 'center', 'middle', 'bold');
    Pen.text(ctx, '第 ' + (lay.level ? lay.level.id : 1) + ' 关', st.x, st.y + st.r * 0.42, Math.max(9, st.r * 0.24), 'rgba(240,232,216,0.8)', 'center', 'middle', 'normal', true);
    ctx.restore();

    // 关卡名标签
    var lv = lay.level || Config.LEVELS[0];
    var tagW = Math.min(140, w * 0.38);
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = '#f3ebda';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(st.x - tagW / 2, st.y - st.r - 44, tagW, 26, 6);
    else ctx.rect(st.x - tagW / 2, st.y - st.r - 44, tagW, 26);
    ctx.fill();
    ctx.strokeStyle = 'rgba(44,37,30,0.6)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    Pen.text(ctx, lv.officer + ' · ' + lv.name.replace('新手关 ', '新手'), st.x, st.y - st.r - 31, 11, '#2b2620', 'center', 'middle', 'bold', true);

    // 我方小军阵
    for (var s = 0; s < 5; s++) {
      Units.soldier(ctx, {
        cls: ['spear', 'shield', 'bow', 'spear', 'cav'][s],
        x: st.x - 44 + s * 22, y: st.y + st.r + 46 + Math.sin(time * 1.6 + s) * 4,
        size: 0.58, color: '#1e1a17', t: time + s, moving: true, engaged: false, ratio: 1
      });
    }
    // 敌方小军阵
    for (var e = 0; e < 4; e++) {
      Units.soldier(ctx, {
        cls: ['cav', 'spear', 'shield', 'bow'][e],
        x: st.x - 30 + e * 22, y: st.y - st.r - 70 + Math.sin(time * 1.4 + e) * 4,
        size: 0.54, color: '#8d2a22', t: time + e, moving: true, engaged: false, ratio: 1
      });
    }

    // 开战
    var sp = lay.start;
    var pulse = 1 + Math.sin(time * 2.4) * 0.018;
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = 'rgba(140,30,20,0.4)';
    ctx.shadowBlur = 16;
    ctx.fillStyle = RED;
    ctx.beginPath();
    ctx.arc(0, 0, sp.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#f2e7d2';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, sp.r - 5, 0, Math.PI * 2);
    ctx.stroke();
    // 刀
    ctx.save();
    ctx.rotate(-0.5);
    ctx.fillStyle = '#fdf4e2';
    ctx.beginPath();
    ctx.moveTo(-2, -sp.r * 0.56);
    ctx.quadraticCurveTo(sp.r * 0.3, -sp.r * 0.2, sp.r * 0.06, sp.r * 0.3);
    ctx.lineTo(-sp.r * 0.1, sp.r * 0.26);
    ctx.quadraticCurveTo(sp.r * 0.1, -sp.r * 0.16, -2, -sp.r * 0.56);
    ctx.fill();
    ctx.fillRect(-sp.r * 0.22, sp.r * 0.24, sp.r * 0.5, sp.r * 0.09);
    ctx.fillRect(-sp.r * 0.08, sp.r * 0.3, sp.r * 0.1, sp.r * 0.28);
    ctx.restore();
    ctx.restore();
    Pen.text(ctx, '开 战', sp.x, sp.y + sp.r + 16, 12, '#241f1b', 'center', 'middle', 'bold');

    // 每日奖励
    var d = lay.daily;
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = 'rgba(240,232,216,0.9)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(d.x, d.y, d.w, d.h, 8);
    else ctx.rect(d.x, d.y, d.w, d.h);
    ctx.fill();
    ctx.strokeStyle = 'rgba(44,37,30,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    Pen.text(ctx, '每日奖励', d.x + d.w / 2, d.y + d.h / 2, 11, '#2b2620', 'center', 'middle', 'bold', true);
    if (state.save.canDaily(state.today)) {
      ctx.save();
      ctx.fillStyle = RED;
      ctx.beginPath();
      ctx.arc(d.x + d.w - 4, d.y + 4, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 看视频得卡
    var v = lay.video;
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = 'rgba(240,232,216,0.9)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(v.x, v.y, v.w, v.h, 8);
    else ctx.rect(v.x, v.y, v.w, v.h);
    ctx.fill();
    ctx.strokeStyle = 'rgba(44,37,30,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // 播放三角
    ctx.fillStyle = '#a5352c';
    ctx.beginPath();
    ctx.moveTo(v.x + 12, v.y + v.h / 2 - 5);
    ctx.lineTo(v.x + 20, v.y + v.h / 2);
    ctx.lineTo(v.x + 12, v.y + v.h / 2 + 5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    Pen.text(ctx, '看视频得卡', v.x + v.w / 2 + 6, v.y + v.h / 2, 10, '#2b2620', 'center', 'middle', 'bold', true);

    // 画风切换（三套水墨skin，尺寸规范共用一套）
    var ab = lay.art;
    if (ab) {
      var style = Config.artStyle(state.artStyleId);
      ctx.save();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = 'rgba(240,232,216,0.9)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(ab.x, ab.y, ab.w, ab.h, 8);
      else ctx.rect(ab.x, ab.y, ab.w, ab.h);
      ctx.fill();
      ctx.strokeStyle = 'rgba(44,37,30,0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // 三色墨点示意当前套装
      var dots = ['#1b1815', '#2f6f4f', '#b4552a'];
      for (var di = 0; di < 3; di++) {
        ctx.fillStyle = dots[di];
        ctx.globalAlpha = Config.ART_STYLES[di].id === style.id ? 1 : 0.3;
        ctx.beginPath();
        ctx.arc(ab.x + 13 + di * 9, ab.y + ab.h / 2, 3.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      Pen.text(ctx, style.name, ab.x + ab.w - 22, ab.y + ab.h / 2, 11, '#2b2620', 'center', 'middle', 'bold', true);
    }

    Pen.text(ctx, '共 ' + Config.LEVELS.length + ' 关 · 胜 ' + state.save.data.wins + ' 负 ' + state.save.data.losses,
      w / 2, h - Math.max(22, lay.safeBottom + 18), 10, 'rgba(60,52,42,0.55)', 'center', 'middle', 'normal', true);
  }

  /* ---------------- 关卡详情 ---------------- */

  function buildLevel(w, h, safeTop, safeBottom, level) {
    var top = Math.max(24, safeTop || 0);
    var btnW = Math.min(w * 0.66, 280);
    var btnH = 46;
    return {
      w: w, h: h, safeTop: top, safeBottom: safeBottom || 0, level: level,
      back: { x: 26, y: top + 26, r: 18 },
      title: { x: w / 2, y: top + 30 },
      pvp: { x: w / 2 - btnW / 2, y: top + 108, w: btnW, h: btnH },
      three: { x: w / 2 - btnW / 2, y: top + 172, w: btnW, h: btnH },
      team: { x: w / 2 - btnW / 2, y: top + 246, w: btnW, h: btnH },
      deck: { x: w / 2 - 96, y: top + 306, w: 192, h: 38 },
      maps: { x: w / 2 - 96, y: top + 352, w: 192, h: 36 },
      collectionY: h - Math.max(178, safeBottom + 172)
    };
  }

  function renderLevel(ctx, lay, state, time) {
    var w = lay.w, h = lay.h;
    ctx.drawImage(bgFor(state.platform, w, h, 'dark'), 0, 0, w, h);
    var lv = lay.level;
    Pen.text(ctx, '‹', lay.back.x, lay.back.y, 30, CREAM, 'center', 'middle', 'bold');
    var tw = Math.min(w * 0.6, 260);
    Pen.inkBanner(ctx, w / 2 - tw / 2, lay.title.y - 24, tw, 48, 'lv' + lv.id, 0.92);
    Pen.text(ctx, lv.officer, w / 2, lay.title.y, Math.min(24, w * 0.062), '#f6ecd9', 'center', 'middle', 'bold');
    Pen.text(ctx, '墨  100', w - 58, lay.title.y + 2, 12, 'rgba(240,232,216,0.85)', 'center', 'middle', 'bold', true);

    var players = state.map ? state.map.capacity : lv.players;
    button(ctx, lay.pvp, '开战 · ' + players + ' 人局', {
      primary: true, size: 19,
      sub: 'AI ' + (players - 1) + ' 名 · ' + (state.map ? ('图 ' + state.map.refId) : '地图随机')
    });
    button(ctx, lay.three, lv.players >= 3 ? '三国之战 · 已并入本局' : '三国之战', {
      disabled: true, lock: lv.players < 3, size: 16,
      sub: lv.players >= 3 ? '本局 ' + lv.players + ' 人 · 多人混战' : '【第 5 关起】3 人混战',
      subColor: 'rgba(45,38,30,0.55)'
    });
    button(ctx, lay.team, lv.players >= 4 ? '群雄逐鹿 · 已并入本局' : '组队决战', {
      disabled: true, lock: lv.players < 4, size: 16,
      sub: lv.players >= 4 ? '本局 ' + lv.players + ' 人 · 多势力' : '【第 7 关起】4~5 人混战',
      subColor: 'rgba(45,38,30,0.55)'
    });
    Pen.text(ctx, '· ' + lv.name + ' ·', w / 2, lay.pvp.y - 22, 11, 'rgba(235,225,205,0.65)', 'center', 'middle', 'normal', true);
    Pen.text(ctx, state.map ? (state.map.name + ' · ' + state.map.cityCount + ' 城') : ('本局 ' + lv.players + ' 人'),
      w / 2, lay.pvp.y + lay.pvp.h + 12, 10, 'rgba(235,225,205,0.55)', 'center', 'middle', 'normal', true);

    // 出征卡组入口
    var d = lay.deck;
    ctx.save();
    ctx.fillStyle = 'rgba(240,232,216,0.10)';
    ctx.fillRect(d.x, d.y, d.w, d.h);
    ctx.strokeStyle = 'rgba(240,232,216,0.55)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(d.x + 0.5, d.y + 0.5, d.w - 1, d.h - 1);
    Pen.text(ctx, '出征卡组 · ' + (state.save.deck ? state.save.deck().length : 8) + ' 张', w / 2, d.y + d.h / 2, 13, '#f2e8d4', 'center', 'middle', 'bold');
    ctx.restore();

    // 选图入口：显示本局地图与势力/城池数
    var mm = lay.maps;
    var pm = state.map;
    button(ctx, mm, pm ? ('换图 · 图 ' + pm.refId + ' · ' + pm.capacity + ' 方') : '选图', {
      size: 12,
      sub: pm ? (pm.cityCount + ' 城 · 我 ' + pm.playerCities + ' / 敌 ' + pm.aiCities + ' · 齿轮 ' + pm.gearCount) : '共 115 张',
      subColor: 'rgba(45,38,30,0.62)'
    });

    // 收藏：塔卡 / 兵卡 / 技卡（全卡池预览，编辑在出征卡组里）
    var rows = [
      { label: '塔卡', ids: Config.cardsOfCat('tower') },
      { label: '兵卡', ids: Config.cardsOfCat('unit') },
      { label: '技卡', ids: Config.cardsOfCat('spell') }
    ];
    var cy = lay.collectionY;
    for (var i = 0; i < rows.length; i++) {
      var row = rows[i];
      Pen.text(ctx, row.label, 20, cy + i * 50 + 22, 10, CREAM, 'center', 'middle', 'bold');
      for (var k = 0; k < row.ids.length; k++) {
        var cw2 = row.ids.length > 4 ? 30 : 34;
        var cx = 42 + k * (cw2 + 6);
        var lvl = state.save && state.save.cardLevel ? state.save.cardLevel(row.ids[k]) : 1;
        Units.card(ctx, {
          card: Config.cardTier(row.ids[k], lvl), x: cx, y: cy + i * 50, w: cw2, h: 44
        });
      }
    }
  }

  /* ---------------- 匹配 ---------------- */

  function buildMatching(w, h, safeTop, safeBottom) {
    return { w: w, h: h, safeTop: safeTop || 0, safeBottom: safeBottom || 0 };
  }

  function renderMatching(ctx, lay, state, time, info) {
    var w = lay.w, h = lay.h;
    ctx.drawImage(bgFor(state.platform, w, h, 'dark'), 0, 0, w, h);
    Pen.inkBanner(ctx, w / 2 - 120, lay.safeTop + 54, 240, 62, 'match', 0.9);
    Pen.text(ctx, '正在匹配', w / 2, lay.safeTop + 86, 26, '#f6ecd9', 'center', 'middle', 'bold');
    Pen.text(ctx, '墨  97', w - 56, lay.safeTop + 96, 12, 'rgba(240,232,216,0.85)', 'center', 'middle', 'bold', true);

    // 中间纸带 + 行军
    var bandY = h * 0.44;
    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = '#e9e1d1';
    ctx.fillRect(0, bandY - 58, w, 116);
    ctx.restore();
    var rows = 3, cols = 5;
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var px = w / 2 - 44 + c * 22;
        var py = bandY - 26 + r * 26;
        var march = (Math.sin(time * 2 + r * 0.8 + c * 0.4) * 2);
        Units.soldier(ctx, {
          cls: ['spear', 'shield', 'bow', 'cav', 'spear'][c],
          x: px, y: py + march, size: 0.5, color: '#1c1916', t: time + c, moving: true, engaged: false, ratio: 1
        });
      }
    }
    // 下方红墨散兵
    for (var i = 0; i < 14; i++) {
      Units.soldier(ctx, {
        cls: ['cav', 'spear', 'bow'][i % 3],
        x: w * (0.1 + Pen.rnd('m', i) * 0.8),
        y: h * (0.62 + Pen.rnd('n', i) * 0.26),
        size: 0.44, color: '#8d2a22', t: time + i, moving: true, engaged: false, ratio: 1
      });
    }
    // 搜索点
    var dots = Math.floor(time * 2) % 4;
    for (var d = 0; d < 3; d++) {
      ctx.save();
      ctx.globalAlpha = d < dots ? 0.9 : 0.25;
      ctx.fillStyle = CREAM;
      ctx.beginPath();
      ctx.arc(w / 2 - 14 + d * 14, h * 0.6, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    Pen.text(ctx, info && info.text ? info.text : '正在寻找同阶对手…', w / 2, h * 0.6 + 24, 11, 'rgba(232,222,200,0.6)', 'center', 'middle', 'normal', true);
  }

  /* ---------------- 两军对战 ---------------- */

  function buildVs(w, h, safeTop, safeBottom) {
    return {
      w: w, h: h, safeTop: safeTop || 0, safeBottom: safeBottom || 0,
      our: { x: w / 2 - 62, y: h * 0.36, r: 27 },
      foe: { x: w / 2 + 62, y: h * 0.62, r: 27 },
      center: { x: w / 2, y: h * 0.49 }
    };
  }

  function renderVs(ctx, lay, state, time, info) {
    var w = lay.w, h = lay.h;
    ctx.drawImage(bgFor(state.platform, w, h, 'dark'), 0, 0, w, h);
    Pen.inkBanner(ctx, w / 2 - 110, lay.safeTop + 48, 220, 56, 'vs', 0.9);
    Pen.text(ctx, info.title || '多人对战', w / 2, lay.safeTop + 77, 25, '#f6ecd9', 'center', 'middle', 'bold');
    Pen.text(ctx, '墨  97', w - 56, lay.safeTop + 96, 12, 'rgba(240,232,216,0.85)', 'center', 'middle', 'bold', true);

    function playerCard(x, y, r, side, name, rank, align) {
      ctx.save();
      ctx.fillStyle = 'rgba(20,18,16,0.55)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x - 78, y - 24, 156, 48, 24);
      else ctx.rect(x - 78, y - 24, 156, 48);
      ctx.fill();
      ctx.strokeStyle = side === 'red' ? 'rgba(190,70,56,0.8)' : 'rgba(240,232,216,0.5)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
      // 头像
      ctx.save();
      ctx.fillStyle = '#efe7d6';
      ctx.beginPath();
      ctx.arc(x - 54, y, r * 0.72, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = side === 'red' ? RED : '#241f1b';
      ctx.beginPath();
      ctx.arc(x - 54, y - 4, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - 70, y + 16);
      ctx.quadraticCurveTo(x - 54, y - 2, x - 38, y + 16);
      ctx.fill();
      ctx.restore();
      Pen.text(ctx, '【' + rank + '】', x + 6, y - 8, 10, 'rgba(230,220,200,0.75)', 'center', 'middle', 'normal', true);
      Pen.text(ctx, name, x + 6, y + 9, 13, '#f4ecd9', 'center', 'middle', 'bold', true);
      void align;
    }
    playerCard(lay.our.x + 30, lay.our.y, lay.our.r, 'blue', info.ourName || '我', info.ourRank || '乡勇');
    var foes = info.foes || [{ name: info.foeName || '墨十三', rank: info.foeRank || '乡勇' }];
    for (var fi = 0; fi < foes.length; fi++) {
      var fy = lay.foe.y - Math.max(0, foes.length - 1) * 26 + fi * 52;
      playerCard(lay.foe.x - 30, fy, lay.foe.r, 'red', foes[fi].name, foes[fi].rank);
    }
    Pen.text(ctx, '本局 ' + (foes.length + 1) + ' 人 · ' + (info.mapName || '随机地图'), w / 2, lay.center.y + 54, 11, 'rgba(235,225,205,0.7)', 'center', 'middle', 'normal', true);

    // VS
    var cx = lay.center.x, cy = lay.center.y;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.06);
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(-34, -8); ctx.lineTo(0, -20); ctx.lineTo(34, -8);
    ctx.lineTo(30, 10); ctx.lineTo(0, 22); ctx.lineTo(-30, 10);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#241f0f';
    Pen.text(ctx, 'VS', 0, 1, 19, '#2a2314', 'center', 'middle', 'bold', true);
    ctx.restore();

    // 行军墨迹
    for (var i = 0; i < 8; i++) {
      var t = time * 1.4 + i;
      Units.soldier(ctx, {
        cls: ['spear', 'cav'][i % 2], x: w * (0.08 + i * 0.11), y: h * 0.82 + Math.sin(t) * 3,
        size: 0.4, color: '#8d2a22', t: t, moving: true, engaged: false, ratio: 1
      });
      Units.soldier(ctx, {
        cls: ['shield', 'bow'][i % 2], x: w * (0.08 + i * 0.11), y: h * 0.88 + Math.cos(t) * 3,
        size: 0.4, color: '#141210', t: t, moving: true, engaged: false, ratio: 1
      });
    }
    Pen.text(ctx, info.readyText || '整军待发…', w / 2, h - Math.max(50, lay.safeBottom + 44), 11, 'rgba(232,222,200,0.6)', 'center', 'middle', 'normal', true);
  }

  /* ---------------- 暂停 ---------------- */

  function buildPause(w, h) {
    var pw = Math.min(w * 0.76, 300);
    var ph = 292;
    var px = (w - pw) / 2, py = (h - ph) / 2 - 10;
    return {
      w: w, h: h, panel: { x: px, y: py, w: pw, h: ph },
      resume: { x: px + 28, y: py + 74, w: pw - 56, h: 44 },
      restart: { x: px + 28, y: py + 128, w: pw - 56, h: 40 },
      surrender: { x: px + 28, y: py + 176, w: pw - 56, h: 40 },
      quit: { x: px + 28, y: py + 224, w: pw - 56, h: 40 }
    };
  }

  function renderPause(ctx, lay, state) {
    var w = lay.w, h = lay.h;
    ctx.save();
    ctx.fillStyle = 'rgba(14,12,10,0.62)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    Pen.panel(ctx, lay.panel.x, lay.panel.y, lay.panel.w, lay.panel.h, { fill: '#f1e8d6' });
    Pen.text(ctx, '中 军 帐', lay.panel.x + lay.panel.w / 2, lay.panel.y + 34, 20, '#241f1b', 'center', 'middle', 'bold');
    Pen.text(ctx, '墨临城下 · 战事暂歇', lay.panel.x + lay.panel.w / 2, lay.panel.y + 55, 10, 'rgba(45,38,30,0.6)', 'center', 'middle', 'normal', true);
    button(ctx, lay.resume, '继续', { primary: true, size: 17 });
    button(ctx, lay.restart, '重开一局', { size: 15 });
    button(ctx, lay.surrender, '投降（城归残部）', { size: 14, fill: '#d9cdb6', stroke: 'rgba(90,60,40,0.7)' });
    button(ctx, lay.quit, '返回主页', { size: 15 });
  }

  /* ---------------- 结算 ---------------- */

  function buildResult(w, h, safeTop, safeBottom) {
    var pw = Math.min(w * 0.86, 330);
    var ph = Math.min(432, h - Math.max(40, safeTop || 0) - (safeBottom || 0) - 20);
    var px = (w - pw) / 2, py = (h - ph) / 2 - 8;
    return {
      w: w, h: h, panel: { x: px, y: py, w: pw, h: ph },
      ad: { x: px + 26, y: py + ph - 138, w: (pw - 64) / 2, h: 38 },
      ad3: { x: px + pw / 2 + 6, y: py + ph - 138, w: (pw - 64) / 2, h: 38 },
      again: { x: px + 26, y: py + ph - 90, w: (pw - 64) / 2, h: 42 },
      next: { x: px + pw / 2 + 6, y: py + ph - 90, w: (pw - 64) / 2, h: 42 },
      home: { x: px + 26, y: py + ph - 40, w: (pw - 64) / 2, h: 28 },
      spectate: { x: px + pw / 2 + 6, y: py + ph - 40, w: (pw - 64) / 2, h: 28 }
    };
  }

  function renderResult(ctx, lay, state, info) {
    var w = lay.w, h = lay.h;
    ctx.save();
    ctx.fillStyle = 'rgba(14,12,10,0.66)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    var p = lay.panel;
    Pen.panel(ctx, p.x, p.y, p.w, p.h, { fill: '#f2e9d8' });
    var win = info.result === 'win';
    var draw = info.result === 'draw';
    ctx.save();
    ctx.globalAlpha = 0.14;
    Pen.inkBlob(ctx, p.x + p.w / 2, p.y + 80, 78, win ? '#2b2620' : RED, 'res', 1, 0.18);
    ctx.restore();
    Pen.text(ctx, draw ? '平' : (win ? '胜' : '败'), p.x + p.w / 2, p.y + 76, 62, draw ? '#6b6255' : (win ? '#221d19' : RED), 'center', 'middle', 'bold');
    Pen.seal(ctx, p.x + p.w / 2 + 48, p.y + 50, 24, win ? '捷' : (draw ? '和' : '殁'));

    Pen.text(ctx, info.reason || (win ? '一统群雄' : '全军覆没'), p.x + p.w / 2, p.y + 116, 13, 'rgba(45,38,30,0.7)', 'center', 'middle', 'bold', true);
    // 投降 / 残部城说明（投降是本项目自定规则，参照包无）
    if (info.note) {
      Pen.text(ctx, info.note, p.x + p.w / 2, p.y + 132, 10, info.surrendered ? '#8c3a2a' : 'rgba(45,38,30,0.55)', 'center', 'middle', 'bold', true);
    }

    // 数据
    var rows = [
      ['名次', '第 ' + (info.place || 1) + ' / ' + (info.players || 2) + ' 名'],
      ['用时', info.timeText],
      ['占城 / 破城', (info.captures || 0) + ' / ' + (info.broken || 0)],
      ['歼敌', String(info.kills || 0)]
    ];
    for (var i = 0; i < rows.length; i++) {
      var ry = p.y + 140 + (info.note ? 14 : 0) + i * 20;
      Pen.text(ctx, rows[i][0], p.x + 34, ry, 11, 'rgba(45,38,30,0.6)', 'left', 'middle', 'normal', true);
      Pen.text(ctx, rows[i][1], p.x + p.w - 34, ry, 12, '#241f1b', 'right', 'middle', 'bold', true);
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.strokeStyle = '#241f1b';
      ctx.beginPath();
      ctx.moveTo(p.x + 30, ry + 10);
      ctx.lineTo(p.x + p.w - 30, ry + 10);
      ctx.stroke();
      ctx.restore();
    }

    // 战利品卡
    var rw = info.reward;
    if (rw) {
      Pen.text(ctx, '战利品', p.x + 34, p.y + 206, 11, 'rgba(45,38,30,0.6)', 'left', 'middle', 'normal', true);
      var def = Config.cardTier(rw.id, rw.level || 1);
      Units.card(ctx, { card: def, x: p.x + 52, y: p.y + 218, w: 42, h: 56, small: true });
      Pen.text(ctx, def.name + ' ' + Config.CARD_LEVELS[(def.level || 1) - 1] + (rw.leveled ? ' （升级）' : ''),
        p.x + 104, p.y + 242, 12, '#241f1b', 'left', 'middle', 'bold', true);
    }

    button(ctx, lay.ad, info.adClaimed ? '已领额外卡牌' : '看视频 · 再得一张', {
      disabled: !!info.adClaimed, size: 11, primary: !info.adClaimed
    });
    button(ctx, lay.ad3, info.tripleClaimed ? '已领三倍军饷' : '看视频 · 三倍军饷', {
      disabled: !!info.tripleClaimed, size: 11
    });

    if (info.hasNext) button(ctx, lay.next, '下一关', { primary: true, size: 15 });
    else Pen.text(ctx, '已至最后一关', lay.next.x + lay.next.w / 2, lay.next.y + lay.next.h / 2, 11, 'rgba(45,38,30,0.5)', 'center', 'middle', 'normal', true);
    button(ctx, lay.again, '再战', { primary: !info.hasNext, size: 15 });
    button(ctx, lay.home, '返回主页', { size: 12 });
    button(ctx, lay.spectate, info.spectating ? '观战中' : '继续观战', { size: 12, disabled: !!info.spectating });
  }

  /* ---------------- 每日奖励 ---------------- */

  function buildDaily(w, h) {
    var pw = Math.min(w * 0.78, 300);
    var ph = 392;
    return {
      w: w, h: h,
      panel: { x: (w - pw) / 2, y: (h - ph) / 2 - 20, w: pw, h: ph },
      claim: { x: (w - pw) / 2 + 34, y: (h - ph) / 2 + 274, w: pw - 68, h: 46 },
      close: { x: (w - pw) / 2 + pw - 34, y: (h - ph) / 2 + 6, w: 28, h: 28 }
    };
  }

  function renderDaily(ctx, lay, state, time) {
    var w = lay.w, h = lay.h;
    ctx.save();
    ctx.fillStyle = 'rgba(14,12,10,0.72)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    var p = lay.panel;
    Pen.panel(ctx, p.x, p.y, p.w, p.h, { fill: '#f4ecdb' });
    Pen.text(ctx, '每日奖励', lay.w / 2, p.y + 36, 22, '#241f1b', 'center', 'middle', 'bold');
    Pen.text(ctx, '×', lay.close.x + 14, lay.close.y + 14, 18, '#5a5145', 'center', 'middle', 'bold');

    var cardDef = Config.cardTier(state.dailyCardId || 'levy', state.save.cardLevel(state.dailyCardId || 'levy'));
    var cw = 82, ch = 112;
    var cx = lay.w / 2 - cw / 2, cy = p.y + 96;
    ctx.save();
    for (var i = 0; i < 12; i++) {
      var a = (i / 12) * Math.PI * 2 + time * 0.2;
      ctx.globalAlpha = 0.1;
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + cw / 2, cy + ch / 2);
      ctx.lineTo(cx + cw / 2 + Math.cos(a) * 90, cy + ch / 2 + Math.sin(a) * 90);
      ctx.stroke();
    }
    ctx.restore();
    Units.card(ctx, { card: cardDef, x: cx, y: cy, w: cw, h: ch });
    Pen.text(ctx, '墨  +' + 60 + '   ·   ' + cardDef.name + ' ×1', lay.w / 2, cy + ch + 30, 12, '#3b352d', 'center', 'middle', 'bold', true);
    var claimed = !state.save.canDaily(state.today);
    button(ctx, lay.claim, claimed ? '今日已领' : '领 取', { primary: !claimed, disabled: claimed, size: 18 });
  }

  /* ---------------- 设置 / 战报 ---------------- */

  function buildSettings(w, h) {
    var pw = Math.min(w * 0.8, 306);
    var ph = 252;
    return {
      w: w, h: h,
      panel: { x: (w - pw) / 2, y: (h - ph) / 2 - 10, w: pw, h: ph },
      sound: { x: (w - pw) / 2 + 26, y: (h - ph) / 2 + 76, w: pw - 52, h: 42 },
      reset: { x: (w - pw) / 2 + 26, y: (h - ph) / 2 + 130, w: pw - 52, h: 40 },
      close: { x: (w - pw) / 2 + 26, y: (h - ph) / 2 + 184, w: pw - 52, h: 40 }
    };
  }

  function renderSettings(ctx, lay, state) {
    var w = lay.w, h = lay.h;
    ctx.save();
    ctx.fillStyle = 'rgba(14,12,10,0.66)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    var p = lay.panel;
    Pen.panel(ctx, p.x, p.y, p.w, p.h, { fill: '#f1e8d6' });
    Pen.text(ctx, '设 置', w / 2, p.y + 30, 20, '#241f1b', 'center', 'middle', 'bold');
    button(ctx, lay.sound, state.save.data.sound ? '音效：开' : '音效：关', { size: 15 });
    button(ctx, lay.reset, '重置进度', { size: 14 });
    button(ctx, lay.close, '返回', { primary: true, size: 15 });
  }

  function buildLog(w, h) {
    var pw = Math.min(w * 0.86, 330);
    var ph = 360;
    return {
      w: w, h: h,
      panel: { x: (w - pw) / 2, y: (h - ph) / 2 - 10, w: pw, h: ph },
      close: { x: (w - pw) / 2 + 26, y: (h - ph) / 2 + 296, w: pw - 52, h: 40 }
    };
  }

  function renderLog(ctx, lay, state) {
    var w = lay.w, h = lay.h;
    ctx.save();
    ctx.fillStyle = 'rgba(14,12,10,0.66)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    var p = lay.panel;
    Pen.panel(ctx, p.x, p.y, p.w, p.h, { fill: '#f1e8d6' });
    Pen.text(ctx, '最新战报', w / 2, p.y + 30, 19, '#241f1b', 'center', 'middle', 'bold');
    var lines = state.logLines || [];
    for (var i = 0; i < lines.length && i < 9; i++) {
      var y = p.y + 60 + i * 25;
      Pen.text(ctx, lines[i].text, p.x + 24, y, 11, lines[i].win ? '#2b5b34' : 'rgba(45,38,30,0.75)', 'left', 'middle', 'normal', true);
      ctx.save();
      ctx.globalAlpha = 0.12;
      ctx.strokeStyle = '#241f1b';
      ctx.beginPath();
      ctx.moveTo(p.x + 22, y + 12);
      ctx.lineTo(p.x + p.w - 22, y + 12);
      ctx.stroke();
      ctx.restore();
    }
    button(ctx, lay.close, '返回', { primary: true, size: 15 });
  }

  function buildRank(w, h) {
    var pw = Math.min(w * 0.86, 330);
    var ph = 330;
    return {
      w: w, h: h,
      panel: { x: (w - pw) / 2, y: (h - ph) / 2 - 10, w: pw, h: ph },
      close: { x: (w - pw) / 2 + 26, y: (h - ph) / 2 + 266, w: pw - 52, h: 40 }
    };
  }

  function renderRank(ctx, lay, state) {
    var w = lay.w, h = lay.h;
    ctx.save();
    ctx.fillStyle = 'rgba(14,12,10,0.66)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    var p = lay.panel;
    Pen.panel(ctx, p.x, p.y, p.w, p.h, { fill: '#f1e8d6' });
    Pen.text(ctx, '排 行 榜', w / 2, p.y + 30, 19, '#241f1b', 'center', 'middle', 'bold');
    var rows = state.rankRows || [];
    for (var i = 0; i < rows.length; i++) {
      var y = p.y + 64 + i * 26;
      Pen.text(ctx, String(i + 1), p.x + 34, y, 13, i < 3 ? RED : '#7d7466', 'center', 'middle', 'bold', true);
      Pen.text(ctx, rows[i].name, p.x + 56, y, 12, '#241f1b', 'left', 'middle', 'normal', true);
      Pen.text(ctx, rows[i].score, p.x + p.w - 30, y, 11, 'rgba(45,38,30,0.65)', 'right', 'middle', 'normal', true);
    }
    Pen.text(ctx, '（单机榜：本地战绩模拟，不含联网）', w / 2, p.y + 234, 9, 'rgba(45,38,30,0.45)', 'center', 'middle', 'normal', true);
    button(ctx, lay.close, '返回', { primary: true, size: 15 });
  }

  /* ---------------- 出征卡组 ---------------- */

  function buildDeck(w, h, safeTop, safeBottom) {
    var top = Math.max(20, safeTop || 0);
    var cols = 5, rows = 3, gap = 8;
    var gw = Math.min(w - 32, 360);
    var cw = (gw - gap * (cols - 1)) / cols;
    var gridY = top + 122;
    var avail = h - (safeBottom || 0) - 76 - gridY;
    var ch = Math.min(cw * 1.36, (avail - gap * (rows - 1)) / rows);
    cw = Math.min(cw, ch / 1.36);
    var gridW = cw * cols + gap * (cols - 1);
    var x0 = (w - gridW) / 2;
    var cards = [];
    for (var i = 0; i < Config.CARD_IDS.length; i++) {
      cards.push({
        x: x0 + (i % cols) * (cw + gap),
        y: gridY + Math.floor(i / cols) * (ch + gap),
        w: cw, h: ch,
        id: Config.CARD_IDS[i]
      });
    }
    var slots = [];
    var sw = Math.min(30, (w - 60) / 9);
    var sx = (w - (sw * 8 + 5 * 7)) / 2;
    for (var s = 0; s < 8; s++) slots.push({ x: sx + s * (sw + 5), y: top + 54, w: sw, h: sw * 1.34 });
    return {
      w: w, h: h, safeTop: top, safeBottom: safeBottom || 0,
      back: { x: 26, y: top + 24, r: 18 },
      cards: cards,
      slots: slots,
      done: { x: w / 2 - 92, y: h - (safeBottom || 0) - 60, w: 184, h: 42 }
    };
  }

  function renderDeck(ctx, lay, state) {
    var w = lay.w, h = lay.h;
    ctx.drawImage(bgFor(state.platform, w, h, 'dark'), 0, 0, w, h);
    Pen.text(ctx, '‹', lay.back.x, lay.back.y, 30, CREAM, 'center', 'middle', 'bold');
    Pen.text(ctx, '出 征 卡 组', w / 2, lay.safeTop + 26, 21, '#f6ecd9', 'center', 'middle', 'bold');
    var deck = state.deckDraft || (state.save.deck ? state.save.deck() : []);
    var counts = {};
    for (var i = 0; i < deck.length; i++) counts[deck[i]] = (counts[deck[i]] || 0) + 1;

    // 已选 8 格
    for (var s = 0; s < lay.slots.length; s++) {
      var slot = lay.slots[s];
      var cid = deck[s];
      if (cid) {
        Units.card(ctx, { card: Config.cardTier(cid, state.save.cardLevel(cid)), x: slot.x, y: slot.y, w: slot.w, h: slot.h, small: true });
      } else {
        ctx.save();
        ctx.strokeStyle = 'rgba(240,232,216,0.35)';
        ctx.setLineDash([3, 3]);
        ctx.strokeRect(slot.x + 0.5, slot.y + 0.5, slot.w - 1, slot.h - 1);
        ctx.restore();
      }
    }
    Pen.text(ctx, '卡组 ' + deck.length + '/8 · 至少 2 张兵卡 · 点下方卡牌上/下阵', w / 2, lay.slots[0].y + lay.slots[0].h + 12, 10, 'rgba(240,232,216,0.7)', 'center', 'middle', 'normal', true);

    for (var k = 0; k < lay.cards.length; k++) {
      var c = lay.cards[k];
      var picked = !!counts[c.id];
      Units.card(ctx, {
        card: Config.cardTier(c.id, state.save.cardLevel(c.id)), x: c.x, y: c.y, w: c.w, h: c.h,
        dim: picked ? 0 : 0.5,
        selected: picked
      });
      if (picked) {
        ctx.save();
        ctx.fillStyle = '#e8d9a8';
        ctx.beginPath();
        ctx.arc(c.x + c.w - 6, c.y + 6, 7, 0, Math.PI * 2);
        ctx.fill();
        Pen.text(ctx, '✓', c.x + c.w - 6, c.y + 6, 9, '#241f1b', 'center', 'middle', 'bold', true);
        ctx.restore();
      }
    }

    var ty = lay.done.y - 16;
    Pen.text(ctx, '兵卡需点己方城池生成 · 塔卡建在己方城池 · 法术点区域释放', w / 2, ty, 9, 'rgba(240,232,216,0.62)', 'center', 'middle', 'normal', true);
    button(ctx, lay.done, '整军完毕', { primary: true, size: 17 });
  }

  /* ---------------- 选图（115 张参照图，按势力数/主题筛选 + 分页） ---------------- */

  var MAP_FILTER_FACTIONS = [
    { key: 0, label: '全部' }, { key: 2, label: '2 方' }, { key: 3, label: '3 方' },
    { key: 4, label: '4 方' }, { key: 5, label: '5 方' }, { key: 6, label: '6 方' }
  ];
  var MAP_FILTER_THEMES = [
    { key: 0, label: '全主题' }, { key: 1, label: '寒林' }, { key: 2, label: '赤壁' },
    { key: 3, label: '青原' }, { key: 4, label: '暮关' }
  ];

  function buildMaps(w, h, safeTop, safeBottom) {
    var top = Math.max(24, safeTop || 0);
    var pad = Math.max(14, w * 0.045);
    var innerW = w - pad * 2;
    var chipH = 28;
    var fw = (innerW - 5 * 5) / 6;
    var factions = [];
    for (var i = 0; i < MAP_FILTER_FACTIONS.length; i++) {
      factions.push({
        key: MAP_FILTER_FACTIONS[i].key, label: MAP_FILTER_FACTIONS[i].label,
        x: pad + i * (fw + 5), y: top + 56, w: fw, h: chipH
      });
    }
    var tw = (innerW - 4 * 5) / 5;
    var themes = [];
    for (var t = 0; t < MAP_FILTER_THEMES.length; t++) {
      themes.push({
        key: MAP_FILTER_THEMES[t].key, label: MAP_FILTER_THEMES[t].label,
        x: pad + t * (tw + 5), y: top + 92, w: tw, h: chipH
      });
    }
    var gridY = top + 132;
    var gap = 8;
    var tileW = (innerW - gap) / 2;
    var tileH = 94;
    var pagerH = 40;
    var pagerY = h - Math.max(46, (safeBottom || 0) + 42);
    var rows = Math.max(3, Math.floor((pagerY - 12 - gridY) / (tileH + gap)));
    var pageSize = rows * 2;
    return {
      w: w, h: h, safeTop: top, safeBottom: safeBottom || 0,
      back: { x: 26, y: top + 26, r: 18 },
      title: { x: w / 2, y: top + 30 },
      factions: factions, themes: themes,
      grid: { x: pad, y: gridY, w: innerW, h: rows * (tileH + gap), cols: 2, tileW: tileW, tileH: tileH, gap: gap },
      rows: rows, pageSize: pageSize,
      pager: {
        y: pagerY, h: pagerH,
        prev: { x: pad, y: pagerY, w: Math.min(96, innerW * 0.26), h: pagerH },
        next: { x: w - pad - Math.min(96, innerW * 0.26), y: pagerY, w: Math.min(96, innerW * 0.26), h: pagerH }
      }
    };
  }

  function chip(ctx, rect, label, active) {
    ctx.save();
    ctx.fillStyle = active ? '#a5352c' : 'rgba(240,232,216,0.10)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(rect.x, rect.y, rect.w, rect.h, 8);
    else ctx.rect(rect.x, rect.y, rect.w, rect.h);
    ctx.fill();
    ctx.strokeStyle = active ? '#e6cfa6' : 'rgba(240,232,216,0.45)';
    ctx.lineWidth = active ? 1.6 : 1;
    ctx.stroke();
    ctx.restore();
    Pen.text(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5, 11,
      active ? '#f7efdd' : 'rgba(238,230,212,0.82)', 'center', 'middle', 'bold', true);
  }

  function mapPreview(ctx, box, map) {
    ctx.save();
    ctx.fillStyle = '#e9e1d1';
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeStyle = 'rgba(44,37,30,0.5)';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
    for (var g = 0; g < map.gears.length; g++) {
      var gp = map.gears[g];
      ctx.fillStyle = 'rgba(70,62,52,0.35)';
      ctx.beginPath();
      ctx.arc(box.x + 6 + gp.nx * (box.w - 12), box.y + 6 + gp.ny * (box.h - 12), 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    for (var i = 0; i < map.cities.length; i++) {
      var c = map.cities[i];
      var cx = box.x + 6 + c.nx * (box.w - 12);
      var cy = box.y + 6 + c.ny * (box.h - 12);
      var color = c.owner < 0 ? 'rgba(90,80,66,0.55)' : (Config.FACTION_COLORS[c.owner] || '#1e1a17');
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, c.owner < 0 ? 1.8 : 2.6, 0, Math.PI * 2);
      ctx.fill();
      if (c.towers.length) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.arc(cx, cy, 4.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function renderMaps(ctx, lay, state, time, info) {
    var w = lay.w, h = lay.h;
    ctx.drawImage(bgFor(state.platform, w, h, 'dark'), 0, 0, w, h);
    Pen.text(ctx, '‹', lay.back.x, lay.back.y, 30, CREAM, 'center', 'middle', 'bold');
    var tw = Math.min(w * 0.62, 260);
    Pen.inkBanner(ctx, w / 2 - tw / 2, lay.title.y - 24, tw, 48, 'mapsel', 0.92);
    Pen.text(ctx, '选 图', w / 2, lay.title.y, Math.min(24, w * 0.062), '#f6ecd9', 'center', 'middle', 'bold');
    Pen.text(ctx, '共 ' + info.total + ' 张', w - 58, lay.title.y + 2, 11, 'rgba(240,232,216,0.85)', 'center', 'middle', 'bold', true);

    for (var i = 0; i < lay.factions.length; i++) {
      var f = lay.factions[i];
      chip(ctx, f, f.label, (info.filter.factions || 0) === f.key);
    }
    for (var t = 0; t < lay.themes.length; t++) {
      var th = lay.themes[t];
      chip(ctx, th, th.label, (info.filter.theme || 0) === th.key);
    }

    var g = lay.grid;
    for (var k = 0; k < info.items.length; k++) {
      var map = info.items[k];
      var row = Math.floor(k / g.cols), col = k % g.cols;
      var x = g.x + col * (g.tileW + g.gap);
      var y = g.y + row * (g.tileH + g.gap);
      var selected = info.selected === map.id;
      ctx.save();
      ctx.fillStyle = selected ? 'rgba(165,53,44,0.28)' : 'rgba(240,232,216,0.07)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(x, y, g.tileW, g.tileH, 8);
      else ctx.rect(x, y, g.tileW, g.tileH);
      ctx.fill();
      ctx.strokeStyle = selected ? '#e6cfa6' : 'rgba(240,232,216,0.28)';
      ctx.lineWidth = selected ? 1.8 : 1;
      ctx.stroke();
      ctx.restore();
      mapPreview(ctx, { x: x + 8, y: y + 8, w: 44, h: g.tileH - 16 }, map);
      var tx = x + 58;
      Pen.text(ctx, '图 ' + map.refId, tx, y + 18, 13, '#f4ecd9', 'left', 'middle', 'bold', true);
      Pen.text(ctx, map.capacity + ' 方 · ' + map.cityCount + ' 城', tx, y + 36, 10, 'rgba(238,230,212,0.8)', 'left', 'middle', 'normal', true);
      Pen.text(ctx, '我 ' + map.playerCities + ' / 敌 ' + map.aiCities + ' · 齿轮 ' + map.gearCount, tx, y + 52, 9, 'rgba(238,230,212,0.66)', 'left', 'middle', 'normal', true);
      if (map.id === info.levelMapId) {
        Pen.text(ctx, '关卡默认', tx, y + 70, 9, 'rgba(200,164,92,0.95)', 'left', 'middle', 'bold', true);
      } else if (selected) {
        Pen.text(ctx, '已选', tx, y + 70, 9, '#f0c98a', 'left', 'middle', 'bold', true);
      }
    }
    if (!info.items.length) {
      Pen.text(ctx, '这个筛选下没有图', w / 2, g.y + 40, 12, 'rgba(238,230,212,0.7)', 'center', 'middle', 'normal', true);
    }

    var p = lay.pager;
    button(ctx, p.prev, '上一页', { size: 13, disabled: info.page <= 0 });
    button(ctx, p.next, '下一页', { size: 13, disabled: info.page >= info.pages - 1 });
    Pen.text(ctx, '第 ' + (info.page + 1) + ' / ' + Math.max(1, info.pages) + ' 页 · 每页 ' + lay.pageSize + ' 张',
      w / 2, p.y + p.h / 2, 11, 'rgba(238,230,212,0.75)', 'center', 'middle', 'normal', true);
  }

  /* ---------------- Mock 广告 ---------------- */

  function buildAd(w, h) {
    var pw = Math.min(w * 0.8, 300);
    var ph = 238;
    var px = (w - pw) / 2, py = (h - ph) / 2;
    return {
      w: w, h: h,
      panel: { x: px, y: py, w: pw, h: ph },
      claim: { x: px + 28, y: py + 156, w: pw - 56, h: 46 }
    };
  }

  function renderAd(ctx, lay, state, info) {
    var w = lay.w, h = lay.h;
    ctx.save();
    ctx.fillStyle = 'rgba(10,9,8,0.82)';
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    var p = lay.panel;
    Pen.panel(ctx, p.x, p.y, p.w, p.h, { fill: '#14110e' });
    Pen.text(ctx, '广 告', p.x + p.w / 2, p.y + 34, 15, 'rgba(240,232,216,0.6)', 'center', 'middle', 'bold', true);
    // 模拟播放画面
    ctx.save();
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#221d19';
    ctx.fillRect(p.x + 34, p.y + 58, p.w - 68, 74);
    ctx.globalAlpha = 0.4;
    Pen.mountains(ctx, p.w - 68, 74, 'ad', { layers: 2, baseY: p.y + 92, color: 'rgba(220,208,184,' });
    ctx.restore();
    Pen.text(ctx, '（未发布 · 模拟广告位）', p.x + p.w / 2, p.y + 100, 11, 'rgba(240,232,216,0.75)', 'center', 'middle', 'normal', true);
    Pen.text(ctx, info && info.left > 0 ? '剩余 ' + Math.ceil(info.left) + ' 秒' : '播放完毕', p.x + p.w / 2, p.y + 148, 11,
      'rgba(235,225,205,0.7)', 'center', 'middle', 'bold', true);
    button(ctx, lay.claim, info && info.left > 0 ? '播放中…' : '领取卡牌', {
      disabled: !!(info && info.left > 0), primary: !(info && info.left > 0), size: 16
    });
  }

  return {
    buildTitle: buildTitle, renderTitle: renderTitle,
    buildHome: buildHome, renderHome: renderHome,
    buildLevel: buildLevel, renderLevel: renderLevel,
    buildMaps: buildMaps, renderMaps: renderMaps,
    mapFilterFactions: MAP_FILTER_FACTIONS, mapFilterThemes: MAP_FILTER_THEMES,
    buildDeck: buildDeck, renderDeck: renderDeck,
    buildMatching: buildMatching, renderMatching: renderMatching,
    buildVs: buildVs, renderVs: renderVs,
    buildPause: buildPause, renderPause: renderPause,
    buildResult: buildResult, renderResult: renderResult,
    buildDaily: buildDaily, renderDaily: renderDaily,
    buildAd: buildAd, renderAd: renderAd,
    buildSettings: buildSettings, renderSettings: renderSettings,
    buildLog: buildLog, renderLog: renderLog,
    buildRank: buildRank, renderRank: renderRank,
    button: button, roundButton: roundButton
  };
}));
