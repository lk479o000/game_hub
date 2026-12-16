/**
 * 标准化贴图接口（为后续 AI 生图替换预留）。
 *
 * 约定：每张图必须严格等于 spec 里的像素尺寸（逻辑尺寸 ×2），锚点中心，
 * 透明背景。放到 assets/skins/{skin}/{key}.png 后在启动时打开 bitmap 开关即可
 * 替换矢量绘制；尺寸不符会被拒绝，保证三套皮肤与判定框始终一致。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../core/shapes.js'));
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Assets = factory(root.InkLanes.Shapes);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Shapes) {
  'use strict';

  var VARIANTS = {
    hero: { unit: 'hero', label: '英雄' },
    monster_bing: { unit: 'monster', label: '小怪·兵' },
    monster_yao: { unit: 'monster', label: '小怪·妖' },
    monster_gui: { unit: 'monster', label: '小怪·鬼' },
    elite: { unit: 'elite', label: '精英怪' },
    boss: { unit: 'boss', label: 'Boss' },
    prop_fen: { unit: 'prop', label: '左·分' },
    prop_ji: { unit: 'prop', label: '左·疾' },
    prop_han: { unit: 'prop', label: '左·寒' },
    prop_bei: { unit: 'prop', label: '右·倍' },
    prop_bao: { unit: 'prop', label: '右·暴' },
    prop_po: { unit: 'prop', label: '右·破' },
    bullet_base: { unit: 'bullet', label: '子弹·基础' },
    bullet_sword: { unit: 'bullet', label: '子弹·剑' },
    bullet_thunder: { unit: 'bullet', label: '子弹·雷' }
  };

  var manifest = [];
  Object.keys(VARIANTS).forEach(function (key) {
    var unit = VARIANTS[key].unit;
    manifest.push({
      key: key,
      unit: unit,
      label: VARIANTS[key].label,
      w: Shapes.SPRITE[unit].w,
      h: Shapes.SPRITE[unit].h,
      path: 'assets/skins/{skin}/' + key + '.png'
    });
  });

  function Assets() {
    this.enabled = false;
    this.images = {};
    this.loader = null;
    this.skinId = '';
  }

  Assets.prototype.configure = function (opts) {
    opts = opts || {};
    this.enabled = !!opts.enabled;
    this.loader = opts.loader || null;
  };

  Assets.prototype.prepare = function (skinId, done) {
    var self = this;
    this.skinId = skinId;
    if (!this.enabled || !this.loader) {
      if (done) done(false);
      return;
    }
    var pending = manifest.length;
    var any = false;
    manifest.forEach(function (item) {
      var src = item.path.replace('{skin}', skinId);
      self.loader(src, function (img) {
        if (img && img.width === item.w && img.height === item.h) {
          self.images[skinId + '/' + item.key] = img;
          any = true;
        }
        pending--;
        if (pending === 0 && done) done(any);
      }, item);
    });
  };

  Assets.prototype.get = function (skinId, key) {
    return this.images[skinId + '/' + key] || null;
  };

  /** 画标准贴图；尺寸不一致直接拒绝并返回 false（回退矢量皮肤） */
  Assets.prototype.draw = function (ctx, skinId, key, box) {
    if (!this.enabled) return false;
    var img = this.get(skinId, key);
    if (!img) return false;
    var spec = null;
    for (var i = 0; i < manifest.length; i++) if (manifest[i].key === key) spec = manifest[i];
    if (!spec || img.width !== spec.w || img.height !== spec.h) return false;
    ctx.drawImage(img, box.x - box.w / 2, box.y - box.h / 2, box.w, box.h);
    return true;
  };

  Assets.prototype.manifest = function () { return manifest.slice(); };

  var shared = new Assets();
  shared.Assets = Assets;
  return shared;
}));
