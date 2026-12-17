/**
 * 尺寸与判定框规范（唯一事实来源）。
 *
 * 渲染层只允许在 box 内作画，物理/逻辑层只用 hit 判定：
 *   - box: 占位框（视觉外接矩形），所有皮肤必须完全相同
 *   - hit: 碰撞圆半径，与皮肤无关
 *   - sprite: 标准化贴图接口（2 倍图，供后续 AI 生成同尺寸图片直接替换）
 * 切皮肤只更换 painter，不改变这里的任何数字。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Shapes = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var W = 480;
  var H = 854;

  /** 逻辑尺寸（CSS px 设计稿） */
  var UNIT = {
    hero: { w: 36, h: 50, hit: 16 },
    monster: { w: 42, h: 46, hit: 19 },
    elite: { w: 56, h: 62, hit: 26 },
    boss: { w: 84, h: 92, hit: 38 },
    prop: { w: 48, h: 56, hit: 23 },
    bullet: { w: 10, h: 20, hit: 6 }
  };

  /** 贴图接口：像素尺寸 = 逻辑尺寸 × 2（retina），anchor 统一中心 */
  var SPRITE_SCALE = 2;
  var SPRITE = {};
  Object.keys(UNIT).forEach(function (key) {
    var u = UNIT[key];
    SPRITE[key] = {
      w: u.w * SPRITE_SCALE,
      h: u.h * SPRITE_SCALE,
      anchor: 'center',
      path: 'assets/skins/{skin}/{unit}.png',
      hit: u.hit
    };
  });

  /** 三路布局：英雄在底部一条线上左右滑动，子弹只向上。
   *  道具道偏窄（laneLeft / W-laneRight），中路加宽，小怪可在 centerSpread 内并行错位。 */
  var LAYOUT = {
    width: W,
    height: H,
    hudH: 104,
    heroY: 780,
    heroMinX: 36,
    heroMaxX: 444,
    defenseY: 812,
    spawnY: -50,
    centerX: 240,
    /** 中路半宽散布上限（随波次在 Battle 内渐进放开，开局更窄） */
    centerSpread: 78,
    /** 道具道边界（竖分割线） */
    laneLeft: 108,
    laneRight: 372,
    sideX: { left: 54, right: 426 },
    propYMin: 260,
    propYMax: 560,
    muzzleY: 746,
    laneHintTop: 132
  };

  /** 中心点 → 外接框 */
  function boxAt(key, x, y, scale) {
    var u = UNIT[key] || UNIT.monster;
    var s = scale || 1;
    return { x: x, y: y, w: u.w * s, h: u.h * s, key: key };
  }

  function hitOf(key) {
    return (UNIT[key] || UNIT.monster).hit;
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  /** 圆与圆相交（逻辑层唯一碰撞判定） */
  function circleHit(ax, ay, ar, bx, by, br) {
    var dx = ax - bx;
    var dy = ay - by;
    var rr = ar + br;
    return dx * dx + dy * dy <= rr * rr;
  }

  /** 暴露给测试：完整规格表 */
  function specTable() {
    return Object.keys(UNIT).map(function (key) {
      return {
        key: key,
        w: UNIT[key].w,
        h: UNIT[key].h,
        hit: UNIT[key].hit,
        spriteW: SPRITE[key].w,
        spriteH: SPRITE[key].h
      };
    });
  }

  return {
    W: W,
    H: H,
    UNIT: UNIT,
    SPRITE: SPRITE,
    SPRITE_SCALE: SPRITE_SCALE,
    LAYOUT: LAYOUT,
    boxAt: boxAt,
    hitOf: hitOf,
    clamp: clamp,
    circleHit: circleHit,
    specTable: specTable
  };
}));
