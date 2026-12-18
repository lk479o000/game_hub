/**
 * 三路塔防射击核心模拟（纯逻辑，不依赖 Canvas / DOM / tt）。
 *
 * 规则：
 *   - 英雄固定在底部一条线（y = LAYOUT.heroY），只能左右滑动；
 *   - 自动向正上方无限射击（无手动冷却）；
 *   - 中路出怪，怪物推进到 defenseY 即失败；
 *   - 左右两路刷带独立血条的增益道具，打碎获得对应增益；
 *   - 每 5 波 Boss；Boss 死亡后进入三选一奇遇（autoPerk 时可自动选择）；
 *   - 关卡模式下按 level.waves 结算胜利。
 *
 * 所有随机都走种子 RNG；皮肤只是渲染参数，不进入这个文件。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./rng.js'), require('./shapes.js'), require('./config.js'),
      require('./buffs.js'), require('./perks.js'), require('./pool.js')
    );
  } else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Battle = factory(
      root.InkLanes.Rng, root.InkLanes.Shapes, root.InkLanes.Config,
      root.InkLanes.Buffs, root.InkLanes.Perks, root.InkLanes.Pool
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Rng, Shapes, Config, Buffs, Perks, Pool) {
  'use strict';

  var L = Shapes.LAYOUT;
  var B = Config.BATTLE;

  function Battle(options) {
    options = options || {};
    this.Config = options.config || Config;
    this.options = options;
    this.seed = options.seed === undefined ? 20261216 : options.seed;
    this.endless = !!options.endless;
    this.level = this.endless ? null : (options.level || null);
    this.metaBonus = options.metaBonus || { damage: 0, moveMul: 1, crit: 0 };
    this.autoPerk = !!options.autoPerk;
    // 温和动态难度：0–3 档，只改倍率，不碰种子
    this.mercy = Math.max(0, Math.min(3, Math.floor(Number(options.mercy) || 0)));
    // Boss 机制开关：仅用于标定 A/B（正式对局恒为 true）
    this.bossMechEnabled = options.bossMech !== false;
    this.reset(this.seed);
  }

  Battle.prototype.reset = function (seed) {
    this.seed = seed === undefined ? this.seed : seed;
    this.rng = Rng.create(this.seed);
    this.time = 0;
    this.wave = 1;
    this.waveT = 0;
    this.phase = 'running';
    this.defeatReason = '';
    this.kills = 0;
    this.bossKills = 0;
    this.propsBroken = 0;
    this.shots = 0;
    this.hits = 0;
    this.revived = false;
    this.reviveUsed = false;
    this.shieldUntil = 0;
    this.freeze = false;
    this.idSeq = 1;
    this.hero = { x: L.centerX, targetX: L.centerX, vx: 0, recoil: 0, fireFlash: 0, flash: 0, direct: false, suppressT: 0, sealT: 0 };
    this.monsters = [];
    this.spawnCounts = { bing: 0, yao: 0, gui: 0, elite: 0, brute: 0, boss: 0 };
    this.props = [];
    this.propQueue = { left: [], right: [] };
    this.bullets = [];
    this.enemyBolts = [];
    this.stacks = { fen: 0, ji: 0, han: 0, bei: 0, bao: 0, po: 0 };
    this.doubleUntil = 0;
    this.adDoubleUntil = 0;
    this.buffLog = [];
    this.spawnT = 1.2;
    this.vanguardT = Config.BATTLE.vanguardDelay;
    this.vanguardWave = 0;
    this.pendingBurst = 0;
    this.propT = Config.PROP.firstDelay;
    this.propSide = 'right';
    this.propCount = 0;
    var budget = Config.propBudget(this.level ? this.level.waves : 10, !!this.endless);
    this.propBudget = { left: budget, right: budget };
    this.bossCount = 0;
    this.bossSpawnedWave = 0;
    this.chapterBossSpawned = false;
    this.bossSummons = 0;
    this.bossBeams = 0;
    this.bossAuraT = 0;
    this.fireT = 0.06;
    this.events = [];
    this.shake = 0;
    this.flash = 0;
    this.waveBannerT = 0;
    this.score = 0;
    this.peakMonsters = 0;
    this.awaitingVictory = false;
    this.victoryReason = '';
    this.coinsEarned = 0;

    this.perks = {};
    this.perkStats = Perks.blank();
    this.perkLog = [];
    this.pendingPerk = null;
    this.healT = 0;
    this.doubleFireSeconds = 0;
    // 外援 / 控制计时器 / 结算铜钱：全部由道具写入，snapshot 可查
    this.summons = [];
    this.slowFieldUntil = 0;
    this.slowFieldPct = 0;
    this.spawnFreezeUntil = 0;
    this.bonusCoins = 0;

    this.levelCfg = this.level;
    this.waveDuration = this.level ? (this.level.waveDuration || B.levelWaveDuration) : B.waveDuration;
    this.hpMul = this.level ? this.level.hpMul : 1;
    this.spawnMul = this.level ? this.level.spawnMul : 1;
    this.speedMul = this.level ? this.level.speedMul : 1;
    this.propMul = this.level ? this.level.propMul : 1;
    // 连续失败修正：血 −4%/档、出怪间隔 +5%/档、速度 −2%/档，最多 3 档
    if (this.mercy) {
      this.hpMul *= (1 - 0.04 * this.mercy);
      this.spawnMul /= (1 + 0.05 * this.mercy);
      this.speedMul *= (1 - 0.02 * this.mercy);
    }

    this.bulletPool = new Pool(function () { return {}; }, function (o) { o.dead = true; o.hit = null; }, 90);
    this.monsterPool = new Pool(function () { return {}; }, function (o) { o.dead = true; }, 80);
    this.scheduleWaveBurst();
    return this;
  };

  Battle.prototype.applyBuff = function (id) {
    var spec = Buffs.apply(this, id, this.Config);
    if (!spec) return null;
    // 道具的“真实生效”分支：计时器 / 场上实体 / 属性，三类都可在快照里查到
    if (spec.freezeSeconds) {
      this.spawnFreezeUntil = Math.max(this.spawnFreezeUntil, this.time + spec.freezeSeconds);
    }
    if (spec.slowFieldSeconds) {
      this.slowFieldUntil = Math.max(this.slowFieldUntil, this.time + spec.slowFieldSeconds);
      this.slowFieldPct = Math.max(this.slowFieldPct, spec.slowFieldPct || 0.35);
    }
    if (spec.shieldSeconds) {
      this.shieldUntil = Math.max(this.shieldUntil, this.time + spec.shieldSeconds);
    }
    if (spec.clearScreen) this.clearScreen();
    if (spec.novaDamage) this.damageAll(spec.novaDamage);
    if (spec.coins) this.bonusCoins += spec.coins;
    if (spec.summon) this.spawnSummon(spec.summon);
    this.pushEvent({
      type: 'buff', id: id, name: spec.name, side: spec.side, cat: spec.cat || 'num',
      fx: spec.fx, sfx: spec.sfx, desc: spec.desc, color: spec.color
    });
    return spec;
  };

  Battle.prototype.stats = function () {
    return Buffs.stats(this, this.Config);
  };

  Battle.prototype.snapshot = function () {
    var hpSum = 0;
    var nowT = this.time;
    for (var i = 0; i < this.monsters.length; i++) hpSum += this.monsters[i].hp;
    var st = this.stats();
    return {
      time: +this.time.toFixed(3),
      wave: this.wave,
      phase: this.phase,
      level: this.level ? this.level.id : 0,
      levelWaves: this.level ? this.level.waves : 0,
      heroX: +this.hero.x.toFixed(2),
      heroTargetX: +this.hero.targetX.toFixed(2),
      kills: this.kills,
      propsBroken: this.propsBroken,
      monsterCount: this.monsters.length,
      propCount: this.props.length,
      propBudget: this.propBudget ? { left: this.propBudget.left, right: this.propBudget.right } : null,
      bulletCount: this.bullets.length,
      hpSum: +hpSum.toFixed(2),
      stacks: {
        fen: this.stacks.fen, ji: this.stacks.ji, han: this.stacks.han,
        bei: this.stacks.bei, bao: this.stacks.bao, po: this.stacks.po
      },
      perks: Object.assign({}, this.perks),
      pendingPerk: this.pendingPerk ? this.pendingPerk.map(function (p) { return p.id; }) : [],
      doubleLeft: +Math.max(0, this.doubleUntil - this.time).toFixed(2),
      adDoubleLeft: +Math.max(0, this.adDoubleUntil - this.time).toFixed(2),
      interval: +st.interval.toFixed(4),
      bullets: st.bullets,
      crit: +st.crit.toFixed(3),
      pierce: st.pierce,
      damage: st.damage,
      damageMul: st.damageMul,
      bossMul: +st.bossMul.toFixed(2),
      score: this.score,
      phaseReason: this.defeatReason || this.victoryReason,
      spawnCounts: Object.assign({}, this.spawnCounts),
      propQueue: {
        left: this.propQueueOf('left').map(function (q) {
          return { slot: q.slot, hp: q.hp, maxHp: q.maxHp, y: +q.y.toFixed(2), targetY: q.targetY };
        }),
        right: this.propQueueOf('right').map(function (q) {
          return { slot: q.slot, hp: q.hp, maxHp: q.maxHp, y: +q.y.toFixed(2), targetY: q.targetY };
        }),
        hittable: this.hittableProps().length
      },
      pools: {
        bullet: this.bulletPool.stats(),
        monster: this.monsterPool.stats()
      },
      endless: !!this.endless,
      boss: (function () {
        var b = null;
        for (var bi = 0; bi < this.monsters.length; bi++) {
          if (this.monsters[bi].boss && !this.monsters[bi].dead) { b = this.monsters[bi]; break; }
        }
        return b ? {
          name: b.name, mech: b.mech || '', x: +b.x.toFixed(1), y: +b.y.toFixed(1),
          hp: +b.hp.toFixed(1), maxHp: +b.maxHp.toFixed(1),
          charging: +(b.beamCharge || 0).toFixed(2)
        } : null;
      }).call(this),
      bossSummons: this.bossSummons,
      bossBeams: this.bossBeams,
      mercy: this.mercy,
      bonusCoins: this.bonusCoins,
      summons: this.summons.map(function (s) {
        return { kind: s.kind, x: +s.x.toFixed(1), y: +s.y.toFixed(1), left: +Math.max(0, s.until - nowT).toFixed(2) };
      }),
      control: {
        spawnFreezeLeft: +Math.max(0, this.spawnFreezeUntil - this.time).toFixed(2),
        slowFieldLeft: +Math.max(0, this.slowFieldUntil - this.time).toFixed(2),
        slowFieldPct: this.slowFieldPct
      }
    };
  };

  Battle.prototype.pushEvent = function (event) {
    event.t = this.time;
    this.events.push(event);
    if (this.events.length > 260) this.events.shift();
  };

  Battle.prototype.drainEvents = function () {
    var list = this.events;
    this.events = [];
    return list;
  };

  Battle.prototype.isTerminal = function () {
    return this.phase !== 'running';
  };

  Battle.prototype.setHeroTarget = function (x) {
    this.hero.direct = false;
    this.hero.targetX = Shapes.clamp(x, L.heroMinX, L.heroMaxX);
  };

  /** 拖拽：目标立即跟手，去掉指数平滑造成的拖尾 */
  Battle.prototype.dragHeroTo = function (x) {
    this.hero.direct = true;
    this.hero.targetX = Shapes.clamp(x, L.heroMinX, L.heroMaxX);
  };

  Battle.prototype.moveHeroBy = function (dx) {
    this.setHeroTarget(this.hero.x + dx);
  };

  Battle.prototype.shielded = function () {
    return this.time < this.shieldUntil;
  };

  /**
   * 无尽倍率：前 4 波略让（给道具雪球窗口，对齐「能力曲线先抬一点」），
   * 第 10 波后持续加码。
   */
  Battle.prototype.endlessMods = function () {
    if (!this.endless) return { hp: 1, speed: 1, spawn: 1 };
    if (this.wave <= 4) {
      return { hp: 0.72, speed: 0.92, spawn: 0.82 };
    }
    var w = Math.max(0, this.wave - 10);
    return {
      hp: Math.pow(1.08, w),
      speed: 1 + 0.006 * w,
      spawn: 1 + 0.012 * w
    };
  };

  Battle.prototype.waveHp = function () {
    var mul = this.hpMul * this.endlessMods().hp;
    // 第 1 章引导：W1≈4 发起跳，再按波加厚 —— 无道具扛不住潮汐
    var guideCh = (this.Config.WAVE.guideChapters || 0);
    if (this.Config.WAVE.guideHitLadder && this.level && this.level.chapter <= guideCh) {
      var w = this.Config.WAVE;
      var hits = Math.min(
        w.guideHitCap || 20,
        (w.guideHitBase || 4) + (w.guideHitPerWave || 2) * Math.max(0, this.wave - 1)
      );
      return this.Config.BATTLE.baseDamage * hits * mul;
    }
    return Config.waveHp(this.wave) * mul;
  };

  Battle.prototype.waveInterval = function () {
    return Math.max(0.30, Config.waveInterval(this.wave) / (this.spawnMul * this.endlessMods().spawn));
  };

  Battle.prototype.waveSpeed = function () {
    return Config.waveSpeed(this.wave) * this.speedMul * this.endlessMods().speed;
  };

  Battle.prototype.propHp = function () {
    return Config.propHp(this.wave) * this.propMul;
  };

  /**
   * 战鼓参数：第 1 章只挂机制皮（无加血/提速/减伤/登场爆发），先学「打 Boss」；
   * 第 2 章起锯齿加压，对齐 TD「新机制首现要能学会」。
   */
  Battle.prototype.auraParams = function () {
    var base = Config.BOSS_MECH.aura;
    var ch = (this.level && this.level.chapter) || 99;
    // 第 1 章战鼓挂皮：潮汐密度已够难，数值光环放到第 2 章再长牙
    if (ch <= 1) return { speed: 1, hp: 1, dr: 1, burst: 0 };
    if (ch <= 3) return { speed: 1.20, hp: 1.16, dr: 0.85, burst: 2 };
    if (ch <= 5) return { speed: 1.26, hp: 1.22, dr: 0.78, burst: 3 };
    return { speed: base.speed, hp: base.hp, dr: base.dr, burst: base.burst };
  };

  /** 当前在场且带 aura 机制的 Boss（战鼓光环） */
  Battle.prototype.bossAura = function () {
    for (var i = 0; i < this.monsters.length; i++) {
      var m = this.monsters[i];
      if (m && !m.dead && m.boss && m.mech === 'aura') return m;
    }
    return null;
  };

  /** 当前在场的章节 Boss（任意机制），供机器人判断优先级 */
  Battle.prototype.liveBoss = function () {
    for (var i = 0; i < this.monsters.length; i++) {
      var m = this.monsters[i];
      if (m && !m.dead && m.boss) return m;
    }
    return null;
  };

  Battle.prototype.resolveType = function (typeId) {
    var list = this.Config.MONSTER_TYPES;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === typeId && this.typeAllowed(list[i])) return list[i];
    }
    return this.pickMonsterType();
  };

  Battle.prototype.typeAllowed = function (type) {
    if (!this.level || !this.level.types) return true;
    return this.level.types.indexOf(type.id) >= 0;
  };

  Battle.prototype.spawnMonster = function (typeId, opts) {
    opts = opts || {};
    var type = typeId ? this.resolveType(typeId) : this.pickMonsterType();
    var hp = (opts.hp || this.waveHp()) * type.hpMul;
    var speed = (opts.speed || this.waveSpeed()) * type.speedMul;
    // 战鼓光环：Boss 在场时新出小怪额外加血（只加一次，不随帧变化）
    var aura = this.bossAura();
    if (aura && !opts.partner) hp *= this.auraParams().hp;
    var unit = type.elite ? 'elite' : 'monster';
    var monster = this.monsterPool.acquire();
    monster.id = this.idSeq++;
    monster.kind = 'monster';
    monster.type = type.id;
    monster.glyph = type.glyph;
    monster.name = type.name;
    monster.elite = !!type.elite;
    monster.big = !!type.big;
    monster.x = opts.x === undefined
      ? (type.dual
        ? (this.rng() < 0.5 ? L.centerX - this.monsterSpread() * 0.88 : L.centerX + this.monsterSpread() * 0.88)
        : L.centerX + this.rng.range(-this.monsterSpread(), this.monsterSpread()))
      : opts.x;
    monster.y = opts.y === undefined ? L.spawnY : opts.y;
    monster.unit = unit;
    monster.r = Shapes.hitOf(unit);
    monster.hp = hp;
    monster.maxHp = hp;
    monster.speed = speed;
    monster.slowT = 0;
    monster.slowPct = 0;
    monster.burnT = 0;
    monster.burnDps = 0;
    monster.flash = 0;
    monster.phase = this.rng.range(0, Math.PI * 2);
    monster.boss = false;
    monster.dead = false;
    // 新机制字段：护盾（先吃伤害不扣血）、分裂（死亡裂成两只）
    monster.shieldMax = type.shield ? hp * type.shield : 0;
    monster.shield = monster.shieldMax;
    monster.split = !!type.split;
    monster.immuneSlow = !!type.immuneSlow;
    monster.healer = !!type.healer;
    monster.healT = 2.0;
    monster.archer = !!type.archer;
    monster.holdY = type.holdY || 0;
    monster.shootT = 1.8;
    monster.chargeT = 0;
    monster.aimX = L.centerX;
    monster.dual = !!type.dual;
    this.monsters.push(monster);
    if (this.spawnCounts[type.id] === undefined) this.spawnCounts[type.id] = 0;
    this.spawnCounts[type.id]++;
    this.peakMonsters = Math.max(this.peakMonsters, this.monsters.length);
    this.pushEvent({ type: 'spawn', monster: monster.id, x: monster.x, y: monster.y, elite: monster.elite });
    // 双生魈：同一时刻镜像位置再压一只，逼玩家左右救火
    if (type.dual && !opts.partner && this.monsters.length < 60) {
      this.spawnMonster(type.id, {
        x: 480 - monster.x,
        y: monster.y,
        hp: opts.hp || this.waveHp(),
        partner: true
      });
    }
    return monster;
  };

  Battle.prototype.spawnBoss = function (forceChapter) {
    this.bossCount++;
    var chapter = forceChapter || (this.level && this.wave >= this.level.waves && this.level.bossName);
    var mul = this.hpMul * (chapter ? (this.level.bossMul || 1) : 1);
    var hp = Config.bossHp(this.bossCount) * mul;
    // 普通关末波「魔将」：前 10 关按关卡缩放，避免开局就被 260 血压垮
    if (!chapter && this.level && this.level.id <= 10) {
      hp = this.Config.BATTLE.baseDamage * (8 + this.level.id * 2.5) * Math.max(0.85, this.hpMul);
    }
    var boss = this.monsterPool.acquire();
    boss.id = this.idSeq++;
    boss.kind = 'monster';
    boss.type = 'boss';
    boss.glyph = '魔';
    boss.name = chapter ? this.level.bossName : '魔将';
    boss.elite = false;
    boss.x = L.centerX;
    boss.y = L.spawnY - 24;
    boss.unit = 'boss';
    boss.r = Shapes.hitOf('boss');
    boss.hp = hp;
    boss.maxHp = hp;
    boss.speed = Config.WAVE.bossSpeed * (this.speedMul || 1);
    boss.slowT = 0;
    boss.slowPct = 0;
    boss.burnT = 0;
    boss.burnDps = 0;
    boss.flash = 0;
    boss.phase = 0;
    boss.boss = true;
    boss.chapterBoss = !!chapter;
    boss.mech = (chapter && this.bossMechEnabled)
      ? Config.bossMechOf(this.level.chapter) : '';
    boss.summonT = Config.BOSS_MECH.summon.firstDelay;
    boss.beamT = 0.6;
    // 登场即触发一次机制：战鼓擂响召来随行小怪 / 唤潮首波提前
    if (boss.mech === 'aura' && this.bossMechEnabled) {
      var burst = this.auraParams().burst;
      for (var bi = 0; bi < burst; bi++) {
        this.spawnMonster(this.pickMonsterType(), {
          x: 120 + bi * 60, y: 180 + (bi % 2) * 22,
          hp: this.waveHp() * 0.9
        });
      }
      this.pushEvent({ type: 'bossSummon', x: boss.x, y: boss.y, n: burst, aura: true });
    }
    boss.beamCharge = 0;
    boss.aimX = L.centerX;
    boss.dead = false;
    this.monsters.push(boss);
    this.spawnCounts.boss++;
    this.bossSpawnedWave = this.wave;
    if (chapter) this.chapterBossSpawned = true;
    this.pushEvent({ type: 'boss', x: boss.x, y: boss.y, hp: hp, chapter: !!chapter, name: boss.name });
    return boss;
  };

  Battle.prototype.pickMonsterType = function () {
    var list = this.Config.MONSTER_TYPES;
    var avail = [];
    var i;
    for (i = 0; i < list.length; i++) if (this.typeAllowed(list[i])) avail.push(list[i]);
    if (!avail.length) avail = list;
    var total = 0;
    for (i = 0; i < avail.length; i++) total += avail[i].weight(this.wave);
    var roll = this.rng() * total;
    for (i = 0; i < avail.length; i++) {
      roll -= avail[i].weight(this.wave);
      if (roll <= 0) return avail[i];
    }
    return avail[0];
  };

  /** 某一侧的纵深队列：索引 0 = 最下 = 唯一可击中，向后依次为「未来道具」 */
  Battle.prototype.propQueueOf = function (side) {
    if (!this.propQueue) this.propQueue = { left: [], right: [] };
    if (!this.propQueue[side]) this.propQueue[side] = [];
    return this.propQueue[side];
  };

  /** 当前波次允许的队列深度：开局 1，随波加深到 queueDepth */
  Battle.prototype.propQueueCap = function () {
    var P = this.Config.PROP;
    var start = P.queueStart || 1;
    var every = Math.max(1, P.queueGrowEvery || 1);
    var grown = start + Math.floor(Math.max(0, this.wave - 1) / every);
    return Math.min(P.queueDepth || 4, Math.max(start, grown));
  };

  /** 第 slot 层的纵向位置：0 最近（最下），越大越远（越上） */
  Battle.prototype.propSlotY = function (slot) {
    return this.Config.PROP.frontY - this.Config.PROP.slotGap * slot;
  };

  /** 可击中道具：每侧恒为队首那一个 */
  Battle.prototype.hittableProps = function (side) {
    var sides = side ? [side] : ['left', 'right'];
    var out = [];
    for (var i = 0; i < sides.length; i++) {
      var q = this.propQueueOf(sides[i]);
      if (q.length) out.push(q[0]);
    }
    return out;
  };

  Battle.prototype.frontProp = function (side) {
    var q = this.propQueueOf(side);
    return q.length ? q[0] : null;
  };

  /** 破损分档：0 完好 / 1 裂纹 / 2 将开（外观按档位变化） */
  Battle.prototype.propWearTier = function (p) {
    var pct = p.maxHp > 0 ? p.hp / p.maxHp : 0;
    var tiers = this.Config.PROP.wearTiers;
    if (pct <= tiers[1]) return 2;
    if (pct <= tiers[0]) return 1;
    return 0;
  };

  Battle.prototype.clearProps = function () {
    this.props.length = 0;
    this.propQueue = { left: [], right: [] };
  };

  /** 按波次挑道具池：前期教学数值，中后期控场/爆发权重更高 */
  Battle.prototype.propPoolFor = function (side) {
    var P = this.Config.PROP;
    var late = this.wave >= 3;
    var prefer = late
      ? ((P.lateBuffs && P.lateBuffs[side]) || [])
      : ((P.earlyBuffs && P.earlyBuffs[side]) || []);
    var pool = [];
    var i;
    for (i = 0; i < prefer.length; i++) {
      if (this.Config.BUFFS[prefer[i]] && this.Config.BUFFS[prefer[i]].side === side) pool.push(prefer[i]);
    }
    if (pool.length) return pool;
    var order = this.Config.BUFF_ORDER;
    for (i = 0; i < order.length; i++) {
      if (this.Config.BUFFS[order[i]].side === side) pool.push(order[i]);
    }
    return pool;
  };

  Battle.prototype.spawnProp = function (side, buffId, opts) {
    if (!side) side = this.propSide;
    if (!this.propBudget) this.propBudget = { left: 99, right: 99 };
    if ((this.propBudget[side] || 0) <= 0) return null;
    var pool = this.propPoolFor(side);
    var id = buffId || pool[Math.floor(this.rng() * pool.length)];
    var spec = this.Config.BUFFS[id];
    if (!spec || spec.side !== side) {
      id = pool[0];
      spec = this.Config.BUFFS[id];
    }
    var queue = this.propQueueOf(side);
    if (queue.length >= this.propQueueCap()) return null;
    if (queue.length >= this.Config.PROP.queueMax) return null;
    var slot = queue.length;
    var hp = this.propHp();
    var prop = {
      id: this.idSeq++,
      kind: 'prop',
      buff: id,
      glyph: spec.glyph,
      side: side,
      x: L.sideX[side],
      y: opts && opts.y !== undefined ? opts.y : this.propSlotY(slot + 1),
      targetY: this.propSlotY(slot),
      slot: slot,
      r: Shapes.hitOf('prop'),
      hp: hp,
      maxHp: hp,
      life: this.Config.PROP.expireFront ? this.Config.PROP.life : 0,
      maxLife: this.Config.PROP.expireFront ? this.Config.PROP.life : 0,
      flash: 0,
      phase: this.rng.range(0, Math.PI * 2),
      bob: 0
    };
    this.props.push(prop);
    queue.push(prop);
    this.propCount++;
    this.propBudget[side] = Math.max(0, (this.propBudget[side] || 0) - 1);
    this.pushEvent({
      type: 'propSpawn', side: side, id: prop.id, buff: id, x: prop.x, y: prop.y, slot: slot,
      budgetLeft: this.propBudget[side]
    });
    return prop;
  };

  /** 移出队列并把后面的道具整体下移一层补位（槽位目标位置同步更新） */
  Battle.prototype.dequeueProp = function (p) {
    var q = this.propQueueOf(p.side);
    var qi = q.indexOf(p);
    if (qi >= 0) q.splice(qi, 1);
    var pi = this.props.indexOf(p);
    if (pi >= 0) this.props.splice(pi, 1);
    for (var i = 0; i < q.length; i++) {
      q[i].slot = i;
      q[i].targetY = this.propSlotY(i);
    }
  };


  Battle.prototype.fire = function () {
    var st = this.stats();
    var n = st.bullets;
    var dmg = st.damage * st.damageMul;
    var crit = this.rng() < st.crit;
    var speed = this.Config.BATTLE.bulletSpeed * st.bulletSpeedMul;
    var offsets = [];
    var i;
    if (n === 1) offsets.push(0);
    else {
      for (i = 0; i < n; i++) offsets.push((i - (n - 1) / 2) * this.Config.BATTLE.bulletOffset);
    }
    for (i = 0; i < offsets.length; i++) {
      var b = this.bulletPool.acquire();
      b.id = this.idSeq++;
      b.x = this.hero.x + offsets[i];
      b.y = L.muzzleY;
      b.vy = -speed;
      b.r = Shapes.hitOf('bullet');
      b.dmg = dmg;
      b.crit = crit;
      b.critMult = st.critMult;
      b.pierce = st.pierce;
      b.bossMul = st.bossMul;
      b.power = Math.min(3, (st.bullets >= 5 ? 2 : (st.bullets >= 3 ? 1 : 0)) + (st.pierce > 0 ? 1 : 0));
      b.owner = 'hero';
      b.hit = {};
      b.dead = false;
      b.phase = this.rng.range(0, Math.PI * 2);
      this.bullets.push(b);
      this.shots++;
    }
    this.hero.recoil = 1;
    this.hero.fireFlash = 1;
    this.pushEvent({ type: 'fire', x: this.hero.x, y: L.muzzleY, crit: crit, bullets: n });
  };

  /** 外援入场：独立外观 / 射速 / 弹速 / 弹道 / 暴击 / 重击，持续 N 秒 */
  Battle.prototype.spawnSummon = function (kind) {
    var spec = this.Config.SUMMONS && this.Config.SUMMONS[kind];
    if (!spec) return null;
    if (this.summons.length >= 3) this.summons.shift();
    var off = [-46, 46, 0][this.summons.length % 3];
    var summon = {
      kind: kind,
      name: spec.name,
      glyph: spec.glyph,
      form: spec.form,
      color: spec.color,
      x: Shapes.clamp(this.hero.x + off, L.heroMinX, L.heroMaxX),
      y: L.heroY - 42,
      fireT: 0.15,
      until: this.time + spec.duration,
      duration: spec.duration,
      shots: 0,
      phase: this.rng.range(0, Math.PI * 2)
    };
    this.summons.push(summon);
    this.pushEvent({ type: 'summon', kind: kind, name: spec.name, x: summon.x, y: summon.y });
    return summon;
  };

  Battle.prototype.updateSummons = function (dt) {
    if (!this.summons.length) return;
    var st = this.stats();
    for (var i = this.summons.length - 1; i >= 0; i--) {
      var s = this.summons[i];
      if (this.time >= s.until) {
        this.pushEvent({ type: 'summonEnd', kind: s.kind, x: s.x, y: s.y });
        this.summons.splice(i, 1);
        continue;
      }
      var spec = this.Config.SUMMONS[s.kind];
      // 跟随英雄，但带一点滞后，看起来像各自在找位置
      var off = [-46, 46, 0][i % 3];
      var dx = (this.hero.x + off) - s.x;
      var step = spec.moveSpeed * dt;
      if (Math.abs(dx) <= step) s.x += dx;
      else s.x += dx > 0 ? step : -step;
      s.fireT -= dt;
      var guard = 0;
      while (s.fireT <= 0 && guard < 4) {
        guard++;
        s.shots++;
        var n = spec.bullets;
        for (var k = 0; k < n; k++) {
          var b = this.bulletPool.acquire();
          b.id = this.idSeq++;
          b.x = s.x + (k - (n - 1) / 2) * (spec.spread || 12);
          b.y = s.y - 18;
          b.vy = -spec.bulletSpeed;
          b.r = Shapes.hitOf('bullet');
          b.dmg = st.damage * spec.dmgMul;
          b.crit = this.rng() < spec.crit;
          b.critMult = spec.critMult;
          b.pierce = spec.pierce;
          b.bossMul = 1;
          b.owner = 'summon';
          b.summonKind = s.kind;
          b.hit = {};
          b.dead = false;
          b.phase = this.rng.range(0, Math.PI * 2);
          this.bullets.push(b);
          this.shots++;
        }
        this.pushEvent({ type: 'summonFire', kind: s.kind, x: s.x, y: s.y - 18 });
        s.fireT += spec.interval;
      }
      if (s.fireT < 0) s.fireT = 0;
    }
  };

  /** 清屏：小怪即死，精英 / Boss 受 35% 最大生命 */
  Battle.prototype.clearScreen = function () {
    var killed = 0;
    var total = this.monsters.length;
    for (var i = this.monsters.length - 1; i >= 0; i--) {
      var m = this.monsters[i];
      if (m.dead) continue;
      if (m.boss || m.elite) this.damageMonsterRaw(m, m.maxHp * 0.35, false, { allowExplode: false });
      else { this.killMonster(m, false, 'clear', false); killed++; }
    }
    this.pushEvent({ type: 'clear', x: L.centerX, y: 420, killed: killed, total: total });
    return killed;
  };

  /** 全场伤害（雷罚） */
  Battle.prototype.damageAll = function (dmg) {
    var hit = 0;
    for (var i = this.monsters.length - 1; i >= 0; i--) {
      var m = this.monsters[i];
      if (m.dead) continue;
      this.damageMonsterRaw(m, dmg, false, { allowExplode: false });
      hit++;
    }
    this.pushEvent({ type: 'bolt', x: L.centerX, y: 400, hit: hit, dmg: dmg });
    return hit;
  };

  Battle.prototype.grantDoubleFire = function (seconds) {
    this.doubleFireSeconds = Math.max(this.doubleFireSeconds, seconds || this.Config.BATTLE.adDoubleSeconds);
    this.adDoubleUntil = Math.max(this.adDoubleUntil, this.time + this.doubleFireSeconds);
    this.pushEvent({ type: 'doubleFire', seconds: this.doubleFireSeconds });
  };

  Battle.prototype.update = function (seconds) {
    var dt = Math.min(0.05, Math.max(0, Number(seconds) || 0));
    if (!dt) return;
    this.flash = Math.max(0, this.flash - dt * 2.6);
    this.shake = Math.max(0, this.shake - dt * 26);
    this.hero.recoil = Math.max(0, this.hero.recoil - dt * 7);
    this.hero.fireFlash = Math.max(0, this.hero.fireFlash - dt * 9);
    this.hero.flash = Math.max(0, this.hero.flash - dt * 3.2);
    this.waveBannerT = Math.max(0, this.waveBannerT - dt);

    if (this.pendingPerk) return;
    if (this.phase !== 'running') return;

    this.time += dt;
    this.waveT += dt;

    this.updateHero(dt);
    this.updateWave(dt);
    this.updateFiring(dt);
    this.updateSummons(dt);
    this.updateSpawn(dt);
    this.updateProps(dt);
    this.updateMonsters(dt);
    this.updateBullets(dt);
    this.updateEnemyBolts(dt);
    this.updatePerks(dt);
    this.checkVictory();
    this.updateScore();

    var i;
    for (i = 0; i < this.monsters.length; i++) {
      if (this.monsters[i].flash > 0) this.monsters[i].flash = Math.max(0, this.monsters[i].flash - dt * 8);
    }
    for (i = 0; i < this.props.length; i++) {
      if (this.props[i].flash > 0) this.props[i].flash = Math.max(0, this.props[i].flash - dt * 8);
    }
  };

  Battle.prototype.updateHero = function (dt) {
    var h = this.hero;
    var prev = h.x;
    var diff = h.targetX - h.x;
    var moveMul = (this.metaBonus.moveMul || 1) * (this.perkStats.moveMul || 1);
    var maxSpeed = (h.direct ? this.Config.BATTLE.dragMaxSpeed : this.Config.BATTLE.heroMaxSpeed) * moveMul;
    var step;
    if (h.direct) {
      step = diff;
    } else {
      step = diff * Math.min(1, dt * this.Config.BATTLE.heroFollow);
    }
    var maxStep = maxSpeed * dt;
    if (step > maxStep) step = maxStep;
    if (step < -maxStep) step = -maxStep;
    h.x = Shapes.clamp(h.x + step, L.heroMinX, L.heroMaxX);
    h.vx = (h.x - prev) / dt;
    h.suppressT = Math.max(0, (h.suppressT || 0) - dt);
  };

  Battle.prototype.updateWave = function (dt) {
    if (this.waveT < this.waveDuration) return;
    if (this.level && this.wave >= this.level.waves) {
      this.awaitingVictory = true;
      return;
    }
    this.waveT -= this.waveDuration;
    this.wave++;
    this.vanguardT = 0.35;
    this.scheduleWaveBurst();
    this.pushEvent({ type: 'wave', wave: this.wave });
    this.waveBannerT = 1.8;
    // 战鼓章节：Boss 提前一波压阵，章末两波都在光环下；其余章节仍在末波登场
    var mech = (this.level && this.level.bossName) ? Config.bossMechOf(this.level.chapter) : '';
    // 战鼓通常提前 1 波登场；第 1 章教学关改末波登场，避免光环空窗劝退
    var earlyAura = mech === 'aura' && !(this.level && this.level.chapter <= 1);
    var bossWave = this.level ? (earlyAura ? Math.max(1, this.level.waves - 1) : this.level.waves) : 0;
    var lastWave = this.level && this.wave >= bossWave;
    if (lastWave) {
      // 每关最后一波必有 Boss：有章节 Boss 上章节 Boss，否则上魔将
      if (this.bossSpawnedWave !== this.wave) this.spawnBoss(!!this.level.bossName);
    } else if (this.wave % this.Config.BATTLE.bossEvery === 0 && this.bossSpawnedWave !== this.wave) {
      this.spawnBoss(false);
    }
  };

  Battle.prototype.updateFiring = function (dt) {
    this.hero.sealT = Math.max(0, (this.hero.sealT || 0) - dt);
    if (this.hero.sealT > 0) return;
    var st = this.stats();
    this.fireT -= dt;
    var guard = 0;
    var suppressMul = (this.hero.suppressT || 0) > 0 ? 1.35 : 1;
    while (this.fireT <= 0 && guard < 6) {
      guard++;
      this.fire();
      this.fireT += st.interval * suppressMul;
    }
    if (this.fireT < 0) this.fireT = 0;
  };

  /**
   * 中路散布半宽：第 1 波压在自动火力命中圆内，之后逐步加满到宽中路。
   * 子弹半径+怪半径≈25，开局散布须 ≤22，否则中路不动也会漏怪。
   */
  Battle.prototype.monsterSpread = function () {
    var full = L.centerSpread;
    var t = Math.min(1, 0.26 + 0.16 * Math.max(0, this.wave - 1));
    // 引导章限制散布，避免「去打道具时中路边缘漏怪」过早劝退
    if (this.level && this.level.chapter <= (this.Config.WAVE.guideChapters || 0)) {
      t = Math.min(t, 0.42);
    }
    return full * t;
  };

  /** 场上存活小怪数（不含 Boss），用于软上限与并行出怪 */
  Battle.prototype.aliveMobCount = function () {
    var n = 0;
    for (var i = 0; i < this.monsters.length; i++) {
      var m = this.monsters[i];
      if (m && !m.dead && !m.boss) n++;
    }
    return n;
  };

  Battle.prototype.maxAliveMobs = function () {
    var w = this.Config.WAVE;
    var n = Math.min(w.maxAliveCap, Math.floor(w.maxAliveBase + w.maxAlivePerWave * Math.max(0, this.wave - 1)));
    if (this.level && this.level.chapter <= (w.guideChapters || 0)) {
      // 引导章：仍封顶，但要够潮汐感（W1≈8，中后段贴近全局）
      n = Math.min(n, 6 + this.wave * 2);
    }
    return n;
  };

  /** 波次开场潮汐数量 */
  Battle.prototype.waveBurstCount = function () {
    var w = this.Config.WAVE;
    var n = Math.floor((w.burstBase || 0) + (w.burstPerWave || 0) * Math.max(0, this.wave - 1));
    n = Math.min(w.burstCap || 22, n);
    return Math.min(this.maxAliveMobs(), Math.max(0, n));
  };

  Battle.prototype.scheduleWaveBurst = function () {
    this.pendingBurst = this.waveBurstCount();
  };

  Battle.prototype.extraSpawnChance = function () {
    var w = this.Config.WAVE;
    var from = w.extraSpawnFromWave;
    if (this.level && this.level.chapter <= (w.guideChapters || 0)) {
      from = Math.max(from, w.guideExtraFromWave || from);
    }
    if (this.wave < from) return 0;
    return Math.min(w.extraSpawnChanceMax,
      w.extraSpawnChance + w.extraSpawnChancePerWave * (this.wave - from));
  };

  Battle.prototype.updateSpawn = function (dt) {
    if (this.freeze) return;
    if (this.awaitingVictory) return;
    if (this.time < this.spawnFreezeUntil) return;
    // 开场潮汐：尽快把 pendingBurst 灌满场上
    var burstGuard = 0;
    while ((this.pendingBurst || 0) > 0 && this.aliveMobCount() < this.maxAliveMobs() && burstGuard < 8) {
      burstGuard++;
      this.pendingBurst--;
      this.spawnMonster(null, { y: L.spawnY - this.rng.range(0, 40) });
    }
    if (this.vanguardT > 0) {
      this.vanguardT -= dt;
      if (this.vanguardT <= 0 && this.vanguardWave !== this.wave) {
        this.vanguardWave = this.wave;
        // 先锋只提前从顶部入场，禁止中场凭空出现
        if (this.aliveMobCount() < this.maxAliveMobs()) {
          this.spawnMonster(null, { y: L.spawnY });
        }
      }
    }
    this.spawnT -= dt;
    var guard = 0;
    while (this.spawnT <= 0 && guard < 4) {
      guard++;
      if (this.aliveMobCount() >= this.maxAliveMobs()) {
        this.spawnT += this.waveInterval() * 0.35;
        break;
      }
      var first = this.spawnMonster();
      // 中后期同帧额外一只：刻意错开 x，形成并行；第 1–2 波不加
      if (this.aliveMobCount() < this.maxAliveMobs() && this.rng() < this.extraSpawnChance()) {
        var ox = first ? first.x : L.centerX;
        var spread = this.monsterSpread();
        var side = ox <= L.centerX ? 1 : -1;
        var x2 = Shapes.clamp(ox + side * Math.max(36, spread * 0.55), L.centerX - spread, L.centerX + spread);
        this.spawnMonster(null, { x: x2 });
      }
      this.spawnT += this.waveInterval() * this.rng.range(0.92, 1.08);
    }
  };

  /** 弩矢：落到防线判定列，命中则压制英雄射速 1.7× 持续 1.4 秒 */
  Battle.prototype.updateEnemyBolts = function (dt) {
    var arr = this.enemyBolts || (this.enemyBolts = []);
    for (var i = arr.length - 1; i >= 0; i--) {
      var b = arr[i];
      b.y += (b.vy || 300) * dt;
      if (b.y >= L.heroY - 8) {
        if (Math.abs(this.hero.x - b.x) < (b.r || 22)) {
          this.hero.suppressT = Math.max(this.hero.suppressT || 0, b.suppress || 1.0);
          if (b.seal) this.hero.sealT = Math.max(this.hero.sealT || 0, b.seal);
          this.shake = Math.max(this.shake || 0, b.beam ? 7 : 4);
          this.pushEvent({ type: 'suppress', x: b.x, y: L.heroY, beam: !!b.beam, seal: !!b.seal });
        }
        arr.splice(i, 1);
        continue;
      }
      if (b.y > 900) arr.splice(i, 1);
    }
  };

  Battle.prototype.updateProps = function (dt) {
    this.propT -= dt;
    if (this.propT <= 0) {
      // 两侧同时补货：同侧才能排成纵深队列
      this.spawnProp('left');
      this.spawnProp('right');
      this.propSide = this.propSide === 'left' ? 'right' : 'left';
      this.propT = Config.propInterval(this.wave) * this.rng.range(0.94, 1.06);
    }
    for (var i = this.props.length - 1; i >= 0; i--) {
      var p = this.props[i];
      p.bob += dt;
      // 补位：线性滑动到槽位，一步到位而不是无限逼近
      var dy = p.targetY - p.y;
      if (dy) {
        var step = this.Config.PROP.slideSpeed * dt;
        if (Math.abs(dy) <= step) p.y = p.targetY;
        else p.y += dy > 0 ? step : -step;
      }
      // 默认不自动消失：等玩家打掉。仅 expireFront 开启时队首倒计时
      if (!this.Config.PROP.expireFront) continue;
      if (p.slot !== 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        this.dequeueProp(p);
        this.pushEvent({ type: 'propExpire', side: p.side, x: p.x, y: p.y });
      }
    }
  };

  Battle.prototype.updateMonsters = function (dt) {
    if (this.freeze) return;
    for (var i = this.monsters.length - 1; i >= 0; i--) {
      var m = this.monsters[i];
      if (!m || m.dead) continue;
      if (m.burnT > 0) {
        m.burnT -= dt;
        if (m.burnDps > 0) this.damageMonsterRaw(m, m.burnDps * dt, false, { burn: true, allowExplode: false });
        if (m.dead) continue;
      }
      if (m.slowT > 0) {
        m.slowT -= dt;
        if (m.slowT <= 0) m.slowPct = 0;
      }
      var speed = m.speed * (1 - (m.slowT > 0 ? m.slowPct : 0));
      // 减速场：全场持续减速，与命中减速取更强者
      if (this.time < this.slowFieldUntil) speed *= (1 - this.slowFieldPct);
      // 战鼓光环：Boss 在场时小怪持续提速
      if (!m.boss && this.bossAura()) speed *= this.auraParams().speed;
      // 章节 Boss 机制：唤潮（周期召唤）与墨罚射线（蓄力后宽射线压制）
      if (m.boss && m.mech === 'summon') {
        m.summonT -= dt;
        if (m.summonT <= 0 && this.monsters.length < 48) {
          var spec = Config.BOSS_MECH.summon;
          m.summonT = spec.interval;
          var pool = (this.level && this.level.types && this.level.types.length) ? this.level.types : ['yao'];
          for (var sk = 0; sk < spec.count; sk++) {
            var tid = pool[Math.floor(this.rng() * pool.length)];
            this.spawnMonster(tid, {
              x: Shapes.clamp(m.x + (sk ? 32 : -32), 60, 420),
              y: m.y + 6,
              hp: Math.max(this.waveHp() * spec.hpScale, m.maxHp * 0.04)
            });
          }
          this.bossSummons += spec.count;
          this.pushEvent({ type: 'bossSummon', x: m.x, y: m.y, n: spec.count });
        }
      } else if (m.boss && m.mech === 'beam') {
        var bspec = Config.BOSS_MECH.beam;
        if (m.beamCharge > 0) {
          m.beamCharge -= dt;
          if (m.beamCharge <= 0) {
            this.bossBeams++;
            this.enemyBolts.push({
              x: m.aimX, y: m.y + m.r, vy: bspec.boltSpeed,
              r: bspec.radius, suppress: bspec.suppress, seal: bspec.seal,
              beam: true, dead: false
            });
            this.pushEvent({ type: 'bossBeam', x: m.aimX, y: m.y });
          }
        } else {
          m.beamT -= dt;
          if (m.beamT <= 0) {
            m.beamT = bspec.interval;
            m.beamCharge = bspec.warn;
            m.aimX = Shapes.clamp(this.hero.x, L.heroMinX, L.heroMaxX);
            this.pushEvent({ type: 'bossAim', x: m.x, y: m.y, aimX: m.aimX, warn: bspec.warn });
          }
        }
      }
      // 鼓动巫：周期性治疗周围怪（不回自己），压线越久越难啃
      if (m.healer) {
        m.healT -= dt;
        if (m.healT <= 0) {
          m.healT = 2.6;
          var healed = 0;
          for (var j = 0; j < this.monsters.length; j++) {
            var ally = this.monsters[j];
            if (!ally || ally.dead || ally === m) continue;
            if (Math.abs(ally.x - m.x) > 130 || Math.abs(ally.y - m.y) > 150) continue;
            if (ally.hp >= ally.maxHp) continue;
            ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp * 0.06);
            ally.flash = Math.max(ally.flash, 0.25);
            healed++;
          }
          if (healed) this.pushEvent({ type: 'heal', x: m.x, y: m.y, n: healed });
        }
      }
      // 弩鬼：推进到 holdY 后驻停，蓄力 0.75s（可读预警）后朝锁定列射一发弩矢
      if (m.archer) {
        if (m.y >= m.holdY - 1) {
          speed = 0;
          if (m.chargeT > 0) {
            m.chargeT -= dt;
            if (m.chargeT <= 0) {
              this.enemyBolts.push({ x: m.aimX, y: m.y + m.r, vy: 300, dead: false });
              this.pushEvent({ type: 'bolt', x: m.aimX, y: m.y });
            }
          } else {
            m.shootT -= dt;
            if (m.shootT <= 0) {
              m.shootT = 2.6;
              m.chargeT = 0.75;
              m.aimX = Shapes.clamp(this.hero.x, L.heroMinX, L.heroMaxX);
              this.pushEvent({ type: 'aim', x: m.x, y: m.y, aimX: m.aimX, warn: 0.75 });
            }
          }
        }
      }
      m.y += speed * dt;
      if (m.y + m.r >= L.defenseY) {
        if (this.shielded()) {
          // 护盾顶住：视觉上英雄后仰一下（只影响渲染，不改判定）
          m.y = Math.min(m.y, L.defenseY - m.r + 40);
          this.hero.flash = 1;
        } else {
          this.defeat('breach', m);
          return;
        }
      }
    }
  };

  Battle.prototype.updateBullets = function (dt) {
    for (var i = this.bullets.length - 1; i >= 0; i--) {
      var b = this.bullets[i];
      b.y += b.vy * dt;
      if (b.y < L.hudH - 20) {
        this.removeBullet(i);
        continue;
      }
      this.resolveBullet(b);
      if (b.dead) this.removeBullet(i);
    }
  };

  Battle.prototype.removeBullet = function (index) {
    var b = this.bullets[index];
    var last = this.bullets.pop();
    if (index < this.bullets.length) this.bullets[index] = last;
    this.bulletPool.release(b);
  };

  Battle.prototype.removeMonster = function (m) {
    var idx = this.monsters.indexOf(m);
    if (idx < 0) return;
    var last = this.monsters.pop();
    if (idx < this.monsters.length) this.monsters[idx] = last;
    this.monsterPool.release(m);
  };

  Battle.prototype.resolveBullet = function (b) {
    var candidates = [];
    var i;
    for (i = 0; i < this.monsters.length; i++) {
      var m = this.monsters[i];
      if (!m.dead && !b.hit['m' + m.id] && Shapes.circleHit(b.x, b.y, b.r, m.x, m.y, m.r)) {
        candidates.push({ kind: 'm', obj: m, key: 'm' + m.id });
      }
    }
    for (i = 0; i < this.props.length; i++) {
      var p = this.props[i];
      // 纵深队列：只有队首（最下、slot 0）可被击中，其余子弹穿透
      if (p.slot !== 0) continue;
      if (!b.dead && !b.hit['p' + p.id] && Shapes.circleHit(b.x, b.y, b.r, p.x, p.y, p.r)) {
        candidates.push({ kind: 'p', obj: p, key: 'p' + p.id });
      }
    }
    if (!candidates.length) return;
    candidates.sort(function (a, c) { return c.obj.y - a.obj.y; });
    for (var k = 0; k < candidates.length; k++) {
      if (b.dead) break;
      var c = candidates[k];
      b.hit[c.key] = 1;
      if (c.kind === 'm') this.damageMonster(c.obj, b);
      else {
        this.damageProp(c.obj, b);
        b.dead = true;
      }
    }
  };

  Battle.prototype.damageMonster = function (m, b) {
    if (m.dead) return;
    this.hits++;
    var dmg = b.dmg * (b.crit ? (b.critMult || this.Config.BATTLE.critMult) : 1);
    if (m.boss) dmg *= (b.bossMul || 1);
    else if (m.elite) dmg *= (b.bossMul || 1);
    // 战鼓光环：Boss 在场时小怪减伤（打 Boss 才是解法）
    if (!m.boss && this.bossAura()) dmg *= this.auraParams().dr;
    m.flash = 1;
    var st = this.stats();
    // 护盾怪：先扣盾，盾破前不掉血
    if (m.shield > 0) {
      var absorbed = Math.min(m.shield, dmg);
      m.shield -= absorbed;
      dmg -= absorbed;
      this.pushEvent({ type: 'hit', x: m.x, y: m.y - 4, crit: false, dmg: absorbed, kind: 'shield' });
      if (dmg <= 0.0001) {
        if (b.pierce > 0) b.pierce--;
        else b.dead = true;
        return;
      }
    }
    if (st.slowPct > 0 && !m.immuneSlow) {
      m.slowPct = Math.max(m.slowPct, st.slowPct);
      m.slowT = Math.max(m.slowT, st.slowDur);
    }
    if (this.perkStats.burnDps > 0) {
      m.burnDps = Math.max(m.burnDps, this.perkStats.burnDps);
      m.burnT = Math.max(m.burnT, this.perkStats.burnDur);
    }
    if (m.hp <= dmg) {
      this.killMonster(m, b.crit, 'bullet');
    } else {
      m.hp -= dmg;
      this.pushEvent({ type: 'hit', x: m.x, y: m.y - 4, crit: b.crit, dmg: dmg, kind: 'monster' });
      if (b.crit) this.shake = Math.max(this.shake, 1.6);
    }
    if (b.pierce > 0) b.pierce--;
    else b.dead = true;
  };

  /** 灼烧/爆炸等无子弹伤害；allowExplode 控制是否连锁 */
  Battle.prototype.damageMonsterRaw = function (m, dmg, crit, opts) {
    if (m.dead) return;
    opts = opts || {};
    var allowExplode = opts.allowExplode !== false;
    if (!m.boss && this.bossAura()) dmg *= this.auraParams().dr;
    m.flash = Math.max(m.flash, 0.35);
    if (m.shield > 0) {
      var absorbed = Math.min(m.shield, dmg);
      m.shield -= absorbed;
      dmg -= absorbed;
      if (!opts.burn) this.pushEvent({ type: 'hit', x: m.x, y: m.y - 4, crit: false, dmg: absorbed, kind: 'shield' });
      if (dmg <= 0.0001) return;
    }
    if (m.hp <= dmg) {
      this.killMonster(m, !!crit, opts.burn ? 'burn' : 'explode', allowExplode);
    } else {
      m.hp -= dmg;
      if (!opts.burn) {
        this.pushEvent({ type: 'hit', x: m.x, y: m.y - 4, crit: !!crit, dmg: dmg, kind: 'monster' });
      }
    }
  };

  Battle.prototype.killMonster = function (m, crit, source, allowExplode) {
    if (m.dead) return;
    m.dead = true;
    m.hp = 0;
    this.kills++;
    if (m.boss) this.bossKills++;
    this.shake = Math.max(this.shake, m.boss ? 9 : 2.2);
    this.pushEvent({
      type: 'kill', x: m.x, y: m.y, boss: m.boss, chapter: m.chapterBoss,
      glyph: m.glyph, crit: !!crit, name: m.name, source: source || 'bullet'
    });
    var maxHp = m.maxHp;
    var x = m.x;
    var y = m.y;
    var boss = m.boss;
    var chapter = m.chapterBoss;
    var canSplit = m.split && !m.boss && m.y < L.defenseY - 120;
    this.removeMonster(m);
    // 分裂怪：死亡裂成两只轻量墨妖（只裂一层，避免无限增殖）
    if (canSplit && this.monsters.length < 60) {
      this.pushEvent({ type: 'split', x: x, y: y });
      // 裂体从尸体位置往后退一段，避免生成在防线以内直接判负
      var cy = Math.min(y, L.defenseY - 30);
      this.spawnMonster('yao', { x: x - 4, y: cy, hp: maxHp * 0.35 });
      this.spawnMonster('yao', { x: x + 4, y: cy, hp: maxHp * 0.35 });
    }
    if (boss) {
      this.flash = 0.9;
      this.shake = 12;
      if (this.perkStats.bossShield > 0) {
        this.shieldUntil = Math.max(this.shieldUntil, this.time + this.perkStats.bossShield);
      }
      this.onBossKilled(!!chapter);
    }
    if (allowExplode !== false && this.perkStats.explodePct > 0) {
      var radius = this.perkStats.explodeRadius;
      var pct = this.perkStats.explodePct;
      for (var i = this.monsters.length - 1; i >= 0; i--) {
        var other = this.monsters[i];
        if (other.dead) continue;
        var dx = other.x - x;
        var dy = other.y - y;
        if (dx * dx + dy * dy <= radius * radius) {
          this.damageMonsterRaw(other, maxHp * pct, false, { allowExplode: false, burn: false });
        }
      }
      this.pushEvent({ type: 'explode', x: x, y: y, radius: radius });
    }
  };

  Battle.prototype.onBossKilled = function (chapter) {
    if (this.level && this.wave >= this.level.waves) return;
    if (this.wave % this.Config.BATTLE.bossEvery !== 0) return;
    if (this.autoPerk) {
      var options = Perks.roll(this);
      if (options.length) {
        Perks.apply(this, options[0].id);
        this.pushEvent({ type: 'perk', id: options[0].id, name: options[0].name, auto: true });
      }
      return;
    }
    var options = Perks.roll(this);
    this.pendingPerk = options.length ? options : null;
    if (this.pendingPerk) {
      this.pushEvent({ type: 'perks', ids: this.pendingPerk.map(function (p) { return p.id; }) });
    }
  };

  Battle.prototype.choosePerk = function (id) {
    if (!this.pendingPerk) return false;
    var ok = Perks.apply(this, id);
    if (ok) {
      this.pendingPerk = null;
      this.pushEvent({ type: 'perk', id: id, name: (Perks.byId[id] || {}).name });
    }
    return ok;
  };

  Battle.prototype.updatePerks = function (dt) {
    if (this.perkStats.healPeriod > 0) {
      this.healT -= dt;
      if (this.healT <= 0) {
        this.healT += this.perkStats.healPeriod;
        this.shieldUntil = Math.max(this.shieldUntil, this.time + this.perkStats.healShield);
        this.pushEvent({ type: 'heal', x: this.hero.x, y: L.heroY, shield: this.perkStats.healShield });
      }
    }
  };

  Battle.prototype.damageProp = function (p, b) {
    // 道具逐颗结算且不吃暴击：每颗子弹固定 hitDamage（默认 1），暴击只作用于怪物
    var dmg = this.Config.PROP.hitDamage || 1;
    p.hp -= dmg;
    p.flash = 1;
    this.hits++;
    this.pushEvent({
      type: 'hit', x: p.x, y: p.y - 6, crit: false, dmg: dmg, kind: 'prop',
      tier: p.hp > 0 ? this.propWearTier(p) : 2, slot: p.slot
    });
    if (p.hp <= 0) {
      p.hp = 0;
      this.breakProp(p);
    }
  };

  Battle.prototype.breakProp = function (p) {
    var tier = this.propWearTier(p);
    this.dequeueProp(p);
    this.propsBroken++;
    this.shake = Math.max(this.shake, 5.2);
    var spec = this.applyBuff(p.buff);
    this.pushEvent({
      type: 'break', x: p.x, y: p.y, side: p.side, id: p.buff,
      glyph: p.glyph, name: spec ? spec.name : '', from: { x: p.x, y: p.y },
      tier: tier, hitstop: 0.07
    });
  };

  Battle.prototype.checkVictory = function () {
    if (this.phase !== 'running') return;
    if (!this.level) return;
    if (!this.awaitingVictory && this.wave >= this.level.waves && this.waveT >= this.waveDuration) {
      this.awaitingVictory = true;
    }
    if (this.awaitingVictory && this.monsters.length === 0) this.victory();
  };

  Battle.prototype.victory = function () {
    if (this.phase !== 'running') return;
    this.phase = 'victory';
    this.victoryReason = 'clear';
    this.updateScore();
    this.pushEvent({ type: 'victory', wave: this.wave, x: this.hero.x, y: L.heroY });
  };

  Battle.prototype.updateScore = function () {
    this.score = Math.floor(this.time * 2 + this.kills * 10 + this.propsBroken * 30 + (this.wave - 1) * 150);
  };

  Battle.prototype.defeat = function (reason, monster) {
    if (this.phase !== 'running') return;
    this.phase = 'defeat';
    this.defeatReason = reason || 'breach';
    this.updateScore();
    this.pushEvent({
      type: 'defeat', reason: this.defeatReason,
      x: monster ? monster.x : this.hero.x,
      y: monster ? monster.y : L.defenseY
    });
    this.shake = 14;
  };

  Battle.prototype.revive = function () {
    if (this.phase !== 'defeat') return false;
    if (this.reviveUsed) return false;
    this.reviveUsed = true;
    this.revived = true;
    this.phase = 'running';
    this.defeatReason = '';
    for (var i = this.monsters.length - 1; i >= 0; i--) this.monsterPool.release(this.monsters[i]);
    this.monsters.length = 0;
    for (var j = this.bullets.length - 1; j >= 0; j--) this.bulletPool.release(this.bullets[j]);
    this.bullets.length = 0;
    this.summons.length = 0;
    this.shieldUntil = this.time + this.Config.BATTLE.reviveShield;
    this.spawnT = 1.6;
    this.vanguardT = 0;
    this.vanguardWave = this.wave;
    this.propT = 1.0;
    this.pushEvent({ type: 'revive', x: this.hero.x, y: L.heroY });
    return true;
  };

  /* -------- 调试面板用 -------- */
  Battle.prototype.debugAddWave = function () {
    this.wave++;
    this.waveT = 0;
    this.waveBannerT = 1.8;
    this.pushEvent({ type: 'wave', wave: this.wave });
    if (this.wave % this.Config.BATTLE.bossEvery === 0) this.spawnBoss(false);
  };

  Battle.prototype.debugSpawnProp = function (side) {
    side = side || (this.rng() < 0.5 ? 'left' : 'right');
    if (!this.propBudget) this.propBudget = { left: 1, right: 1 };
    if ((this.propBudget[side] || 0) <= 0) this.propBudget[side] = 1;
    return this.spawnProp(side);
  };

  Battle.prototype.debugKillAll = function () {
    for (var i = this.monsters.length - 1; i >= 0; i--) {
      var m = this.monsters[i];
      this.kills++;
      this.pushEvent({ type: 'kill', x: m.x, y: m.y, boss: m.boss, glyph: m.glyph, crit: false });
      this.monsterPool.release(m);
    }
    this.monsters.length = 0;
  };

  return Battle;
}));
