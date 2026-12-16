/**
 * 皮肤 3：非遗皮影戏（高对比剪纸）
 * 暖黄牛皮纸戏台幕布 + 四周暗角；所有单位为半透明镂空剪纸，关节带提线感。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../draw.js'));
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Skins = root.InkLanes.Skins || {};
    root.InkLanes.Skins.shadow = factory(root.InkLanes.Draw);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Draw) {
  'use strict';

  var C = {
    curtain: '#e7bd72',
    curtainDeep: '#d8a458',
    frame: '#3a2416',
    brown: '#4a2f1d',
    indigo: '#2f3b52',
    plum: '#3b2430',
    red: '#8f2f26',
    gold: '#d9a441',
    paper: '#f6dda0',
    light: 'rgba(247,221,160,0.55)'
  };

  function curtainTexture(ctx, view) {
    ctx.fillStyle = C.curtain;
    ctx.fillRect(view.x0, view.y0, view.w, view.h);
    var g = ctx.createLinearGradient(0, view.y0, 0, view.y1);
    g.addColorStop(0, 'rgba(255,236,186,0.35)');
    g.addColorStop(0.55, 'rgba(231,189,114,0)');
    g.addColorStop(1, 'rgba(120,74,32,0.28)');
    ctx.fillStyle = g;
    ctx.fillRect(view.x0, view.y0, view.w, view.h);
    ctx.save();
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#8a5a28';
    ctx.lineWidth = 1;
    for (var x = view.x0; x < view.x1; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, view.y0);
      ctx.quadraticCurveTo(x + 8, (view.y0 + view.y1) / 2, x, view.y1);
      ctx.stroke();
    }
    ctx.restore();
  }

  function stageFrame(ctx) {
    ctx.save();
    // 顶部雕花横梁（锚定舞台 0..480）
    ctx.fillStyle = C.frame;
    ctx.fillRect(-20, -20, 520, 56);
    ctx.fillStyle = 'rgba(217,164,65,0.7)';
    for (var x = 4; x < 480; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x + 8, 19);
      ctx.lineTo(x, 26);
      ctx.lineTo(x - 8, 19);
      ctx.closePath();
      ctx.fill();
    }
    // 两侧垂幕
    ctx.fillStyle = 'rgba(108,38,30,0.82)';
    ctx.beginPath();
    ctx.moveTo(-20, -20);
    ctx.lineTo(24, -20);
    ctx.lineTo(16, 860);
    ctx.lineTo(-20, 860);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(500, -20);
    ctx.lineTo(456, -20);
    ctx.lineTo(464, 860);
    ctx.lineTo(500, 860);
    ctx.closePath();
    ctx.fill();
    // 台板 / 防线
    ctx.fillStyle = C.frame;
    ctx.fillRect(-20, 810, 520, 64);
    ctx.fillStyle = C.gold;
    ctx.globalAlpha = 0.65;
    ctx.fillRect(-20, 810, 520, 2);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function lanterns(ctx, t) {
    [96, 384].forEach(function (x, i) {
      var swing = Math.sin(t * 1.2 + i * 2) * 0.05;
      ctx.save();
      ctx.translate(x, 40);
      ctx.rotate(swing);
      ctx.strokeStyle = C.frame;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, 80);
      ctx.stroke();
      ctx.fillStyle = 'rgba(143,47,38,0.8)';
      Draw.roundRect(ctx, -13, 80, 26, 34, 10);
      ctx.fill();
      ctx.strokeStyle = C.gold;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.fillStyle = 'rgba(247,221,160,0.7)';
      ctx.fillRect(-5, 86, 10, 22);
      ctx.restore();
    });
  }

  function vignette(ctx, view) {
    var g = ctx.createRadialGradient(240, 430, 170, 240, 430, 540);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(38,18,8,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(view.x0, view.y0, view.w, view.h);
  }

  function drawBackground(ctx, view, battle, t) {
    curtainTexture(ctx, view);
    stageFrame(ctx);
    lanterns(ctx, t);
    // 淡剪纸纹样
    ctx.save();
    ctx.globalAlpha = 0.07;
    ctx.strokeStyle = C.frame;
    ctx.lineWidth = 2;
    for (var i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(240, 460, 60 + i * 46, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    vignette(ctx, view);
  }

  /** 关节小圆点 */
  function joint(ctx, x, y, r) {
    ctx.beginPath();
    ctx.arc(x, y, r || 1.8, 0, Math.PI * 2);
    ctx.fill();
  }

  function hero(ctx, box, h, t) {
    var speed = Draw.clamp(Math.abs(h.vx || 0) / 520, 0, 1);
    var swing = Math.sin(t * 11) * speed;
    var recoil = (h.recoil || 0) * 2;
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, '#b06a2a', 0.16, true);
      ctx.save();
      ctx.translate(box.x, box.y + recoil);
      ctx.globalAlpha = 0.94;
      ctx.fillStyle = C.brown;
      // 腿（杆 + 关节）
      ctx.strokeStyle = C.brown;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-4, 12);
      ctx.lineTo(-7 + swing * 4, 20);
      ctx.moveTo(4, 12);
      ctx.lineTo(7 - swing * 4, 20);
      ctx.stroke();
      joint(ctx, -4, 12, 2);
      joint(ctx, 4, 12, 2);
      // 躯干（剪纸袍甲）
      ctx.beginPath();
      ctx.moveTo(-10, -6);
      ctx.lineTo(10, -6);
      ctx.lineTo(13, 13);
      ctx.lineTo(-13, 13);
      ctx.closePath();
      ctx.fill();
      // 镂空花纹
      ctx.fillStyle = C.light;
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(4, 2);
      ctx.lineTo(0, 6);
      ctx.lineTo(-4, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-9, 8, 18, 1.4);
      // 手臂
      ctx.strokeStyle = C.brown;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-10, -3);
      ctx.lineTo(-15, 4 + swing * 2);
      ctx.moveTo(10, -3);
      ctx.lineTo(15, 4 - swing * 2);
      ctx.stroke();
      joint(ctx, -10, -3, 1.8);
      joint(ctx, 10, -3, 1.8);
      // 头 + 盔
      ctx.fillStyle = C.brown;
      ctx.beginPath();
      ctx.arc(0, -14, 7.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-8, -17);
      ctx.quadraticCurveTo(0, -24, 8, -17);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(-1.4, -24, 2.8, 4);
      ctx.fillStyle = C.light;
      ctx.beginPath();
      ctx.arc(-2.6, -14, 1.3, 0, Math.PI * 2);
      ctx.arc(2.6, -14, 1.3, 0, Math.PI * 2);
      ctx.fill();
      // 长枪
      ctx.strokeStyle = C.brown;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-16, 20);
      ctx.lineTo(13, -21);
      ctx.stroke();
      ctx.fillStyle = C.gold;
      ctx.beginPath();
      ctx.moveTo(15, -23);
      ctx.lineTo(11, -24);
      ctx.lineTo(17.5, -20.5);
      ctx.lineTo(13.5, -18);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      Draw.whiteFlashShape(ctx, box, h.flash, function () {
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, box.w * 0.4, box.h * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  function goblin(ctx, box, m, t) {
    var color = m.type === 'yao' ? C.indigo : (m.type === 'gui' ? C.plum : C.brown);
    var hop = Math.sin(t * 5.4 + m.phase) * 2.4;
    ctx.save();
    ctx.translate(box.x, box.y + hop);
    ctx.globalAlpha = 0.95;
    ctx.fillStyle = color;
    // 腿
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-5, 12);
    ctx.lineTo(-9, 20);
    ctx.moveTo(5, 12);
    ctx.lineTo(9, 20);
    ctx.stroke();
    // 身体
    ctx.beginPath();
    ctx.moveTo(-10, -6);
    ctx.quadraticCurveTo(-14, 4, -9, 13);
    ctx.lineTo(9, 13);
    ctx.quadraticCurveTo(14, 4, 10, -6);
    ctx.closePath();
    ctx.fill();
    // 手臂（锯齿）
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(-17, 2);
    ctx.lineTo(-13, 5);
    ctx.moveTo(10, -2);
    ctx.lineTo(17, 2);
    ctx.lineTo(13, 5);
    ctx.stroke();
    // 头 + 角
    ctx.beginPath();
    ctx.arc(0, -13, 8.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-7, -18);
    ctx.lineTo(-11, -21);
    ctx.lineTo(-3, -20);
    ctx.closePath();
    ctx.moveTo(7, -18);
    ctx.lineTo(11, -21);
    ctx.lineTo(3, -20);
    ctx.closePath();
    ctx.fill();
    // 镂空眼
    ctx.fillStyle = C.light;
    ctx.beginPath();
    ctx.arc(-3, -13, 1.6, 0, Math.PI * 2);
    ctx.arc(3, -13, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-6, 4, 12, 1.4);
    ctx.restore();
  }

  function monster(ctx, box, m, t) {
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, m.type === 'yao' ? C.indigo : C.brown, 0.12);
      goblin(ctx, box, m, t);
      Draw.whiteFlashShape(ctx, box, m.flash, function () {
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, box.w * 0.38, box.h * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  function boss(ctx, box, m, t) {
    var sway = Math.sin(t * 2.4) * 2;
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, C.red, 0.15, true);
      ctx.save();
      ctx.translate(box.x, box.y);
      ctx.globalAlpha = 0.96;
      ctx.fillStyle = '#2c1a12';
      // 腿
      ctx.strokeStyle = '#2c1a12';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-12, 18);
      ctx.lineTo(-20 + sway, 34);
      ctx.moveTo(12, 18);
      ctx.lineTo(20 + sway, 34);
      ctx.stroke();
      // 身体
      ctx.beginPath();
      ctx.moveTo(-24, -12);
      ctx.quadraticCurveTo(-32, 6, -22, 22);
      ctx.lineTo(22, 22);
      ctx.quadraticCurveTo(32, 6, 24, -12);
      ctx.closePath();
      ctx.fill();
      // 锯齿手臂
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-24, -6);
      ctx.lineTo(-36, 0);
      ctx.lineTo(-29, 5);
      ctx.lineTo(-38, 12);
      ctx.moveTo(24, -6);
      ctx.lineTo(36, 0);
      ctx.lineTo(29, 5);
      ctx.lineTo(38, 12);
      ctx.stroke();
      // 头 + 双角
      ctx.beginPath();
      ctx.arc(0, -22, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-10, -32);
      ctx.quadraticCurveTo(-26, -44, -20, -22);
      ctx.closePath();
      ctx.moveTo(10, -32);
      ctx.quadraticCurveTo(26, -44, 20, -22);
      ctx.closePath();
      ctx.fill();
      // 金冠
      ctx.fillStyle = C.gold;
      ctx.beginPath();
      ctx.moveTo(-12, -36);
      ctx.lineTo(-6, -46);
      ctx.lineTo(0, -38);
      ctx.lineTo(6, -46);
      ctx.lineTo(12, -36);
      ctx.closePath();
      ctx.fill();
      // 镂空眼 / 纹样
      ctx.fillStyle = C.light;
      ctx.beginPath();
      ctx.arc(-6, -22, 2.6, 0, Math.PI * 2);
      ctx.arc(6, -22, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(8, 8);
      ctx.lineTo(0, 18);
      ctx.lineTo(-8, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      Draw.whiteFlashShape(ctx, box, m.flash, function () {
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, box.w * 0.4, box.h * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  function prop(ctx, box, p, t) {
    var bob = Math.sin(t * 2.1 + p.phase) * 2.2;
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, p.side === 'left' ? C.red : C.gold, 0.14);
      ctx.save();
      ctx.translate(box.x, box.y + bob);
      if (p.side === 'left') {
        // 雕花戏台灯笼
        ctx.strokeStyle = C.frame;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, -26);
        ctx.lineTo(0, -18);
        ctx.stroke();
        ctx.fillStyle = '#b8462f';
        Draw.roundRect(ctx, -15, -18, 30, 34, 12);
        ctx.fill();
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.fillStyle = C.paper;
        ctx.fillRect(-10, -10, 20, 20);
        ctx.fillStyle = C.red;
        ctx.font = '700 16px ' + Draw.FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.glyph, 0, 0);
        // 雕花镂空
        ctx.fillStyle = 'rgba(247,221,160,0.75)';
        ctx.beginPath();
        ctx.arc(0, -14, 1.6, 0, Math.PI * 2);
        ctx.arc(-9, 12, 1.4, 0, Math.PI * 2);
        ctx.arc(9, 12, 1.4, 0, Math.PI * 2);
        ctx.fill();
        // 流苏
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 1.4;
        for (var i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(i * 2, 16);
          ctx.lineTo(i * 2, 25);
          ctx.stroke();
        }
      } else {
        // 锦囊
        ctx.fillStyle = '#7d2b2b';
        ctx.beginPath();
        ctx.moveTo(-13, -14);
        ctx.quadraticCurveTo(-20, 4, -11, 20);
        ctx.quadraticCurveTo(0, 25, 11, 20);
        ctx.quadraticCurveTo(20, 4, 13, -14);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-13, -14);
        ctx.quadraticCurveTo(0, -22, 13, -14);
        ctx.stroke();
        ctx.fillStyle = C.gold;
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(5, 0);
        ctx.lineTo(0, 6);
        ctx.lineTo(-5, 0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = C.paper;
        ctx.font = '700 14px ' + Draw.FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.glyph, 0, 13);
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(0, -20);
        ctx.lineTo(0, -24);
        ctx.moveTo(-4, -24);
        ctx.lineTo(4, -24);
        ctx.stroke();
      }
      ctx.restore();
      Draw.whiteFlashShape(ctx, box, p.flash, function () {
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, box.w * 0.42, box.h * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  function bullet(ctx, box, b, t) {
    var upgraded = b.crit || b.pierce > 0 || b.dmg >= 9;
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, upgraded ? C.gold : C.red, 0.24);
      ctx.save();
      ctx.translate(box.x, box.y);
      ctx.rotate(Math.sin(t * 16 + b.phase) * 0.04);
      if (!upgraded) {
        // 剪纸飞镖
        ctx.fillStyle = C.red;
        ctx.beginPath();
        ctx.moveTo(0, -9);
        ctx.lineTo(4, 2);
        ctx.lineTo(0, 0);
        ctx.lineTo(-4, 2);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = C.paper;
        ctx.fillRect(-1, 2, 2, 6);
      } else {
        // 火莲花
        var petals = 5;
        for (var i = 0; i < petals; i++) {
          var a = (i / petals) * Math.PI * 2 + t * 0.6;
          ctx.fillStyle = i % 2 ? '#c9582c' : '#e0a13c';
          ctx.beginPath();
          ctx.ellipse(Math.cos(a) * 2.6, Math.sin(a) * 2.6, 2.2, 5, a, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#f6e2a4';
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    });
  }

  return {
    id: 'shadow',
    name: '非遗皮影戏',
    short: '皮影',
    subtitle: '牛皮 · 雕花 · 提线',
    order: 2,
    palette: { bg: C.curtain, hud: 'rgba(52,28,14,0.92)', accent: C.gold, text: '#f6dda0', chip: '#f0cf8c' },
    particle: { paper: true, crit: C.gold, break: C.red, absorb: '#e7bd72', kill: '#4a2f1d' },
    drawBackground: drawBackground,
    hero: hero,
    monster: monster,
    boss: boss,
    prop: prop,
    bullet: bullet
  };
}));
