/**
 * 战斗与波次模拟（纯逻辑，固定 1/60 步长，可 headless 运行）。
 * 视图层只读取公开状态 + 消费 events，不反向修改战斗。
 *
 * 怪物抵达结界后不再消失，而是停在环上按 attackInterval 反复冲撞篝火；
 * 被命中会被击退（精英/首领抗性更高），击退后需要重新走近。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./config'), require('./rng'), require('./board'), require('./hero')
    );
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Battle = factory(
      root.EmberWatch.Config, root.EmberWatch.Rng, root.EmberWatch.Board, root.EmberWatch.Hero
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (C, Rng, Board, Hero) {
  'use strict';

  var STEP = 1 / 60;

  function cellWorldPos(index) {
    var col = index % C.GRID;
    var row = Math.floor(index / C.GRID);
    return { x: col - 1, y: row - 1 };
  }

  function Battle(options) {
    options = options || {};
    this.seed = (options.seed === undefined || options.seed === null)
      ? (Date.now() >>> 0)
      : (options.seed >>> 0);
    this.rng = new Rng(this.seed);
    this.board = new Board();
    this.hero = new Hero();
    this.events = [];
    this.reset();
  }

  Battle.prototype.reset = function () {
    this.board.reset();
    this.hero.reset();
    this.coins = C.START_COINS;
    this.baseHp = C.BASE_HP;
    this.maxHp = C.BASE_HP;
    this.wave = 1;
    this.state = 'prep';           // prep | fighting | victory | defeat
    this.phaseTimer = C.PREP_FIRST;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.spawnInterval = C.SPAWN_INTERVAL;
    this.waveTotal = C.waveSize(1);
    this.enemies = [];
    this.projectiles = [];
    this.kills = 0;
    this.eliteKills = 0;
    this.bossKills = 0;
    this.waveCleared = 0;
    this.buyCount = 0;
    this.elapsed = 0;
    this.acc = 0;
    this.slowTimer = 0;
    this.hornCooldown = 0;
    this.damageDealt = 0;
    this.healed = 0;
    this.leaks = 0;
    this.campfireHits = 0;
    this.nextEnemyId = 1;
    this.events.length = 0;
  };

  Battle.prototype.isTerminal = function () {
    return this.state === 'victory' || this.state === 'defeat';
  };

  Battle.prototype.buyCost = function () {
    return C.buyCost(this.buyCount);
  };

  Battle.prototype.waveRemaining = function () {
    return this.spawnQueue.length + this.enemies.length;
  };

  Battle.prototype.waveProgress = function () {
    if (!this.waveTotal) return 0;
    return C.clamp(1 - this.waveRemaining() / this.waveTotal, 0, 1);
  };

  Battle.prototype.update = function (dt) {
    if (this.isTerminal()) return;
    if (!(dt > 0)) return;
    this.acc += Math.min(dt, 0.25);
    var guard = 0;
    while (this.acc >= STEP && guard < 64) {
      this.acc -= STEP;
      this.step(STEP);
      guard++;
      if (this.isTerminal()) break;
    }
  };

  Battle.prototype.step = function (dt) {
    this.elapsed += dt;
    if (this.hornCooldown > 0) this.hornCooldown = Math.max(0, this.hornCooldown - dt);
    if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);

    if (this.state === 'prep') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) this.startWave();
    }

    if (this.state === 'fighting') {
      this.spawnTimer -= dt;
      var guard = 0;
      var burst = this.wave >= 5 ? 3 : (this.wave >= 3 ? 2 : 1);
      while (this.spawnTimer <= 0 && this.spawnQueue.length > 0 && guard < 40) {
        for (var b = 0; b < burst && this.spawnQueue.length > 0; b++) {
          this.spawnEnemy(this.spawnQueue.shift());
        }
        this.spawnTimer += this.spawnInterval;
        guard++;
      }
    }

    this.updateEnemies(dt);
    if (this.isTerminal()) return;
    this.updateTowers(dt);
    this.updateProjectiles(dt);
    if (this.isTerminal()) return;

    // 守夜人巡逻（纯表现，不改变战斗数值），进入格子时产出事件
    var heroEvents = this.hero.update(dt, { enemies: this.enemies, board: this.board });
    for (var h = 0; h < heroEvents.length; h++) this.events.push(heroEvents[h]);

    if (this.state === 'fighting' && this.spawnQueue.length === 0 && this.enemies.length === 0) {
      this.clearWave();
    }
  };

  Battle.prototype.startWave = function () {
    this.state = 'fighting';
    this.spawnQueue = C.buildWave(this.wave, this.rng);
    this.waveTotal = this.spawnQueue.length;
    this.spawnTimer = 0;
    this.spawnInterval = Math.max(0.5, C.SPAWN_INTERVAL - (this.wave - 1) * 0.05);
    this.events.push({ t: 'waveStart', wave: this.wave, total: this.waveTotal });
  };

  Battle.prototype.spawnEnemy = function (type) {
    var stats = C.enemyStats(type, this.wave);
    var angle = this.rng.range(0, Math.PI * 2);
    var x = Math.cos(angle) * C.SPAWN_RX;
    var y = Math.sin(angle) * C.SPAWN_RY;
    var enemy = {
      id: this.nextEnemyId++,
      type: type,
      name: stats.name,
      tier: stats.tier,
      x: x,
      y: y,
      hp: stats.hp,
      maxHp: stats.hp,
      speed: stats.speed,
      damage: stats.damage,
      attackInterval: stats.attackInterval,
      standoff: stats.standoff,
      knockResist: stats.knockResist,
      radius: stats.radius,
      reward: stats.reward,
      color: stats.color,
      state: 'march',        // march | attack
      atkTimer: 0,
      atkAnim: 0,
      knockAnim: 0,
      burnTimer: C.CAMPFIRE_BURN_INTERVAL,
      walk: 0,
      alive: true
    };
    this.enemies.push(enemy);
    this.events.push({
      t: 'spawn', x: x, y: y, type: type, tier: stats.tier, id: enemy.id
    });
    return enemy;
  };

  Battle.prototype.updateEnemies = function (dt) {
    var slowFactor = this.slowTimer > 0 ? C.HORN_SLOW_FACTOR : 1;
    for (var i = this.enemies.length - 1; i >= 0; i--) {
      var e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }
      if (e.atkAnim > 0) e.atkAnim = Math.max(0, e.atkAnim - dt);
      if (e.knockAnim > 0) e.knockAnim = Math.max(0, e.knockAnim - dt);

      var stopRadius = C.LEAK_RADIUS + (e.standoff || 0);
      var ringDist = Math.max(Math.abs(e.x), Math.abs(e.y));

      // 已抵达结界：停在环上，按攻击间隔反复冲撞篝火
      if (ringDist <= stopRadius + 0.0001) {
        if (e.state !== 'attack') {
          e.state = 'attack';
          if (Math.abs(e.x) >= Math.abs(e.y)) {
            e.x = (e.x < 0 ? -1 : 1) * stopRadius;
          } else {
            e.y = (e.y < 0 ? -1 : 1) * stopRadius;
          }
          e.atkTimer = e.attackInterval;
        }
        e.atkTimer -= dt;
        if (e.atkTimer <= 0) {
          this.attackCampfire(e);
          e.atkTimer += e.attackInterval;
          if (this.isTerminal()) return;
        }
        // 贴脸怪物会被篝火反灼：避免远程怪站在塔的射程外永久僵持
        e.burnTimer -= dt;
        if (e.burnTimer <= 0) {
          e.burnTimer += C.CAMPFIRE_BURN_INTERVAL;
          this.hitEnemy(e, C.CAMPFIRE_BURN_DAMAGE, 'ember');
          if (!e.alive || this.isTerminal()) continue;
        }
        continue;
      }

      e.state = 'march';
      var dist = Math.sqrt(e.x * e.x + e.y * e.y) || 1;
      var step = e.speed * slowFactor * dt;
      e.x -= (e.x / dist) * step;
      e.y -= (e.y / dist) * step;
      e.walk += step;
    }
  };

  /** 怪物冲撞篝火：扣耐久、震屏/火花由渲染层根据事件表现 */
  Battle.prototype.attackCampfire = function (e) {
    this.baseHp = Math.max(0, this.baseHp - e.damage);
    this.leaks++;
    this.campfireHits++;
    e.atkAnim = 0.34;
    this.events.push({
      t: 'campfireHit',
      x: e.x, y: e.y,
      damage: e.damage,
      type: e.type,
      tier: e.tier,
      id: e.id,
      hp: this.baseHp
    });
    if (this.baseHp <= 0) {
      this.state = 'defeat';
      this.events.push({ t: 'defeat', score: this.getScore(), wave: this.wave });
    }
  };

  Battle.prototype.updateTowers = function (dt) {
    var list = this.board.items();
    for (var i = 0; i < list.length; i++) {
      var item = list[i].item;
      var index = list[i].index;
      var stats = C.itemStats(item.type, item.level);
      item.cd = Math.max(0, (item.cd || 0) - dt);
      if (item.cd > 0) continue;

      if (stats.kind === 'heal') {
        if (this.baseHp < this.maxHp) {
          var amount = Math.min(stats.heal, this.maxHp - this.baseHp);
          this.baseHp += amount;
          this.healed += amount;
          item.cd = stats.cooldown;
          this.events.push({ t: 'heal', x: 0, y: 0, amount: amount, index: index });
        }
        continue;
      }

      if (stats.kind === 'aoe') {
        var inRange = [];
        for (var k = 0; k < this.enemies.length; k++) {
          var e = this.enemies[k];
          if (!e.alive) continue;
          if (Math.sqrt(e.x * e.x + e.y * e.y) <= stats.radius) inRange.push(e);
        }
        if (inRange.length > 0) {
          for (var m = 0; m < inRange.length; m++) this.hitEnemy(inRange[m], stats.damage, 'flame');
          item.cd = stats.cooldown;
          this.events.push({ t: 'flame', x: 0, y: 0, radius: stats.radius, index: index });
        }
        continue;
      }

      var origin = cellWorldPos(index);
      var targets = this.findTargets(origin.x, origin.y, stats.range, stats.shots);
      if (targets.length > 0) {
        for (var s = 0; s < targets.length; s++) {
          var target = targets[s];
          this.projectiles.push({
            x: origin.x,
            y: origin.y,
            target: target,
            tx: target.x,
            ty: target.y,
            speed: stats.projectileSpeed,
            damage: stats.damage,
            kind: item.type,
            life: 3
          });
        }
        item.cd = stats.cooldown;
        this.events.push({
          t: 'shoot', x: origin.x, y: origin.y, kind: item.type, index: index,
          angle: Math.atan2(targets[0].y - origin.y, targets[0].x - origin.x),
          shots: targets.length
        });
      }
    }
  };

  Battle.prototype.findTargets = function (x, y, range, count) {
    var candidates = [];
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.alive) continue;
      var d = Math.sqrt((e.x - x) * (e.x - x) + (e.y - y) * (e.y - y));
      if (d <= range) candidates.push({ enemy: e, d: d });
    }
    candidates.sort(function (a, b) { return a.d - b.d; });
    var result = [];
    for (var j = 0; j < candidates.length && result.length < Math.max(1, count); j++) {
      result.push(candidates[j].enemy);
    }
    if (result.length === 0) return result;
    while (result.length < Math.max(1, count)) result.push(result[0]);
    return result;
  };

  Battle.prototype.updateProjectiles = function (dt) {
    for (var i = this.projectiles.length - 1; i >= 0; i--) {
      var p = this.projectiles[i];
      p.life -= dt;
      if (p.target && p.target.alive) {
        p.tx = p.target.x;
        p.ty = p.target.y;
      }
      var dx = p.tx - p.x;
      var dy = p.ty - p.y;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var step = p.speed * dt;
      if (dist <= Math.max(step, 0.12)) {
        if (p.target && p.target.alive) this.hitEnemy(p.target, p.damage, p.kind);
        this.projectiles.splice(i, 1);
        continue;
      }
      p.x += (dx / dist) * step;
      p.y += (dy / dist) * step;
      if (p.life <= 0) this.projectiles.splice(i, 1);
    }
  };

  Battle.prototype.hitEnemy = function (e, amount, kind) {
    if (!e.alive) return;
    var real = Math.min(amount, e.hp);
    e.hp -= amount;
    this.damageDealt += real;

    // 击退：沿远离篝火的方向推开，精英/首领抗性更高
    var push = (C.KNOCKBACK[kind] || 0) * (1 - (e.knockResist || 0));
    var len = Math.sqrt(e.x * e.x + e.y * e.y) || 1;
    if (push > 0.001) {
      e.x += (e.x / len) * push;
      e.y += (e.y / len) * push;
      e.knockAnim = 0.22;
    }

    this.events.push({
      t: 'hit', x: e.x, y: e.y, amount: Math.round(real), kind: kind, id: e.id,
      tier: e.tier, knock: push, angle: Math.atan2(e.y, e.x)
    });

    if (e.hp <= 0) {
      e.alive = false;
      this.kills++;
      if (e.tier === 'elite') this.eliteKills++;
      if (e.tier === 'boss') this.bossKills++;
      this.coins += e.reward;
      this.events.push({
        t: 'kill', x: e.x, y: e.y, type: e.type, tier: e.tier,
        reward: e.reward, id: e.id
      });
    }
  };

  Battle.prototype.clearWave = function () {
    var bonus = 4 + this.wave * 2;
    this.coins += bonus;
    this.waveCleared = this.wave;
    this.events.push({ t: 'waveClear', wave: this.wave, bonus: bonus });
    if (this.wave >= C.TOTAL_WAVES) {
      this.state = 'victory';
      this.events.push({ t: 'victory', score: this.getScore(), wave: this.wave });
      return;
    }
    this.wave += 1;
    this.state = 'prep';
    this.phaseTimer = C.PREP_TIME;
    this.waveTotal = C.waveSize(this.wave);
    this.events.push({ t: 'prep', wave: this.wave, seconds: C.PREP_TIME });
  };

  Battle.prototype.buy = function (index) {
    if (this.isTerminal()) return { ok: false, reason: 'ended' };
    if (!this.board.inBounds(index)) return { ok: false, reason: 'invalid' };
    if (this.board.isCampfire(index)) return { ok: false, reason: 'campfire' };
    if (this.board.at(index)) return { ok: false, reason: 'occupied' };
    var cost = this.buyCost();
    if (this.coins < cost) {
      this.events.push({ t: 'reject', reason: 'coins', cost: cost });
      return { ok: false, reason: 'coins', cost: cost };
    }
    var type = C.ITEM_ORDER[this.rng.int(C.ITEM_ORDER.length)];
    var item = this.board.createItem(type, 1);
    item.cd = 0.25;
    this.board.place(index, item);
    this.coins -= cost;
    this.buyCount += 1;
    this.events.push({
      t: 'buy', index: index, type: type, level: 1, cost: cost
    });
    return { ok: true, item: item, cost: cost, type: type };
  };

  Battle.prototype.merge = function (from, to) {
    if (this.isTerminal()) return { ok: false, reason: 'ended' };
    var result = this.board.merge(from, to);
    if (!result.ok) {
      this.events.push({ t: 'reject', reason: result.reason });
      return result;
    }
    this.events.push({
      t: 'merge', from: from, to: to, type: result.type, level: result.level
    });
    return result;
  };

  Battle.prototype.move = function (from, to) {
    if (this.isTerminal()) return { ok: false, reason: 'ended' };
    var result = this.board.move(from, to);
    if (result.ok) {
      this.events.push({ t: 'move', from: from, to: to, swapped: !!result.swapped });
    } else {
      this.events.push({ t: 'reject', reason: result.reason });
    }
    return result;
  };

  Battle.prototype.useHorn = function () {
    if (this.isTerminal()) return { ok: false, reason: 'ended' };
    if (this.hornCooldown > 0) {
      this.events.push({ t: 'reject', reason: 'horn' });
      return { ok: false, reason: 'cooldown', remaining: this.hornCooldown };
    }
    this.hornCooldown = C.HORN_COOLDOWN;
    this.slowTimer = C.HORN_SLOW_TIME;
    this.events.push({ t: 'horn', seconds: C.HORN_SLOW_TIME });
    return { ok: true };
  };

  /** 当前场上最高档位的怪物（渲染层用于首领血条） */
  Battle.prototype.boss = function () {
    var best = null;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.alive || e.tier !== 'boss') continue;
      if (!best || e.hp > best.hp) best = e;
    }
    return best;
  };

  Battle.prototype.getScore = function () {
    return this.kills * 10
      + this.eliteKills * 15
      + this.bossKills * 80
      + this.waveCleared * 150
      + Math.round(this.baseHp * 4)
      + (this.state === 'victory' ? 600 : 0);
  };

  Battle.prototype.getSummary = function () {
    return {
      score: this.getScore(),
      victory: this.state === 'victory',
      defeat: this.state === 'defeat',
      waveReached: this.wave,
      wavesCleared: this.waveCleared,
      kills: this.kills,
      eliteKills: this.eliteKills,
      bossKills: this.bossKills,
      baseHp: this.baseHp,
      maxHp: this.maxHp,
      campfireHits: this.campfireHits,
      elapsed: this.elapsed,
      seed: this.seed
    };
  };

  Battle.prototype.drainEvents = function () {
    var out = this.events.slice();
    this.events.length = 0;
    return out;
  };

  Battle.STEP = STEP;
  Battle.cellWorldPos = cellWorldPos;
  return Battle;
}));
