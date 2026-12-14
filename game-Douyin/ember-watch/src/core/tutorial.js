/**
 * 第一关分步引导（纯规则）：买 → 放 → 合 → 开始波次 → 踩符充能。
 *
 * 关键步骤门控：合成完成前「开始波次」不可用；可以随时跳过。
 * 只出现一次：调用方把 serialize(state) 写进存档，之后 shouldShow() 返回 false。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Tutorial = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var STEPS = [
    {
      id: 'buy', event: 'select',
      title: '① 买', text: '点商店里的「守夜矛」，先选中它'
    },
    {
      id: 'place', event: 'place',
      title: '② 放', text: '点亮的空格，把符印放上去'
    },
    {
      id: 'merge', event: 'merge',
      title: '③ 合', text: '再买一枚守夜矛，拖到已有符印上合成 2 阶'
    },
    {
      id: 'start', event: 'start',
      title: '④ 开波', text: '点「开始波次」，夜袭才会来'
    },
    {
      id: 'charge', event: 'charge',
      title: '⑤ 充能', text: '守夜人踩过符印格就会充能，充满自动攻击'
    }
  ];

  var START_STEP = 3;

  function stepIndexOf(id) {
    for (var i = 0; i < STEPS.length; i++) {
      if (STEPS[i].id === id) return i;
    }
    return -1;
  }

  function create() {
    return { index: 0, done: false, skipped: false };
  }

  function current(state) {
    if (!state || state.done) return null;
    return STEPS[state.index] || null;
  }

  /** 是否允许开始波次：合成步骤完成后才解锁（跳过引导也算完成） */
  function canStartWave(state) {
    if (!state || state.done) return true;
    return state.index >= START_STEP;
  }

  /**
   * 推进引导：只接受当前步骤对应的事件，乱序事件不会跳步。
   * 返回 { changed, state, completed }
   */
  function advance(state, event) {
    var result = { changed: false, state: state, completed: false };
    if (!state || state.done) return result;
    var step = STEPS[state.index];
    if (!step || step.event !== event) return result;
    state.index += 1;
    result.changed = true;
    if (state.index >= STEPS.length) {
      state.index = STEPS.length - 1;
      state.done = true;
      result.completed = true;
    }
    return result;
  }

  function skip(state) {
    if (!state) return state;
    state.done = true;
    state.skipped = true;
    return state;
  }

  /** 存档里是 '1' 表示已经走完/跳过，之后不再出现 */
  function shouldShow(raw) {
    return String(raw || '') !== '1';
  }

  function serialize(state) {
    return state && state.done ? '1' : '0';
  }

  return {
    STEPS: STEPS,
    START_STEP: START_STEP,
    stepIndexOf: stepIndexOf,
    create: create,
    current: current,
    canStartWave: canStartWave,
    advance: advance,
    skip: skip,
    shouldShow: shouldShow,
    serialize: serialize
  };
}));
