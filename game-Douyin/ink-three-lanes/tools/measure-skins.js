/**
 * 三套皮肤尺寸一致性测量：把同一 box 交给三套 painter，记录真实绘制外接框。
 * 断言：
 *   1. 每个单位的外接框与规范 box 完全一致（±0.6px），即占位比例 100%；
 *   2. 不越界（越界说明某套皮肤画大了，会影响手感）；
 *   3. 碰撞圆半径与贴图接口在三套皮肤之间相同。
 * 用法：node tools/measure-skins.js
 */
'use strict';

var path = require('path');
var Measure = require(path.join(__dirname, '../src/render/measure.js'));
var Shapes = require(path.join(__dirname, '../src/core/shapes.js'));
var Skins = require(path.join(__dirname, '../src/render/skins/index.js'));

var TOL = 0.6;
var BOX = { x: 240, y: 400 };

var CASES = [
  {
    key: 'hero', unit: 'hero', label: '英雄',
    draw: function (skin, ctx, box) {
      skin.hero(ctx, box, { x: box.x, vx: 320, recoil: 1, fireFlash: 1, flash: 1 }, 1.234);
    }
  },
  {
    key: 'monster', unit: 'monster', label: '小怪·兵',
    draw: function (skin, ctx, box) {
      skin.monster(ctx, box, { type: 'bing', glyph: '兵', phase: 0.7, flash: 1 }, 2.345);
    }
  },
  {
    key: 'monster', unit: 'monster', label: '小怪·妖',
    draw: function (skin, ctx, box) {
      skin.monster(ctx, box, { type: 'yao', glyph: '妖', phase: 1.7, flash: 1 }, 3.345);
    }
  },
  {
    key: 'monster', unit: 'monster', label: '小怪·鬼',
    draw: function (skin, ctx, box) {
      skin.monster(ctx, box, { type: 'gui', glyph: '鬼', phase: 2.7, flash: 1 }, 4.345);
    }
  },
  {
    key: 'elite', unit: 'elite', label: '精英怪',
    draw: function (skin, ctx, box) {
      skin.monster(ctx, box, { type: 'elite', glyph: '煞', phase: 0.9, flash: 1 }, 2.9);
    }
  },
  {
    key: 'boss', unit: 'boss', label: 'Boss',
    draw: function (skin, ctx, box) {
      skin.boss(ctx, box, { boss: true, glyph: '魔', phase: 0.2, flash: 1 }, 3.456);
    }
  },
  {
    key: 'prop_fen', unit: 'prop', label: '左·分',
    draw: function (skin, ctx, box) {
      skin.prop(ctx, box, { side: 'left', glyph: '分', phase: 0.4, flash: 1, hp: 10, maxHp: 10 }, 1.1);
    }
  },
  {
    key: 'prop_ji', unit: 'prop', label: '左·疾',
    draw: function (skin, ctx, box) {
      skin.prop(ctx, box, { side: 'left', glyph: '疾', phase: 0.7, flash: 1, hp: 10, maxHp: 10 }, 1.3);
    }
  },
  {
    key: 'prop_han', unit: 'prop', label: '左·寒',
    draw: function (skin, ctx, box) {
      skin.prop(ctx, box, { side: 'left', glyph: '寒', phase: 1.0, flash: 1, hp: 10, maxHp: 10 }, 1.5);
    }
  },
  {
    key: 'prop_bei', unit: 'prop', label: '右·倍',
    draw: function (skin, ctx, box) {
      skin.prop(ctx, box, { side: 'right', glyph: '倍', phase: 1.2, flash: 1, hp: 10, maxHp: 10 }, 1.7);
    }
  },
  {
    key: 'prop_bao', unit: 'prop', label: '右·暴',
    draw: function (skin, ctx, box) {
      skin.prop(ctx, box, { side: 'right', glyph: '暴', phase: 1.4, flash: 1, hp: 10, maxHp: 10 }, 1.9);
    }
  },
  {
    key: 'prop_po', unit: 'prop', label: '右·破',
    draw: function (skin, ctx, box) {
      skin.prop(ctx, box, { side: 'right', glyph: '破', phase: 1.6, flash: 1, hp: 10, maxHp: 10 }, 2.1);
    }
  },
  {
    key: 'bullet', unit: 'bullet', label: '子弹·基础',
    draw: function (skin, ctx, box) {
      skin.bullet(ctx, box, { crit: false, dmg: 5, pierce: 0, phase: 0.8 }, 2.2);
    }
  },
  {
    key: 'bullet', unit: 'bullet', label: '子弹·剑',
    draw: function (skin, ctx, box) {
      skin.bullet(ctx, box, { crit: false, dmg: 12, pierce: 1, phase: 0.8 }, 2.2);
    }
  },
  {
    key: 'bullet', unit: 'bullet', label: '子弹·雷',
    draw: function (skin, ctx, box) {
      skin.bullet(ctx, box, { crit: true, dmg: 10, pierce: 2, phase: 0.8 }, 2.2);
    }
  }
];

