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
    // 计时器类：由 Battle.applyBuff 统一消费 spec 上的字段，这里只记日志
    state.buffLog.push({ id: id, at: state.time, cat: spec.cat || 'num' });
    if (state.buffLog.length > 60) state.buffLog.shift();
    return spec;
  }

  /** 当前生效数值（渲染 HUD、测试断言都用它） */
  function stats(state, Config) {
    var B = Config.BATTLE;
    var s = state.stacks;
    var meta = state.metaBonus || {};
    var perk = state.perkStats || {};
    var interval = B.baseInterval *
      Math.pow(0.86, s.ji || 0) * Math.pow(0.90, s.lian || 0) * (perk.intervalMul || 1);
    var bullets = Math.min(B.maxBullets + 2, B.baseBullets + (s.fen || 0) + (s.yuan || 0) + (perk.bullets || 0));
    var crit = Math.min(B.critMax, B.critBase + 0.08 * (s.bao || 0) + 0.03 * (s.yuan || 0) + (meta.crit || 0) + (perk.crit || 0));
    var critMult = B.critMult + 0.5 * (s.zhong || 0);
    var doubleActive = (state.doubleUntil && state.time < state.doubleUntil) ||
      (state.adDoubleUntil && state.time < state.adDoubleUntil);
    var damage = B.baseDamage + (meta.damage || 0) + (perk.damage || 0) + 2 * (s.ju || 0);
    return {
      damage: damage,
      damageMul: doubleActive ? 2 : 1,
      interval: Math.max(B.fireIntervalMin, interval),
      bullets: bullets,
      crit: crit,
      critMult: critMult,
      pierce: Math.min(B.pierceMax + 2, (s.po || 0) + (perk.pierce || 0)),
      bulletSpeedMul: 1 + 0.25 * (s.su || 0) + 0.10 * (s.lian || 0),
      slowPct: Math.min(0.55, 0.18 * (s.han || 0)),
      slowDur: 1.4,
      bossMul: (1 + 0.20 * (s.pofang || 0)) * (perk.bossMul || 1),
      dps: (function () {
        var per = damage * (doubleActive ? 2 : 1);
        var critAvg = 1 + crit * (critMult - 1);
        var shotsPerSec = 1 / Math.max(B.fireIntervalMin, interval);
        return per * bullets * critAvg * shotsPerSec;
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
