/**
 * 守夜人巡逻（纯逻辑）：沿 3×3 棋盘外圈顺时针走动。
 * 进入某个外格的瞬间判定反应：怪物相邻 > 该格有符印 > 篝火取暖。
 * 只在「进入格子」时产出事件，不做逐帧触发；渲染层读取公开状态做动画。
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

  var GRID = C.GRID;

  function cellCenter(index) {
    return {
      x: (index % GRID) - 1,
      y: Math.floor(index / GRID) - 1
    };
  }

  /**
   * 巡逻点 = 结界（棋盘外方环）外侧的一圈，按格子的方向投影。
   * 这样主角走在敌人外围的巡逻线上，不会压住棋盘里的符印。
   */
  function patrolPoint(index) {
    var c = cellCenter(index);
    var out = C.LEAK_RADIUS + (C.HERO.margin || 0.3);
    return {
      x: c.x === 0 ? 0 : (c.x > 0 ? out : -out),
      y: c.y === 0 ? 0 : (c.y > 0 ? out : -out)
    };
  }

  function Hero() {
    this.reset();
  }

  Hero.prototype.reset = function () {
    var path = C.HERO.path;
    this.path = path;
    this.pathPos = 0;                       // 当前走向 path 的哪一段
    this.index = path[0];                   // 最近一次进入的格子
    this.from = patrolPoint(path[0]);
    this.to = patrolPoint(path[1 % path.length]);
    this.x = this.from.x;
    this.y = this.from.y;
    this.t = 0;
    this.moving = false;
    this.pauseTimer = 0;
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
      var center = cellCenter(this.index);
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
    this.reactionTimer = C.HERO.pause + 0.24;
    events.push({
      t: 'heroEnter',
      index: this.index,
      x: this.x,
      y: this.y,
      reaction: this.reaction,
      reactionInfo: this.reactionInfo
    });
  };

  /** 推进巡逻；返回本帧产生的事件（进入格子 / 脚步） */
  Hero.prototype.update = function (dt, ctx) {
    var events = [];
    if (!(dt > 0)) return events;

    if (this.reactionTimer > 0) this.reactionTimer = Math.max(0, this.reactionTimer - dt);

    if (this.startPending) {
      this.startPending = false;
      this.enterCell(ctx, events);
      this.pauseTimer = C.HERO.pause;
      return events;
    }

    if (this.pauseTimer > 0) {
      this.pauseTimer = Math.max(0, this.pauseTimer - dt);
      this.moving = false;
      if (this.pauseTimer === 0) {
        this.pathPos = (this.pathPos + 1) % this.path.length;
        this.index = this.path[this.pathPos];
        this.from = { x: this.x, y: this.y };
        this.to = patrolPoint(this.index);
        this.moving = true;
        this.walk = 0;
        this.stepAcc = 0;
        var dir = this.dirTo(this.to.x, this.to.y);
        this.facingAngle = dir.angle;
        this.facing = dir.x < -0.05 ? -1 : 1;
      }
      return events;
    }

    this.moving = true;
    var dx = this.to.x - this.x;
    var dy = this.to.y - this.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var move = C.HERO.speed * dt;

    if (dist <= move || dist < 0.0001) {
      this.x = this.to.x;
      this.y = this.to.y;
      this.walk += dist;
      this.enterCell(ctx, events);
      this.pauseTimer = C.HERO.pause;
      this.moving = false;
      return events;
    }

    var nx = dx / dist;
    var ny = dy / dist;
    this.x += nx * move;
    this.y += ny * move;
    this.walk += move;
    this.facingAngle = Math.atan2(ny, nx);
    this.facing = nx < -0.05 ? -1 : 1;

    this.stepAcc += move;
    if (this.stepAcc >= C.HERO.stepEvery) {
      this.stepAcc -= C.HERO.stepEvery;
      this.foot = this.foot ? 0 : 1;
      events.push({ t: 'heroStep', x: this.x, y: this.y, foot: this.foot });
    }

    return events;
  };

  Hero.cellCenter = cellCenter;
  Hero.patrolPoint = patrolPoint;
  return Hero;
}));
