/**
 * Slap Storm 核心规则：刷小人 → 巴巴掌落下 → 拍扁换金币 → 金币升级五条线。
 * 不依赖 DOM / tt / Canvas，Node 下可直接单测。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'), require('./economy.js'), require('./rng.js'));
  } else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.Game = factory(root.SlapStorm.Config, root.SlapStorm.Economy, root.SlapStorm.RNG);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (CONFIG, Economy, RNG) {
  'use strict';

  var WORLD = CONFIG.world;
  var PALM = CONFIG.palm;
  var VIL = CONFIG.villager;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function Game(options) {
    options = options || {};
    this.cfg = CONFIG;
    this.eco = Economy;
    this.seed = (options.seed === undefined ? 20261215 : options.seed) >>> 0;
    this.rng = new RNG(this.seed);
    this.events = [];
    this.reset(options);
  }

  Game.prototype.reset = function (options) {
    options = options || {};
    if (options.seed !== undefined) {
      this.seed = options.seed >>> 0;
      this.rng = new RNG(this.seed);
    }
    this.gold = CONFIG.base.gold;
    this.time = 0;
    this.playTime = 0;
    this.uid = 1;
    this.upgrades = Economy.freshUpgrades();
    this.villagers = [];
    this.palms = [];
    this.spawnTimer = 0.9;
    this.spawnMeta = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.skin = CONFIG.skins[0].id;
    this.achievements = {};
    this.stats = {
      kills: 0,
      escaped: 0,
      totalGold: 0,
      crits: 0,
      bestCombo: 0,
      bestRate: 0,
      slaps: 0
    };
    this.recentGold = 0;
    this.rate = 0;
    this.crowdWarnAt = -10;
    this.events = [];
    this.startPalmSlot(0.35);
    this.checkAchievements();
    return this;
  };

  /* ------------------------------------------------------------------ *
   * 升级与产出
   * ------------------------------------------------------------------ */

  Game.prototype.palmCooldown = function () {
    return Economy.value('palmSpeed', this.upgrades.palmSpeed);
  };

  Game.prototype.palmCount = function () {
    return Economy.value('palmCount', this.upgrades.palmCount);
  };

  Game.prototype.spawnInterval = function () {
    return Economy.value('spawnRate', this.upgrades.spawnRate);
  };

  Game.prototype.spawnBatch = function () {
    return Economy.value('spawnCount', this.upgrades.spawnCount);
  };

  Game.prototype.villagerGold = function () {
    return Economy.value('goldValue', this.upgrades.goldValue);
  };

  Game.prototype.achievementBonus = function () {
    var total = 0;
    for (var i = 0; i < CONFIG.achievements.length; i++) {
      var a = CONFIG.achievements[i];
      if (this.achievements[a.id]) total += a.bonus;
    }
    return total;
  };

  Game.prototype.comboMultiplier = function () {
    return 1 + Math.min(this.combo, CONFIG.combo.max) * CONFIG.combo.perStack;
  };

  Game.prototype.costOf = function (key) {
    return Economy.cost(key, this.upgrades[key]);
  };

  Game.prototype.canBuy = function (key) {
    if (!Economy.get(key)) return false;
    if (Economy.isMax(key, this.upgrades[key])) return false;
    return this.gold >= Economy.cost(key, this.upgrades[key]);
  };

  Game.prototype.buy = function (key) {
    var def = Economy.get(key);
    if (!def) return { ok: false, reason: 'unknown' };
    var level = this.upgrades[key];
    if (Economy.isMax(key, level)) return { ok: false, reason: 'max', key: key };
    var price = Economy.cost(key, level);
    if (this.gold < price) {
      return { ok: false, reason: 'gold', key: key, need: price - this.gold, cost: price };
    }
    this.gold -= price;
    this.upgrades[key] = level + 1;
    if (key === 'palmCount') {
      // 新手掌立刻补位，给一个短冷却让玩家马上看到它落下
      while (this.palms.length < this.palmCount()) this.startPalmSlot(0.12 + this.palms.length * 0.05);
    }
    this.events.push({
      type: 'upgrade',
      key: key,
      level: this.upgrades[key],
      cost: price,
      name: def.name
    });
    return { ok: true, key: key, level: this.upgrades[key], cost: price };
  };

  Game.prototype.startPalmSlot = function (cooldown) {
    var slot = this.palms.length;
    var row = Math.floor(slot / WORLD.laneX.length);
    this.palms.push({
      id: this.uid++,
      slot: slot,
      row: row,
      band: row > 0 ? 1 : 0,
      homeZ: row > 0 ? 3.45 : 1.45,
      lane: slot % WORLD.laneX.length,
      offset: 0,
      cd: cooldown === undefined ? 0.3 : cooldown,
      bob: this.rng ? this.rng.range(0, Math.PI * 2) : 0,
      active: false,
      hit: false,
      t: 0,
      anim: PALM.animMax,
      targetX: 0,
      targetZ: 2.4,
      empty: true
    });
  };

  /* ------------------------------------------------------------------ *
   * 小人
   * ------------------------------------------------------------------ */

  Game.prototype.typePool = function () {
    var pool = [];
    var keys = ['normal', 'runner', 'rich', 'tank'];
    for (var i = 0; i < keys.length; i++) {
      var t = CONFIG.types[keys[i]];
      if (this.stats.kills >= t.unlockKills) {
        pool.push({ id: keys[i], weight: t.weight });
      }
    }
    if (!pool.length) pool.push({ id: 'normal', weight: 1 });
    return pool;
  };

  Game.prototype.spawnWave = function () {
    var count = this.spawnBatch();
    if (this.villagers.length >= VIL.maxAlive) {
      if (this.time - this.crowdWarnAt > 2) {
        this.crowdWarnAt = this.time;
        this.events.push({ type: 'crowded' });
      }
      return [];
    }
    var made = [];
    var pool = this.typePool();
    for (var i = 0; i < count; i++) {
      if (this.villagers.length >= VIL.maxAlive) break;
      var pick = this.rng.weighted(pool) || { id: 'normal' };
      made.push(this.spawnVillager(pick.id));
    }
    return made;
  };

  Game.prototype.spawnVillager = function (typeId) {
    var type = CONFIG.types[typeId] || CONFIG.types.normal;
    var laneCount = WORLD.laneX.length;
    var lane = (this.spawnMeta + this.villagers.length) % laneCount;
    this.spawnMeta += 1;
    var row = Math.floor(this.spawnMeta / laneCount) % 2;
    var v = {
      id: this.uid++,
      type: type.id,
      lane: lane,
      x: WORLD.laneX[lane] + this.rng.range(-0.22, 0.22),
      z: WORLD.spawnZ + row * 0.24 + this.rng.range(-0.12, 0.12),
      hp: type.hp,
      maxHp: type.hp,
      speed: VIL.walkSpeed * type.speedMul * this.rng.range(0.92, 1.08),
      popT: 0,
      walkPhase: this.rng.range(0, Math.PI * 2),
      hitT: 0,
      escaped: false
    };
    this.villagers.push(v);
    this.events.push({ type: 'spawn', villager: v });
    return v;
  };

  Game.prototype.killVillager = function (v, index) {
    var type = CONFIG.types[v.type] || CONFIG.types.normal;
    var critChance = CONFIG.crit.chance +
      (this.combo >= CONFIG.crit.comboThreshold ? CONFIG.crit.comboChance : 0);
    var crit = this.rng.chance(critChance);
    var base = this.villagerGold();
    var comboMul = this.comboMultiplier();
    var achMul = 1 + this.achievementBonus();
    var gold = base * type.goldMul * comboMul * achMul;
    if (crit) gold *= CONFIG.crit.multiplier;
    gold = Math.max(1, Math.round(gold));

    this.gold += gold;
    this.stats.kills += 1;
    this.stats.totalGold += gold;
    if (crit) this.stats.crits += 1;
    this.recentGold += gold;

    this.combo = Math.min(CONFIG.combo.max, this.combo + 1);
    if (this.combo > this.stats.bestCombo) this.stats.bestCombo = this.combo;
    this.comboTimer = CONFIG.combo.window;

    this.events.push({
      type: 'kill',
      x: v.x,
      z: v.z,
      typeId: v.type,
      gold: gold,
      crit: crit,
      combo: this.combo
    });

    if (index >= 0) this.villagers.splice(index, 1);
    return gold;
  };

  /* ------------------------------------------------------------------ *
   * 巴巴掌
   * ------------------------------------------------------------------ */

  // 手掌少于 3 只时自动巡场，优先拍人最多的列；够 3 只后固定分列覆盖。
  Game.prototype.pickLane = function (palm) {
    var count = this.palmCount();
    if (count >= WORLD.laneX.length) return palm.slot % WORLD.laneX.length;
    var scores = [];
    for (var lane = 0; lane < WORLD.laneX.length; lane++) {
      var laneX = WORLD.laneX[lane];
      var score = 0;
      for (var i = 0; i < this.villagers.length; i++) {
        var v = this.villagers[i];
        if (Math.abs(v.x - laneX) <= PALM.hitRadiusX) score += 1;
      }
      scores.push({ lane: lane, score: score });
    }
    scores.sort(function (a, b) { return b.score - a.score || a.lane - b.lane; });
    return scores[palm.slot % count].lane;
  };

  Game.prototype.chooseTarget = function (palm) {
    palm.lane = this.pickLane(palm);
    var laneX = WORLD.laneX[palm.lane];
    var best = null;
    var bestScore = -1;
    var useBands = this.palmCount() > WORLD.laneX.length;
    for (var i = 0; i < this.villagers.length; i++) {
      var v = this.villagers[i];
      if (v.z > PALM.strikeZ) continue;
      if (useBands && (palm.band === 0 ? v.z >= 2.45 : v.z < 2.45)) continue;
      if (Math.abs(v.x - laneX) > 0.62) continue;
      var score = 0;
      for (var j = 0; j < this.villagers.length; j++) {
        var o = this.villagers[j];
        if (Math.abs(o.x - laneX) <= PALM.hitRadiusX &&
            Math.abs(o.z - v.z) <= PALM.hitRadiusZ) score += 1;
      }
      score -= Math.abs(v.z - 2.3) * 0.04;
      if (score > bestScore) {
        bestScore = score;
        best = v;
      }
    }
    if (best) {
      return {
        x: laneX + palm.offset,
        z: best.z,
        empty: false
      };
    }
    var homeZ = palm.band === 0 ? 1.45 : 3.45;
    return {
      x: laneX + palm.offset + this.rng.range(-0.12, 0.12),
      z: homeZ + this.rng.range(-0.28, 0.28),
      empty: true
    };
  };

  // 开局送一小队小人，让第一巴掌有东西可拍；不影响正常刷新节奏。
  Game.prototype.seedOpeningCrowd = function () {
    var zs = [1.15, 1.95, 2.75, 3.5];
    for (var i = 0; i < zs.length; i++) {
      var v = this.spawnVillager('normal');
      v.x = WORLD.laneX[i % WORLD.laneX.length] + this.rng.range(-0.16, 0.16);
      v.z = zs[i] + this.rng.range(-0.08, 0.08);
      v.popT = CONFIG.villager.spawnPopTime;
    }
    return zs.length;
  };

  Game.prototype.startPalmSwing = function (palm) {
    var cooldown = this.palmCooldown();
    var target = this.chooseTarget(palm);
    palm.active = true;
    palm.hit = false;
    palm.t = 0;
    palm.anim = clamp(cooldown * 0.92, PALM.animMin, PALM.animMax);
    palm.targetX = target.x;
    palm.targetZ = target.z;
    palm.empty = target.empty;
  };

  Game.prototype.resolvePalm = function (palm) {
    var hits = 0;
    var kills = 0;
    var gold = 0;
    var crits = 0;
    var i;
    for (i = this.villagers.length - 1; i >= 0; i--) {
      var v = this.villagers[i];
      var dx = (v.x - palm.targetX) / PALM.hitRadiusX;
      var dz = (v.z - palm.targetZ) / PALM.hitRadiusZ;
      if (dx * dx + dz * dz > 1) continue;
      hits += 1;
      v.hp -= 1;
      v.hitT = VIL.hitFlashTime;
      if (v.hp <= 0) {
        var before = this.stats.crits;
        gold += this.killVillager(v, i);
        kills += 1;
        if (this.stats.crits > before) crits += 1;
      }
    }
    this.stats.slaps += 1;
    this.events.push({
      type: 'slap',
      x: palm.targetX,
      z: palm.targetZ,
      lane: palm.lane,
      hits: hits,
      kills: kills,
      gold: gold,
      crits: crits,
      empty: hits === 0
    });
    this.checkAchievements();
    return gold;
  };

  Game.prototype.updatePalms = function (dt) {
    var cooldown = this.palmCooldown();
    var count = this.palmCount();
    while (this.palms.length < count) this.startPalmSlot(0.15);
    while (this.palms.length > count) this.palms.pop();

    var spread = count > WORLD.laneX.length ? 0.55 : 0;
    for (var i = 0; i < this.palms.length; i++) {
      var p = this.palms[i];
      p.offset = p.row === 0 ? -spread : spread;
      p.bob += dt * 2.2;
      if (!p.active) {
        p.cd -= dt;
        if (p.cd <= 0) this.startPalmSwing(p);
      } else {
        p.t += dt;
        if (!p.hit && p.t >= p.anim * PALM.fallPortion) {
          p.hit = true;
          this.resolvePalm(p);
        }
        if (p.t >= p.anim) {
          p.active = false;
          p.t = 0;
          p.cd = Math.max(0.02, cooldown - p.anim);
        }
      }
    }
  };

  /* ------------------------------------------------------------------ *
   * 逐帧推进
   * ------------------------------------------------------------------ */

  Game.prototype.step = function (dt) {
    dt = Number(dt);
    if (!isFinite(dt) || dt <= 0) return this;
    dt = Math.min(dt, 0.1);
    this.time += dt;
    this.playTime += dt;

    var interval = this.spawnInterval();
    this.spawnTimer -= dt;
    var guard = 0;
    while (this.spawnTimer <= 0 && guard < 12) {
      this.spawnTimer += interval;
      this.spawnWave();
      guard += 1;
    }

    for (var i = this.villagers.length - 1; i >= 0; i--) {
      var v = this.villagers[i];
      v.popT += dt;
      v.hitT = Math.max(0, v.hitT - dt);
      v.walkPhase += dt * v.speed * 7.5;
      v.z -= v.speed * dt;
      if (v.z <= WORLD.exitZ) {
        v.escaped = true;
        this.stats.escaped += 1;
        this.events.push({ type: 'escape', x: v.x, z: v.z, typeId: v.type });
        this.villagers.splice(i, 1);
      }
    }

    if (this.combo > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.events.push({ type: 'comboEnd', combo: this.combo });
        this.combo = 0;
        this.comboTimer = 0;
      }
    }

    this.updatePalms(dt);

    this.recentGold *= Math.exp(-dt / 8);
    this.rate = this.recentGold / 8;
    if (this.rate > this.stats.bestRate) this.stats.bestRate = this.rate;
    return this;
  };

  Game.prototype.checkAchievements = function () {
    for (var i = 0; i < CONFIG.achievements.length; i++) {
      var a = CONFIG.achievements[i];
      if (!this.achievements[a.id] && this.stats.kills >= a.kills) {
        this.achievements[a.id] = true;
        this.events.push({
          type: 'achievement',
          id: a.id,
          name: a.name,
          desc: a.desc,
          bonus: a.bonus
        });
      }
    }
  };

  Game.prototype.unlockedSkins = function () {
    var out = [];
    for (var i = 0; i < CONFIG.skins.length; i++) {
      if (this.stats.kills >= CONFIG.skins[i].unlockKills) out.push(CONFIG.skins[i].id);
    }
    return out;
  };

  Game.prototype.setSkin = function (id) {
    var skin = null;
    for (var i = 0; i < CONFIG.skins.length; i++) {
      if (CONFIG.skins[i].id === id) skin = CONFIG.skins[i];
    }
    if (!skin || this.stats.kills < skin.unlockKills) return false;
    this.skin = id;
    this.events.push({ type: 'skin', id: id, name: skin.name });
    return true;
  };

  Game.prototype.skinDef = function () {
    for (var i = 0; i < CONFIG.skins.length; i++) {
      if (CONFIG.skins[i].id === this.skin) return CONFIG.skins[i];
    }
    return CONFIG.skins[0];
  };

  /* ------------------------------------------------------------------ *
   * 离线收益
   * ------------------------------------------------------------------ */

  Game.prototype.estimateRate = function () {
    var interval = this.spawnInterval();
    var batch = this.spawnBatch();
    var base = this.villagerGold();
    var achMul = 1 + this.achievementBonus();
    var spawnSide = (batch / interval) * base * CONFIG.offline.avgTypeMul;
    var palmSide = (this.palmCount() / this.palmCooldown()) * base * 1.6;
    return Math.min(spawnSide, palmSide) * CONFIG.offline.comboAssumption *
      CONFIG.offline.clearAssumption * achMul;
  };

  Game.prototype.computeOffline = function (lastSeenMs, nowMs) {
    var last = Number(lastSeenMs);
    var now = Number(nowMs);
    if (!isFinite(last) || !isFinite(now) || last <= 0) return null;
    var elapsed = (now - last) / 1000;
    if (elapsed < CONFIG.offline.minSeconds) return null;
    var capped = Math.min(elapsed, CONFIG.offline.capSeconds);
    var rate = this.estimateRate();
    var gold = Math.floor(rate * capped * CONFIG.offline.efficiency);
    if (gold <= 0) return null;
    return {
      seconds: Math.floor(elapsed),
      cappedSeconds: Math.floor(capped),
      capped: elapsed > CONFIG.offline.capSeconds,
      rate: rate,
      gold: gold
    };
  };

  Game.prototype.applyOffline = function (reward) {
    if (!reward || !reward.gold) return 0;
    this.gold += reward.gold;
    this.stats.totalGold += reward.gold;
    this.events.push({ type: 'offline', gold: reward.gold, seconds: reward.seconds });
    return reward.gold;
  };

  /* ------------------------------------------------------------------ *
   * 存档
   * ------------------------------------------------------------------ */

  Game.prototype.serialize = function (nowMs) {
    var unlocked = [];
    for (var id in this.achievements) {
      if (Object.prototype.hasOwnProperty.call(this.achievements, id) && this.achievements[id]) {
        unlocked.push(id);
      }
    }
    return {
      v: 1,
      gold: Math.floor(this.gold),
      upgrades: {
        palmSpeed: this.upgrades.palmSpeed,
        palmCount: this.upgrades.palmCount,
        spawnRate: this.upgrades.spawnRate,
        spawnCount: this.upgrades.spawnCount,
        goldValue: this.upgrades.goldValue
      },
      kills: this.stats.kills,
      totalGold: Math.floor(this.stats.totalGold),
      playTime: Math.round(this.playTime),
      escaped: this.stats.escaped,
      crits: this.stats.crits,
      bestCombo: this.stats.bestCombo,
      skin: this.skin,
      achievements: unlocked,
      lastSeen: isFinite(Number(nowMs)) ? Number(nowMs) : Date.now()
    };
  };

  Game.prototype.loadObject = function (data) {
    if (!data || typeof data !== 'object') return this;
    var gold = Number(data.gold);
    this.gold = isFinite(gold) && gold > 0 ? Math.floor(gold) : 0;
    var up = data.upgrades || {};
    var fresh = Economy.freshUpgrades();
    for (var key in fresh) {
      if (!Object.prototype.hasOwnProperty.call(fresh, key)) continue;
      var val = Math.floor(Number(up[key]));
      var def = Economy.get(key);
      this.upgrades[key] = isFinite(val) ? clamp(val, 1, def.max) : 1;
    }
    var kills = Math.floor(Number(data.kills));
    this.stats.kills = isFinite(kills) && kills > 0 ? kills : 0;
    var total = Number(data.totalGold);
    this.stats.totalGold = isFinite(total) && total > 0 ? Math.floor(total) : this.gold;
    this.stats.escaped = Math.max(0, Math.floor(Number(data.escaped) || 0));
    this.stats.crits = Math.max(0, Math.floor(Number(data.crits) || 0));
    this.stats.bestCombo = Math.max(0, Math.floor(Number(data.bestCombo) || 0));
    this.playTime = Math.max(0, Number(data.playTime) || 0);

    this.achievements = {};
    var list = Array.isArray(data.achievements) ? data.achievements : [];
    for (var i = 0; i < list.length; i++) this.achievements[list[i]] = true;
    // 老存档可能漏记已有里程碑，按击杀数补齐
    this.checkAchievements();
    this.events = [];

    var skinOk = false;
    for (var s = 0; s < CONFIG.skins.length; s++) {
      if (CONFIG.skins[s].id === data.skin) skinOk = this.stats.kills >= CONFIG.skins[s].unlockKills;
    }
    this.skin = skinOk ? data.skin : CONFIG.skins[0].id;
    this.palms = [];
    while (this.palms.length < this.palmCount()) this.startPalmSlot(0.3 + this.palms.length * 0.12);
    return this;
  };

  Game.prototype.drainEvents = function () {
    if (!this.events.length) return [];
    var out = this.events;
    this.events = [];
    return out;
  };

  Game.prototype.snapshot = function () {
    return {
      gold: this.gold,
      time: this.time,
      combo: this.combo,
      kills: this.stats.kills,
      escaped: this.stats.escaped,
      villagers: this.villagers.length,
      palms: this.palms.length,
      upgrades: {
        palmSpeed: this.upgrades.palmSpeed,
        palmCount: this.upgrades.palmCount,
        spawnRate: this.upgrades.spawnRate,
        spawnCount: this.upgrades.spawnCount,
        goldValue: this.upgrades.goldValue
      }
    };
  };

  Game.prototype.debugAddGold = function (amount) {
    this.gold += Math.max(0, Number(amount) || 0);
    return this.gold;
  };

  return Game;
}));
