/**
 * 战斗与波次模拟（纯逻辑，固定 1/60 步长，可 headless 运行）。
 * 视图层只读取公开状态 + 消费 events，不反向修改战斗。
 *
 * 核心循环：
 *   守夜人在棋盘内圈巡逻 → 进入符印格 +1 充能 → 充满后符印攻击/生效 → 清空重新充能。
 * 疾行符充满后给守夜人加速，踩格变快，所有符印的充能一起加速（连锁）。
 *
 * 怪物抵达结界后不再消失，而是停在环上按 attackInterval 反复冲撞篝火；
 * 被命中会被击退（精英/首领抗性更高），击退后需要重新走近。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./config'), require('./rng'), require('./board'), require('./hero'), require('./sigils')
    );
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Battle = factory(
      root.EmberWatch.Config, root.EmberWatch.Rng,
      root.EmberWatch.Board, root.EmberWatch.Hero, root.EmberWatch.Sigils
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (C, Rng, Board, Hero, Sigils) {
  'use strict';

  var STEP = 1 / 60;

  // 携带符印的上场顺序：先四角再十字，视觉更对称
  var PLACE_ORDER = [0, 2, 6, 8, 1, 3, 5, 7];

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
    this.levelIndex = C.clamp(options.levelIndex || 0, 0, C.LEVELS.length - 1);
    this.loadout = options.loadout ? options.loadout.slice() : null;
    this.reset(this.levelIndex, this.loadout);
  }

  Battle.prototype.reset = function (levelIndex, loadout) {
    this.levelIndex = C.clamp(
      levelIndex === undefined ? this.levelIndex : levelIndex, 0, C.LEVELS.length - 1
    );
    this.level = C.LEVELS[this.levelIndex];
    this.totalWaves = this.level.waves.length;
    this.loadout = loadout && loadout.length
      ? loadout.slice()
      : Sigils.defaultLoadout(this.level);

    this.board.reset();
    this.hero.reset();
    this.coins = this.level.startCoins;
    this.baseHp = C.BASE_HP;
    this.maxHp = C.BASE_HP;
    this.wave = 1;
    this.state = 'prep';           // prep | fighting | victory | defeat
    this.phaseTimer = C.PREP_FIRST;
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.spawnInterval = C.SPAWN_INTERVAL;
    this.waveTotal = C.waveSize(this.levelIndex, 1);
    this.enemies = [];
    this.projectiles = [];
    this.kills = 0;
    this.eliteKills = 0;
    this.bossKills = 0;
    this.waveCleared = 0;
    this.buyCount = 0;
    this.spent = 0;
    this.bought = {};
    this.elapsed = 0;
    this.acc = 0;
    this.alpha = 0;
    this.slowTimer = 0;
    this.hornCooldown = 0;
    this.frostTimer = 0;
    this.frostFactor = 1;
    this.heroBuffTimer = 0;
    this.heroBuffScale = 1;
    this.charges = 0;              // 守夜人踩符印的总次数（统计/测试用）
    this.fires = 0;                // 符印充满开火的总次数
    this.damageDealt = 0;
    this.healed = 0;
    this.leaks = 0;
    this.campfireHits = 0;
    this.nextEnemyId = 1;
    this.introShown = {};
    this.events.length = 0;

    this.placeLoadout();
  };

  /** 把本关携带的符印摆上棋盘，并为本局首次出现的符印产出引导事件 */
  Battle.prototype.placeLoadout = function () {
    for (var i = 0; i < this.loadout.length && i < PLACE_ORDER.length; i++) {
      var type = this.loadout[i];
      if (!Sigils.isSigil(type)) continue;
      var index = PLACE_ORDER[i];
      if (!this.board.isEmpty(index)) continue;
      var item = this.board.createItem(type, 1);
      this.board.place(index, item);
      this.noteSigilIntro(type, index);
    }
  };

  Battle.prototype.noteSigilIntro = function (type, index) {
    if (this.introShown[type]) return;
    this.introShown[type] = true;
    this.events.push({ t: 'sigilIntro', type: type, index: index });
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

  Battle.prototype.typesOnBoard = function () {
    var items = this.board.items();
    var seen = {};
    var out = [];
    for (var i = 0; i < items.length; i++) {
      if (seen[items[i].item.type]) continue;
      seen[items[i].item.type] = true;
      out.push(items[i].item.type);
    }
    return out;
  };

  /** 本关的携带上限是否还允许再放一枚 type */
  Battle.prototype.buyBlockReason = function (type) {
    var items = this.board.items();
    if (items.length >= this.level.countLimit) return 'limitCount';
    var types = this.typesOnBoard();
    if (types.indexOf(type) < 0 && types.length >= this.level.typeLimit) return 'limitType';
    return null;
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
    // 渲染插值系数：0..1 表示「距离上一个逻辑步」的进度
    this.alpha = this.acc / STEP;
  };

  Battle.prototype.step = function (dt) {
    this.elapsed += dt;
    if (this.hornCooldown > 0) this.hornCooldown = Math.max(0, this.hornCooldown - dt);
    if (this.slowTimer > 0) this.slowTimer = Math.max(0, this.slowTimer - dt);
    if (this.frostTimer > 0) this.frostTimer = Math.max(0, this.frostTimer - dt);
    if (this.heroBuffTimer > 0) {
      this.heroBuffTimer = Math.max(0, this.heroBuffTimer - dt);
      if (this.heroBuffTimer === 0) this.heroBuffScale = 1;
    }
    this.hero.speedScale = this.heroBuffTimer > 0 ? this.heroBuffScale : 1;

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

    // 守夜人巡逻：进入格子时结算充能（本轮的核心循环）
    var heroEvents = this.hero.update(dt, { enemies: this.enemies, board: this.board });
    for (var h = 0; h < heroEvents.length; h++) {
      this.events.push(heroEvents[h]);
      if (heroEvents[h].t === 'heroEnter') this.onHeroEnter(heroEvents[h]);
    }
    if (this.isTerminal()) return;

    this.updateProjectiles(dt);

    if (this.state === 'fighting' && this.spawnQueue.length === 0 && this.enemies.length === 0) {
      this.clearWave();
    }
  };

  /** 守夜人踩上格子：有符印就 +1 充能，充满则开火并清空 */
  Battle.prototype.onHeroEnter = function (event) {
    var item = this.board.at(event.index);
    if (!item || this.board.isCampfire(event.index)) return;
    var stats = C.sigilStats(item.type, item.level);
    if (!stats) return;

    item.charge = Math.min(stats.need, (item.charge || 0) + 1);
    this.charges++;
    var full = item.charge >= stats.need;
    this.events.push({
      t: 'sigilCharge',
      index: event.index,
      type: item.type,
      charge: item.charge,
      need: stats.need,
      full: full
    });
    if (full) this.fireSigil(event.index, item, stats);
  };

  /** 充满后开火；没有有效目标时保持满充待命，不浪费充能 */
  Battle.prototype.fireSigil = function (index, item, stats) {
    var origin = cellWorldPos(index);
    var targets;
    if (stats.kind === 'pierce' || stats.kind === 'volley') {
      targets = this.findTargets(origin.x, origin.y, stats.range, stats.shots, false);
      if (!targets.length) return false;
    } else if (stats.kind === 'aoe' || stats.kind === 'frost') {
      targets = this.enemiesInRadius(stats.radius);
      if (!targets.length) return false;
    } else if (stats.kind === 'heal') {
      if (this.baseHp >= this.maxHp) return false;
    }

    item.charge = 0;
    this.fires++;

    if (stats.kind === 'pierce' || stats.kind === 'volley') {
      for (var i = 0; i < targets.length; i++) {
        var target = targets[i];
        this.projectiles.push({
          x: origin.x,
          y: origin.y,
          target: target,
          tx: target.x,
          ty: target.y,
          speed: C.SIGILS[item.type].projectileSpeed,
          damage: stats.damage,
          kind: item.type,
          life: 3
        });
      }
      this.events.push({
        t: 'sigilFire', index: index, type: item.type, kind: stats.kind,
        x: origin.x, y: origin.y,
        angle: Math.atan2(targets[0].y - origin.y, targets[0].x - origin.x),
        shots: targets.length, targets: targets.map(function (e) { return e.id; })
      });
    } else if (stats.kind === 'aoe') {
      for (var k = 0; k < targets.length; k++) this.hitEnemy(targets[k], stats.damage, 'flame');
      this.events.push({
        t: 'sigilFire', index: index, type: item.type, kind: 'aoe',
        x: 0, y: 0, radius: stats.radius, hits: targets.length
      });
    } else if (stats.kind === 'heal') {
      var amount = Math.min(stats.heal, this.maxHp - this.baseHp);
      this.baseHp += amount;
      this.healed += amount;
      this.events.push({
        t: 'sigilFire', index: index, type: item.type, kind: 'heal',
        x: origin.x, y: origin.y, amount: amount
      });
    } else if (stats.kind === 'haste') {
      this.heroBuffTimer = stats.buffTime;
      this.heroBuffScale = stats.buffScale;
      this.hero.speedScale = stats.buffScale;
      this.events.push({
        t: 'sigilFire', index: index, type: item.type, kind: 'haste',
        x: origin.x, y: origin.y, seconds: stats.buffTime, scale: stats.buffScale
      });
    } else if (stats.kind === 'frost') {
      this.frostTimer = stats.slowTime;
      this.frostFactor = stats.slowFactor;
      for (var f = 0; f < targets.length; f++) {
        targets[f].frozen = stats.slowTime;
        this.hitEnemy(targets[f], stats.damage, 'frost');
      }
      this.events.push({
        t: 'sigilFire', index: index, type: item.type, kind: 'frost',
        x: 0, y: 0, radius: stats.radius, seconds: stats.slowTime,
        factor: stats.slowFactor, hits: targets.length
      });
    }
    return true;
  };

  Battle.prototype.enemiesInRadius = function (radius) {
    var out = [];
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.alive) continue;
      if (Math.sqrt(e.x * e.x + e.y * e.y) <= radius) out.push(e);
    }
    return out;
  };

  Battle.prototype.startWave = function () {
    this.state = 'fighting';
    this.spawnQueue = C.buildWave(this.levelIndex, this.wave, this.rng);
    this.waveTotal = this.spawnQueue.length;
    this.spawnTimer = 0;
    this.spawnInterval = Math.max(0.5, C.SPAWN_INTERVAL - (this.wave - 1) * 0.05);
    this.events.push({ t: 'waveStart', wave: this.wave, total: this.waveTotal });
  };

  Battle.prototype.spawnEnemy = function (type) {
    var stats = C.enemyStats(type, this.wave, this.level.hpScale);
    var angle = this.rng.range(C.SPAWN_ANGLE_FROM, C.SPAWN_ANGLE_TO);
    var x = Math.cos(angle) * C.SPAWN_RX;
    var y = Math.sin(angle) * C.SPAWN_RY;
    var enemy = {
      id: this.nextEnemyId++,
      type: type,
      name: stats.name,
      tier: stats.tier,
      x: x,
      y: y,
      px: x,
      py: y,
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
      frozen: 0,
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
    var hornSlow = this.slowTimer > 0 ? C.HORN_SLOW_FACTOR : 1;
    var frostSlow = this.frostTimer > 0 ? this.frostFactor : 1;
    var slowFactor = Math.min(hornSlow, frostSlow);
    for (var i = this.enemies.length - 1; i >= 0; i--) {
      var e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }
      e.px = e.x;
      e.py = e.y;
      if (e.atkAnim > 0) e.atkAnim = Math.max(0, e.atkAnim - dt);
      if (e.knockAnim > 0) e.knockAnim = Math.max(0, e.knockAnim - dt);
      if (e.frozen > 0) e.frozen = Math.max(0, e.frozen - dt);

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

  Battle.prototype.findTargets = function (x, y, range, count, pad) {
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
    if (pad && result.length > 0) {
      while (result.length < Math.max(1, count)) result.push(result[0]);
    }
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
    if (this.wave >= this.totalWaves) {
      this.state = 'victory';
      this.events.push({ t: 'victory', score: this.getScore(), wave: this.wave });
      return;
    }
    this.wave += 1;
    this.state = 'prep';
    this.phaseTimer = C.PREP_TIME;
    this.waveTotal = C.waveSize(this.levelIndex, this.wave);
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

    // 只能召唤本关携带、且没超过种类/数量上限的符印
    var candidates = [];
    for (var i = 0; i < this.loadout.length; i++) {
      var type = this.loadout[i];
      if (this.buyBlockReason(type)) continue;
      candidates.push(type);
    }
    if (!candidates.length) {
      var reason = this.board.items().length >= this.level.countLimit ? 'limitCount' : 'limitType';
      this.events.push({ t: 'reject', reason: reason, limit: this.level.countLimit });
      return { ok: false, reason: reason };
    }

    // 优先给棋盘上「已有 1 阶同类」的符印补一枚，让合成能持续滚起来
    var mergeFriendly = [];
    var items = this.board.items();
    for (var m = 0; m < candidates.length; m++) {
      for (var n = 0; n < items.length; n++) {
        if (items[n].item.type === candidates[m] && items[n].item.level === 1
          && items[n].item.level < C.MAX_LEVEL) {
          mergeFriendly.push(candidates[m]);
          break;
        }
      }
    }
    var picked = (mergeFriendly.length ? mergeFriendly : candidates)[
      this.rng.int((mergeFriendly.length ? mergeFriendly : candidates).length)
    ];
    var item = this.board.createItem(picked, 1);
    this.board.place(index, item);
    this.noteSigilIntro(picked, index);
    this.coins -= cost;
    this.buyCount += 1;
    this.spent += cost;
    this.bought[picked] = (this.bought[picked] || 0) + 1;
    this.events.push({
      t: 'buy', index: index, type: picked, level: 1, cost: cost
    });
    return { ok: true, item: item, cost: cost, type: picked };
  };

  Battle.prototype.merge = function (from, to) {
    if (this.isTerminal()) return { ok: false, reason: 'ended' };
    var result = this.board.merge(from, to);
    if (!result.ok) {
      this.events.push({ t: 'reject', reason: result.reason });
      return result;
    }
    this.events.push({
      t: 'merge', from: from, to: to, type: result.type, level: result.level,
      charge: result.charge, chargeFrom: result.chargeFrom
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
      levelIndex: this.levelIndex,
      levelId: this.level.id,
      levelName: this.level.name,
      waveReached: this.wave,
      totalWaves: this.totalWaves,
      wavesCleared: this.waveCleared,
      kills: this.kills,
      eliteKills: this.eliteKills,
      bossKills: this.bossKills,
      baseHp: this.baseHp,
      maxHp: this.maxHp,
      campfireHits: this.campfireHits,
      charges: this.charges,
      fires: this.fires,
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
  Battle.PLACE_ORDER = PLACE_ORDER;
  Battle.cellWorldPos = cellWorldPos;
  return Battle;
}));
