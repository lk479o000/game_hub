/**
 * 合成棋盘（数据驱动布局）：中心格为篝火，障碍格不可放置，不参与合成。
 * 只负责格子、道具与合成规则，不关心金币、战斗与渲染。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config'), require('./sigils'));
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Board = factory(root.EmberWatch.Config, root.EmberWatch.Sigils);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (C, Sigils) {
  'use strict';

  function Board(layout) {
    this.layout = C.layoutOf(layout);
    this.slots = [];
    this.nextUid = 1;
    this.reset();
  }

  Board.prototype.setLayout = function (layout) {
    var next = C.layoutOf(layout);
    if (this.layout && next.id === this.layout.id && this.slots.length === next.size) return;
    this.layout = next;
    this.reset();
  };

  Board.prototype.reset = function () {
    this.slots = [];
    for (var i = 0; i < this.layout.size; i++) this.slots.push(null);
    this.nextUid = 1;
  };

  Board.prototype.isCampfire = function (index) {
    return index === this.layout.campfire;
  };

  Board.prototype.isBlocked = function (index) {
    return !!this.layout.blockedMap[index];
  };

  Board.prototype.inBounds = function (index) {
    return typeof index === 'number' && index >= 0 && index < this.slots.length;
  };

  Board.prototype.isEmpty = function (index) {
    return this.inBounds(index) && !this.isCampfire(index)
      && !this.isBlocked(index) && this.slots[index] === null;
  };

  Board.prototype.at = function (index) {
    return this.inBounds(index) ? this.slots[index] : null;
  };

  Board.prototype.createItem = function (type, level) {
    return {
      uid: this.nextUid++,
      type: type,
      level: C.clamp(level || 1, 1, C.MAX_LEVEL),
      charge: 0
    };
  };

  Board.prototype.place = function (index, item) {
    if (!this.isEmpty(index)) return false;
    this.slots[index] = item;
    return true;
  };

  Board.prototype.remove = function (index) {
    var item = this.at(index);
    if (item) this.slots[index] = null;
    return item;
  };

  /**
   * 合成条件：两格都有道具、不是同一格、同类型、同等级、未满级。
   */
  Board.prototype.canMerge = function (from, to) {
    if (!this.inBounds(from) || !this.inBounds(to) || from === to) return false;
    if (this.isCampfire(from) || this.isCampfire(to)) return false;
    if (this.isBlocked(from) || this.isBlocked(to)) return false;
    var a = this.at(from);
    var b = this.at(to);
    if (!a || !b) return false;
    if (a.type !== b.type) return false;
    if (a.level !== b.level) return false;
    if (a.level >= C.MAX_LEVEL) return false;
    return true;
  };

  Board.prototype.merge = function (from, to) {
    if (!this.canMerge(from, to)) {
      var reason = 'invalid';
      var a = this.at(from);
      var b = this.at(to);
      if (this.isCampfire(from) || this.isCampfire(to)) reason = 'campfire';
      else if (this.isBlocked(from) || this.isBlocked(to)) reason = 'blocked';
      else if (!a || !b) reason = 'empty';
      else if (a.type !== b.type) reason = 'type';
      else if (a.level !== b.level) reason = 'level';
      else if (a.level >= C.MAX_LEVEL) reason = 'max';
      return { ok: false, reason: reason };
    }
    var source = this.slots[from];
    var target = this.slots[to];
    // 合成充能规则：按比例合并，上限 need-1（不会合成立刻开火，也不会无限叠加）
    var chargeFrom = [source.charge || 0, target.charge || 0];
    var mergedCharge = Sigils.mergeCharge(target.type, chargeFrom[0], chargeFrom[1]);
    target.level += 1;
    target.charge = mergedCharge;
    this.slots[from] = null;
    return {
      ok: true,
      type: target.type,
      level: target.level,
      charge: target.charge,
      chargeFrom: chargeFrom,
      from: from,
      to: to
    };
  };

  /** 拖到空格 = 移动；拖到有道具的格 = 交换位置 */
  Board.prototype.move = function (from, to) {
    if (!this.inBounds(from) || !this.inBounds(to) || from === to) {
      return { ok: false, reason: 'invalid' };
    }
    if (this.isCampfire(from) || this.isCampfire(to)) {
      return { ok: false, reason: 'campfire' };
    }
    if (this.isBlocked(from) || this.isBlocked(to)) {
      return { ok: false, reason: 'blocked' };
    }
    var a = this.at(from);
    if (!a) return { ok: false, reason: 'empty' };
    var b = this.at(to);
    this.slots[to] = a;
    this.slots[from] = b || null;
    return { ok: true, swapped: !!b };
  };

  Board.prototype.items = function () {
    var list = [];
    for (var i = 0; i < this.slots.length; i++) {
      if (this.slots[i]) list.push({ index: i, item: this.slots[i] });
    }
    return list;
  };

  Board.prototype.mergeablePairs = function () {
    var pairs = [];
    for (var i = 0; i < this.slots.length; i++) {
      for (var j = i + 1; j < this.slots.length; j++) {
        if (this.canMerge(i, j)) pairs.push([i, j]);
      }
    }
    return pairs;
  };

  /** 是否还有可继续合成的同类低阶道具（用于提示） */
  Board.prototype.hasMergeHint = function () {
    return this.mergeablePairs().length > 0;
  };

  return Board;
}));
