/**
 * Slap Storm 核心规则：刷小人 → 巴巴掌落下 → 拍扁换金币 → 金币升级五条线。
 * 不依赖 DOM / tt / Canvas，Node 下可直接单测。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./config.js'), require('./economy.js'), require('./rng.js'), require('./levels.js')
    );
  } else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.Game = factory(
      root.SlapStorm.Config, root.SlapStorm.Economy, root.SlapStorm.RNG, root.SlapStorm.Levels
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (CONFIG, Economy, RNG, Levels) {
  'use strict';

  var WORLD = CONFIG.world;
  var PALM = CONFIG.palm;
  var VIL = CONFIG.villager;
  var MANUAL = CONFIG.manual;

  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  function pad2(n) {
    return (n < 10 ? '0' : '') + n;
  }

  // 本地日期键（不依赖时区字符串解析），每日登录按玩家本地自然日结算
  function dayKey(ms) {
    var d = new Date(Number(ms) || 0);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function dayDiff(fromKey, toKey) {
    if (!fromKey || !toKey) return 9999;
    var a = String(fromKey).split('-');
    var b = String(toKey).split('-');
    if (a.length !== 3 || b.length !== 3) return 9999;
    var ta = Date.UTC(Number(a[0]), Number(a[1]) - 1, Number(a[2]));
    var tb = Date.UTC(Number(b[0]), Number(b[1]) - 1, Number(b[2]));
    if (!isFinite(ta) || !isFinite(tb)) return 9999;
    return Math.round((tb - ta) / 86400000);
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
      slaps: 0,
      clears: 0,
      bosses: 0,
      challenges: 0,
      stars: 0
    };
    this.recentGold = 0;
    this.rate = 0;
    this.crowdWarnAt = -10;
    this.events = [];
    this.mode = 'endless';
    this.levelIndex = -1;
    this.level = null;
    this.levelState = 'idle';
    this.levelTime = 0;
    this.levelDuration = 0;
    this.levelGold = 0;
    this.goalProgress = 0;
    this.phaseIndex = 0;
    this.phaseTime = 0;
    this.levelBestCombo = 0;
    this.comboHold = 0;
    this.lastClear = null;
    this.progress = { cleared: {}, unlocked: 1 };
    this.daily = { lastDay: '', streak: 0, total: 0 };
    this.trialSkin = null;
    this.tutorial = {};
    this.starClaims = {};
    this.prestigeLevel = 0;
    this.dailyWinDay = '';
    this.bonusPalm = 0;
    this.retryBoost = null;
    this.guardHp = 0;
    this.guardMaxHp = 0;
    this.zone = null;
    this.demo = false;
    this.manualEnergy = MANUAL.maxEnergy;
    this.startPalmSlot(0.35);
    this.checkAchievements();
    return this;
  };

  /* ------------------------------------------------------------------ *
   * 关卡 / 章节
   * ------------------------------------------------------------------ */

  Game.prototype.startEndless = function () {
    this.mode = 'endless';
    this.level = null;
    this.levelIndex = -1;
    this.levelState = 'idle';
    this.levelDuration = 0;
    this.levelTime = 0;
    this.levelGold = 0;
    this.goalProgress = 0;
    this.villagers = [];
    this.palms = [];
    this.boss = null;
    this.spawnTimer = 0.9;
    this.spawnMeta = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.manualEnergy = MANUAL.maxEnergy;
    this.demo = false;
    while (this.palms.length < this.palmCount()) this.startPalmSlot(0.35);
    return this;
  };

  Game.prototype.startLevel = function (index) {
    var level = Levels.get(index);
    if (!level) return { ok: false, reason: 'unknown' };
    if (index >= this.progress.unlocked) return { ok: false, reason: 'locked' };
    this.mode = 'level';
    this.levelIndex = index;
    this.level = level;
    this.levelState = 'playing';
    this.levelTime = 0;
    this.levelDuration = level.time;
    this.levelGold = 0;
    this.goalProgress = 0;
    this.levelBestCombo = 0;
    this.comboHold = 0;
    this.phaseIndex = 0;
    this.phaseTime = 0;
    this.lastClear = null;
    this.villagers = [];
    this.palms = [];
    this.boss = null;
    this.spawnTimer = 0.6;
    this.spawnMeta = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.manualEnergy = MANUAL.maxEnergy;
    this.crowdWarnAt = -10;
    this.bonusPalm = 0;
    this.zone = null;
    this.guardHp = 0;
    this.guardMaxHp = 0;
    this.levelGoalTarget = level.goal.target || 0;
    this.demo = false;
    if (level.goal.type === 'gold') {
      var seconds = level.goal.seconds || 20;
      // 动态下限：上一关的实际金币/秒 × 目标秒数 × 1.35，最多抬到静态目标的 1.5 倍，
      // 既照顾高练度玩家，也避免目标随复刷无限膨胀。
      var dynamic = Math.round((this.stats.lastRate || 0) * seconds * 1.35);
      this.levelGoalTarget = Math.max(
        this.levelGoalTarget,
        Math.min(Math.round(this.levelGoalTarget * 1.5), dynamic)
      );
    }
    if (level.goal.type === 'protect') {
      this.guardMaxHp = Math.max(1, level.goal.guardHp || 5);
      this.guardHp = this.guardMaxHp;
    }
    if (level.goal.type === 'zone') this.zone = level.goal.zone || null;
    // 失败广告「再来一次」：只在下一次尝试生效，用完即清
    if (this.retryBoost && this.retryBoost.index === index) {
      var boost = this.retryBoost;
      this.retryBoost = null;
      this.grantGold(boost.gold, 'retryBoost');
      this.bonusPalm = boost.extraPalm || 0;
      this.events.push({ type: 'retryBoost', gold: boost.gold, extraPalm: this.bonusPalm });
    }
    while (this.palms.length < this.palmCount()) this.startPalmSlot(0.3 + this.palms.length * 0.08);
    if (level.boss) this.spawnBoss(level);
    this.seedOpeningCrowd(level.kind === 'challenge' ? 2 : 3);
    this.events.push({ type: 'levelStart', level: level, index: index });
    return { ok: true, level: level, index: index };
  };

  Game.prototype.currentPhase = function () {
    if (this.mode !== 'level' || !this.level) return null;
    var phases = Levels.phasesFor(this.level);
    return phases[Math.min(this.phaseIndex, phases.length - 1)] || null;
  };

  Game.prototype.spawnBoss = function (level) {
    var type = CONFIG.types.boss;
    var lane = 1;
    var boss = {
      id: this.uid++,
      type: 'boss',
      isBoss: true,
      lane: lane,
      x: WORLD.laneX[lane],
      z: WORLD.spawnZ + 0.1,
      hp: level.boss.hp,
      maxHp: level.boss.hp,
      shield: level.boss.shield || 0,
      maxShield: level.boss.shield || 0,
      baseSpeed: VIL.walkSpeed * type.speedMul * (level.boss.speed / 0.3),
      speed: VIL.walkSpeed * type.speedMul * (level.boss.speed / 0.3),
      popT: 0,
      walkPhase: 0,
      hitT: 0,
      escaped: false,
      scale: level.boss.scale || 1.9,
      goldReward: level.boss.gold || 200
    };
    this.villagers.push(boss);
    this.boss = boss;
    this.events.push({ type: 'bossSpawn', boss: boss });
    return boss;
  };

  /* ------------------------------------------------------------------ *
   * 升级与产出
   * ------------------------------------------------------------------ */

  Game.prototype.palmCooldown = function () {
    return Economy.value('palmSpeed', this.upgrades.palmSpeed);
  };

  Game.prototype.palmCount = function () {
    return Economy.value('palmCount', this.upgrades.palmCount) + (this.bonusPalm || 0);
  };

  Game.prototype.spawnInterval = function () {
    var base = Economy.value('spawnRate', this.upgrades.spawnRate);
    if (this.mode !== 'level' || !this.level) return base;
    var factor = base / CONFIG.base.spawnInterval;
    var interval = Math.max(this.level.spawn.floor, this.level.spawn.interval * factor);
    var phase = this.currentPhase();
    return Math.max(0.12, interval * (phase ? phase.density : 1));
  };

  Game.prototype.spawnBatch = function () {
    var base = Economy.value('spawnCount', this.upgrades.spawnCount);
    if (this.mode !== 'level' || !this.level) return base;
    return Math.min(14, this.level.spawn.batch + base - 1);
  };

  Game.prototype.levelHp = function (type) {
    var base = this.mode === 'level' && this.level ? this.level.spawn.hp : 1;
    return Math.max(1, Math.round(base * (type ? type.hp : 1)));
  };

  Game.prototype.levelSpeed = function () {
    if (this.mode !== 'level' || !this.level) return 1;
    var phase = this.currentPhase();
    return this.level.spawn.speed * (phase ? phase.speed : 1);
  };

  Game.prototype.phaseGoldMul = function () {
    var phase = this.currentPhase();
    return phase ? phase.gold : 1;
  };

  Game.prototype.goalTarget = function () {
    if (this.mode === 'level' && this.levelGoalTarget) return this.levelGoalTarget;
    return this.level && this.level.goal ? this.level.goal.target || 0 : 0;
  };

  Game.prototype.starsTotal = function () {
    var total = 0;
    for (var id in this.progress.cleared) {
      if (Object.prototype.hasOwnProperty.call(this.progress.cleared, id)) {
        total += this.progress.cleared[id].stars || 0;
      }
    }
    return total;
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

  Game.prototype.prestigeMultiplier = function () {
    return 1 + CONFIG.prestige.bonus * (this.prestigeLevel || 0);
  };

  Game.prototype.inZone = function (x, z) {
    var zone = this.zone;
    if (!zone) return true;
    return x >= zone.xMin && x <= zone.xMax && z >= zone.zMin && z <= zone.zMax;
  };

  Game.prototype.canPrestige = function () {
    return Economy.allMaxed(this.upgrades);
  };

  // 五条线全满后清零升级与金币，换永久全局收益倍率；关卡 / 星星 / 皮肤 / 成就全部保留。
  Game.prototype.prestige = function (options) {
    options = options || {};
    if (this.mode === 'level' && this.levelState === 'playing') {
      return { ok: false, reason: 'playing' };
    }
    if (!this.canPrestige()) return { ok: false, reason: 'not_max' };
    var extra = Math.max(0, Math.min(CONFIG.prestige.adExtraLevels,
      Math.floor(Number(options.bonusLevels) || 0)));
    var gained = 1 + extra;
    this.prestigeLevel = Math.min(CONFIG.prestige.maxLevels, (this.prestigeLevel || 0) + gained);
    this.upgrades = Economy.freshUpgrades();
    this.gold = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.villagers = [];
    this.palms = [];
    while (this.palms.length < this.palmCount()) this.startPalmSlot(0.3);
    this.events.push({
      type: 'prestige',
      level: this.prestigeLevel,
      gained: gained,
      bonusLevels: extra,
      multiplier: this.prestigeMultiplier()
    });
    this.checkAchievements();
    return {
      ok: true,
      level: this.prestigeLevel,
      gained: gained,
      bonusLevels: extra,
      multiplier: this.prestigeMultiplier()
    };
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
    if (this.mode === 'level' && this.level) {
      var phase = this.currentPhase();
      var specialMul = phase ? phase.special : 1;
      for (var l = 0; l < keys.length; l++) {
        var w = this.level.weights[keys[l]] || 0;
        if (w <= 0) continue;
        pool.push({ id: keys[l], weight: keys[l] === 'normal' ? w : w * specialMul });
      }
    } else {
      for (var i = 0; i < keys.length; i++) {
        var t = CONFIG.types[keys[i]];
        if (this.stats.kills >= t.unlockKills) {
          pool.push({ id: keys[i], weight: t.weight });
        }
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
    var hp = this.levelHp(type);
    var v = {
      id: this.uid++,
      type: type.id,
      lane: lane,
      x: WORLD.laneX[lane] + this.rng.range(-0.22, 0.22),
      z: WORLD.spawnZ + row * 0.24 + this.rng.range(-0.12, 0.12),
      hp: hp,
      maxHp: hp,
      speed: VIL.walkSpeed * type.speedMul * this.levelSpeed() * this.rng.range(0.92, 1.08),
      popT: 0,
      walkPhase: this.rng.range(0, Math.PI * 2),
      hitT: 0,
      escaped: false
    };
    this.villagers.push(v);
    this.events.push({ type: 'spawn', villager: v });
    return v;
  };

  Game.prototype.killVillager = function (v, index, bonus) {
    bonus = bonus || {};
    var type = CONFIG.types[v.type] || CONFIG.types.normal;
    var critChance = CONFIG.crit.chance + (bonus.critBonus || 0) +
      (this.combo >= CONFIG.crit.comboThreshold ? CONFIG.crit.comboChance : 0);
    var crit = this.rng.chance(critChance);
    var base = this.villagerGold();
    var comboMul = this.comboMultiplier();
    var achMul = 1 + this.achievementBonus();
    var gold = base * type.goldMul * comboMul * achMul * this.phaseGoldMul() *
      this.prestigeMultiplier() * (bonus.goldMul || 1);
    if (v.isBoss) {
      gold = (v.goldReward || 200) * (1 + this.achievementBonus()) *
        this.prestigeMultiplier() * (bonus.goldMul || 1);
    }
    if (crit) gold *= CONFIG.crit.multiplier;
    gold = Math.max(1, Math.round(gold));

    // 首页动态演示：只播放击杀表现，不产生金币 / 统计 / 成就，避免挂机刷资源
    if (this.demo) {
      if (index >= 0) this.villagers.splice(index, 1);
      this.events.push({
        type: 'kill', x: v.x, z: v.z, typeId: v.type, gold: gold,
        crit: crit, combo: this.combo, boss: false, demo: true
      });
      return 0;
    }

    this.gold += gold;
    this.stats.kills += 1;
    this.stats.totalGold += gold;
    if (crit) this.stats.crits += 1;
    this.recentGold += gold;
    if (this.mode === 'level') {
      this.levelGold += gold;
      var goalType = this.level ? this.level.goal.type : '';
      if (goalType === 'kills' || goalType === 'protect') {
        this.goalProgress += 1;
      } else if (goalType === 'zone' && this.inZone(v.x, v.z)) {
        this.goalProgress += 1;
      }
    }

    var prevCombo = this.combo;
    this.combo = Math.min(CONFIG.combo.max, this.combo + 1);
    if (this.combo > this.stats.bestCombo) this.stats.bestCombo = this.combo;
    if (this.combo > this.levelBestCombo) this.levelBestCombo = this.combo;
    if (this.mode === 'level' && this.level && this.level.goal.type === 'combo' &&
        this.combo > this.goalProgress) {
      this.goalProgress = this.combo;
    }
    this.comboTimer = CONFIG.combo.window;

    for (var cm = 0; cm < CONFIG.comboMilestones.length; cm++) {
      var milestone = CONFIG.comboMilestones[cm];
      if (prevCombo < milestone.combo && this.combo >= milestone.combo) {
        this.events.push({
          type: 'comboMilestone',
          combo: milestone.combo,
          title: milestone.title,
          sub: milestone.sub
        });
      }
    }

    this.events.push({
      type: 'kill',
      x: v.x,
      z: v.z,
      typeId: v.type,
      gold: gold,
      crit: crit,
      combo: this.combo,
      boss: !!v.isBoss
    });

    if (index >= 0) this.villagers.splice(index, 1);
    if (v.isBoss) {
      this.boss = null;
      // 关卡内由 completeLevel 统一记一次 Boss 通关；无限模式直接记击杀
      if (this.mode !== 'level') this.stats.bosses += 1;
      this.events.push({ type: 'bossDown', x: v.x, z: v.z, gold: gold });
      if (this.mode === 'level' && this.level &&
          (this.level.goal.type === 'boss' || this.level.goal.type === 'bossShield')) {
        this.completeLevel('boss');
      }
    } else if (this.mode === 'level') {
      this.checkLevelGoal();
    }
    return gold;
  };

  Game.prototype.checkLevelGoal = function () {
    if (this.mode !== 'level' || this.levelState !== 'playing' || !this.level) return false;
    var goal = this.level.goal;
    if (goal.type === 'kills' || goal.type === 'protect' || goal.type === 'zone') {
      if (this.goalProgress >= goal.target) {
        this.completeLevel(goal.type);
        return true;
      }
    }
    if (goal.type === 'combo') {
      var hold = goal.hold || 0;
      if (hold <= 0 || this.comboHold >= hold) {
        this.completeLevel('combo');
        return true;
      }
    }
    if (goal.type === 'gold' && this.levelGold >= this.goalTarget()) {
      this.completeLevel('gold');
      return true;
    }
    return false;
  };

  Game.prototype.completeLevel = function (reason) {
    if (this.mode !== 'level' || this.levelState !== 'playing' || !this.level) return null;
    var level = this.level;
    var timeLeft = Math.max(0, this.levelDuration - this.levelTime);
    var ratio = this.levelDuration > 0 ? timeLeft / this.levelDuration : 0;
    var stars = 1;
    if (ratio >= 0.12) stars += 1;
    if (ratio >= 0.24 && this.levelBestCombo >= 5) stars += 1;
    stars = Math.min(3, stars);
    var first = !this.progress.cleared[level.id];
    var beforeStars = this.starsTotal();
    var reward = first
      ? Math.round(level.reward * (1 + 0.15 * (stars - 1))) + level.first
      : Math.round(level.reward * 0.25);
    reward = Math.round(reward * this.prestigeMultiplier());
    this.levelState = 'cleared';
    this.gold += reward;
    this.stats.totalGold += reward;
    if (first) {
      this.stats.clears += 1;
      if (level.kind === 'boss') this.stats.bosses += 1;
      if (level.kind === 'challenge') this.stats.challenges += 1;
    }
    this.stats.lastRate = this.levelTime > 0 ? this.levelGold / this.levelTime : 0;
    var old = this.progress.cleared[level.id];
    this.progress.cleared[level.id] = {
      stars: old ? Math.max(old.stars, stars) : stars,
      bestTime: old ? Math.min(old.bestTime, this.levelTime) : this.levelTime
    };
    this.progress.unlocked = Math.max(
      this.progress.unlocked,
      Math.min(Levels.count, level.id + 1)
    );
    this.stats.stars = this.starsTotal();
    for (var si = 0; si < CONFIG.skins.length; si++) {
      if (beforeStars < CONFIG.skins[si].unlockStars && this.stats.stars >= CONFIG.skins[si].unlockStars) {
        this.events.push({ type: 'skinUnlock', id: CONFIG.skins[si].id, name: CONFIG.skins[si].name });
      }
    }
    for (var sr = 0; sr < CONFIG.starRoad.length; sr++) {
      if (beforeStars < CONFIG.starRoad[sr].stars && this.stats.stars >= CONFIG.starRoad[sr].stars) {
        this.events.push({
          type: 'starRoadReady',
          stars: CONFIG.starRoad[sr].stars,
          gold: CONFIG.starRoad[sr].gold,
          name: CONFIG.starRoad[sr].name
        });
      }
    }
    this.trialSkin = null;
    this.bonusPalm = 0;
    var dailyWin = this.dailyWinStatus();
    // 首通任务要求先完成两次手动掌：只靠自动掌通关的挂机玩家拿不到这份新手奖励
    var tutorial = first && this.tutorial.light && this.tutorial.heavy
      ? this.markTutorial('clear1')
      : null;
    this.lastClear = {
      level: level,
      index: this.levelIndex,
      reason: reason,
      stars: stars,
      time: this.levelTime,
      timeLeft: timeLeft,
      killGold: this.levelGold,
      reward: reward,
      first: first,
      bestCombo: this.levelBestCombo,
      tutorial: tutorial,
      dailyWinAvailable: dailyWin.available
    };
    this.events.push({
      type: 'levelClear',
      level: level,
      index: this.levelIndex,
      stars: stars,
      time: this.levelTime,
      timeLeft: timeLeft,
      killGold: this.levelGold,
      reward: reward,
      first: first,
      bestCombo: this.levelBestCombo,
      tutorial: tutorial,
      dailyWinAvailable: dailyWin.available
    });
    this.checkAchievements();
    return this.lastClear;
  };

  Game.prototype.failLevel = function (reason) {
    if (this.mode !== 'level' || this.levelState !== 'playing' || !this.level) return null;
    this.levelState = 'failed';
    this.stats.lastRate = this.levelTime > 0 ? this.levelGold / this.levelTime : 0;
    this.trialSkin = null;
    this.bonusPalm = 0;
    var bossMax = this.level.boss ? this.level.boss.hp : 0;
    var bossHp = this.boss ? Math.max(0, this.boss.hp) : 0;
    var data = {
      level: this.level,
      index: this.levelIndex,
      reason: reason || 'timeout',
      time: this.levelTime,
      progress: this.goalProgress,
      goalTarget: this.goalTarget(),
      levelGold: this.levelGold,
      bossHp: bossHp,
      bossMaxHp: bossMax,
      guardHp: this.guardHp,
      guardMaxHp: this.guardMaxHp,
      zone: this.zone,
      comboHold: this.comboHold || 0,
      bestCombo: this.levelBestCombo
    };
    this.events.push({
      type: 'levelFail',
      level: this.level,
      index: this.levelIndex,
      reason: data.reason,
      progress: this.goalProgress,
      goalTarget: this.goalTarget(),
      levelGold: this.levelGold,
      bossHp: bossHp,
      bossMaxHp: bossMax,
      guardHp: this.guardHp,
      guardMaxHp: this.guardMaxHp,
      bestCombo: this.levelBestCombo
    });
    return data;
  };

  /* ------------------------------------------------------------------ *
   * 巴巴掌
   * ------------------------------------------------------------------ */

  // 手掌少于 3 只时自动巡场，优先拍人最多的列；够 3 只后固定分列覆盖。
  // Boss 进入打击区后强制集火它所在的列，避免小怪太多把自动掌"骗"走。
  Game.prototype.pickLane = function (palm) {
    var count = this.palmCount();
    if (count >= WORLD.laneX.length) return palm.slot % WORLD.laneX.length;
    var bossLane = this.boss && this.boss.z <= PALM.strikeZ
      ? Math.max(0, Math.min(WORLD.laneX.length - 1, Math.round(this.boss.lane)))
      : -1;
    var scores = [];
    for (var lane = 0; lane < WORLD.laneX.length; lane++) {
      var laneX = WORLD.laneX[lane];
      var score = lane === bossLane ? 1000 : 0;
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
    var useBands = this.palmCount() > WORLD.laneX.length;
    // Boss 优先：同列且在打击区内，直接锁定 Boss
    var boss = this.boss;
    if (boss && boss.z <= PALM.strikeZ && Math.abs(boss.x - laneX) <= 0.62 &&
        (!useBands || (palm.band === 0 ? boss.z >= 2.45 : boss.z < 2.45))) {
      return { x: boss.x, z: boss.z, empty: false };
    }
    var best = null;
    var bestScore = -1;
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
  Game.prototype.seedOpeningCrowd = function (count) {
    var zs = [1.15, 1.95, 2.75, 3.5];
    var n = Math.max(0, Math.min(zs.length, count === undefined ? 4 : count));
    for (var i = 0; i < n; i++) {
      var v = this.spawnVillager('normal');
      v.x = WORLD.laneX[i % WORLD.laneX.length] + this.rng.range(-0.16, 0.16);
      v.z = zs[i] + this.rng.range(-0.08, 0.08);
      v.popT = CONFIG.villager.spawnPopTime;
    }
    return n;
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

  Game.prototype.damageAt = function (x, z, rx, rz, damage, bonus) {
    bonus = bonus || {};
    var hits = 0;
    var kills = 0;
    var gold = 0;
    var crits = 0;
    var bossKilled = false;
    for (var i = this.villagers.length - 1; i >= 0; i--) {
      var v = this.villagers[i];
      var dx = (v.x - x) / rx;
      var dz = (v.z - z) / rz;
      if (dx * dx + dz * dz > 1) continue;
      hits += 1;
      v.hitT = VIL.hitFlashTime;
      // Boss 护盾：破盾前只掉盾不掉血；重掌一次破 3 点，自动掌 / 轻掌 1 点
      if (v.isBoss && v.shield > 0) {
        var shieldDamage = bonus.shieldDamage || 1;
        v.shield = Math.max(0, v.shield - shieldDamage);
        if (v.shield <= 0) {
          this.events.push({
            type: 'bossShieldDown',
            x: v.x,
            z: v.z,
            maxShield: v.maxShield || 0
          });
        }
        continue;
      }
      v.hp -= damage;
      if (v.hp <= 0) {
        var before = this.stats.crits;
        var wasBoss = !!v.isBoss;
        gold += this.killVillager(v, i, bonus);
        kills += 1;
        if (wasBoss) bossKilled = true;
        if (this.stats.crits > before) crits += 1;
      }
    }
    return { hits: hits, kills: kills, gold: gold, crits: crits, bossKilled: bossKilled };
  };

  Game.prototype.resolvePalm = function (palm) {
    var result = this.damageAt(
      palm.targetX, palm.targetZ, PALM.hitRadiusX, PALM.hitRadiusZ, 1, {}
    );
    this.stats.slaps += 1;
    this.events.push({
      type: 'slap',
      x: palm.targetX,
      z: palm.targetZ,
      lane: palm.lane,
      hits: result.hits,
      kills: result.kills,
      gold: result.gold,
      crits: result.crits,
      boss: result.bossKilled,
      empty: result.hits === 0
    });
    this.checkAchievements();
    return result.gold;
  };

  Game.prototype.manualReady = function (power) {
    var cost = power === 2 ? MANUAL.heavyCost : MANUAL.lightCost;
    return this.manualEnergy >= cost;
  };

  Game.prototype.manualSlap = function (x, z, power) {
    power = power === 2 ? 2 : 1;
    if (this.mode === 'level' && this.levelState !== 'playing') {
      return { ok: false, reason: 'state' };
    }
    var cost = power === 2 ? MANUAL.heavyCost : MANUAL.lightCost;
    if (this.manualEnergy < cost) return { ok: false, reason: 'energy' };
    this.manualEnergy -= cost;
    var heavy = power === 2;
    var result = this.damageAt(
      clamp(x, -WORLD.halfWidth + 0.2, WORLD.halfWidth - 0.2),
      clamp(z, 0.35, WORLD.depth - 0.2),
      heavy ? MANUAL.heavyRadiusX : MANUAL.lightRadiusX,
      heavy ? MANUAL.heavyRadiusZ : MANUAL.lightRadiusZ,
      heavy ? MANUAL.heavyDamage : MANUAL.lightDamage,
      {
        goldMul: heavy ? MANUAL.heavyGoldMul : 1,
        critBonus: heavy ? MANUAL.heavyCritBonus : 0,
        shieldDamage: heavy ? 3 : 1
      }
    );
    this.events.push({
      type: 'manual',
      x: x,
      z: z,
      power: power,
      hits: result.hits,
      kills: result.kills,
      gold: result.gold,
      crits: result.crits,
      boss: result.bossKilled
    });
    // 新手引导按“动作”判定：拍空也算学会，避免新玩家点了却没反应
    this.markTutorial(heavy ? 'heavy' : 'light');
    this.checkLevelGoal();
    this.checkAchievements();
    return {
      ok: true,
      power: power,
      energy: this.manualEnergy,
      hits: result.hits,
      kills: result.kills,
      gold: result.gold,
      crits: result.crits
    };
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
    if (!this.demo) this.playTime += dt;
    this.manualEnergy = Math.min(MANUAL.maxEnergy, this.manualEnergy + MANUAL.regen * dt);

    if (this.mode === 'level') {
      if (this.levelState !== 'playing') return this;
      this.levelTime += dt;
      var phases = Levels.phasesFor(this.level);
      var phase = phases[this.phaseIndex];
      if (phase) {
        this.phaseTime += dt;
        while (phase && this.phaseTime > phase.duration && this.phaseIndex < phases.length - 1) {
          this.phaseTime -= phase.duration;
          this.phaseIndex += 1;
          phase = phases[this.phaseIndex];
          this.events.push({
            type: 'phase',
            index: this.phaseIndex,
            tag: phase.tag,
            rest: phase.rest
          });
        }
      }
      if (this.boss && this.boss.baseSpeed) {
        this.boss.speed = this.boss.baseSpeed * (phase ? phase.speed : 1);
      }
      if (this.level.goal.seconds && this.levelTime >= this.level.goal.seconds) {
        this.levelTime = this.level.goal.seconds;
        this.failLevel('deadline');
        return this;
      }
      if (this.levelTime >= this.levelDuration) {
        this.levelTime = this.levelDuration;
        this.failLevel('timeout');
        return this;
      }
    }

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
        this.events.push({ type: 'escape', x: v.x, z: v.z, typeId: v.type, boss: !!v.isBoss });
        this.villagers.splice(i, 1);
        if (this.mode === 'level' && this.level &&
            this.level.goal.type === 'protect' && !v.isBoss) {
          this.guardHp = Math.max(0, this.guardHp - 1);
          this.events.push({
            type: 'guardHit',
            hp: this.guardHp,
            maxHp: this.guardMaxHp,
            x: v.x
          });
          if (this.guardHp <= 0) {
            this.failLevel('guardDown');
            return this;
          }
        }
        if (v.isBoss && this.mode === 'level') {
          this.boss = null;
          this.failLevel('bossEscaped');
          return this;
        }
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

    // 连击锁：达到目标连击后还要保持一段时间，断连重新计时
    if (this.mode === 'level' && this.level && this.level.goal.type === 'combo') {
      if (this.combo >= this.level.goal.target) this.comboHold += dt;
      else this.comboHold = 0;
    }

    this.updatePalms(dt);
    this.checkLevelGoal();

    this.recentGold *= Math.exp(-dt / 8);
    this.rate = this.recentGold / 8;
    if (this.rate > this.stats.bestRate) this.stats.bestRate = this.rate;
    return this;
  };

  Game.prototype.achievementValue = function (type) {
    if (type === 'clears') return this.stats.clears;
    if (type === 'bosses') return this.stats.bosses;
    if (type === 'challenges') return this.stats.challenges;
    if (type === 'stars') return this.starsTotal();
    return this.stats.kills;
  };

  Game.prototype.checkAchievements = function () {
    for (var i = 0; i < CONFIG.achievements.length; i++) {
      var a = CONFIG.achievements[i];
      var value = this.achievementValue(a.type);
      if (!this.achievements[a.id] && value >= a.target) {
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
    var stars = this.starsTotal();
    for (var i = 0; i < CONFIG.skins.length; i++) {
      if (stars >= CONFIG.skins[i].unlockStars) out.push(CONFIG.skins[i].id);
    }
    return out;
  };

  Game.prototype.setSkin = function (id) {
    var skin = null;
    for (var i = 0; i < CONFIG.skins.length; i++) {
      if (CONFIG.skins[i].id === id) skin = CONFIG.skins[i];
    }
    if (!skin || this.starsTotal() < skin.unlockStars) return false;
    this.skin = id;
    this.trialSkin = null;
    this.events.push({ type: 'skin', id: id, name: skin.name });
    return true;
  };

  // 广告试用：不写入永久皮肤，只在本关内生效
  Game.prototype.grantSkinTrial = function (id) {
    for (var i = 0; i < CONFIG.skins.length; i++) {
      if (CONFIG.skins[i].id === id) {
        this.trialSkin = id;
        this.events.push({ type: 'skinTrial', id: id, name: CONFIG.skins[i].name });
        return true;
      }
    }
    return false;
  };

  Game.prototype.skinDef = function () {
    var id = this.trialSkin || this.skin;
    for (var i = 0; i < CONFIG.skins.length; i++) {
      if (CONFIG.skins[i].id === id) return CONFIG.skins[i];
    }
    return CONFIG.skins[0];
  };

  /* ------------------------------------------------------------------ *
   * 每日登录 / 广告发奖
   * ------------------------------------------------------------------ */

  Game.prototype.dailyStatus = function (nowMs) {
    var today = dayKey(nowMs);
    var diff = dayDiff(this.daily.lastDay, today);
    var claimed = this.daily.lastDay === today;
    // 本地时钟被回拨时不允许重复领取
    var future = diff < 0;
    var streak;
    if (claimed) streak = Math.max(1, this.daily.streak);
    else if (diff === 1) streak = Math.max(0, this.daily.streak) + 1;
    else streak = 1;
    var rewards = CONFIG.daily.rewards;
    var index = (streak - 1) % rewards.length;
    return {
      dayKey: today,
      claimed: claimed,
      claimable: !claimed && !future,
      future: future,
      streak: streak,
      cycleDay: index + 1,
      cycleLength: rewards.length,
      reward: rewards[index],
      label: CONFIG.daily.labels[index],
      nextReward: rewards[(streak) % rewards.length],
      total: this.daily.total || 0
    };
  };

  Game.prototype.claimDaily = function (nowMs) {
    var status = this.dailyStatus(nowMs);
    if (!status.claimable) return { ok: false, reason: 'claimed', status: status };
    this.daily.lastDay = status.dayKey;
    this.daily.streak = status.streak;
    this.daily.total = (this.daily.total || 0) + 1;
    this.grantGold(status.reward, 'daily');
    this.events.push({
      type: 'daily',
      reward: status.reward,
      streak: status.streak,
      label: status.label
    });
    return { ok: true, reward: status.reward, streak: status.streak, status: this.dailyStatus(nowMs) };
  };

  Game.prototype.grantGold = function (amount, reason) {
    var add = Math.max(0, Math.floor(Number(amount) || 0));
    if (!add) return 0;
    add = Math.floor(add * this.prestigeMultiplier());
    this.gold += add;
    this.stats.totalGold += add;
    this.events.push({ type: 'grant', amount: add, reason: reason || 'ad' });
    return add;
  };

  // 每日首胜：当天第一次通关后可用广告把该次结算奖励 ×2，每天仅 1 次。
  Game.prototype.dailyWinStatus = function (nowMs) {
    var today = dayKey(nowMs === undefined ? Date.now() : nowMs);
    return {
      dayKey: today,
      available: !this.demo && this.dailyWinDay !== today,
      used: this.dailyWinDay === today
    };
  };

  Game.prototype.claimDailyWinBonus = function (amount, nowMs) {
    var status = this.dailyWinStatus(nowMs);
    if (!status.available) return { ok: false, reason: 'claimed' };
    this.dailyWinDay = status.dayKey;
    var add = this.grantGold(amount, 'dailyFirstWin');
    this.events.push({ type: 'dailyFirstWin', amount: add, dayKey: status.dayKey });
    return { ok: true, amount: add, dayKey: status.dayKey };
  };

  // 失败广告「再来一次」：不复活，只给下一次尝试起始金币与 1 只额外巴掌。
  Game.prototype.armRetryBoost = function (index) {
    if (this.mode === 'level' && this.levelState === 'playing') {
      return { ok: false, reason: 'playing' };
    }
    var target = index === undefined || index === null ? this.levelIndex : Number(index);
    var gold = Math.max(1, Math.round(Economy.minCost(this.upgrades) * 2));
    this.retryBoost = {
      index: isFinite(target) ? target : this.levelIndex,
      gold: gold,
      extraPalm: 1
    };
    return { ok: true, gold: gold, extraPalm: 1, index: this.retryBoost.index };
  };

  Game.prototype.retryBoostPreview = function () {
    return {
      gold: Math.max(1, Math.round(Economy.minCost(this.upgrades) * 2)),
      extraPalm: 1
    };
  };

  /* ------------------------------------------------------------------ *
   * 新手 3 步任务 / 星途里程碑
   * ------------------------------------------------------------------ */

  Game.prototype.tutorialStatus = function () {
    var steps = CONFIG.tutorial;
    var list = [];
    var done = 0;
    var next = null;
    var totalReward = 0;
    for (var i = 0; i < steps.length; i++) {
      var step = steps[i];
      var isDone = !!this.tutorial[step.id];
      if (isDone) done += 1;
      else if (!next) next = step;
      totalReward += step.reward;
      list.push({
        id: step.id,
        name: step.name,
        desc: step.desc,
        reward: step.reward,
        done: isDone
      });
    }
    return {
      steps: list,
      done: done,
      total: steps.length,
      complete: done === steps.length,
      next: next,
      totalReward: totalReward
    };
  };

  Game.prototype.markTutorial = function (id) {
    if (this.demo) return null;
    var step = null;
    for (var i = 0; i < CONFIG.tutorial.length; i++) {
      if (CONFIG.tutorial[i].id === id) step = CONFIG.tutorial[i];
    }
    if (!step || this.tutorial[id]) return null;
    this.tutorial[id] = true;
    this.grantGold(step.reward, 'tutorial');
    var status = this.tutorialStatus();
    var data = {
      ok: true,
      id: id,
      name: step.name,
      reward: step.reward,
      done: status.done,
      total: status.total,
      complete: status.complete
    };
    this.events.push({
      type: 'tutorial',
      id: id,
      name: step.name,
      reward: step.reward,
      done: status.done,
      total: status.total,
      complete: status.complete
    });
    return data;
  };

  Game.prototype.starRoadStatus = function () {
    var stars = this.starsTotal();
    var list = [];
    var claimable = 0;
    var claimed = 0;
    var next = null;
    for (var i = 0; i < CONFIG.starRoad.length; i++) {
      var m = CONFIG.starRoad[i];
      var isClaimed = !!this.starClaims[m.stars];
      var unlocked = stars >= m.stars;
      if (isClaimed) claimed += 1;
      else if (unlocked) claimable += 1;
      if (!isClaimed && !next) next = m;
      list.push({
        stars: m.stars,
        gold: m.gold,
        name: m.name,
        claimed: isClaimed,
        unlocked: unlocked,
        gap: Math.max(0, m.stars - stars)
      });
    }
    return {
      stars: stars,
      list: list,
      claimable: claimable,
      claimed: claimed,
      total: CONFIG.starRoad.length,
      next: next
    };
  };

  Game.prototype.claimStarReward = function (threshold) {
    var target = Number(threshold);
    var milestone = null;
    for (var i = 0; i < CONFIG.starRoad.length; i++) {
      if (CONFIG.starRoad[i].stars === target) milestone = CONFIG.starRoad[i];
    }
    if (!milestone) return { ok: false, reason: 'unknown' };
    if (this.starClaims[milestone.stars]) return { ok: false, reason: 'claimed' };
    var stars = this.starsTotal();
    if (stars < milestone.stars) {
      return { ok: false, reason: 'locked', stars: stars, need: milestone.stars };
    }
    this.starClaims[milestone.stars] = true;
    this.grantGold(milestone.gold, 'starRoad');
    this.events.push({
      type: 'starRoad',
      stars: milestone.stars,
      gold: milestone.gold,
      name: milestone.name
    });
    return {
      ok: true,
      stars: milestone.stars,
      gold: milestone.gold,
      name: milestone.name,
      status: this.starRoadStatus()
    };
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

  Game.prototype.computeOffline = function (lastSeenMs, nowMs, capSeconds) {
    var last = Number(lastSeenMs);
    var now = Number(nowMs);
    if (!isFinite(last) || !isFinite(now) || last <= 0) return null;
    var elapsed = (now - last) / 1000;
    if (elapsed < CONFIG.offline.minSeconds) return null;
    var cap = isFinite(Number(capSeconds)) && Number(capSeconds) > 0
      ? Math.min(Number(capSeconds), CONFIG.offline.adCapSeconds)
      : CONFIG.offline.capSeconds;
    var capped = Math.min(elapsed, cap);
    var rate = this.estimateRate();
    var gold = Math.floor(rate * capped * CONFIG.offline.efficiency * this.prestigeMultiplier());
    if (gold <= 0) return null;
    return {
      seconds: Math.floor(elapsed),
      cappedSeconds: Math.floor(capped),
      capSeconds: Math.floor(cap),
      capped: elapsed > cap,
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
      v: 5,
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
      clears: this.stats.clears,
      bosses: this.stats.bosses,
      challenges: this.stats.challenges,
      lastRate: Math.round(this.stats.lastRate || 0),
      progress: {
        cleared: this.progress.cleared,
        unlocked: this.progress.unlocked
      },
      currentLevel: Math.max(0, Math.min(Levels.count - 1, this.progress.unlocked - 1)),
      skin: this.skin,
      trialSkin: this.trialSkin,
      daily: {
        lastDay: this.daily.lastDay,
        streak: this.daily.streak,
        total: this.daily.total
      },
      achievements: unlocked,
      tutorial: this.serializeTutorial(),
      starClaims: this.serializeStarClaims(),
      prestigeLevel: Math.max(0, Math.floor(this.prestigeLevel || 0)),
      dailyWinDay: this.dailyWinDay || '',
      lastSeen: isFinite(Number(nowMs)) ? Number(nowMs) : Date.now()
    };
  };

  Game.prototype.serializeTutorial = function () {
    var out = [];
    for (var i = 0; i < CONFIG.tutorial.length; i++) {
      if (this.tutorial[CONFIG.tutorial[i].id]) out.push(CONFIG.tutorial[i].id);
    }
    return out;
  };

  Game.prototype.serializeStarClaims = function () {
    var out = [];
    for (var i = 0; i < CONFIG.starRoad.length; i++) {
      if (this.starClaims[CONFIG.starRoad[i].stars]) out.push(CONFIG.starRoad[i].stars);
    }
    return out;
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
    this.stats.clears = Math.max(0, Math.floor(Number(data.clears) || 0));
    this.stats.bosses = Math.max(0, Math.floor(Number(data.bosses) || 0));
    this.stats.challenges = Math.max(0, Math.floor(Number(data.challenges) || 0));
    this.stats.lastRate = Math.max(0, Number(data.lastRate) || 0);
    this.prestigeLevel = 0;
    this.dailyWinDay = '';
    this.bonusPalm = 0;
    this.retryBoost = null;
    this.zone = null;
    this.guardHp = 0;
    this.guardMaxHp = 0;

    this.progress = { cleared: {}, unlocked: 1 };
    var progress = data.progress || {};
    var cleared = progress.cleared || {};
    for (var lid in cleared) {
      if (!Object.prototype.hasOwnProperty.call(cleared, lid)) continue;
      var entry = cleared[lid];
      var id = Math.floor(Number(lid));
      if (!(id >= 1 && id <= Levels.count) || !entry) continue;
      this.progress.cleared[id] = {
        stars: clamp(Math.floor(Number(entry.stars) || 1), 1, 3),
        bestTime: Math.max(0, Number(entry.bestTime) || 0)
      };
    }
    this.progress.unlocked = clamp(
      Math.floor(Number(progress.unlocked) || 1),
      1,
      Levels.count
    );
    for (var cid in this.progress.cleared) {
      if (!Object.prototype.hasOwnProperty.call(this.progress.cleared, cid)) continue;
      this.progress.unlocked = Math.max(
        this.progress.unlocked,
        Math.min(Levels.count, Number(cid) + 1)
      );
    }
    // v1 老档没有 progress：按击杀/成就推断已解锁关卡，至少保留第 1 关
    if (!data.progress) {
      this.progress.unlocked = 1;
    }
    this.stats.stars = this.starsTotal();
    this.daily = { lastDay: '', streak: 0, total: 0 };
    var daily = data.daily || {};
    if (typeof daily.lastDay === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(daily.lastDay)) {
      this.daily.lastDay = daily.lastDay;
      this.daily.streak = clamp(Math.floor(Number(daily.streak) || 0), 0, 999);
      this.daily.total = Math.max(0, Math.floor(Number(daily.total) || 0));
    }
    var trialOk = false;
    for (var t = 0; t < CONFIG.skins.length; t++) {
      if (CONFIG.skins[t].id === data.trialSkin) trialOk = true;
    }
    this.trialSkin = trialOk ? data.trialSkin : null;
    this.achievements = {};
    var list = Array.isArray(data.achievements) ? data.achievements : [];
    for (var i = 0; i < list.length; i++) this.achievements[list[i]] = true;
    // 新手任务 / 星途领取记录（v4 新增；v1–v3 老档为空）
    this.tutorial = {};
    var tut = Array.isArray(data.tutorial) ? data.tutorial : [];
    for (var ti = 0; ti < CONFIG.tutorial.length; ti++) {
      if (tut.indexOf(CONFIG.tutorial[ti].id) >= 0) this.tutorial[CONFIG.tutorial[ti].id] = true;
    }
    // 老档已经通关第 1 关的玩家不再被新手任务打扰（不补发金币）
    if (this.progress.cleared[1]) {
      for (var tj = 0; tj < CONFIG.tutorial.length; tj++) this.tutorial[CONFIG.tutorial[tj].id] = true;
    }
    this.starClaims = {};
    var claims = Array.isArray(data.starClaims) ? data.starClaims : [];
    for (var ci = 0; ci < CONFIG.starRoad.length; ci++) {
      if (claims.indexOf(CONFIG.starRoad[ci].stars) >= 0) this.starClaims[CONFIG.starRoad[ci].stars] = true;
    }
    this.prestigeLevel = clamp(Math.floor(Number(data.prestigeLevel) || 0), 0, CONFIG.prestige.maxLevels);
    this.dailyWinDay = typeof data.dailyWinDay === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(data.dailyWinDay) ? data.dailyWinDay : '';
    // 老存档可能漏记已有里程碑，按当前统计补齐
    this.checkAchievements();
    this.events = [];

    var skinOk = false;
    var stars = this.starsTotal();
    for (var s = 0; s < CONFIG.skins.length; s++) {
      if (CONFIG.skins[s].id === data.skin) skinOk = stars >= CONFIG.skins[s].unlockStars;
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
    var tutorial = this.tutorialStatus();
    var starRoad = this.starRoadStatus();
    return {
      gold: this.gold,
      time: this.time,
      combo: this.combo,
      kills: this.stats.kills,
      escaped: this.stats.escaped,
      villagers: this.villagers.length,
      palms: this.palms.length,
      mode: this.mode,
      levelIndex: this.levelIndex,
      levelState: this.levelState,
      levelTime: this.levelTime,
      levelDuration: this.levelDuration,
      goalProgress: this.goalProgress,
      levelGold: this.levelGold,
      manualEnergy: this.manualEnergy,
      stars: this.stats.stars,
      dailyStreak: this.daily.streak,
      dailyClaimable: this.dailyStatus(Date.now()).claimable,
      trialSkin: this.trialSkin,
      tutorialDone: tutorial.done,
      tutorialTotal: tutorial.total,
      tutorialComplete: tutorial.complete,
      tutorialNext: tutorial.next ? tutorial.next.id : null,
      starClaimable: starRoad.claimable,
      starClaimed: starRoad.claimed,
      prestigeLevel: this.prestigeLevel || 0,
      prestigeMultiplier: this.prestigeMultiplier(),
      canPrestige: this.canPrestige(),
      guardHp: this.guardHp,
      guardMaxHp: this.guardMaxHp,
      zone: this.zone,
      comboHold: this.comboHold || 0,
      bonusPalm: this.bonusPalm || 0,
      dailyWinAvailable: this.dailyWinStatus().available,
      cleared: Object.keys(this.progress.cleared).length,
      unlocked: this.progress.unlocked,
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
