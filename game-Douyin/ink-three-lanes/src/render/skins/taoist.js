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

  /**
   * 小道士：头身比 1 : 1.1 的 Q 版比例，留白多、剪影窄；
   * 道袍下摆随步伐摆动，广袖前后甩，出手有后坐。
   */
  function hero(ctx, box, h, t) {
    var speed = Draw.clamp(Math.abs(h.vx || 0) / 520, 0, 1);
    var walk = t * (6 + speed * 6);
    var step = Math.sin(walk);
    var bob = Math.abs(Math.sin(walk)) * (0.5 + speed * 0.9);
    var recoil = (h.recoil || 0) * 2.2;
    var lean = (h.flash || 0) * 0.08;
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, C.gold, 0.16, true);
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = '#1b211d';
      ctx.beginPath();
      ctx.ellipse(box.x, box.y + 22, 12, 2.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.translate(box.x, box.y + recoil - bob * 0.6);
      ctx.rotate(lean);
      // 小短腿 + 布靴（两腿交替）
      ctx.fillStyle = '#2b2725';
      ctx.beginPath();
      ctx.ellipse(-5 + step * 1.8, 19.4, 3.2, 2.2, 0, 0, Math.PI * 2);
      ctx.ellipse(5 - step * 1.8, 19.4, 3.2, 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.skin;
      ctx.fillRect(-7.6 + step * 1.4, 15.2, 3.6, 4.0);
      ctx.fillRect(4 - step * 1.4, 15.2, 3.6, 4.0);
      // 道袍：窄剪影 + 大下摆，走路时下摆左右甩
      var hem = step * (1.6 + speed * 2.6);
      ctx.fillStyle = C.robe;
      ctx.beginPath();
      ctx.moveTo(-7.4, 5);
      ctx.quadraticCurveTo(-9.2, 13, -10.2 - hem, 18.8);
      ctx.quadraticCurveTo(0, 21.4, 10.2 - hem, 18.8);
      ctx.quadraticCurveTo(9.2, 13, 7.4, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = C.robeDark;
      ctx.beginPath();
      ctx.moveTo(-10.2 - hem, 18.8);
      ctx.quadraticCurveTo(0, 21.4, 10.2 - hem, 18.8);
      ctx.quadraticCurveTo(0, 17.8, -10.2 - hem, 18.8);
      ctx.fill();
      // 米色滚边 + 腰带
      ctx.fillStyle = C.trim;
      ctx.fillRect(-8.4, 15.2, 16.8, 2.2);
      ctx.fillStyle = C.red;
      ctx.fillRect(-7.6, 9.4, 15.2, 2.2);
      // 胸前阴阳
      ctx.fillStyle = '#f3ead2';
      ctx.beginPath();
      ctx.arc(0, 6.6, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.hair;
      ctx.beginPath();
      ctx.arc(0, 6.6, 3.6, -Math.PI / 2, Math.PI / 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 5.1, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f3ead2';
      ctx.beginPath();
      ctx.arc(0, 8.1, 1.1, 0, Math.PI * 2);
      ctx.fill();
      // 广袖：比袍身浅一阶，出手时整体上抬
      var sleeve = step * (1.6 + speed * 2.4) + recoil * 1.4;
      ctx.fillStyle = '#4f9385';
      ctx.beginPath();
      ctx.ellipse(-10.6, 8 + sleeve, 4.4, 5.6, -0.35, 0, Math.PI * 2);
      ctx.ellipse(10.6, 8 - sleeve, 4.4, 5.6, 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = C.trim;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(-10.6, 8 + sleeve, 4.4, 5.6, -0.35, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(10.6, 8 - sleeve, 4.4, 5.6, 0.35, 0.2, Math.PI - 0.2);
      ctx.stroke();
      // 手 + 符箓
      ctx.fillStyle = C.skin;
      ctx.beginPath();
      ctx.arc(-11.4, 12.4 + sleeve, 2.2, 0, Math.PI * 2);
      ctx.arc(11.4, 12.4 - sleeve, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(12.2, 6 - recoil * 1.2);
      ctx.rotate(0.18 + recoil * 0.2);
      ctx.fillStyle = '#e7c85b';
      ctx.fillRect(-3, -7, 6, 14);
      ctx.strokeStyle = C.red;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -5);
      ctx.lineTo(0, 5);
      ctx.moveTo(-2, -1);
      ctx.lineTo(2, -1);
      ctx.stroke();
      ctx.restore();
      // 头：大头颅 + 发髻 + 道冠
      ctx.fillStyle = C.skin;
      ctx.beginPath();
      ctx.arc(0, -10.6, 11.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.hair;
      ctx.beginPath();
      ctx.arc(0, -11.4, 11.2, Math.PI * 1.02, Math.PI * 1.98);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-9.2, -8.4, 2.6, 0, Math.PI * 2);
      ctx.arc(9.2, -8.4, 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, -20.6, 2.8, 0, Math.PI * 2);
      ctx.fill();
      // 木簪
      ctx.strokeStyle = '#c9a15a';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-4, -22);
      ctx.lineTo(4, -21);
      ctx.stroke();
      // 五官：大眼睛 + 腮红 + 浅笑
      ctx.fillStyle = '#1f1c1a';
      ctx.beginPath();
      ctx.arc(-4.2, -10, 1.9, 0, Math.PI * 2);
      ctx.arc(4.2, -10, 1.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.arc(-4.8, -10.7, 0.6, 0, Math.PI * 2);
      ctx.arc(3.6, -10.7, 0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#8d5a4a';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0, -5.6, 2.8, 0.25, Math.PI - 0.25);
      ctx.stroke();
      ctx.fillStyle = 'rgba(214,110,92,0.4)';
      ctx.beginPath();
      ctx.arc(-7.4, -5.4, 2.2, 0, Math.PI * 2);
      ctx.arc(7.4, -5.4, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      Draw.whiteFlashShape(ctx, box, h.flash, function () {
        ctx.beginPath();
        ctx.ellipse(box.x, box.y, box.w * 0.4, box.h * 0.44, 0, 0, Math.PI * 2);
        ctx.fill();
      });
    });
  }

  /** 纸扎小僵尸：硬直前伸手臂、纸糊接缝、官帽与镇尸符 */
  function zombie(ctx, box, m, t) {
    var hop = Math.abs(Math.sin(t * 5 + m.phase)) * 1.2;
    var tilt = Math.sin(t * 5 + m.phase) * 0.04;
    ctx.save();
    ctx.translate(box.x, box.y - hop);
    ctx.rotate(tilt);
    // 纸身：上宽下窄，底边锯齿撕口
    ctx.fillStyle = C.paper;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(12, 0);
    ctx.lineTo(10, 18);
    ctx.lineTo(6, 21);
    ctx.lineTo(3, 18);
    ctx.lineTo(0, 21);
    ctx.lineTo(-3, 18);
    ctx.lineTo(-6, 21);
    ctx.lineTo(-10, 18);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,110,90,0.55)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // 纸糊接缝 + 竹骨
    ctx.strokeStyle = 'rgba(160,140,104,0.55)';
    ctx.beginPath();
    ctx.moveTo(-11, 6);
    ctx.lineTo(11, 6);
    ctx.moveTo(-8, 11);
    ctx.lineTo(8, 11);
    ctx.stroke();
    // 前伸的硬手臂
    ctx.strokeStyle = C.paper;
    ctx.lineWidth = 4.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 2);
    ctx.lineTo(-17.4, 1);
    ctx.moveTo(10, 2);
    ctx.lineTo(17.4, 1);
    ctx.stroke();
    ctx.fillStyle = '#c8bfa4';
    ctx.beginPath();
    ctx.arc(-18, 1, 2.0, 0, Math.PI * 2);
    ctx.arc(18, 1, 2.0, 0, Math.PI * 2);
    ctx.fill();
    // 头
    ctx.fillStyle = C.paper;
    ctx.beginPath();
    ctx.arc(0, -10, 9.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,110,90,0.4)';
    ctx.stroke();
    // 镇尸符
    ctx.fillStyle = C.red;
    ctx.fillRect(-5.4, -19, 10.8, 7);
    ctx.strokeStyle = '#e8c85c';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(0, -13);
    ctx.moveTo(-2.6, -16);
    ctx.lineTo(2.6, -16);
    ctx.stroke();
    // 眼睛（符下露出的两点）
    ctx.fillStyle = '#2a231f';
    ctx.beginPath();
    ctx.arc(-3.2, -9.4, 1.5, 0, Math.PI * 2);
    ctx.arc(3.2, -9.4, 1.5, 0, Math.PI * 2);
    ctx.fill();
    // 官帽
    ctx.fillStyle = '#3c3630';
    Draw.roundRect(ctx, -8.4, -21.6, 16.8, 3.4, 1.2);
    ctx.fill();
    ctx.fillStyle = '#d2a13c';
    ctx.fillRect(-1, -20.9, 2, 1.6);
    ctx.restore();
  }

  /** 狐妖：大耳、狐面、蓬松大尾，和纸僵尸一眼可分 */
  function fox(ctx, box, m, t) {
    var hop = Math.sin(t * 6 + m.phase) * 1.8;
    ctx.save();
    ctx.translate(box.x, box.y - hop);
    // 尾巴：蓬松、白尾尖
    ctx.strokeStyle = '#d98a4a';
    ctx.lineWidth = 7.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(10, 14);
    ctx.quadraticCurveTo(19.4, 14 + Math.sin(t * 4 + m.phase) * 4, 16, 0);
    ctx.stroke();
    ctx.strokeStyle = '#f5e6cf';
    ctx.lineWidth = 5.2;
    ctx.beginPath();
    ctx.moveTo(18, 4);
    ctx.quadraticCurveTo(19, 1, 16, 0);
    ctx.stroke();
    // 身体
    ctx.fillStyle = '#d98a4a';
    ctx.beginPath();
    ctx.ellipse(0, 9, 10.4, 10.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f5e6cf';
    ctx.beginPath();
    ctx.ellipse(0, 12, 6, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    // 前爪
    ctx.fillStyle = '#b96f34';
    ctx.beginPath();
    ctx.ellipse(-6, 18, 2.6, 2, 0, 0, Math.PI * 2);
    ctx.ellipse(6, 18, 2.6, 2, 0, 0, Math.PI * 2);
    ctx.fill();
    // 耳朵：大而尖
    ctx.fillStyle = '#d98a4a';
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.quadraticCurveTo(-14, -20, -3, -14);
    ctx.closePath();
    ctx.moveTo(8, -8);
    ctx.quadraticCurveTo(14, -20, 3, -14);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f3b9a2';
    ctx.beginPath();
    ctx.moveTo(-7, -9);
    ctx.quadraticCurveTo(-11, -16, -4.4, -13);
    ctx.closePath();
    ctx.moveTo(7, -9);
    ctx.quadraticCurveTo(11, -16, 4.4, -13);
    ctx.closePath();
    ctx.fill();
    // 脸 + 狐面花纹
    ctx.fillStyle = '#f6e8d4';
    ctx.beginPath();
    ctx.arc(0, -8.4, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#d98a4a';
    ctx.beginPath();
    ctx.arc(0, -12.4, 4.2, Math.PI * 1.05, Math.PI * 1.95);
    ctx.fill();
    // 细长眼
    ctx.strokeStyle = '#2a231f';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-6, -8.6);
    ctx.quadraticCurveTo(-4, -10.2, -2.2, -8.6);
    ctx.moveTo(6, -8.6);
    ctx.quadraticCurveTo(4, -10.2, 2.2, -8.6);
    ctx.stroke();
    ctx.fillStyle = '#2a231f';
    ctx.beginPath();
    ctx.arc(0, -4.6, 1.5, 0, Math.PI * 2);
    ctx.fill();
    // 胡须
    ctx.strokeStyle = 'rgba(60,44,36,0.5)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-4, -3.6);
    ctx.lineTo(-9, -3);
    ctx.moveTo(-4, -2.4);
    ctx.lineTo(-9, -1.2);
    ctx.moveTo(4, -3.6);
    ctx.lineTo(9, -3);
    ctx.moveTo(4, -2.4);
    ctx.lineTo(9, -1.2);
    ctx.stroke();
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

  /** 纸扎魃：大号纸巨人，粗麻绳、裂纸露竹骨，和普通僵尸不同量级 */
  function brute(ctx, box, m, t) {
    var stomp = Math.abs(Math.sin(t * 3.6 + m.phase)) * 3;
    ctx.save();
    ctx.translate(box.x, box.y - stomp);
    // 竹骨支架
    ctx.strokeStyle = '#8d7a52';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-10, -2);
    ctx.lineTo(-12, 24);
    ctx.moveTo(10, -2);
    ctx.lineTo(12, 24);
    ctx.stroke();
    // 纸身
    ctx.fillStyle = '#ded4b8';
    ctx.beginPath();
    ctx.moveTo(-18, -4);
    ctx.quadraticCurveTo(-22, 14, -14, 22);
    ctx.lineTo(14, 22);
    ctx.quadraticCurveTo(22, 14, 18, -4);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,104,72,0.6)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 裂纸露骨
    ctx.strokeStyle = 'rgba(146,124,80,0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-9, 2);
    ctx.lineTo(-4, 8);
    ctx.lineTo(-8, 16);
    ctx.moveTo(10, 4);
    ctx.lineTo(5, 12);
    ctx.stroke();
    // 麻绳
    ctx.strokeStyle = '#9a6a3c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-18, 4);
    ctx.lineTo(18, 9);
    ctx.moveTo(-18, 14);
    ctx.lineTo(18, 18);
    ctx.stroke();
    // 粗臂
    ctx.strokeStyle = '#ded4b8';
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.lineTo(-26, 8 + Math.sin(t * 3) * 2);
    ctx.moveTo(16, -2);
    ctx.lineTo(26, 8 - Math.sin(t * 3) * 2);
    ctx.stroke();
    // 头 + 双角
    ctx.fillStyle = '#e6dcc2';
    ctx.beginPath();
    ctx.arc(0, -18, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,104,72,0.5)';
    ctx.stroke();
    ctx.fillStyle = '#3c3630';
    ctx.beginPath();
    ctx.moveTo(-11, -26);
    ctx.quadraticCurveTo(-22, -38, -16, -22);
    ctx.closePath();
    ctx.moveTo(11, -26);
    ctx.quadraticCurveTo(22, -38, 16, -22);
    ctx.closePath();
    ctx.fill();
    // 巨符 + 赤目
    ctx.fillStyle = C.red;
    ctx.fillRect(-8, -24, 16, 8);
    ctx.strokeStyle = '#f0d36a';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -23);
    ctx.lineTo(0, -17);
    ctx.stroke();
    ctx.fillStyle = '#d24b32';
    ctx.beginPath();
    ctx.arc(-5, -11, 2.4, 0, Math.PI * 2);
    ctx.arc(5, -11, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function monster(ctx, box, m, t) {
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, m.type === 'gui' ? '#8fb2ab' : C.gold, 0.1);
      if (m.type === 'yao') fox(ctx, box, m, t);
      else if (m.type === 'gui') ghost(ctx, box, m, t);
      else if (m.type === 'brute') brute(ctx, box, m, t);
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
    var wear = p.maxHp ? Draw.clamp(1 - p.hp / p.maxHp, 0, 1) : 0;
    var tier = wear >= 0.67 ? 2 : (wear >= 0.34 ? 1 : 0);
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, p.side === 'left' ? C.blue : C.red, 0.13 + wear * 0.05);
      ctx.save();
      ctx.translate(box.x, box.y + bob);
      if (p.side === 'left') {
        // 青花瓷坛：釉面高光 + 缠枝纹 + 波浪口沿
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
        ctx.lineWidth = 1.8;
        ctx.stroke();
        // 口沿
        ctx.fillStyle = '#e4e0d2';
        Draw.roundRect(ctx, -9, -25, 18, 4, 1.6);
        ctx.fill();
        ctx.strokeStyle = C.blue;
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // 缠枝牡丹
        ctx.strokeStyle = 'rgba(63,111,168,0.9)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-14, 2);
        ctx.quadraticCurveTo(-4, -4, 0, 4);
        ctx.quadraticCurveTo(6, 12, 13, 5);
        ctx.stroke();
        ctx.fillStyle = 'rgba(63,111,168,0.85)';
        [[-7, 1], [3, 8], [9, 3]].forEach(function (pt, i) {
          var r = 2.2 + (i === 1 ? 0.8 : 0);
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], r, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.strokeStyle = 'rgba(63,111,168,0.8)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-13, 16);
        ctx.quadraticCurveTo(0, 20, 13, 16);
        ctx.stroke();
        // 釉面高光
        ctx.strokeStyle = 'rgba(255,255,255,0.72)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-11, -8);
        ctx.quadraticCurveTo(-14, 4, -9, 14);
        ctx.stroke();
        // 字
        ctx.fillStyle = C.blue;
        ctx.font = '700 17px ' + Draw.FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.glyph, 0, -9);
        if (tier >= 1) {
          // 冰裂 + 崩瓷
          ctx.strokeStyle = 'rgba(52,74,102,0.7)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-16, -4);
          ctx.lineTo(-9, 0);
          ctx.lineTo(-12, 8);
          ctx.lineTo(-5, 12);
          if (tier >= 2) {
            ctx.moveTo(15, 0);
            ctx.lineTo(8, 4);
            ctx.lineTo(11, 12);
            ctx.moveTo(2, 20);
            ctx.lineTo(4, 13);
          }
          ctx.stroke();
          ctx.fillStyle = 'rgba(242,239,228,1)';
          ctx.beginPath();
          ctx.moveTo(-16, 8);
          ctx.lineTo(-13, 14);
          ctx.lineTo(-19, 13);
          ctx.closePath();
          ctx.fill();
        }
        if (tier >= 2) {
          ctx.save();
          ctx.globalAlpha = 0.3 + 0.3 * Math.sin(t * 6);
          ctx.fillStyle = '#ffe3a0';
          ctx.beginPath();
          ctx.ellipse(0, -22, 7, 2.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else {
        // 红木宝箱：木纹 + 铜角 + 随破损逐渐掀盖
        ctx.fillStyle = C.wood;
        Draw.roundRect(ctx, -18, -8, 36, 24, 3);
        ctx.fill();
        // 木纹
        ctx.strokeStyle = 'rgba(74,36,26,0.65)';
        ctx.lineWidth = 1;
        [[-14, 0], [-8, 4], [-2, 1], [4, 6], [10, 2], [15, 7]].forEach(function (pt, i) {
          ctx.beginPath();
          ctx.moveTo(pt[0], -6);
          ctx.quadraticCurveTo(pt[0] + 3, pt[1] + 6, pt[0] + 1, 15);
          ctx.stroke();
        });
        // 箱体铜角
        ctx.fillStyle = C.gold;
        ctx.fillRect(-18, 12, 7, 4);
        ctx.fillRect(11, 12, 7, 4);
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 1.6;
        ctx.strokeRect(-18, -8, 36, 24);
        // 盖子（以后侧为铰链，破损越多掀得越高）
        ctx.save();
        ctx.translate(-18, -8);
        ctx.rotate(-wear * 0.72);
        ctx.fillStyle = '#8f4936';
        Draw.roundRect(ctx, 0, -9, 36, 11, 4);
        ctx.fill();
        ctx.strokeStyle = C.gold;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(74,36,26,0.5)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(4, -5);
        ctx.quadraticCurveTo(18, -2, 32, -5);
        ctx.stroke();
        ctx.restore();
        // 锁扣
        ctx.fillStyle = C.gold;
        ctx.fillRect(-4, -9, 8, 9);
        ctx.fillStyle = '#4a241a';
        ctx.fillRect(-1.5, -7, 3, 4);
        ctx.fillStyle = '#f3d789';
        ctx.font = '700 12px ' + Draw.FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.glyph, 0, 8);
        if (tier >= 1) {
          ctx.strokeStyle = 'rgba(50,26,18,0.8)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(-18, 2);
          ctx.lineTo(-11, 6);
          ctx.lineTo(-14, 14);
          if (tier >= 2) {
            ctx.moveTo(18, 0);
            ctx.lineTo(11, 4);
            ctx.lineTo(14, 12);
          }
          ctx.stroke();
        }
        if (tier >= 2) {
          // 快到手：箱内金光
          ctx.save();
          ctx.globalAlpha = 0.5 + 0.3 * Math.sin(t * 7);
          var g = ctx.createLinearGradient(0, -8, 0, -22);
          g.addColorStop(0, 'rgba(255,227,160,0.9)');
          g.addColorStop(1, 'rgba(255,227,160,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(-14, -8);
          ctx.lineTo(14, -8);
          ctx.lineTo(20, -22);
          ctx.lineTo(-20, -22);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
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
    var power = Math.max(0, Math.min(3, b.power | 0));
    Draw.withBox(ctx, box, function () {
      Draw.halo(ctx, box, tier === 'thunder' ? C.gold : (tier === 'sword' ? '#b07a46' : '#d8bd58'), 0.20 + power * 0.08);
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
