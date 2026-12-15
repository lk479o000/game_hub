/**
 * 守夜人巡逻（纯逻辑）：沿当前棋盘布局的巡逻环（LAYOUTS.patrol）连续走动。
 * 走的是格子中心，因此会「踏上」符印格；只有进入格子的事件会触发反应与充能。
 *
 * 移动是**连续**的：到达格心不再停顿，剩余位移直接带入下一段；
 * 渲染层用 prevX/prevY + battle.alpha 做插值，保证 60Hz 逻辑在高刷/掉帧下都不跳格。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config'));
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Hero = factory(root.EmberWatch.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  /** 格子中心的世界坐标（以篝火格为原点，因此不同布局都通用） */
  function cellCenter(index, layout) {
    return C.worldOf(index, C.layoutOf(layout));
  }

  function Hero(layout) {
    this.layout = C.layoutOf(layout);
    this.reset(this.layout);
  }

  Hero.prototype.reset = function (layout) {
    if (layout) this.layout = C.layoutOf(layout);
    var path = this.layout.patrol;
    if (!path.length) path = [this.layout.placeable[0]];
    this.path = path;
    this.pathPos = 0;                       // 当前走向 path 的哪一段
    // 守夜人只走棋盘格：起点若被写成篝火格（旧数据）直接跳过去
    var start = 0;
    while (start < path.length && path[start] === this.layout.campfire) start++;
    this.pathPos = start % path.length;
    this.index = path[this.pathPos];         // 最近一次进入的格子
    this.from = cellCenter(path[this.pathPos], this.layout);
    this.to = cellCenter(path[(this.pathPos + 1) % path.length], this.layout);
    this.x = this.from.x;
    this.y = this.from.y;
    this.prevX = this.x;                    // 上一逻辑步的位置（渲染插值用）
    this.prevY = this.y;
    this.moving = false;
    this.walk = 0;
    this.stepAcc = 0;
    this.foot = 0;
    this.facing = 1;                        // 渲染用的朝向：1 右 / -1 左
    this.facingAngle = Math.PI / 2;
    this.reaction = null;                   // 'monster' | 'sigil' | 'campfire'
    this.reactionTimer = 0;
    this.reactionInfo = null;
    this.entries = 0;
    this.lastEnter = -1;
    this.startPending = true;
    this.speedScale = 1;                    // 疾行铃（被 battle 设置）
    this.holdTimer = 0;                     // 调试/引导时暂停巡逻
  };

  Hero.prototype.dirTo = function (x, y) {
    var dx = x - this.x;
    var dy = y - this.y;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < 0.0001) return { x: 0, y: 1, angle: Math.PI / 2 };
    return { x: dx / len, y: dy / len, angle: Math.atan2(dy, dx) };
  };

  /**
   * 判定进入格子时的反应。
   * 优先级：怪物相邻 > 该格有符印 > 篝火。
   */
  Hero.prototype.resolveReaction = function (ctx) {
    var enemies = (ctx && ctx.enemies) || [];
    var best = null;
    var bestDist = C.HERO.reactRange;
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (!e || !e.alive) continue;
      var dx = e.x - this.x;
      var dy = e.y - this.y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d <= bestDist) {
        bestDist = d;
        best = e;
      }
    }
    if (best) {
      var dir = this.dirTo(best.x, best.y);
      this.facingAngle = dir.angle;
      this.facing = dir.x < -0.05 ? -1 : 1;
      return { kind: 'monster', enemyId: best.id, enemyType: best.type, tier: best.tier || 'normal' };
    }

    var board = ctx && ctx.board;
    var item = board ? board.at(this.index) : null;
    if (item) {
      var center = cellCenter(this.index, this.layout);
      var toItem = this.dirTo(center.x, center.y);
      this.facingAngle = toItem.angle;
      this.facing = toItem.x < -0.05 ? -1 : 1;
      return { kind: 'sigil', type: item.type, level: item.level };
    }

    var toFire = this.dirTo(0, 0);
    this.facingAngle = toFire.angle;
    this.facing = toFire.x < -0.05 ? -1 : 1;
    return { kind: 'campfire' };
  };

  Hero.prototype.enterCell = function (ctx, events) {
    this.entries++;
    this.lastEnter = this.index;
    this.reactionInfo = this.resolveReaction(ctx);
    this.reaction = this.reactionInfo.kind;
    this.reactionTimer = C.HERO.reactionTime;
    events.push({
      t: 'heroEnter',
      index: this.index,
      x: this.x,
      y: this.y,
      reaction: this.reaction,
      reactionInfo: this.reactionInfo
    });
  };

  /** 走向路径上的下一格（不做任何停顿） */
  Hero.prototype.advance = function () {
    // 防御：巡逻数据里若残留篝火格，跳过它（英雄绝不踏入火中）
    var guard = 0;
    do {
      this.pathPos = (this.pathPos + 1) % this.path.length;
      guard++;
    } while (this.path[this.pathPos] === this.layout.campfire && guard <= this.path.length);
    this.index = this.path[this.pathPos];
    this.from = { x: this.x, y: this.y };
    this.to = cellCenter(this.index, this.layout);
    var dir = this.dirTo(this.to.x, this.to.y);
    this.facingAngle = dir.angle;
    this.facing = dir.x < -0.05 ? -1 : 1;
    this.moving = true;
  };

  /** 推进巡逻；返回本帧产生的事件（进入格子 / 脚步） */
  Hero.prototype.update = function (dt, ctx) {
    var events = [];
    if (!(dt > 0)) return events;

    this.prevX = this.x;
    this.prevY = this.y;
    if (this.reactionTimer > 0) this.reactionTimer = Math.max(0, this.reactionTimer - dt);
    if (this.holdTimer > 0) {
      this.holdTimer = Math.max(0, this.holdTimer - dt);
      this.moving = false;
      return events;
    }

    if (this.startPending) {
      this.startPending = false;
      this.enterCell(ctx, events);
      this.advance();
    }

    var move = C.HERO.speed * (this.speedScale || 1) * dt;
    var moved = 0;
    var guard = 0;

    while (move > 0 && guard < 6) {
      var dx = this.to.x - this.x;
      var dy = this.to.y - this.y;
      var dist = Math.sqrt(dx * dx + dy * dy);

      if (dist > move) {
        var nx = dx / dist;
        var ny = dy / dist;
        this.x += nx * move;
        this.y += ny * move;
        this.walk += move;
        moved += move;
        this.facingAngle = Math.atan2(ny, nx);
        this.facing = nx < -0.05 ? -1 : 1;
        move = 0;
        break;
      }

      // 到达格心：结算进入格子，并把剩余位移带进下一段（连续移动，不停顿）
      this.x = this.to.x;
      this.y = this.to.y;
      this.walk += dist;
      moved += dist;
      move -= dist;
      this.enterCell(ctx, events);
      this.advance();
      guard++;
    }

    this.moving = moved > 0;

    if (moved > 0) {
      this.stepAcc += moved;
      if (this.stepAcc >= C.HERO.stepEvery) {
        this.stepAcc -= C.HERO.stepEvery;
        this.foot = this.foot ? 0 : 1;
        events.push({ t: 'heroStep', x: this.x, y: this.y, foot: this.foot });
      }
    }

    return events;
  };

  Hero.cellCenter = cellCenter;
  Hero.patrolPoint = function (index, layout) { return cellCenter(index, layout); };
  return Hero;
}));
