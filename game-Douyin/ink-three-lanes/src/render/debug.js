/**
 * 可折叠调试面板 + 判定框可视化（截图里用于证明三皮肤同尺寸）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./draw.js'), require('../core/shapes.js'));
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.DebugPanel = factory(root.InkLanes.Draw, root.InkLanes.Shapes);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Draw, Shapes) {
  'use strict';

  function rect(x, y, w, h) {
    return { x: x, y: y, w: w, h: h, cx: x + w / 2, cy: y + h / 2 };
  }

  var ITEMS = [
    { id: 'hit', label: '判定框' },
    { id: 'slow', label: '慢动作' },
    { id: 'freeze', label: '冻结怪物' },
    { id: 'shield', label: '防线护盾' },
    { id: 'wave', label: '加一波' },
    { id: 'left', label: '左路道具' },
    { id: 'right', label: '右路道具' },
    { id: 'clear', label: '清场' },
    { id: 'audio', label: '音效开关' }
  ];

  function layout(open) {
    var out = { toggle: rect(480 - 84, 50, 70, 24), panel: null, items: [], close: null };
    if (!open) return out;
    out.panel = rect(10, 104, 240, 250);
    out.close = rect(214, 110, 28, 20);
    for (var i = 0; i < ITEMS.length; i++) {
      var col = i % 2;
      var row = Math.floor(i / 2);
      out.items.push({
        id: ITEMS[i].id,
        label: ITEMS[i].label,
        rect: rect(18 + col * 112, 138 + row * 40, 104, 32)
      });
    }
    return out;
  }

  function draw(ctx, st, battle, skin, open) {
    if (!open) return;
    var lay = layout(true);
    var p = lay.panel;
    ctx.save();
    ctx.globalAlpha = 0.94;
    ctx.fillStyle = 'rgba(16,18,16,0.86)';
    Draw.roundRect(ctx, p.x, p.y, p.w, p.h, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,220,190,0.5)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#a9e7d2';
    ctx.font = '700 12px ' + Draw.FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('调试面板 · 折叠不挡手', 18, 120);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.font = '500 10px ' + Draw.FONT;
    ctx.textAlign = 'right';
    ctx.fillText('收起 ✕', 238, 120);

    for (var i = 0; i < lay.items.length; i++) {
      var item = lay.items[i];
      var active = false;
      if (item.id === 'hit') active = st.showHit;
      if (item.id === 'slow') active = st.slow;
      if (item.id === 'freeze') active = battle.freeze;
      if (item.id === 'shield') active = battle.shieldUntil > battle.time;
      if (item.id === 'audio') active = st.audio !== false;
      var r = item.rect;
      Draw.roundRect(ctx, r.x, r.y, r.w, r.h, 6);
      ctx.fillStyle = active ? 'rgba(88,200,164,0.32)' : 'rgba(255,255,255,0.09)';
      ctx.fill();
      ctx.strokeStyle = active ? 'rgba(140,255,210,0.85)' : 'rgba(255,255,255,0.24)';
      ctx.stroke();
      ctx.fillStyle = active ? '#d8ffef' : 'rgba(255,255,255,0.82)';
      ctx.font = '600 12px ' + Draw.FONT;
      ctx.textAlign = 'center';
      ctx.fillText(item.label, r.cx, r.cy + 0.5);
    }
    ctx.restore();
  }

  function drawHitboxes(ctx, battle) {
    var U = Shapes.UNIT;
    function circle(x, y, r, color) {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    function box(x, y, w, h, color) {
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.strokeRect(x - w / 2, y - h / 2, w, h);
      ctx.setLineDash([]);
    }
    ctx.save();
    ctx.globalAlpha = 0.92;
    // 三路分区
    ctx.setLineDash([6, 8]);
    ctx.strokeStyle = 'rgba(0,255,200,0.35)';
    [Shapes.LAYOUT.sideX.left, Shapes.LAYOUT.centerX, Shapes.LAYOUT.sideX.right].forEach(function (x) {
      ctx.beginPath();
      ctx.moveTo(x, 120);
      ctx.lineTo(x, 806);
      ctx.stroke();
    });
    ctx.strokeStyle = 'rgba(255,80,80,0.7)';
    ctx.beginPath();
    ctx.moveTo(0, Shapes.LAYOUT.defenseY);
    ctx.lineTo(480, Shapes.LAYOUT.defenseY);
    ctx.stroke();
    ctx.setLineDash([]);
    var i;
    for (i = 0; i < battle.monsters.length; i++) {
      var m = battle.monsters[i];
      var key = m.boss ? 'boss' : 'monster';
      box(m.x, m.y, U[key].w, U[key].h, 'rgba(255,80,200,0.8)');
      circle(m.x, m.y, U[key].hit, 'rgba(0,255,220,0.95)');
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = '500 9px ' + Draw.FONT;
      ctx.textAlign = 'center';
      ctx.fillText(U[key].w + '×' + U[key].h, m.x, m.y - U[key].h / 2 - 4);
    }
    for (i = 0; i < battle.props.length; i++) {
      var p = battle.props[i];
      box(p.x, p.y, U.prop.w, U.prop.h, p.slot === 0 ? 'rgba(255,200,60,0.85)' : 'rgba(255,200,60,0.28)');
      if (p.slot === 0) circle(p.x, p.y, U.prop.hit, 'rgba(0,255,220,0.95)');
      ctx.fillStyle = p.slot === 0 ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.4)';
      ctx.font = '500 9px ' + Draw.FONT;
      ctx.textAlign = 'center';
      ctx.fillText(p.slot === 0 ? U.prop.w + '×' + U.prop.h : '未来道具', p.x, p.y - U.prop.h / 2 - 4);
    }
    var hx = battle.hero.x;
    box(hx, Shapes.LAYOUT.heroY, U.hero.w, U.hero.h, 'rgba(255,255,255,0.9)');
    circle(hx, Shapes.LAYOUT.heroY, U.hero.hit, 'rgba(0,255,220,0.95)');
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = '500 9px ' + Draw.FONT;
    ctx.textAlign = 'center';
    ctx.fillText('英雄 ' + U.hero.w + '×' + U.hero.h + ' / hit ' + U.hero.hit, hx, Shapes.LAYOUT.heroY - 30);
    for (i = 0; i < battle.bullets.length; i++) {
      circle(battle.bullets[i].x, battle.bullets[i].y, U.bullet.hit, 'rgba(0,255,220,0.5)');
    }
    ctx.fillStyle = 'rgba(160,255,228,0.9)';
    ctx.font = '600 10px ' + Draw.FONT;
    ctx.textAlign = 'left';
    ctx.fillText('判定框：怪物 42×46/r19 · 道具 48×56/r23 · 子弹 10×20/r6', 12, 170);
    ctx.restore();
  }

  return { layout: layout, draw: draw, drawHitboxes: drawHitboxes, ITEMS: ITEMS };
}));
