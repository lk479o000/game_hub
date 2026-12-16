/**
 * 皮肤 2：Q版道士抓鬼（萌系国潮）
 * 青石板道观庭院 + 八卦地砖；小道士、纸扎小僵尸、青花瓷坛与红木宝箱。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../draw.js'));
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Skins = root.InkLanes.Skins || {};
    root.InkLanes.Skins.taoist = factory(root.InkLanes.Draw);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Draw) {
  'use strict';

  var C = {
    stone: '#4d5b53',
    stoneDark: '#3b463f',
    stoneLight: '#5d6c62',
    robe: '#3f7d72',
    robeDark: '#2e5f57',
    trim: '#efe6cf',
    skin: '#f0d3b0',
    hair: '#2b2725',
    red: '#b23a2c',
    gold: '#d2a13c',
    blue: '#3f6fa8',
    paper: '#e9e2cd',
    wood: '#7b3a2a',
    white: '#f5efdd'
  };

  function stoneFloor(ctx, view) {
    ctx.fillStyle = C.stone;
    ctx.fillRect(view.x0, view.y0, view.w, view.h);
    // 近大远小：越靠近镜头石板越大，读作庭院地砖而不是墙
    var y = view.y0;
    var row = 0;
    while (y < view.y1) {
      var depth = Math.max(0, Math.min(1, (y - 60) / 760));
      var rowH = 28 + depth * 26;
      var brickW = 50 + depth * 34;
      var offset = (row % 2) * brickW * 0.5;
      var x = view.x0 - brickW + offset;
      while (x < view.x1) {
        var shade = Draw.hash01(row * 17 + x * 0.07);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.015 + shade * 0.035) + ')';
        ctx.fillRect(x + 2, y + 2, brickW - 4, rowH - 4);
        ctx.strokeStyle = 'rgba(24,31,26,0.42)';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(x + 1, y + 1, brickW - 2, rowH - 2);
        if (shade > 0.9) {
          ctx.fillStyle = 'rgba(92,124,86,0.2)';
          ctx.beginPath();
          ctx.ellipse(x + brickW * 0.4, y + rowH * 0.55, 8 + shade * 10, 3 + shade * 4, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        x += brickW;
      }
      y += rowH;
      row++;
    }
    // 庭院尽头的石阶 / 防线
    ctx.fillStyle = 'rgba(22,29,24,0.5)';
    ctx.fillRect(0, 805, 480, 12);
    ctx.fillStyle = 'rgba(214,201,168,0.28)';
    ctx.fillRect(0, 805, 480, 2);
    for (var sx = 6; sx < 480; sx += 58) {
      ctx.strokeStyle = 'rgba(20,26,22,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, 806);
      ctx.lineTo(sx, 817);
      ctx.stroke();
    }
  }

  function bagua(ctx, t) {
    ctx.save();
    ctx.translate(240, 470);
    ctx.rotate(t * 0.02);
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#d8c99a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 150, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 98, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();
    // 阴阳
    ctx.beginPath();
    ctx.arc(0, -22, 22, -Math.PI / 2, Math.PI / 2);
    ctx.arc(0, 22, 22, -Math.PI / 2, Math.PI / 2, true);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -22, 5, 0, Math.PI * 2);
    ctx.moveTo(5, 22);
    ctx.arc(0, 22, 5, 0, Math.PI * 2);
    ctx.stroke();
    // 八卦短爻
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * Math.PI * 2;
      ctx.save();
      ctx.rotate(a);
      for (var k = 0; k < 3; k++) {
        ctx.beginPath();
        ctx.moveTo(-10, -122 - k * 8);
        ctx.lineTo(10, -122 - k * 8);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function frame(ctx, view) {
    ctx.save();
    // 朱漆立柱（锚定在 480×854 舞台边缘，不随 bleed 漂移）
    var g = ctx.createLinearGradient(0, 0, 40, 0);
    g.addColorStop(0, '#6d2a22');
    g.addColorStop(0.5, '#9c4434');
    g.addColorStop(1, '#5e241e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 24, 854);
    ctx.fillRect(456, 0, 24, 854);
    // 顶部横梁
    ctx.fillStyle = '#6d2a22';
    ctx.fillRect(0, 0, 480, 14);
    ctx.fillStyle = 'rgba(217,164,65,0.5)';
    ctx.fillRect(0, 14, 480, 2);
    // 灯笼
    [110, 370].forEach(function (x) {
      ctx.strokeStyle = '#3a2a1e';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 118);
      ctx.stroke();
      ctx.fillStyle = '#c8503c';
      Draw.roundRect(ctx, x - 12, 118, 24, 30, 9);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,214,138,0.9)';
      ctx.fillRect(x - 5, 124, 10, 18);
      ctx.strokeStyle = '#e4b45a';
      ctx.beginPath();
      ctx.moveTo(x, 148);
      ctx.lineTo(x, 156);
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawBackground(ctx, view, battle, t) {
    stoneFloor(ctx, view);
    bagua(ctx, t);
    frame(ctx, view);
    // 供台石阶
    ctx.save();
    ctx.fillStyle = 'rgba(30,36,32,0.45)';
    ctx.fillRect(0, 800, 480, 6);
    ctx.fillStyle = 'rgba(202,190,160,0.16)';
    ctx.fillRect(0, 806, 480, 2);
    ctx.restore();
    var g = ctx.createRadialGradient(240, 430, 170, 240, 430, 560);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(16,20,18,0.42)');
    ctx.fillStyle = g;
    ctx.fillRect(view.x0, view.y0, view.w, view.h);
  }

  function hero(ctx, box, h, t) {
    var speed = Draw.clamp(Math.abs(h.vx || 0) / 520, 0, 1);
    var sway = Math.sin(t * 12) * speed;
    var recoil = (h.recoil || 0) * 2.2;
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, C.gold, 0.16, true);
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = '#1b211d';
      ctx.beginPath();
      ctx.ellipse(box.x, box.y + 21, 14, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.translate(box.x, box.y + recoil);
      // 道袍
      ctx.fillStyle = C.robe;
      ctx.beginPath();
      ctx.moveTo(-12, 3);
      ctx.quadraticCurveTo(-14 - sway * 2, 14, -15 - sway * 3, 22);
      ctx.lineTo(15 + sway * 3, 22);
      ctx.quadraticCurveTo(14 - sway * 2, 14, 12, 3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = C.trim;
      ctx.fillRect(-13, 18, 26, 4);
      // 胸前阴阳
      ctx.fillStyle = '#f3ead2';
      ctx.beginPath();
      ctx.arc(0, 10, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.hair;
      ctx.beginPath();
      ctx.arc(0, 10, 4.4, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 8.1, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f3ead2';
      ctx.beginPath();
      ctx.arc(0, 11.9, 1.3, 0, Math.PI * 2);
      ctx.fill();
      // 袖子（比道袍浅一阶，摆动）
      ctx.fillStyle = '#4f9385';
      ctx.beginPath();
      ctx.ellipse(-13, 8 + sway * 2.4, 5, 7, -0.3, 0, Math.PI * 2);
      ctx.ellipse(13, 8 - sway * 2.4, 5, 7, 0.3, 0, Math.PI * 2);
      ctx.fill();
      // 手 + 符箓
      ctx.fillStyle = C.skin;
      ctx.beginPath();
      ctx.arc(-15, 12 + sway * 2, 2.8, 0, Math.PI * 2);
      ctx.arc(15, 12 - sway * 2, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e7c85b';
      ctx.fillRect(12, 9, 6, 9);
      ctx.strokeStyle = C.red;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(15, 10);
      ctx.lineTo(15, 17);
      ctx.stroke();
      // 头
      ctx.fillStyle = C.skin;
      ctx.beginPath();
      ctx.arc(0, -10, 10.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.hair;
      ctx.beginPath();
      ctx.arc(0, -12, 10.5, Math.PI * 1.02, Math.PI * 1.98);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -21, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1f1c1a';
      ctx.beginPath();
      ctx.arc(-4, -9, 1.5, 0, Math.PI * 2);
      ctx.arc(4, -9, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8d5a4a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(0, -5, 3, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(214,110,92,0.45)';
      ctx.beginPath();
      ctx.arc(-7, -5, 2.2, 0, Math.PI * 2);
      ctx.arc(7, -5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      Draw.whiteFlashShape(ctx, box, h.flash, function () {
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, box.w * 0.4, box.h * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  function zombie(ctx, box, m, t, color) {
    var hop = Math.abs(Math.sin(t * 5 + m.phase)) * 2.4;
    ctx.save();
    ctx.translate(box.x, box.y - hop);
    ctx.fillStyle = color || C.paper;
    Draw.roundRect(ctx, -13, -2, 26, 24, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,110,90,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // 手臂前伸
    ctx.strokeStyle = color || C.paper;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-12, 4);
    ctx.lineTo(-21, 2 + Math.sin(t * 6 + m.phase) * 2);
    ctx.moveTo(12, 4);
    ctx.lineTo(21, 2 - Math.sin(t * 6 + m.phase) * 2);
    ctx.stroke();
    // 头
    ctx.fillStyle = color || C.paper;
    ctx.beginPath();
    ctx.arc(0, -11, 9.5, 0, Math.PI * 2);
    ctx.fill();
    // 符
    ctx.fillStyle = C.red;
    ctx.fillRect(-6, -20, 12, 6);
    ctx.strokeStyle = '#e8c85c';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -19);
    ctx.lineTo(0, -15);
    ctx.stroke();
    // 眼
    ctx.fillStyle = '#2a231f';
    ctx.beginPath();
    ctx.arc(-3.4, -10, 1.6, 0, Math.PI * 2);
    ctx.arc(3.4, -10, 1.6, 0, Math.PI * 2);
    ctx.fill();
    // 官帽
    ctx.fillStyle = '#3c3630';
    ctx.fillRect(-9, -19, 18, 3);
    ctx.restore();
  }

  function fox(ctx, box, m, t) {
    var hop = Math.sin(t * 6 + m.phase) * 1.6;
    ctx.save();
    ctx.translate(box.x, box.y - hop);
    ctx.fillStyle = '#d98a4a';
    ctx.beginPath();
    ctx.ellipse(0, 7, 12, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5e6cf';
    ctx.beginPath();
    ctx.ellipse(0, 11, 7, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    // 尾巴
    ctx.strokeStyle = '#d98a4a';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 14);
    ctx.quadraticCurveTo(19, 16 + Math.sin(t * 4) * 4, 15, 2);
    ctx.stroke();
    // 耳朵
    ctx.fillStyle = '#d98a4a';
    ctx.beginPath();
    ctx.moveTo(-8, -9); ctx.lineTo(-12, -20); ctx.lineTo(-2, -14); ctx.closePath();
    ctx.moveTo(8, -9); ctx.lineTo(12, -20); ctx.lineTo(2, -14); ctx.closePath();
    ctx.fill();
    // 头
    ctx.beginPath();
    ctx.arc(0, -10, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5e6cf';
    ctx.beginPath();
    ctx.ellipse(0, -6, 5, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2a231f';
    ctx.beginPath();
    ctx.arc(-3.6, -11, 1.5, 0, Math.PI * 2);
    ctx.arc(3.6, -11, 1.5, 0, Math.PI * 2);
    ctx.arc(0, -6, 1.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function ghost(ctx, box, m, t) {
    var float = Math.sin(t * 3.4 + m.phase) * 1.4;
    ctx.save();
    ctx.translate(box.x, box.y + float);
    ctx.globalAlpha = 0.86;
    ctx.fillStyle = '#a9c3bd';
    ctx.beginPath();
    ctx.moveTo(-12, 18);
    ctx.quadraticCurveTo(-16, 0, -11, -11);
    ctx.arc(0, -11, 10, Math.PI, 0);
    ctx.quadraticCurveTo(16, 0, 12, 18);
    ctx.quadraticCurveTo(6, 12, 0, 18);
    ctx.quadraticCurveTo(-6, 12, -12, 18);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#33262c';
    ctx.beginPath();
    ctx.arc(-4, -12, 2, 0, Math.PI * 2);
    ctx.arc(4, -12, 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.red;
    ctx.beginPath();
    ctx.arc(0, -12, 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function monster(ctx, box, m, t) {
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, m.type === 'gui' ? '#8fb2ab' : C.gold, 0.1);
      if (m.type === 'yao') fox(ctx, box, m, t);
      else if (m.type === 'gui') ghost(ctx, box, m, t);
      else zombie(ctx, box, m, t);
      Draw.whiteFlashShape(ctx, box, m.flash, function () {
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, box.w * 0.38, box.h * 0.42, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  function boss(ctx, box, m, t) {
    var hop = Math.abs(Math.sin(t * 3)) * 1.4;
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, C.red, 0.15, true);
      ctx.save();
      ctx.translate(box.x, box.y - hop);
      ctx.fillStyle = C.paper;
      Draw.roundRect(ctx, -26, -2, 52, 38, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(110,100,80,0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.strokeStyle = C.paper;
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-24, 4);
      ctx.lineTo(-39, 0 + Math.sin(t * 3) * 3);
      ctx.moveTo(24, 4);
      ctx.lineTo(39, 0 - Math.sin(t * 3) * 3);
      ctx.stroke();
      // 头
      ctx.fillStyle = C.paper;
      ctx.beginPath();
      ctx.arc(0, -18, 18, 0, Math.PI * 2);
      ctx.fill();
      // 金冠
      ctx.fillStyle = C.gold;
      ctx.beginPath();
      ctx.moveTo(-15, -30);
      ctx.lineTo(-10, -41);
      ctx.lineTo(-3, -32);
      ctx.lineTo(0, -44);
      ctx.lineTo(3, -32);
      ctx.lineTo(10, -41);
      ctx.lineTo(15, -30);
      ctx.closePath();
      ctx.fill();
      // 符
      ctx.fillStyle = C.red;
      ctx.fillRect(-11, -30, 22, 9);
      ctx.strokeStyle = '#f0d36a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, -29);
      ctx.lineTo(0, -22);
      ctx.stroke();
      ctx.fillStyle = '#2a231f';
      ctx.beginPath();
      ctx.arc(-6, -15, 2.6, 0, Math.PI * 2);
      ctx.arc(6, -15, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#7d4034';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -9, 5, 0.15, Math.PI - 0.15);
      ctx.stroke();
      ctx.restore();
      Draw.whiteFlashShape(ctx, box, m.flash, function () {
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, box.w * 0.4, box.h * 0.4, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  function prop(ctx, box, p, t) {
    var bob = Math.sin(t * 2.4 + p.phase) * 2;
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, p.side === 'left' ? C.blue : C.red, 0.13);
      ctx.save();
      ctx.translate(box.x, box.y + bob);
      if (p.side === 'left') {
        // 青花瓷坛
        ctx.fillStyle = '#f2efe4';
        ctx.beginPath();
        ctx.moveTo(-8, -22);
        ctx.quadraticCurveTo(-9, -14, -16, -6);
        ctx.quadraticCurveTo(-20, 8, -10, 20);
        ctx.quadraticCurveTo(0, 24, 10, 20);
        ctx.quadraticCurveTo(20, 8, 16, -6);
        ctx.quadraticCurveTo(9, -14, 8, -22);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = C.blue;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.globalAlpha = 0.8;
        ctx.beginPath();
        ctx.moveTo(-13, 2);
        ctx.quadraticCurveTo(0, 10, 13, 2);
        ctx.moveTo(-10, 12);
        ctx.quadraticCurveTo(0, 18, 10, 12);
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.fillStyle = C.blue;
        ctx.font = '700 18px ' + Draw.FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.glyph, 0, -8);
      } else {
        // 红木宝箱
        ctx.fillStyle = C.wood;
        Draw.roundRect(ctx, -18, -8, 36, 24, 3);
        ctx.fill();
        ctx.fillStyle = '#8f4936';
        Draw.roundRect(ctx, -18, -17, 36, 11, 4);
        ctx.fill();
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-18, -6);
        ctx.lineTo(18, -6);
        ctx.moveTo(-8, -17);
        ctx.lineTo(-8, 16);
        ctx.moveTo(8, -17);
        ctx.lineTo(8, 16);
        ctx.stroke();
        ctx.fillStyle = C.gold;
        ctx.fillRect(-4, -8, 8, 8);
        ctx.fillStyle = '#4a241a';
        ctx.fillRect(-1.5, -6, 3, 4);
        ctx.fillStyle = '#f3d789';
        ctx.font = '700 13px ' + Draw.FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.glyph, 0, 9);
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
    var tier = b.crit ? 'thunder' : (b.pierce > 0 || b.dmg >= 9 ? 'sword' : 'talisman');
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, tier === 'thunder' ? C.gold : (tier === 'sword' ? '#b07a46' : '#d8bd58'), 0.24);
      ctx.save();
      ctx.translate(box.x, box.y);
      ctx.rotate(Math.sin(t * 14 + b.phase) * 0.05);
      if (tier === 'talisman') {
        ctx.fillStyle = '#e8c85c';
        ctx.fillRect(-4.5, -8, 9, 16);
        ctx.strokeStyle = C.red;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(-4.5, -8, 9, 16);
        ctx.beginPath();
        ctx.moveTo(0, -6);
        ctx.lineTo(0, 6);
        ctx.moveTo(-2.5, -2);
        ctx.lineTo(2.5, -2);
        ctx.stroke();
      } else if (tier === 'sword') {
        ctx.fillStyle = '#c79a63';
        ctx.beginPath();
        ctx.moveTo(0, -9.5);
        ctx.lineTo(3, -4);
        ctx.lineTo(2, 5.5);
        ctx.lineTo(-2, 5.5);
        ctx.lineTo(-3, -4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = C.red;
        ctx.fillRect(-1.5, 5.5, 3, 3.5);
        ctx.fillStyle = '#5d3a22';
        ctx.fillRect(-3.5, 3.6, 7, 2);
      } else {
        var glow = 0.6 + 0.4 * Math.sin(t * 20 + b.phase);
        ctx.fillStyle = 'rgba(255,223,130,' + glow + ')';
        ctx.beginPath();
        ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#b98a2e';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-0.8, -5);
        ctx.lineTo(1.6, -2);
        ctx.lineTo(-0.8, 0);
        ctx.lineTo(1.6, 5);
        ctx.stroke();
      }
      ctx.restore();
    });
  }

  return {
    id: 'taoist',
    name: 'Q版道士抓鬼',
    short: '道士',
    subtitle: '道观 · 纸扎 · 铜钱',
    order: 1,
    palette: { bg: C.stone, hud: 'rgba(24,36,31,0.92)', accent: C.gold, text: '#f5efdd', chip: '#e9dfc4' },
    particle: { gold: true, crit: C.gold, break: C.red, absorb: '#f2d68a', kill: '#e9e2cd' },
    drawBackground: drawBackground,
    hero: hero,
    monster: monster,
    boss: boss,
    prop: prop,
    bullet: bullet
  };
}));
