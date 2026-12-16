/**
 * 轻量对象池：子弹 / 怪物 / 粒子 / 飘字共用。
 * 只做 acquire / release，统计 created / reused，便于性能报告与测试。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Pool = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function Pool(factory, reset, capacity) {
    this.factory = factory;
    this.reset = reset || function () {};
    this.capacity = capacity || 400;
    this.free = [];
    this.active = 0;
    this.created = 0;
    this.reused = 0;
    this.peak = 0;
  }

  Pool.prototype.acquire = function () {
    var obj = this.free.pop();
    if (obj) {
      this.reused++;
    } else {
      obj = this.factory();
      this.created++;
    }
    this.active++;
    if (this.active > this.peak) this.peak = this.active;
    return obj;
  };

  Pool.prototype.release = function (obj) {
    if (!obj) return;
    this.active = Math.max(0, this.active - 1);
    if (this.free.length >= this.capacity) return;
    this.reset(obj);
    this.free.push(obj);
  };

  Pool.prototype.stats = function () {
    return {
      active: this.active, free: this.free.length, created: this.created,
      reused: this.reused, peak: this.peak
    };
  };

  return Pool;
}));