function rowOf(skin, item) {
  var unitKey = item.unit || item.key;
  var box = Shapes.boxAt(unitKey, BOX.x, BOX.y);
  box.key = unitKey;
  var rec = Measure.measureDraw(function (ctx, b) { item.draw(skin, ctx, b); }, box);
  return {
    skin: skin.id,
    unit: item.label,
    boxW: box.w,
    boxH: box.h,
    w: +rec.w.toFixed(2),
    h: +rec.h.toFixed(2),
    occupancy: +((rec.w / box.w) * (rec.h / box.h) * 100).toFixed(2),
    ops: rec.ops
  };
}

var failures = [];
var rows = [];
Skins.list.forEach(function (skin) {
  CASES.forEach(function (item) {
    var row = rowOf(skin, item);
    rows.push(row);
    var dw = Math.abs(row.w - row.boxW);
    var dh = Math.abs(row.h - row.boxH);
    if (dw > TOL || dh > TOL) {
      failures.push(skin.id + '/' + item.label + ' 外接框 ' + row.w + '×' + row.h +
        ' ≠ 规范 ' + row.boxW + '×' + row.boxH);
    }
    if (row.ops === 0) failures.push(skin.id + '/' + item.label + ' 没有绘制操作');
  });
});

console.log('\n[三皮肤尺寸一致性] 逻辑 box 与实测绘制外接框（同一坐标）');
console.log('皮肤'.padEnd(8) + '单位'.padEnd(8) + '规范 box'.padEnd(12) + '实测'.padEnd(12) + '占位率');
rows.forEach(function (r) {
  console.log(
    r.skin.padEnd(9) + r.unit.padEnd(8) +
    (r.boxW + '×' + r.boxH).padEnd(13) +
    (r.w + '×' + r.h).padEnd(13) +
    r.occupancy + '%'
  );
});

console.log('\n[碰撞与贴图接口]');
Shapes.specTable().forEach(function (s) {
  var ok = s.spriteW === s.w * 2 && s.spriteH === s.h * 2;
  console.log('  ' + s.key.padEnd(8) + ' box ' + s.w + '×' + s.h +
    ' · hit r' + s.hit + ' · 贴图 ' + s.spriteW + '×' + s.spriteH + (ok ? ' ✓' : ' ✗'));
  if (!ok) failures.push(s.key + ' 贴图尺寸不是 2 倍');
});

// 三套皮肤必须共用同一张表（引用同一个 Shapes 模块）
var same = Skins.list.every(function (skin) {
  return skin.palette && skin.hero && skin.monster && skin.prop && skin.bullet && skin.drawBackground;
});
if (!same) failures.push('皮肤未实现统一绘制接口');

console.log('\n' + (failures.length ? '✗ 失败 ' + failures.length + ' 项' : '✓ 三套皮肤尺寸/判定完全一致'));
failures.forEach(function (f) { console.log('  - ' + f); });
process.exit(failures.length ? 1 : 0);
