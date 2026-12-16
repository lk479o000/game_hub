/**
 * 增益结算：只改数值状态，不碰渲染。
 * 左侧广度（弹道/射速/减速），右侧深度（倍击/暴击/穿透）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Buffs = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function cap(value, max) {
    return value > max ? max : value;
  }

  /** 应用一次增益（可重复拾取叠加） */
  function apply(state, id, Config) {
    var spec = Config.BUFFS[id];
    if (!spec) return null;
    state.stacks[id] = Math.min(spec.max, (state.stacks[id] || 0) + 1);
    if (id === 'bei') {
      var until = state.time + 8;
      state.doubleUntil = Math.max(state.doubleUntil || 0, until);
    }
    state.buffLog.push({ id: id, at: state.time });
    if (state.buffLog.length > 60) state.buffLog.shift();
    return spec;
  }

  /** 当前生效数值（渲染 HUD、测试断言都用它） */
  function stats(state, Config) {
    var B = Config.BATTLE;
    var s = state.stacks;
    var interval = B.baseInterval * Math.pow(0.86, s.ji || 0);
    return {
      damage: B.baseDamage,
      damageMul: (state.doubleUntil && state.time < state.doubleUntil) ? 2 : 1,
      interval: Math.max(B.fireIntervalMin, interval),
      bullets: Math.min(B.maxBullets, B.baseBullets + (s.fen || 0)),
      crit: Math.min(B.critMax, B.critBase + 0.08 * (s.bao || 0)),
      critMult: B.critMult,
      pierce: Math.min(B.pierceMax, s.po || 0),
      slowPct: Math.min(0.55, 0.18 * (s.han || 0)),
      slowDur: 1.4,
      dps: (function () {
        var per = B.baseDamage * ((state.doubleUntil && state.time < state.doubleUntil) ? 2 : 1);
        var critAvg = 1 + Math.min(B.critMax, B.critBase + 0.08 * (s.bao || 0)) * (B.critMult - 1);
        var shotsPerSec = 1 / Math.max(B.fireIntervalMin, interval);
        return per * Math.min(B.maxBullets, B.baseBullets + (s.fen || 0)) * critAvg * shotsPerSec;
      })()
    };
  }

  /** 倍击剩余秒数（HUD 用） */
  function doubleLeft(state) {
    return Math.max(0, (state.doubleUntil || 0) - state.time);
  }

  function capOf(id, Config) {
    return Config.BUFFS[id] ? Config.BUFFS[id].max : 0;
  }

  return { apply: apply, stats: stats, doubleLeft: doubleLeft, capOf: capOf };
}));
