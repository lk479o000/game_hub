/**
 * 战斗与波次模拟（纯逻辑，固定 1/60 步长，可 headless 运行）。
 * 视图层只读取公开状态 + 消费 events，不反向修改战斗。
 *
 * 核心循环：
 *   准备阶段（暂停刷怪）→ 玩家用余烬币买符印并放到合法空格 → 点「开始波次」
 *   → 守夜人沿布局巡逻环踩格 +1 充能 → 充满后符印攻击/生效 → 清空重新充能。
 * 波次清空后回到准备阶段，可以继续买/卖/合成，再手动开始下一波。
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

  function Battle(options) {
    options = options || {};
    this.seed = (options.seed === undefined || options.seed === null)
      ? (Date.now() >>> 0)
      : (options.seed >>> 0);
    this.rng = new Rng(this.seed);
    this.levelIndex = C.clamp(options.levelIndex || 0, 0, C.LEVELS.length - 1);
    this.layout = C.layoutOf(C.LEVELS[this.levelIndex]);
    this.board = new Board(this.layout);
    this.hero = new Hero(this.layout);
    this.events = [];
    this.loadout = options.loadout ? options.loadout.slice() : null;
    this.reset(this.levelIndex, this.loadout);
  }

  Battle.prototype.reset = function (levelIndex, loadout) {
    this.levelIndex = C.clamp(
      levelIndex === undefined ? this.levelIndex : levelIndex, 0, C.LEVELS.length - 1
    );
    this.level = C.LEVELS[this.levelIndex];
    this.layout = C.layoutOf(this.level);
    this.board.setLayout(this.layout);
    this.hero.reset(this.layout);
    this.totalWaves = this.level.waves.length;

    var used = loadout && loadout.length
      ? loadout.slice()
      : Sigils.defaultLoadout(this.level);
    if (!Sigils.validateLoadout(this.level, used).ok) {
      used = Sigils.defaultLoadout(this.level);
    }
    this.loadout = used;
    this.shopTypes = this.shopTypesFor(used);

    this.coins = this.level.startCoins;
    this.baseHp = C.BASE_HP;
    this.maxHp = C.BASE_HP;
    this.wave = 1;
    this.state = 'prep';           // prep | fighting | intermission | victory | defeat
    // 第一波前只有一次准备阶段：30 秒真实倒计时，商店可用，可随时「立即开始」
    this.prepTimer = C.PREP_FIRST;
    this.prepPaused = false;       // 引导卡片/逐字引导没走完时暂停倒计时
    this.settleTimer = 0;          // 波间自动开波倒计时（真实秒）
    this.shopClosed = false;       // 第 1 波开始后商店永久关闭
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.spawnInterval = C.SPAWN_INTERVAL;
    this.spawnSideBag = [];
    this.spawnSideCount = { top: 0, right: 0, bottom: 0, left: 0 };
    this.waveTotal = C.waveSize(this.levelIndex, 1);
    this.enemies = [];
    this.projectiles = [];
    this.kills = 0;
    this.eliteKills = 0;
    this.bossKills = 0;
    this.waveCleared = 0;
    this.buyCount = 0;
    this.sold = 0;
    this.spent = 0;
    this.refunded = 0;
    this.bought = {};
    this.elapsed = 0;
    this.realElapsed = 0;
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
    this._previewWave = -1;
    this._previewCache = null;
    // mock 商业化：只记录次数，奖励由 monetize 模块结算
    this.adUses = { coins: 0, revive: 0, double: 0 };
    this.adCoins = 0;
    this.revives = 0;
    this.doubleBonus = 0;
    this.events.length = 0;
  };

  /** 商店可买的种类 = 本关携带（去重），空携带时回落到本关池 */
  Battle.prototype.shopTypesFor = function (loadout) {
    var source = (loadout && loadout.length) ? loadout : this.level.pool;
    var seen = {};
    var out = [];
    for (var i = 0; i < source.length; i++) {
      var type = source[i];
      if (!Sigils.isSigil(type)) continue;
      if (this.level.pool.indexOf(type) < 0) continue;
      if (seen[type]) continue;
      seen[type] = true;
      out.push(type);
      if (out.length >= this.level.typeLimit) break;
    }
    return out.length ? out : this.level.pool.slice(0, this.level.typeLimit);
  };

  /** 本局首次买到的符印 → 产出一次引导事件（存档层保证只出现一次） */
  Battle.prototype.noteSigilIntro = function (type, index) {
    if (this.introShown[type]) return;
    this.introShown[type] = true;
    this.events.push({ t: 'sigilIntro', type: type, index: index });
  };

  Battle.prototype.isTerminal = function () {
    return this.state === 'victory' || this.state === 'defeat';
  };

  Battle.prototype.inPrep = function () {
    return this.state === 'prep';
  };

  Battle.prototype.priceOf = function (type) {
    return C.priceOf(type);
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
    var cap = Math.min(this.level.countLimit, this.layout.placeable.length);
    if (items.length >= cap) return 'limitCount';
    var types = this.typesOnBoard();
    if (types.indexOf(type) < 0 && types.length >= this.level.typeLimit) return 'limitType';
    return null;
  };

  /** 买一枚并放到指定格：商店选中 type → 点空格 */
  Battle.prototype.buy = function (type, index) {
    if (this.isTerminal()) return { ok: false, reason: 'ended' };
    if (this.state !== 'prep') {
      this.events.push({ t: 'reject', reason: 'phase' });
      return { ok: false, reason: 'phase' };
    }
    if (!Sigils.isSigil(type)) return { ok: false, reason: 'type' };
    if (!this.board.inBounds(index)) return { ok: false, reason: 'invalid' };
    if (this.board.isCampfire(index)) return { ok: false, reason: 'campfire' };
    if (this.board.isBlocked(index)) {
      this.events.push({ t: 'reject', reason: 'blocked' });
      return { ok: false, reason: 'blocked' };
    }
    if (this.board.at(index)) return { ok: false, reason: 'occupied' };
    if (this.shopTypes.indexOf(type) < 0) {
      this.events.push({ t: 'reject', reason: 'pool' });
      return { ok: false, reason: 'pool' };
    }
    var limit = this.buyBlockReason(type);
    if (limit) {
      this.events.push({ t: 'reject', reason: limit, limit: this.level.countLimit });
      return { ok: false, reason: limit };
    }
    var cost = C.priceOf(type);
    if (this.coins < cost) {
      this.events.push({ t: 'reject', reason: 'coins', cost: cost });
      return { ok: false, reason: 'coins', cost: cost };
    }

    var item = this.board.createItem(type, 1);
    this.board.place(index, item);
    this.noteSigilIntro(type, index);
    this.coins -= cost;
    this.buyCount += 1;
    this.spent += cost;
    this.bought[type] = (this.bought[type] || 0) + 1;
    this.events.push({ t: 'buy', index: index, type: type, level: 1, cost: cost });
    return { ok: true, item: item, cost: cost, type: type };
  };

  /** 出售：返还 60%（按等级），空出格子与种类名额 */
  Battle.prototype.sell = function (index) {
    if (this.isTerminal()) return { ok: false, reason: 'ended' };
    if (this.state !== 'prep') {
      this.events.push({ t: 'reject', reason: 'phase' });
      return { ok: false, reason: 'phase' };
    }
    if (!this.board.inBounds(index)) return { ok: false, reason: 'invalid' };
    if (this.board.isCampfire(index)) return { ok: false, reason: 'campfire' };
    if (this.board.isBlocked(index)) return { ok: false, reason: 'blocked' };
    var item = this.board.at(index);
    if (!item) return { ok: false, reason: 'empty' };
    var refund = C.sellValue(item.type, item.level);
    this.board.remove(index);
    this.coins += refund;
    this.refunded += refund;
    this.sold += 1;
    this.events.push({
      t: 'sell', index: index, type: item.type, level: item.level, refund: refund
    });
    return { ok: true, refund: refund, type: item.type, level: item.level };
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

  /** 商店只在第一波前的准备阶段开放；开波后永久关闭 */
  Battle.prototype.shopOpen = function () {
    return this.state === 'prep' && !this.shopClosed;
  };

  /** 准备倒计时剩余秒数（真实时间） */
  Battle.prototype.prepRemaining = function () {
    return this.state === 'prep' ? Math.max(0, this.prepTimer) : 0;
  };

  /** 玩家点「立即开始」：准备阶段 → 战斗 */
  Battle.prototype.startWave = function () {
    if (this.isTerminal()) return { ok: false, reason: 'ended' };
    if (this.state !== 'prep') return { ok: false, reason: 'phase' };
    return this.beginWave(false);
  };

  /** 真正开一波：准备阶段（手动/倒计时到点）与波间间隔都会走到这里 */
  Battle.prototype.beginWave = function (auto) {
    this.state = 'fighting';
    this.shopClosed = true;
    this.prepTimer = 0;
    this.settleTimer = 0;
    this.spawnQueue = C.buildWave(this.levelIndex, this.wave, this.rng);
    this.waveTotal = this.spawnQueue.length;
    this.spawnTimer = 0;
    this.spawnInterval = Math.max(0.5, C.SPAWN_INTERVAL - (this.wave - 1) * 0.05);
    this.events.push({
      t: 'waveStart', wave: this.wave, total: this.waveTotal, auto: !!auto
    });
    return { ok: true, wave: this.wave, total: this.waveTotal, auto: !!auto };
  };

  /** 波次预览：准备阶段/波间休息显示即将开始的一波，战斗中显示下一波 */
  Battle.prototype.nextWavePreview = function () {
    var waiting = this.state === 'prep' || this.state === 'intermission';
    var wave = waiting
      ? this.wave
      : Math.min(this.totalWaves, this.wave + 1);
    // 每帧都会读预览：按波次缓存，避免持续分配对象
    if (this._previewWave !== wave || !this._previewCache) {
      this._previewWave = wave;
      this._previewCache = this.previewWave(wave);
    }
    return this._previewCache;
  };

  Battle.prototype.previewWave = function (wave) {
    var w = C.clamp(wave, 1, this.totalWaves);
    var comp = C.waveComp(this.levelIndex, w);
    var parts = [];
    var total = 0;
    for (var i = 0; i < C.ENEMY_ORDER.length; i++) {
      var type = C.ENEMY_ORDER[i];
      if (!comp[type]) continue;
      var def = C.ENEMIES[type];
      parts.push({ type: type, name: def.name, tier: def.tier, count: comp[type] });
      total += comp[type];
    }
    return { wave: w, total: total, parts: parts };
  };

  Battle.prototype.update = function (dt) {
    if (this.isTerminal()) return;
    if (!(dt > 0)) return;
    this.realElapsed += dt;

    // 倒计时用真实时间：30 秒准备 / 2.5 秒波间间隔，读秒不会被 TIME_SCALE 放慢
    if (this.state === 'prep' && !this.prepPaused) {
      this.prepTimer = Math.max(0, this.prepTimer - dt);
      if (this.prepTimer <= 0) this.beginWave(true);
    } else if (this.state === 'intermission') {
      this.settleTimer = Math.max(0, this.settleTimer - dt);
      if (this.settleTimer <= 0) this.beginWave(true);
    }

    // 战斗模拟统一放慢：守夜人、怪物、弹道、攻击间隔都按 TIME_SCALE 走
    this.acc += Math.min(dt * C.TIME_SCALE, 0.25);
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

    // 准备阶段不刷怪，守夜人继续巡逻充能（否则准备阶段没有可观察的变化）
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

    // 守夜人巡逻：进入格子时结算充能（核心循环）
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
    var origin = C.worldOf(index, this.layout);
    // 大棋盘的结界更远：射程/范围按布局的 reachScale 等比放大
    var reach = this.layout.reachScale || 1;
    var range = stats.range * reach;
    var radius = stats.radius * reach;
    var targets;
    if (stats.kind === 'pierce' || stats.kind === 'volley') {
      targets = this.findTargets(origin.x, origin.y, range, stats.shots, false);
      if (!targets.length) return false;
    } else if (stats.kind === 'aoe' || stats.kind === 'frost') {
      targets = this.enemiesInRadius(radius);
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
        x: 0, y: 0, radius: radius, hits: targets.length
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
        x: 0, y: 0, radius: radius, seconds: stats.slowTime,
        factor: stats.slowFactor, hits: targets.length
      });
    }
    return true;
  };

  /**
   * 范围效果以「方形结界环」判定（切比雪夫距离），
   * 这样大棋盘（4×3）上停在环角的怪物也在火环/霜冻范围内。
   */
  Battle.prototype.enemiesInRadius = function (radius) {
    var out = [];
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.alive) continue;
      if (Math.max(Math.abs(e.x), Math.abs(e.y)) <= radius) out.push(e);
    }
    return out;
  };

  /** 四方出怪：每 4 只怪把四个方向各走一遍，保证任何一波都是四面夹击 */
  Battle.prototype.nextSpawnSide = function () {
    if (!this.spawnSideBag.length) {
      var bag = [0, 1, 2, 3];
      for (var i = bag.length - 1; i > 0; i--) {
        var k = this.rng.int(i + 1);
        var tmp = bag[i];
        bag[i] = bag[k];
        bag[k] = tmp;
      }
      this.spawnSideBag = bag;
    }
    return this.spawnSideBag.shift();
  };

  Battle.prototype.spawnEnemy = function (type, side) {
    var stats = C.enemyStats(type, this.wave, this.level.hpScale);
    var pick = side === undefined || side === null ? this.nextSpawnSide() : side;
    var point = C.spawnPoint(this.layout, this.rng, pick);
    var x = point.x;
    var y = point.y;
    var enemy = {
      id: this.nextEnemyId++,
      type: type,
      name: stats.name,
      tier: stats.tier,
      x: x,
      y: y,
      px: x,
      py: y,
      spawnX: x,
      spawnY: y,
      spawnSide: point.side,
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
    this.spawnSideCount[point.side] = (this.spawnSideCount[point.side] || 0) + 1;
    this.events.push({
      t: 'spawn', x: x, y: y, type: type, tier: stats.tier, id: enemy.id,
      side: point.side, distance: +point.distance.toFixed(2)
    });
    return enemy;
  };

  Battle.prototype.updateEnemies = function (dt) {
    var hornSlow = this.slowTimer > 0 ? C.HORN_SLOW_FACTOR : 1;
    var frostSlow = this.frostTimer > 0 ? this.frostFactor : 1;
    var slowFactor = Math.min(hornSlow, frostSlow);
    var leak = this.layout.leakRadius;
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

      var stopRadius = leak + (e.standoff || 0);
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
    var bonus = 6 + this.wave * 3;
    if (this.doubleBonus > 0) {
      bonus *= 2;
      this.doubleBonus -= 1;
      this.events.push({ t: 'doubleBonus', wave: this.wave, bonus: bonus });
    }
    this.coins += bonus;
    this.waveCleared = this.wave;
    this.events.push({ t: 'waveClear', wave: this.wave, bonus: bonus });
    if (this.wave >= this.totalWaves) {
      this.state = 'victory';
      this.events.push({ t: 'victory', score: this.getScore(), wave: this.wave });
      return;
    }
    // 波间只留短暂间隔，倒计时结束自动开下一波（商店已在第 1 波开始后关闭）
    this.wave += 1;
    this.state = 'intermission';
    this.settleTimer = C.INTERMISSION;
    this.waveTotal = C.waveSize(this.levelIndex, this.wave);
    this.events.push({
      t: 'intermission', wave: this.wave, seconds: C.INTERMISSION
    });
  };

  /** mock 广告复活：篝火恢复耐久，当前波敌人退回森林重新走 */
  Battle.prototype.revive = function (hp) {
    if (this.state !== 'defeat') return { ok: false, reason: 'state' };
    this.state = 'fighting';
    this.baseHp = Math.min(this.maxHp, Math.max(1, hp || C.AD_PLACEMENTS.revive.hp));
    this.revives += 1;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      var point = C.spawnPoint(this.layout, this.rng, this.nextSpawnSide());
      e.x = point.x;
      e.y = point.y;
      e.px = e.x;
      e.py = e.y;
      e.spawnX = e.x;
      e.spawnY = e.y;
      e.spawnSide = point.side;
      e.state = 'march';
      e.atkTimer = 0;
      e.burnTimer = C.CAMPFIRE_BURN_INTERVAL;
    }
    this.events.push({
      t: 'revive', hp: this.baseHp, wave: this.wave, enemies: this.enemies.length
    });
    return { ok: true, hp: this.baseHp };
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
      layout: this.layout.id,
      layoutName: this.layout.name,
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
      spawnSideCount: {
        top: this.spawnSideCount.top, right: this.spawnSideCount.right,
        bottom: this.spawnSideCount.bottom, left: this.spawnSideCount.left
      },
      spent: this.spent,
      refunded: this.refunded,
      sold: this.sold,
      bought: this.bought,
      adUses: this.adUses,
      adCoins: this.adCoins,
      revives: this.revives,
      elapsed: this.elapsed,
      realElapsed: +this.realElapsed.toFixed(2),
      timeScale: C.TIME_SCALE,
      shopClosed: this.shopClosed,
      seed: this.seed
    };
  };

  Battle.prototype.drainEvents = function () {
    var out = this.events.slice();
    this.events.length = 0;
    return out;
  };

  Battle.STEP = STEP;
  Battle.cellWorldPos = function (index, layout) { return C.worldOf(index, layout); };
  return Battle;
}));
