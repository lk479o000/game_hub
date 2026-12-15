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
      require('./config'), require('./rng'), require('./board'), require('./hero'), require('./sigils'),
      require('./talents')
    );
  } else {
    root.EmberWatch = root.EmberWatch || {};
    root.EmberWatch.Battle = factory(
      root.EmberWatch.Config, root.EmberWatch.Rng,
      root.EmberWatch.Board, root.EmberWatch.Hero, root.EmberWatch.Sigils,
      root.EmberWatch.Talents
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (C, Rng, Board, Hero, Sigils, Talents) {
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
    // 局外天赋（v2.14）：只影响开局数值，不改动战斗中已有的规则
    this.talents = Talents.parse(options.talents);
    // 精英词缀（v2.14）：独立随机流，避免影响出怪方向/波次洗牌
    this.affixesEnabled = options.affixes !== false;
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
    // 关卡机制可以改篝火耐久上限（例如 L5 兽潮只有 70）
    this.maxHp = (this.level.rule && this.level.rule.maxHp) || C.BASE_HP;
    // 局外天赋（v2.14）：开局金币 / 篝火上限 / 巡逻速度 / 符印伤害
    var talent = Talents.bonuses(this.talents);
    this.talentSpeed = talent.heroSpeed;
    this.talentPower = talent.damage;
    this.coins += talent.startCoins;
    this.maxHp += talent.maxHp;
    this.baseHp = this.maxHp;
    this.wave = 1;
    this.state = 'prep';           // prep | fighting | intermission | victory | defeat
    this.defeatReason = null;      // hp | dawn（L5 天亮限时）
    // 第一波前只有一次准备阶段：30 秒真实倒计时，商店可用，可随时「立即开始」
    this.prepTimer = C.PREP_FIRST;
    this.prepPaused = false;       // 引导卡片/逐字引导没走完时暂停倒计时
    this.settleTimer = 0;          // 波间自动开波倒计时（真实秒）
    // 商店不再随第 1 波关闭：战斗中/波间都能继续买（只受金币、空格与合成机会限制）。
    // 字段保留为 false，兼容存档与结算字段。
    this.shopClosed = false;
    this.liveBuys = 0;             // 战斗中（非准备阶段）买下的次数
    this.mergeBuys = 0;            // 棋盘满时「买下即合成」的次数
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.spawnInterval = C.SPAWN_INTERVAL;
    this.spawnSideBag = [];
    // 精英词缀用独立随机流（固定种子 → 同一局可复现），不挤占出怪/战斗的 rng
    this.affixRng = new Rng((this.seed ^ 0x5f3759df) >>> 0);
    this.affixSpawns = 0;
    this.spawnSideCount = { top: 0, right: 0, bottom: 0, left: 0 };
    this.waveTotal = C.waveSize(this.levelIndex, 1);
    this.enemies = [];
    this.projectiles = [];
    this.kills = 0;
    this.eliteKills = 0;
    this.bossKills = 0;
    this.waveCleared = 0;
    this.buyCount = 0;
    this.reinforceCount = 0;
    this.supplyBlocks = 0;
    this.crateSqueeze = 0;
    this.blockedCount = 0;
    this.armorBroken = 0;
    this.nightDrain = 0;
    this.evolves = 0;
    // 护送（L5）：抵达/损失计数与累计修补量
    this.escorts = [];
    this.escortSeq = 0;
    this.escortSpawned = 0;
    this.escortArrived = 0;
    this.escortLost = 0;
    this.escortRepair = 0;
    // 提灯护罩（L5）：护送溢出的补给凝成的护罩，任何伤害都先扣它
    this.lampShield = 0;
    this.lampAbsorbed = 0;
    // 余烬祭坛（L7/L9）：本关指定一格，第一次买上去的符印直接 2 阶（每局一次）
    this.altarIndex = (this.level.rule && this.level.rule.altar)
      ? this.level.rule.altar.index : -1;
    this.altarUsed = false;
    // 战斗交互：暴击 / 钉住（定身）统计，供结算与测试读取
    this.crits = 0;
    this.critDamage = 0;
    this.pins = 0;
    this.ward = 0;
    this.wardAbsorbed = 0;
    this.wardGained = 0;
    this.resistBlocked = 0;        // 被怪物抗性削掉的伤害总量（统计/测试用）
    this.chargeSide = null;
    this.chargeCount = 0;
    this.sold = 0;
    this.spent = 0;
    this.refunded = 0;
    this.bought = {};
    this.elapsed = 0;
    this.realElapsed = 0;
    this.dawnBase = 0;             // L5 黎明计时的起点（第一波开始时设置）
    this.dawnStarted = false;
    this.dawnSurvived = false;     // 「撑到天亮」过关（只剩零星杂兵）
    this.acc = 0;
    this.alpha = 0;
    this.slowTimer = 0;
    this.hornCooldown = 0;
    this.frostTimer = 0;
    this.frostFactor = 1;
    this.heroBuffTimer = 0;
    this.heroBuffScale = 1;
    // 战场补给（第 1 波后金币的唯一消耗口）：每关有次数上限 + 冷却
    this.supplies = {};
    for (var si = 0; si < C.SUPPLY_ORDER.length; si++) {
      var supplyId = C.SUPPLY_ORDER[si];
      this.supplies[supplyId] = { uses: 0, cd: 0 };
    }
    this.supplyUses = 0;
    this.supplySpent = 0;
    // 出售撤销：只保留最近一次出售，超过 SELL_UNDO_TIME 或开波后失效
    this.lastSell = null;
    this.interestEarned = 0;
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

  /** 当前可治疗的耐久上限：空投箱压住符印时上限暂时降低（每枚 lockCap） */
  Battle.prototype.hpCap = function () {
    var rule = this.level.rule || {};
    var penalty = (rule.lockCap || 0) * (this.blockedCount || 0);
    return Math.max(20, this.maxHp - penalty);
  };

  Battle.prototype.inPrep = function () {
    return this.state === 'prep';
  };

  /**
   * 长夜冰甲封住月光：护甲没碎完时，篝火治疗（月光草/紧急修补）全部失效。
   * 纯堆输出拖长战斗并不会换来续航，只有把甲冻碎才能恢复补给。
   */
  Battle.prototype.healSealed = function () {
    var armor = this.level.rule && this.level.rule.armor;
    if (!armor || !armor.sealHeal) return false;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.alive && e.armorLayers > 0) return true;
    }
    return false;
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

  /** 第一个可放置的空格（没有则 -1） */
  Battle.prototype.firstEmptyCell = function () {
    var cells = this.layout.placeable;
    for (var i = 0; i < cells.length; i++) {
      if (this.board.isEmpty(cells[i])) return cells[i];
    }
    return -1;
  };

  /**
   * 本阶段允许的棋盘符印数量：
   *   准备阶段 = min(本关 countLimit, 可放置格数) —— 保持原有「本关数量上限」；
   *   战斗/波间 = 可放置格数本身 —— 取消购买限制后由物理空格来兜底，
   *              否则「棋盘还有空格却不让买」会与「战斗中一直能买」冲突。
   */
  Battle.prototype.boardCap = function () {
    var cells = this.layout.placeable.length;
    if (this.state === 'prep') return Math.min(this.level.countLimit, cells);
    return cells;
  };

  /**
   * 新买到的符印永远是 1 阶：想「买下即合成」，棋盘上必须有一枚同种 1 阶可以叠上去。
   * 返回那枚符印的格子（没有则 -1）。
   */
  Battle.prototype.mergeTargetFor = function (type) {
    var items = this.board.items();
    for (var i = 0; i < items.length; i++) {
      var entry = items[i];
      if (entry.item.type !== type) continue;
      if (entry.item.level !== 1) continue;
      if (entry.item.level >= C.MAX_LEVEL) continue;
      return entry.index;
    }
    return -1;
  };

  /**
   * 购买受阻原因（null = 可买）：
   *   limitType  —— 本关种类上限已满（新种类放不下）
   *   limitCount —— 准备阶段的数量上限已满
   *   noRoom     —— 棋盘没有空格，且没有同种同阶可以叠上去
   * 战斗中只要「有空格」或「存在可合成的同种同阶」就允许买。
   */
  Battle.prototype.buyBlockReason = function (type) {
    var items = this.board.items();
    var types = this.typesOnBoard();
    if (types.indexOf(type) < 0 && types.length >= this.level.typeLimit) return 'limitType';
    var cap = this.boardCap();
    if (items.length < cap && this.firstEmptyCell() >= 0) return null;
    if (this.mergeTargetFor(type) >= 0) return null;
    if (this.state === 'prep' && items.length >= cap) return 'limitCount';
    return 'noRoom';
  };

  /** 引导锁：第一关的第一次放置固定下来，开战前不允许移动/出售/合成 */
  Battle.prototype.locksActive = function () {
    return this.state === 'prep' && this.waveCleared === 0;
  };

  /**
   * 买一枚并放置。
   * 目标格是空格 → 直接放；目标格是同种 1 阶符印 → 买下即合成（2 阶），
   * 这样棋盘铺满时也能继续花金币（对应「有可合成的同种同阶就允许购买」）。
   */
  Battle.prototype.buy = function (type, index) {
    if (this.isTerminal()) return { ok: false, reason: 'ended' };
    if (!Sigils.isSigil(type)) return { ok: false, reason: 'type' };
    if (!this.board.inBounds(index)) return { ok: false, reason: 'invalid' };
    if (this.board.isCampfire(index)) return { ok: false, reason: 'campfire' };
    if (this.board.isBlocked(index)) {
      this.events.push({ t: 'reject', reason: 'blocked' });
      return { ok: false, reason: 'blocked' };
    }
    if (this.shopTypes.indexOf(type) < 0) {
      this.events.push({ t: 'reject', reason: 'pool' });
      return { ok: false, reason: 'pool' };
    }
    var existing = this.board.at(index);
    if (existing && existing.locked && this.locksActive()) {
      this.events.push({ t: 'reject', reason: 'locked' });
      return { ok: false, reason: 'locked' };
    }
    if (existing && existing.type !== type) return { ok: false, reason: 'type' };
    if (existing && existing.level !== 1) {
      return { ok: false, reason: existing.level >= C.MAX_LEVEL ? 'max' : 'level' };
    }
    var limit = this.buyBlockReason(type);
    if (limit) {
      this.events.push({
        t: 'reject', reason: limit,
        limit: limit === 'limitType' ? this.level.typeLimit : this.level.countLimit
      });
      return { ok: false, reason: limit };
    }
    var cost = C.priceOf(type);
    if (this.coins < cost) {
      this.events.push({ t: 'reject', reason: 'coins', cost: cost });
      return { ok: false, reason: 'coins', cost: cost };
    }

    var item;
    var merged = false;
    var altar = !existing && this.altarIndex === index && !this.altarUsed;
    if (existing) {
      // 买下即合成：新买的 1 阶直接叠到同种 1 阶上，不占新的格
      var charge = Sigils.mergeCharge(type, existing.charge || 0, 0);
      item = this.board.createItem(type, 2);
      item.charge = charge;
      this.board.remove(index);
      this.board.place(index, item);
      merged = true;
      this.mergeBuys += 1;
    } else {
      // 祭坛格：第一次买上去的符印直接 2 阶（每局一次，卖掉不会返还祭坛）
      item = this.board.createItem(type, altar ? 2 : 1);
      this.board.place(index, item);
      if (altar) this.altarUsed = true;
    }
    if (this.state !== 'prep') this.liveBuys += 1;
    this.noteSigilIntro(type, index);
    this.coins -= cost;
    this.buyCount += 1;
    this.spent += cost;
    this.bought[type] = (this.bought[type] || 0) + 1;
    this.events.push({
      t: 'buy', index: index, type: type, level: merged || altar ? 2 : 1, cost: cost,
      live: this.state !== 'prep', merged: merged, altar: altar
    });
    if (altar) {
      this.events.push({ t: 'altar', index: index, type: type });
    }
    if (merged) {
      this.events.push({
        t: 'merge', from: index, to: index, type: type, level: 2,
        charge: item.charge, chargeFrom: [existing.charge || 0, 0], viaShop: true
      });
    }
    return { ok: true, item: item, cost: cost, type: type, merged: merged, altar: altar };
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
    if (item.locked && this.locksActive()) {
      this.events.push({ t: 'reject', reason: 'locked' });
      return { ok: false, reason: 'locked' };
    }
    var refund = C.sellValue(item.type, item.level);
    this.board.remove(index);
    this.coins += refund;
    this.refunded += refund;
    this.sold += 1;
    this.lastSell = {
      index: index, item: item, type: item.type, level: item.level,
      refund: refund, timer: C.SELL_UNDO_TIME
    };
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
    if (this.locksActive()) {
      var lockedItem = this.board.at(from);
      if (lockedItem && lockedItem.locked) {
        this.events.push({ t: 'reject', reason: 'locked' });
        return { ok: false, reason: 'locked' };
      }
    }
    var result = this.board.move(from, to);
    if (result.ok) {
      this.events.push({ t: 'move', from: from, to: to, swapped: !!result.swapped });
    } else {
      this.events.push({ t: 'reject', reason: result.reason });
    }
    return result;
  };

  /**
   * 商店在准备、战斗、波间都开放（取消战斗中的购买限制）：
   * 只要金币够，并且「有空位」或「有同种同阶可叠」，就能继续买。
   */
  Battle.prototype.shopOpen = function () {
    return !this.isTerminal();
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
    this.prepTimer = 0;
    this.settleTimer = 0;
    this.lastSell = null;         // 开波后不能再撤销出售
    // 引导锁只在「第一波前」有效：开战后棋盘的符印恢复自由（可拖动/合成）
    var lockedItems = this.board.items();
    for (var li = 0; li < lockedItems.length; li++) lockedItems[li].item.locked = false;
    this.spawnQueue = C.buildWave(this.levelIndex, this.wave, this.rng);
    this.waveTotal = this.spawnQueue.length;
    this.spawnTimer = 0;
    if (!this.dawnStarted) {
      this.dawnStarted = true;
      this.dawnBase = this.elapsed;
    }
    // 关卡机制可以压缩刷怪间隔（L5 兽潮：怪像潮水一样连着来，而不是一滴一滴）
    var waveRule = this.level.rule || {};
    this.spawnInterval = waveRule.spawnInterval
      || Math.max(0.5, C.SPAWN_INTERVAL - (this.wave - 1) * 0.05);
    this.events.push({
      t: 'waveStart', wave: this.wave, total: this.waveTotal, auto: !!auto
    });

    var rule = this.level.rule || {};
    // 「护送」：按配置的波次放出一位提灯人（L5 每波一位）
    if (rule.escort) {
      var esc = rule.escort;
      var every = Math.max(1, esc.every || 1);
      var from = esc.startWave || 1;
      if (this.wave >= from && (this.wave - from) % every === 0) this.spawnEscort();
    }
    // L2「夜袭冲锋」：开波时决定这一波哪一侧被点名（左右各 50%，可读但不可躲）
    this.chargeSide = null;
    if (rule.chargeChance && this.wave > 1 && this.rng.range(0, 1) < rule.chargeChance) {
      var sides = rule.spawnSides && rule.spawnSides.length ? rule.spawnSides : C.SPAWN_SIDES;
      this.chargeSide = sides[this.rng.int(sides.length)];
      this.chargeCount += 1;
      this.events.push({
        t: 'laneCharge', side: this.chargeSide, wave: this.wave,
        speed: rule.chargeSpeed || 1, damage: rule.chargeDamage || 1
      });
    }
    // 关卡机制「空投增援」：每 N 波开始时白送一枚随机符印（不花钱、不占商店）
    if (rule.reinforceEvery && this.wave > 1 && this.wave % rule.reinforceEvery === 0) {
      var free = this.dropReinforcement();
      if (free && free.blocked) {
        this.events.push({
          t: 'reinforceBlocked', type: free.type, index: free.index,
          lock: free.lock, wave: this.wave
        });
      } else if (free) {
        this.events.push({
          t: 'reinforce', type: free.type, index: free.index, wave: this.wave
        });
      }
    }
    return { ok: true, wave: this.wave, total: this.waveTotal, auto: !!auto };
  };

  /** 空投一枚本关池子里的符印到空格（遵守数量/种类上限；放不下就放弃） */
  Battle.prototype.dropReinforcement = function () {
    var items = this.board.items();
    var cap = Math.min(this.level.countLimit, this.layout.placeable.length);
    var empties = [];
    for (var i = 0; i < this.layout.placeable.length; i++) {
      var idx = this.layout.placeable[i];
      if (this.board.isEmpty(idx)) empties.push(idx);
    }
    // 没有空格（或已达数量上限）：箱子砸在已有符印上，该符印一段时间不能充能。
    // 于是「留一格」或「先卖掉一枚」才是正解，而不是把空投当白送。
    if (items.length >= cap || !empties.length) {
      if (!items.length) return null;
      var rule = this.level.rule || {};
      var lock = rule.lockTime || 6;
      var lockCount = Math.min(rule.lockCount || 1, items.length);
      var pool = items.slice();
      // 空投优先砸「最强的一枚」：不合成/合成后没留格，代价最直观
      if (rule.lockStrongest) {
        pool.sort(function (a, b) { return b.item.level - a.item.level; });
      }
      var first = null;
      for (var l = 0; l < lockCount; l++) {
        var pickIndex = rule.lockStrongest ? 0 : this.rng.int(pool.length);
        var pick = pool.splice(pickIndex, 1)[0];
        pick.item.lockTimer = lock;
        pick.item.lockKind = 'crate';
        if (!first) first = pick;
      }
      this.supplyBlocks += 1;
      return {
        blocked: true, index: first.index, type: first.item.type,
        lock: lock, count: lockCount
      };
    }
    var present = this.typesOnBoard();
    var pool = [];
    for (var p = 0; p < this.level.pool.length; p++) {
      var type = this.level.pool[p];
      if (present.indexOf(type) >= 0 || present.length < this.level.typeLimit) pool.push(type);
    }
    if (!pool.length) return null;
    var pickType = pool[this.rng.int(pool.length)];
    var pickIndex = empties[this.rng.int(empties.length)];
    var item = this.board.createItem(pickType, 1);
    this.board.place(pickIndex, item);
    this.reinforceCount = (this.reinforceCount || 0) + 1;
    return { type: pickType, index: pickIndex, item: item };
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

  /**
   * L5 黎明限时：从**第一波开始**计时（准备阶段的 30 秒倒计时不算），
   * 返回剩余秒数；没有黎明规则的关卡返回 null。
   */
  Battle.prototype.dawnLeft = function () {
    // v2.13：怪走得慢了，黎明限时按同样的比例放宽，否则「放慢」会平白变成「限时更紧」
    var limit = ((this.level.rule && this.level.rule.timeLimit) || 0) * C.PACE_TIME;
    if (!limit) return null;
    if (!this.dawnStarted) return limit;
    return Math.max(0, limit - (this.elapsed - this.dawnBase));
  };

  Battle.prototype.update = function (dt) {
    if (this.isTerminal()) return;
    if (!(dt > 0)) return;
    this.realElapsed += dt;

    // 关卡机制「黎明限时」：天亮前没清完兽潮，火就守不住了（不是耐久耗尽，是天亮）
    var dawnLimit = ((this.level.rule && this.level.rule.timeLimit) || 0) * C.PACE_TIME;
    if (dawnLimit > 0 && this.dawnStarted && this.dawnLeft() <= 0 && this.state !== 'victory') {
      // 「撑到天亮」：天亮时如果只剩零星几只、火还没灭，就算守住了
      // （给清场慢的流派一条非 DPS 的过关口径，而不是只有「全清」一条线）
      var grace = (this.level.rule && this.level.rule.dawnGrace) || 0;
      var left = this.waveRemaining();
      if (grace > 0 && left <= grace && this.baseHp > 0) {
        this.state = 'victory';
        this.dawnSurvived = true;
        this.events.push({
          t: 'dawnSurvive', limit: dawnLimit, wave: this.wave, left: left,
          grace: grace, hp: this.baseHp, score: this.getScore()
        });
        this.events.push({ t: 'victory', score: this.getScore(), wave: this.wave, dawn: true });
        return;
      }
      this.state = 'defeat';
      this.defeatReason = 'dawn';
      this.events.push({
        t: 'dawn', limit: dawnLimit, wave: this.wave,
        left: left, score: this.getScore()
      });
      this.events.push({ t: 'defeat', score: this.getScore(), wave: this.wave, reason: 'dawn' });
      return;
    }

    // 出售撤销窗口与补给冷却都用真实秒（读秒与倒计时一致，不被 TIME_SCALE 放慢）
    if (this.lastSell) {
      this.lastSell.timer = Math.max(0, this.lastSell.timer - dt);
      if (this.lastSell.timer === 0) this.lastSell = null;
    }
    for (var sid in this.supplies) {
      var sup = this.supplies[sid];
      if (sup.cd > 0) sup.cd = Math.max(0, sup.cd - dt);
    }
    // 空投箱压住的符印按真实秒解除（和玩家看到的倒计时一致）
    var lockSlots = this.board.slots;
    var blockedNow = 0;
    for (var li = 0; li < lockSlots.length; li++) {
      var lockedItem = lockSlots[li];
      if (lockedItem && lockedItem.lockTimer > 0) {
        lockedItem.lockTimer = Math.max(0, lockedItem.lockTimer - dt);
        if (lockedItem.lockTimer > 0) blockedNow++;
      }
    }
    // 「箱压火头」：被压住的符印占着热源，篝火的耐久上限被压低——
    // 治疗只能填到当前上限，所以靠月光草续命的打法会被箱子偷走治疗窗口。
    this.blockedCount = blockedNow;
    var capRule = (this.level.rule && this.level.rule.lockCap) || 0;
    if (capRule > 0) {
      var cap = this.hpCap();
      if (this.baseHp > cap) {
        this.crateSqueeze += this.baseHp - cap;
        this.baseHp = cap;
        this.events.push({
          t: 'crateSqueeze', blocked: blockedNow, cap: cap, hp: this.baseHp
        });
      }
    }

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
    this.hero.speedScale = (this.heroBuffTimer > 0 ? this.heroBuffScale : 1) * (this.talentSpeed || 1);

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

    this.updateEscorts(dt);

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

  /** 守夜人踩上格子：有符印就按「阶数」加充能，充满则开火并清空 */
  Battle.prototype.onHeroEnter = function (event) {
    var item = this.board.at(event.index);
    if (!item || this.board.isCampfire(event.index)) return;
    var stats = C.sigilStats(item.type, item.level);
    if (!stats) return;
    // 被空投箱压住的符印暂时不能充能（L3 机制）
    if (item.lockTimer > 0) return;

    // 每踩一次 +1 充能；合成的收益是「单次伤害更高」，并额外给一点点充能速度，
    // 让合并后腾出的格子不至于白亏（否则合并反而降低总输出）。
    var gain = 1 + (item.level - 1) * 0.25;
    item.charge = Math.min(stats.need, (item.charge || 0) + gain);
    this.charges++;
    this.chargePoints = (this.chargePoints || 0) + gain;
    var full = item.charge >= stats.need;
    this.events.push({
      t: 'sigilCharge',
      index: event.index,
      type: item.type,
      charge: item.charge,
      need: stats.need,
      gain: gain,
      full: full
    });
    if (full) this.fireSigil(event.index, item, stats);
  };

  /** 本关是否带某项优惠（数据来自 config.PERKS，最多两项） */
  Battle.prototype.hasPerk = function (id) {
    var list = (this.level.rule && this.level.rule.perks) || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i] === id) return true;
    }
    return false;
  };

  /** 当前棋盘上生效的符印羁绊（v2.15，见 config.SYNERGIES） */
  Battle.prototype.activeSynergies = function () {
    var items = this.board.items();
    var types = [];
    for (var i = 0; i < items.length; i++) types.push(items[i].item.type);
    return C.synergyOf(types);
  };

  Battle.prototype.synergy = function (id) {
    var list = this.activeSynergies();
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  };

  /** 优惠「弓术精研」：月牙弓伤害 +20%（其它符印不吃） */
  Battle.prototype.damagePerkScale = function (type) {
    if (type === 'bow' && this.hasPerk('bowPower')) return 1 + C.PERKS.bowPower.damage;
    return 1;
  };

  /** 优惠「破绽洞察」：单体符印暴击率 +15% */
  Battle.prototype.critPerk = function () {
    return this.hasPerk('critEdge') ? C.PERKS.critEdge.crit : 0;
  };

  /** 本关怪物对某种伤害的抗性（0 = 不抗；只作用于玩家符印的伤害类型） */
  Battle.prototype.resistOf = function (kind) {
    var table = (this.level.rule && this.level.rule.resist) || {};
    return table[kind] || 0;
  };

  /** 充满后开火；没有有效目标时保持满充待命，不浪费充能 */
  Battle.prototype.fireSigil = function (index, item, stats) {
    var origin = C.worldOf(index, this.layout);
    // 大棋盘的结界更远：射程/范围按布局的 reachScale 等比放大
    var reach = this.layout.reachScale || 1;
    var rule = this.level.rule || {};
    var damageScale = rule.damageScale || 1;
    var healScaleLevel = rule.healScale || 1;
    // 关卡优惠：本关对某种符印的伤害加成（目前只有「弓术精研」）
    var perkScale = this.damagePerkScale(item.type);
    // 关卡机制「霜纹共鸣」：霜纹符范围/减速/伤害一起加强
    var frostBoost = rule.id === 'frost' ? (rule.frostScale || 1) : 1;
    var range = stats.range * reach;
    var radius = stats.radius * reach;
    if (stats.kind === 'frost') radius *= frostBoost;
    // 符印羁绊（v2.15）：同一套符印里凑齐两种就自动生效
    var crossfire = this.synergy('crossfire');
    var frostfire = this.synergy('frostfire');
    var vigil = this.synergy('vigil');
    // 「灯火照亮」：提灯人守在结界边时，单体符印（矛/弓）射程变远——
    // 群伤符印（火环/霜环）完全不吃这个加成，所以它是补给线专门给单体流的那条腿。
    var lit = false;
    if (rule.escort && (stats.kind === 'pierce' || stats.kind === 'volley')) {
      lit = this.lanternLit();
      if (lit) range *= (rule.escort.lanternRange || 1.15);
    }
    var targets;
    if (stats.kind === 'pierce' || stats.kind === 'volley') {
      // 「交叉火力」：矛多贯穿 1 个、弓多射 1 箭（单体流对群怪的那条腿）
      var shotCount = stats.shots
        + (crossfire && stats.kind === 'volley' && item.level >= crossfire.minLevel
          ? crossfire.shots : 0);
      targets = this.findTargets(origin.x, origin.y, range, shotCount, false, index);
      if (!targets.length) return false;
    } else if (stats.kind === 'aoe' || stats.kind === 'frost') {
      targets = this.enemiesInRadius(radius, index);
      if (!targets.length) return false;
    } else if (stats.kind === 'heal') {
      // L5「月光灌溉」：篝火满耐久时，月光不再浪费，而是灌满另一枚符印的充能
      if (this.baseHp >= this.hpCap() && !(rule.herbEcho)) return false;
    }

    item.charge = 0;
    this.fires++;

    if (stats.kind === 'pierce' || stats.kind === 'volley') {
      for (var i = 0; i < targets.length; i++) {
        var target = targets[i];
        // 暴击：只有单体符印（矛/弓）会暴击，命中被钉住的目标概率翻倍
        var crit = false;
        var chance = C.critChance(item.type, item.level, target.pin > 0) + this.critPerk();
        if (chance > 0 && this.rng.next() < chance) crit = true;
        var raw = stats.damage * damageScale * perkScale * (this.talentPower || 1)
          * (crossfire && stats.kind === 'pierce' ? 1 + crossfire.damage : 1)
          * (crit ? C.CRIT.mult : 1);
        this.projectiles.push({
          x: origin.x,
          y: origin.y,
          target: target,
          tx: target.x,
          ty: target.y,
          speed: C.SIGILS[item.type].projectileSpeed,
          damage: raw,
          crit: crit,
          synCombo: crossfire ? crossfire.combo : 0,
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
      for (var k = 0; k < targets.length; k++) {
        // 「霜火」羁绊：先冻住再点火，火环对被冻住的目标额外 +35%
        var steam = frostfire && targets[k].frozen > 0
          ? 1 + frostfire.bonusVsFrozen : 1;
        this.hitEnemy(targets[k],
          stats.damage * damageScale * perkScale * (this.talentPower || 1) * steam, 'flame');
      }
      this.events.push({
        t: 'sigilFire', index: index, type: item.type, kind: 'aoe',
        x: 0, y: 0, radius: radius, hits: targets.length
      });
    } else if (stats.kind === 'heal') {
      var sealed = this.healSealed();
      var healScale = sealed ? 0 : (this.hasBoss() ? C.BOSS_CORRUPT_HEAL : 1) * healScaleLevel
        * (vigil ? 1 + vigil.heal : 1);
      var amount = Math.min(Math.max(1, Math.round(stats.heal * healScale)),
        this.hpCap() - this.baseHp);
      if (sealed) amount = 0;
      this.baseHp += amount;
      this.healed += amount;
      var overcharged = null;
      if (rule.herbEcho && !sealed) {
        // 「月光回响」：月光浇在矛/弓上，让最高阶的单体符印立刻跟着开一枪（不消耗它的充能）。
        // 这是把「治疗位」变成输出位的唯一办法：月光草在 L5 不再是白占一个格子。
        var best = null;
        var bestLevel = -1;
        var items = this.board.items();
        for (var oi = 0; oi < items.length; oi++) {
          if (items[oi].index === index) continue;
          var oType = items[oi].item.type;
          if (C.SIGILS[oType].kind !== 'pierce' && C.SIGILS[oType].kind !== 'volley') continue;
          if (items[oi].item.level > bestLevel) {
            bestLevel = items[oi].item.level;
            best = items[oi];
          }
        }
        if (best) {
          var echoStats = C.sigilStats(best.item.type, best.item.level);
          var echoCharge = best.item.charge;
          if (this.fireSigil(best.index, best.item, echoStats)) {
            this.herbEchoes = (this.herbEchoes || 0) + 1;
            overcharged = best;
            best.item.charge = echoCharge;
          }
        }
      }
      this.events.push({
        t: 'sigilFire', index: index, type: item.type, kind: 'heal',
        x: origin.x, y: origin.y, amount: amount, corrupt: healScale < 1,
        sealed: sealed,
        overcharge: overcharged ? overcharged.index : -1,
        overchargeType: overcharged ? overcharged.item.type : null
      });
    } else if (stats.kind === 'haste') {
      var hasteTime = stats.buffTime * (vigil ? 1 + vigil.haste : 1);
      this.heroBuffTimer = hasteTime;
      this.heroBuffScale = stats.buffScale;
      this.hero.speedScale = stats.buffScale * (this.talentSpeed || 1);
      this.events.push({
        t: 'sigilFire', index: index, type: item.type, kind: 'haste',
        x: origin.x, y: origin.y, seconds: hasteTime, scale: stats.buffScale
      });
    } else if (stats.kind === 'frost') {
      var slowTime = stats.slowTime * frostBoost;
      var slowFactor = Math.max(0.12, stats.slowFactor / frostBoost);
      this.frostTimer = slowTime;
      this.frostFactor = slowFactor;
      var pinned = 0;
      for (var f = 0; f < targets.length; f++) {
        var ft = targets[f];
        // 钉住：已经处在冻结里的高威胁目标（精英/首领）会被这一发钉在原地
        if (C.PIN.needFrozen && ft.frozen > 0 && item.level >= C.PIN.minLevel
          && (!C.PIN.tiers || C.PIN.tiers.indexOf(ft.tier) >= 0)) {
          ft.pin = Math.max(ft.pin || 0, C.PIN.time);
          pinned++;
          this.pins++;
          this.events.push({
            t: 'pin', x: ft.x, y: ft.y, id: ft.id, type: ft.type,
            seconds: C.PIN.time, tier: ft.tier
          });
        }
        ft.frozen = slowTime;
        ft.frozenFactor = slowFactor;
        if (stats.damage > 0) {
          this.hitEnemy(ft, stats.damage * damageScale * frostBoost * perkScale * (this.talentPower || 1), 'frost');
        }
      }
      // 霜盾：命中越多叠得越厚（控制流的生存线，不依赖全局减速）
      var wardGain = 0;
      if (targets.length) {
        wardGain = targets.length * (C.WARD.perHit + (item.level - 1) * C.WARD.perLevel);
        var beforeWard = this.ward;
        this.ward = Math.min(C.WARD.cap, this.ward + wardGain);
        wardGain = this.ward - beforeWard;
        this.wardGained += wardGain;
      }
      this.events.push({
        t: 'sigilFire', index: index, type: item.type, kind: 'frost',
        x: 0, y: 0, radius: radius, seconds: slowTime,
        factor: slowFactor, hits: targets.length, ward: this.ward, wardGain: wardGain,
        pinned: pinned
      });
    }
    return true;
  };

  /**
   * 范围效果以「方形结界环」判定（切比雪夫距离），
   * 这样大棋盘（4×3）上停在环角的怪物也在火环/霜冻范围内。
   */
  Battle.prototype.enemiesInRadius = function (radius, index) {
    var out = [];
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.alive) continue;
      if (index !== undefined && !this.canHit(e, index)) continue;
      if (Math.max(Math.abs(e.x), Math.abs(e.y)) <= radius) out.push(e);
    }
    return out;
  };

  /**
   * 符印所在半场（用于「黑暗夜袭」：只有同侧符印能命中）。
   * 取「离哪条边更近」：左右关返回 left/right，上下关返回 top/bottom，
   * 这样 L2（左右）与 L9（上下）共用同一套判定，不会出现「哪一侧都打不到」的死局。
   */
  Battle.prototype.laneOfIndex = function (index) {
    var origin = C.worldOf(index, this.layout);
    if (Math.abs(origin.x) >= Math.abs(origin.y)) {
      if (origin.x < 0) return 'left';
      if (origin.x > 0) return 'right';
      return 'center';
    }
    return origin.y < 0 ? 'top' : 'bottom';
  };

  /** 未被点名的怪正常受击；被夜袭点名的怪处于黑暗中，只有同侧符印能命中 */
  Battle.prototype.canHit = function (enemy, index) {
    if (!enemy.shadow) return true;
    return this.laneOfIndex(index) === enemy.spawnSide;
  };

  /** 四方出怪：每 4 只怪把四个方向各走一遍，保证任何一波都是四面夹击 */
  Battle.prototype.nextSpawnSide = function () {
    var rule = this.level.rule || {};
    // 关卡机制「双线夜袭」：只允许指定方向出怪
    var allowed = null;
    if (rule.spawnSides && rule.spawnSides.length) {
      allowed = [];
      for (var a = 0; a < rule.spawnSides.length; a++) {
        var idx = C.SPAWN_SIDES.indexOf(rule.spawnSides[a]);
        if (idx >= 0) allowed.push(idx);
      }
    }
    if (!this.spawnSideBag.length) {
      var bag = allowed ? allowed.slice() : [0, 1, 2, 3];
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
    // 夜袭波：整波都从被点名的一侧压过来（玩家在波次开始时已经收到预警，可拖符印补防）
    var pick = side;
    if (pick === undefined || pick === null) {
      pick = this.chargeSide ? C.SPAWN_SIDES.indexOf(this.chargeSide) : this.nextSpawnSide();
    }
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
      // 节奏（v2.13）：怪物推进与冲撞间隔一起放慢，避免「走得慢但打得一样快」的错位
      speed: stats.speed * C.PACE.enemyMove,
      damage: stats.damage * (stats.tier === 'boss' && this.level.rule && this.level.rule.bossDamageScale
        ? this.level.rule.bossDamageScale : 1),
      attackInterval: stats.attackInterval * C.PACE.enemyAttack,
      standoff: stats.standoff,
      knockResist: stats.knockResist,
      slowResist: stats.slowResist || 0,
      // 狂暴是「在场多久」的计时，怪走得慢了要同步放宽，否则等于提前狂暴
      enrageAfter: (stats.enrageAfter || 0) * (stats.enrageAfter ? C.PACE_TIME : 1),
      // 蚀根虫用根须从土里钻火，霜盾拦不住（只对本怪生效，不是全局穿透）
      wardPierce: !!stats.wardPierce,
      aliveTime: 0,
      enraged: false,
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
      alive: true,
      charged: false,
      rushing: false
    };
    // L2「夜袭冲锋」：被点名的一侧移速/伤害提升（读得出来、也躲不掉，只能提前布防）
    var chargeRule = this.level.rule || {};
    if (chargeRule.chargeChance && this.chargeSide === point.side) {
      enemy.speed *= chargeRule.chargeSpeed || 1;
      enemy.damage = Math.round(enemy.damage * (chargeRule.chargeDamage || 1));
      enemy.charged = true;
      enemy.shadow = !!chargeRule.shadowLane;
      enemy.color = '#ff8a5a';
    }
    // L6「霜封长夜」：首领带三层冰甲，甲没碎时长夜持续侵蚀篝火。
    // 碎甲不看命中次数，只看「累计冻结时长」——单发霜纹冻不住，得让首领一直冻着。
    var armorRule = chargeRule.armor;
    if (armorRule && stats.tier === 'boss') {
      enemy.armorTotal = armorRule.layers || 0;
      enemy.armorLayers = enemy.armorTotal;
      enemy.armorMelt = 0;
      enemy.armorMeltNeed = armorRule.melt || 0;
      enemy.armorChillCap = armorRule.chillCap || 0;
      enemy.nightTick = 0;
    }
    // L5「兽潮·结茧」：蚀根虫活够久会羽化成石背獾（冻住时结茧暂停）
    var evolveRule = chargeRule.evolve;
    if (evolveRule && evolveRule.from === type) {
      enemy.evolveInto = evolveRule.into;
      enemy.evolveAfter = (evolveRule.after || 0) * C.PACE_TIME;
      enemy.evolveHpScale = evolveRule.hpScale || 1;
      enemy.evolvePause = evolveRule.freezePause !== false;
      enemy.evolveTimer = 0;
    }
    // 精英词缀（v2.14）：每只精英独立判定，首领不带；关卡可以覆盖概率（L13 = 100%）
    var affixChance = (this.level.rule && this.level.rule.affixChance !== undefined)
      ? this.level.rule.affixChance : C.ELITE_AFFIX_CHANCE;
    if (this.affixesEnabled && enemy.tier === 'elite'
      && this.affixRng.next() < affixChance) {
      var affixKeys = Object.keys(C.ELITE_AFFIXES);
      var affixId = affixKeys[this.affixRng.int(affixKeys.length)];
      var affix = C.ELITE_AFFIXES[affixId];
      enemy.affix = affixId;
      enemy.affixName = affix.name;
      enemy.regen = affix.regen || 0;
      if (affix.hpScale && affix.hpScale !== 1) {
        enemy.maxHp = Math.max(1, Math.round(enemy.maxHp * affix.hpScale));
        enemy.hp = enemy.maxHp;
      }
      if (affix.speedScale) enemy.speed *= affix.speedScale;
      if (affix.slowResist) {
        enemy.slowResist = Math.min(1, (enemy.slowResist || 0) + affix.slowResist);
      }
      this.affixSpawns++;
      this.events.push({
        t: 'affix', x: enemy.x, y: enemy.y, id: enemy.id, affix: affixId, name: affix.name
      });
    }
    this.enemies.push(enemy);
    this.spawnSideCount[point.side] = (this.spawnSideCount[point.side] || 0) + 1;
    this.events.push({
      t: 'spawn', x: x, y: y, type: type, tier: stats.tier, id: enemy.id,
      side: point.side, charged: enemy.charged, distance: +point.distance.toFixed(2)
    });
    return enemy;
  };

  Battle.prototype.updateEnemies = function (dt) {
    var hornSlow = this.slowTimer > 0 ? C.HORN_SLOW_FACTOR : 1;
    var leak = this.layout.leakRadius;
    // 灯火压制：有提灯人守在结界边时，单体符印吃「灯火照亮」的加成（见 fireSigil）
    for (var i = this.enemies.length - 1; i >= 0; i--) {
      var e = this.enemies[i];
      if (!e.alive) {
        this.enemies.splice(i, 1);
        continue;
      }
      // L6 冰甲隔绝寒意：单次冻结时长被压到 armorChillCap，霜纹再厚也冻不了太久
      if (e.armorLayers > 0 && e.armorChillCap > 0 && e.frozen > e.armorChillCap) {
        e.frozen = e.armorChillCap;
      }
      // 霜纹符只减速「被霜环命中过」的敌人：新刷出来的怪不在覆盖内，会按原速冲
      var resist = e.slowResist || 0;
      var frostBase = e.frozen > 0 ? (e.frozenFactor || 1) : 1;
      var frostSlow = frostBase === 1 ? 1 : (1 - (1 - frostBase) * (1 - resist));
      // 优惠「霜痕附魔」：单体命中后的短减速（与霜纹/号角取更强的一档）
      var chillSlow = 1;
      if ((e.hitSlowTimer || 0) > 0) {
        chillSlow = 1 - (1 - (e.hitSlowFactor || 1)) * (1 - resist);
        e.hitSlowTimer = Math.max(0, e.hitSlowTimer - dt);
      }
      if (e.hitSlowAnim > 0) e.hitSlowAnim = Math.max(0, e.hitSlowAnim - dt);
      var slowFactor = Math.min(hornSlow, frostSlow, chillSlow);
      e.px = e.x;
      // L6「霜封碎甲」：冻结中累计进度，解冻后退进度；满 melt 秒冻裂一层
      if (e.armorLayers > 0 && e.armorMeltNeed > 0) {
        var armorCfg = (this.level.rule && this.level.rule.armor) || {};
        if (e.frozen > 0) {
          e.armorMelt = (e.armorMelt || 0) + dt;
        } else {
          e.armorMelt = Math.max(0, (e.armorMelt || 0) - (armorCfg.decay || 0) * dt);
        }
        if (e.armorMelt >= e.armorMeltNeed) {
          e.armorMelt = Math.max(0, e.armorMelt - e.armorMeltNeed);
          e.armorLayers -= 1;
          this.armorBroken += 1;
          this.events.push({
            t: 'armorBreak', x: e.x, y: e.y, id: e.id,
            left: e.armorLayers, total: e.armorTotal
          });
        }
      }
      // L5「结茧」：蚀根虫活够 evolveAfter 秒羽化成石背獾；被冻住时进度暂停
      if (e.evolveInto && e.evolveAfter > 0) {
        if (!(e.evolvePause && e.frozen > 0)) e.evolveTimer += dt;
        if (e.evolveTimer >= e.evolveAfter) this.evolveEnemy(e);
      }
      // L6「长夜侵蚀」：首领护甲未碎时，长夜每 N 秒直接啃篝火（不是冲撞，霜盾只挡一半）
      var drainRule = this.level.rule && this.level.rule.nightDrain;
      if (e.armorLayers > 0 && drainRule) {
        e.nightTick = (e.nightTick || 0) + dt;
        var every = (drainRule.every || 8) * C.PACE_TIME;
        if (e.nightTick >= every) {
          e.nightTick -= every;
          // 甲越厚，长夜啃得越狠：碎一层就明显轻一点，玩家能感到「冻结有回报」
          var loss = (drainRule.amount || 4)
            + (drainRule.perLayer || 0) * Math.max(0, (e.armorLayers || 0) - 1);
          // 长夜寒意只被霜盾挡一部分（wardBlock），剩下直接啃耐久——
          // 靠霜纹续航能拖，但拖不住：真正的解法是把甲冻碎。
          var blocked = Math.min(this.ward, Math.ceil(loss * (drainRule.wardBlock === undefined ? 1 : drainRule.wardBlock)));
          if (blocked > 0) {
            this.ward -= blocked;
            this.wardAbsorbed += blocked;
            loss -= blocked;
            this.events.push({
              t: 'wardAbsorb', x: e.x, y: e.y, absorbed: blocked, left: this.ward
            });
          }
          this.nightDrain += loss;
          this.baseHp = Math.max(0, this.baseHp - loss);
          this.events.push({
            t: 'nightDrain', x: e.x, y: e.y, amount: loss,
            armor: e.armorLayers, hp: this.baseHp
          });
          if (this.baseHp <= 0) {
            this.state = 'defeat';
            this.events.push({ t: 'defeat', score: this.getScore(), wave: this.wave });
            return;
          }
        }
      }
      // 精英「再生」：没被冻住/钉住时缓慢回血——霜纹打断是唯一解，纯堆输出会被耗死
      if (e.regen > 0 && e.hp > 0 && e.hp < e.maxHp
        && !(e.frozen > 0) && !(e.pin > 0)) {
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * e.regen * dt);
      }
      // 首领狂暴：在场超过 enrageAfter 秒后伤害提升，避免「治疗+减速」无限拖时间
      e.aliveTime += dt;
      if (!e.enraged && e.enrageAfter > 0 && e.aliveTime >= e.enrageAfter) {
        e.enraged = true;
        e.damage = Math.round(e.damage * C.BOSS_ENRAGE.damageScale);
        e.attackInterval = Math.max(0.8, e.attackInterval * C.BOSS_ENRAGE.intervalScale);
        this.events.push({
          t: 'bossEnrage', id: e.id, name: e.name, damage: e.damage,
          at: +e.aliveTime.toFixed(1)
        });
      }
      e.py = e.y;
      if (e.atkAnim > 0) e.atkAnim = Math.max(0, e.atkAnim - dt);
      if (e.knockAnim > 0) e.knockAnim = Math.max(0, e.knockAnim - dt);
      if (e.frozen > 0) e.frozen = Math.max(0, e.frozen - dt);
      if (e.critFlash > 0) e.critFlash = Math.max(0, e.critFlash - dt);
      if (e.combo) {
        e.comboTimer = (e.comboTimer || 0) - dt;
        if (e.comboTimer <= 0) e.combo = 0;
      }
      // 「钉住」：被霜纹钉在地上的目标完全不动，也不撞火（控制流给单体集火创造窗口）
      var rooted = (e.pin || 0) > 0;
      if (rooted) e.pin = Math.max(0, e.pin - dt);

      // 「护送」拦截点：提灯人经过时，附近的怪会停下来围攻他（Kingdom Rush 的兵营拦住 → 塔集火）
      var escortRule = this.level.rule && this.level.rule.escort;
      if (escortRule) {
        var escort = this.escortNear(e, escortRule.blockRadius || 0.72);
        if (escort) {
          this.holdEnemyOnEscort(e, escort, escortRule, dt);
          if (this.isTerminal()) return;
          continue;
        }
      }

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
          if (!rooted) this.attackCampfire(e);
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
      // L4「寒霜易感」：没被冻住的怪移速大幅提升，霜纹覆盖断了就会漏
      var rushRule = this.level.rule && this.level.rule.chillRush;
      e.rushing = !!(rushRule && e.frozen <= 0 && (e.slowResist || 0) < 0.5);
      var rushScale = e.rushing ? rushRule : 1;
      var dist = Math.sqrt(e.x * e.x + e.y * e.y) || 1;
      var step = rooted ? 0 : e.speed * rushScale * slowFactor * dt;
      e.x -= (e.x / dist) * step;
      e.y -= (e.y / dist) * step;
      e.walk += step;
    }
  };

  /* ------------------------- 护送（L5 关卡方式） ------------------------- */

  /** 开波时放出一位提灯人：他从树线出发，先到结界边守住灯火，再走回篝火 */
  Battle.prototype.spawnEscort = function () {
    var cfg = this.level.rule && this.level.rule.escort;
    if (!cfg) return null;
    var point = C.spawnPoint(this.layout, this.rng);
    var escort = {
      id: 'L' + (++this.escortSeq),
      x: point.x,
      y: point.y,
      px: point.x,
      py: point.y,
      side: point.side,
      hp: cfg.hp,
      maxHp: cfg.hp,
      speed: cfg.speed,
      phase: 'walk',            // walk（进场）→ hold（守灯火）→ return（回篝火）
      holdTimer: 0,
      walk: 0,
      hitFlash: 0,
      alive: true
    };
    this.escorts.push(escort);
    this.escortSpawned += 1;
    this.events.push({
      t: 'escort', x: escort.x, y: escort.y, id: escort.id,
      hp: escort.maxHp, side: escort.side, wave: this.wave,
      hold: cfg.hold || 0
    });
    return escort;
  };

  /**
   * 提灯人的三段路程：进场 → 在结界边守 hold 秒（怪会停下来围攻他）→ 回到篝火修补。
   * 守灯火期间他代替篝火吃伤害，所以「护送」既是一条补给线，也是一个拦截点。
   */
  Battle.prototype.updateEscorts = function (dt) {
    var cfg = this.level.rule && this.level.rule.escort;
    if (!cfg || !this.escorts.length) return;
    var ring = this.layout.leakRadius;
    for (var i = this.escorts.length - 1; i >= 0; i--) {
      var s = this.escorts[i];
      if (!s.alive) {
        this.escorts.splice(i, 1);
        continue;
      }
      s.px = s.x;
      s.py = s.y;
      if (s.hitFlash > 0) s.hitFlash = Math.max(0, s.hitFlash - dt);
      var dist = Math.sqrt(s.x * s.x + s.y * s.y) || 1;

      if (s.phase === 'hold') {
        s.holdTimer = Math.max(0, s.holdTimer - dt);
        // 火把灼烧：守灯火期间持续烧身边的怪（单体流缺清场，这条补给线自己也是一份输出）
        if (cfg.burn > 0) {
          s.burnTimer = (s.burnTimer || 0) + dt;
          var tick = cfg.burnTick || 0.5;
          if (s.burnTimer >= tick) {
            s.burnTimer -= tick;
            this.burnAroundEscort(s, cfg, tick);
          }
        }
        if (s.holdTimer === 0) {
          s.phase = 'return';
          this.events.push({
            t: 'escortReturn', x: s.x, y: s.y, id: s.id, hp: s.hp, maxHp: s.maxHp
          });
        }
        continue;
      }

      // 进场：走到结界边就停下守灯火（守完才继续往里走）
      if (s.phase === 'walk' && dist <= ring + 0.2) {
        s.phase = 'hold';
        s.holdTimer = cfg.hold || 8;
        this.events.push({
          t: 'escortHold', x: s.x, y: s.y, id: s.id, hp: s.hp, maxHp: s.maxHp,
          seconds: s.holdTimer
        });
        continue;
      }

      var step = s.speed * dt;
      if (dist <= Math.max(step, 0.5)) {
        s.x = 0;
        s.y = 0;
        s.alive = false;
        // 补给分两段：先补当前缺口；补满后剩下的「灯油」凝成护罩
        // （护罩不挑怪：连蚀根虫的穿盾根须也挡得住，所以它救的是「带月光草、清场慢」的流派）
        var heal = Math.max(0, Math.min(cfg.repair || 0, this.hpCap() - this.baseHp));
        this.baseHp += heal;
        this.healed += heal;
        var spare = Math.max(0, (cfg.repair || 0) - heal);
        var gain = 0;
        if (spare > 0 && cfg.shieldPer) {
          gain = Math.min(spare, cfg.shieldPer, Math.max(0, (cfg.shieldCap || 0) - this.lampShield));
          if (gain > 0) this.lampShield += gain;
        }
        this.escortRepair += heal;
        this.escortArrived += 1;
        this.escorts.splice(i, 1);
        this.events.push({
          t: 'escortArrive', x: 0, y: 0, id: s.id, amount: heal, gain: gain,
          shield: this.lampShield, hp: this.baseHp, cap: this.hpCap(), side: s.side, wave: this.wave
        });
        continue;
      }
      s.x -= (s.x / dist) * step;
      s.y -= (s.y / dist) * step;
      s.walk += step;
    }
  };

  /** 灯火是否正亮着：有提灯人在结界边守灯火时，蚀根虫不敢结茧 */
  Battle.prototype.lanternLit = function () {
    for (var i = 0; i < this.escorts.length; i++) {
      var s = this.escorts[i];
      if (s.alive && s.phase === 'hold') return true;
    }
    return false;
  };

  /** 火把灼烧：提灯人守灯火时，身边 burnRadius 内的怪持续掉血 */
  Battle.prototype.burnAroundEscort = function (s, cfg, tick) {
    var radius = cfg.burnRadius || 1.6;
    var amount = (cfg.burn || 0) * tick;
    var hits = 0;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.alive) continue;
      var dx = e.x - s.x;
      var dy = e.y - s.y;
      if (dx * dx + dy * dy > radius * radius) continue;
      e.lanternBurn = 0.3;
      this.hitEnemy(e, amount, 'lantern');
      hits++;
    }
    if (hits) {
      this.events.push({
        t: 'lanternBurn', x: s.x, y: s.y, id: s.id, hits: hits, radius: radius
      });
    }
  };

  /** 找一位在拦截半径内的提灯人（没有就返回 null） */
  Battle.prototype.escortNear = function (e, radius) {
    if (!this.escorts.length) return null;
    var best = null;
    var bestD = radius * radius;
    for (var i = 0; i < this.escorts.length; i++) {
      var s = this.escorts[i];
      if (!s.alive || s.phase === 'return') continue;
      var dx = s.x - e.x;
      var dy = s.y - e.y;
      var d = dx * dx + dy * dy;
      if (d <= bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  };

  /** 怪停下来围攻提灯人：既不前进也不撞火，掉血按怪物自己的攻击间隔结算 */
  Battle.prototype.holdEnemyOnEscort = function (e, escort, cfg, dt) {
    e.state = 'escort';
    if (e.escortId !== escort.id) {
      e.escortId = escort.id;
      e.escortTimer = Math.max(0.2, (e.attackInterval || 1.5) * 0.5);
    }
    e.escortTimer = (e.escortTimer || 0) - dt;
    if (e.escortTimer > 0) return;
    e.escortTimer = Math.max(0.6, e.attackInterval || 1.5);
    e.atkAnim = 0.28;
    var dmg = cfg.hitDamageScale
      ? Math.max(cfg.minHit || 1, Math.round(e.damage * cfg.hitDamageScale))
      : (cfg.hitDamage || 4);
    escort.hp = Math.max(0, escort.hp - dmg);
    escort.hitFlash = 0.2;
    this.events.push({
      t: 'escortHit', x: escort.x, y: escort.y, id: escort.id, type: e.type,
      amount: dmg, hp: escort.hp, maxHp: escort.maxHp
    });
    if (escort.hp <= 0) {
      escort.alive = false;
      this.escortLost += 1;
      this.events.push({
        t: 'escortLost', x: escort.x, y: escort.y, id: escort.id, wave: this.wave
      });
    }
  };

  /** 怪物冲撞篝火：扣耐久、震屏/火花由渲染层根据事件表现 */
  Battle.prototype.attackCampfire = function (e) {
    var rule = this.level.rule || {};
    var damage = e.damage;
    // L4 寒霜易感：没被冻住的怪冲撞前「冰爆」，额外掉耐久
    var burst = 0;
    if (rule.chillBurst && e.frozen <= 0 && (e.slowResist || 0) < 0.5) {
      burst = rule.chillBurst;
      damage += burst;
      this.events.push({
        t: 'chillBurst', x: e.x, y: e.y, amount: burst, type: e.type
      });
    }
    // 霜盾优先吸收冲撞伤害（support 的独立生存线）；蚀根虫的根须穿盾
    var absorbed = e.wardPierce ? 0 : Math.min(this.ward, damage);
    if (e.wardPierce && this.ward > 0) {
      this.events.push({
        t: 'wardPierce', x: e.x, y: e.y, type: e.type, ward: this.ward
      });
    }
    if (absorbed > 0) {
      this.ward -= absorbed;
      this.wardAbsorbed += absorbed;
      this.events.push({
        t: 'wardAbsorb', x: e.x, y: e.y, absorbed: absorbed, left: this.ward
      });
    }
    var hpDamage = damage - absorbed;
    // 提灯护罩：不挑伤害来源（穿盾的根须也挡），但只有护送线才给
    if (hpDamage > 0 && this.lampShield > 0) {
      var lampAbsorb = Math.min(this.lampShield, hpDamage);
      this.lampShield -= lampAbsorb;
      this.lampAbsorbed += lampAbsorb;
      hpDamage -= lampAbsorb;
      this.events.push({
        t: 'lampAbsorb', x: e.x, y: e.y, absorbed: lampAbsorb, left: this.lampShield
      });
    }
    this.baseHp = Math.max(0, this.baseHp - hpDamage);
    this.leaks++;
    this.campfireHits++;
    e.atkAnim = 0.34;
    this.events.push({
      t: 'campfireHit',
      x: e.x, y: e.y,
      damage: hpDamage, absorbed: absorbed, burst: burst,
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

  Battle.prototype.findTargets = function (x, y, range, count, pad, index) {
    var candidates = [];
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.alive) continue;
      if (index !== undefined && !this.canHit(e, index)) continue;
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
        if (p.target && p.target.alive) {
          // 连击：单体符印连续打同一目标伤害递增（换目标/停火后清零）
          var comboMul = 1;
          if (C.COMBO.types.indexOf(p.kind) >= 0) {
            // 「交叉火力」羁绊把连击上限从 0.36 抬到 0.54
            comboMul = 1 + Math.min(C.COMBO.cap + (p.synCombo || 0),
              C.COMBO.step * (p.target.combo || 0));
          }
          this.hitEnemy(p.target, p.damage * comboMul, p.kind, { crit: p.crit, combo: comboMul });
        }
        this.projectiles.splice(i, 1);
        continue;
      }
      p.x += (dx / dist) * step;
      p.y += (dy / dist) * step;
      if (p.life <= 0) this.projectiles.splice(i, 1);
    }
  };

  Battle.prototype.hitEnemy = function (e, amount, kind, opts) {
    if (!e.alive) return;
    var crit = !!(opts && opts.crit);
    var combo = opts && opts.combo ? opts.combo : 1;
    // 关卡抗性：本关怪物对某种符印伤害的减免（可单抗、也可组合抗）
    var resist = this.resistOf(kind);
    if (resist > 0) {
      var cut = amount * resist;
      this.resistBlocked += cut;
      amount -= cut;
    }
    // L6「霜封长夜」：冰甲不吃命中次数，只吃「冻结时长」（见 updateEnemies）。
    // 霜纹命中本身照常掉血，所以纯爆发也能磨血，只是磨甲无效——长夜会一直侵蚀。
    var real = Math.min(amount, e.hp);
    e.hp -= amount;
    this.damageDealt += real;
    if (kind === 'spear' || kind === 'bow') {
      e.combo = (e.combo || 0) + 1;
      e.comboTimer = C.COMBO.window;
      this.comboHits = (this.comboHits || 0) + (e.combo > 1 ? 1 : 0);
    }
    // 优惠「霜痕附魔」：矛/弓命中附带减速，让单体流也能拖住怪（但不等于冻结）
    if ((kind === 'spear' || kind === 'bow') && this.hasPerk('chillEdge')) {
      e.hitSlowTimer = C.PERKS.chillEdge.slowTime;
      e.hitSlowFactor = C.PERKS.chillEdge.slowFactor;
      e.hitSlowAnim = 0.25;
    }
    if (crit) {
      this.crits += 1;
      this.critDamage += real;
      e.critFlash = 0.2;
    }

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
      tier: e.tier, knock: push, angle: Math.atan2(e.y, e.x), crit: crit,
      combo: combo > 1.001 ? combo : 1, chain: e.combo || 0,
      resist: resist > 0 ? resist : 0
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
      var split = this.level.rule && this.level.rule.splitOnDeath;
      if (split && split.type === e.type) this.splitEnemy(e, split);
      // 关卡机制「蚀根虫爆孢」：被范围伤害（火环/霜环）打死会炸开小怪，
      // 所以群伤清场在 L5 反而会越清越多，点杀或冻结才是解法。
      var burst = this.level.rule && this.level.rule.burstOnArea;
      if (burst && burst.type === e.type
        && (!burst.kinds || burst.kinds.indexOf(kind) >= 0)) {
        this.splitEnemy(e, burst, 'burst');
      }
    }
  };

  /** 关卡机制「兽潮分裂」：精英倒下裂成若干小怪（纯单体打法的溢出伤害会被浪费） */
  Battle.prototype.splitEnemy = function (parent, split, reason) {
    var count = split.count || 2;
    for (var i = 0; i < count; i++) {
      var stats = C.enemyStats(split.into, this.wave, this.level.hpScale);
      var offsetX = (i === 0 ? -0.16 : 0.16);
      var x = parent.x + offsetX;
      var y = parent.y + (i === 0 ? 0.05 : -0.05);
      var child = {
        id: this.nextEnemyId++, type: split.into, name: stats.name, tier: stats.tier,
        x: x, y: y, px: x, py: y, spawnX: x, spawnY: y, spawnSide: parent.spawnSide,
        hp: Math.max(1, Math.round(stats.hp * (split.hpScale || 0.5))),
        maxHp: Math.max(1, Math.round(stats.hp * (split.hpScale || 0.5))),
        speed: stats.speed, damage: stats.damage, attackInterval: stats.attackInterval,
        standoff: stats.standoff, knockResist: stats.knockResist,
        slowResist: stats.slowResist || 0, enrageAfter: 0,
        aliveTime: 0, enraged: false, radius: stats.radius,
        reward: 1, color: stats.color, state: 'march', atkTimer: 0,
        atkAnim: 0, knockAnim: 0, frozen: 0, burnTimer: C.CAMPFIRE_BURN_INTERVAL,
        walk: 0, alive: true, charged: false, rushing: false, split: true
      };
      this.enemies.push(child);
      this.events.push({
        t: reason === 'burst' ? 'burst' : 'split',
        x: x, y: y, type: split.into, from: parent.type, id: child.id
      });
    }
  };

  /**
   * 关卡机制「结茧羽化」：蚀根虫活够时间就地变成石背獾。
   * 羽化后的獾沿用同一份敌人对象（id 不变），因此已经吃到的减速/击退会保留；
   * 血量按 hpScale 补齐，避免「先打残再等它进化」变成白嫖。
   */
  Battle.prototype.evolveEnemy = function (e) {
    if (!e || !e.alive || !e.evolveInto) return null;
    var stats = C.enemyStats(e.evolveInto, this.wave, this.level.hpScale);
    var from = e.type;
    e.type = stats.type;
    e.name = stats.name;
    e.tier = stats.tier;
    e.maxHp = Math.max(1, Math.round(stats.hp * (e.evolveHpScale || 1)));
    e.hp = e.maxHp;
    e.speed = stats.speed;
    e.damage = stats.damage;
    e.attackInterval = stats.attackInterval;
    e.standoff = stats.standoff;
    e.knockResist = stats.knockResist;
    e.slowResist = stats.slowResist || 0;
    e.enrageAfter = stats.enrageAfter || 0;
    e.radius = stats.radius;
    e.reward = stats.reward;
    e.color = stats.color;
    e.wardPierce = !!stats.wardPierce;
    e.evolveInto = null;
    e.evolveAfter = 0;
    e.evolveTimer = 0;
    e.armorLayers = 0;
    this.evolves += 1;
    this.events.push({
      t: 'evolve', x: e.x, y: e.y, id: e.id, from: from, type: e.type, tier: e.tier,
      hp: e.maxHp
    });
    return e;
  };

  Battle.prototype.clearWave = function () {
    var bonus = 6 + this.wave * 3;
    if (this.doubleBonus > 0) {
      bonus *= 2;
      this.doubleBonus -= 1;
      this.events.push({ t: 'doubleBonus', wave: this.wave, bonus: bonus });
    }
    // 波末利息：按清波瞬间持有的金币结算（鼓励在「补给」与「储蓄」之间做取舍）
    var interest = C.interestOf(this.coins);
    this.interestEarned += interest;
    this.coins += bonus + interest;
    this.waveCleared = this.wave;
    this.events.push({
      t: 'waveClear', wave: this.wave, bonus: bonus, interest: interest
    });
    if (this.wave >= this.totalWaves) {
      // 「长夜尾声」：清完不算赢，黎明时火必须还旺（耐久比例达标）——
      // 非 DPS 过关条件：只顾堆伤害、让怪贴脸打完的构筑，天亮时火已经剩不下什么
      var finishHp = (this.level.rule && this.level.rule.finishHp) || 0;
      var ratio = this.hpCap() > 0 ? this.baseHp / this.hpCap() : 0;
      if (finishHp > 0 && ratio < finishHp) {
        this.state = 'defeat';
        this.defeatReason = 'ember';
        this.events.push({
          t: 'emberFail', ratio: ratio, need: finishHp, hp: this.baseHp, wave: this.wave
        });
        this.events.push({ t: 'defeat', score: this.getScore(), wave: this.wave, reason: 'ember' });
        return;
      }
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
    this.defeatReason = null;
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

  /* ------------------------------ 战场补给 ------------------------------ */

  /** 补给是否可用：返回 { ok, reason }；reason 供 UI 显示禁用原因 */
  Battle.prototype.supplyState = function (id) {
    var def = C.SUPPLIES[id];
    if (!def) return { ok: false, reason: 'unknown' };
    var used = this.supplies[id] || { uses: 0, cd: 0 };
    var state = {
      id: id, name: def.name, cost: def.cost, limit: def.limit,
      uses: used.uses, left: Math.max(0, def.limit - used.uses),
      cd: +used.cd.toFixed(2), ok: true, reason: null
    };
    if (this.isTerminal()) { state.ok = false; state.reason = 'ended'; return state; }
    if (this.state === 'prep') { state.ok = false; state.reason = 'phase'; return state; }
    if (used.uses >= def.limit) { state.ok = false; state.reason = 'limit'; return state; }
    if (used.cd > 0) { state.ok = false; state.reason = 'cooldown'; return state; }
    if (this.coins < def.cost) { state.ok = false; state.reason = 'coins'; return state; }
    if (id === 'repair' && this.baseHp >= this.hpCap()) {
      state.ok = false; state.reason = 'full'; return state;
    }
    if (id === 'repair' && this.healSealed()) {
      state.ok = false; state.reason = 'sealed'; return state;
    }
    return state;
  };

  /** 花金币用一次补给：修补篝火 / 疾风加速（战斗与波间都可，准备阶段不行） */
  Battle.prototype.useSupply = function (id) {
    var def = C.SUPPLIES[id];
    var state = this.supplyState(id);
    if (!state.ok) {
      this.events.push({ t: 'reject', reason: state.reason, supply: id });
      return { ok: false, reason: state.reason };
    }
    var slot = this.supplies[id];
    this.coins -= def.cost;
    this.spent += def.cost;
    this.supplySpent += def.cost;
    this.supplyUses += 1;
    slot.uses += 1;
    slot.cd = def.cooldown;

    if (id === 'repair') {
      var heal = Math.min(def.heal, this.hpCap() - this.baseHp);
      this.baseHp += heal;
      this.healed += heal;
      this.events.push({
        t: 'supply', kind: 'repair', heal: heal, hp: this.baseHp,
        cost: def.cost, uses: slot.uses, limit: def.limit
      });
      return { ok: true, heal: heal, hp: this.baseHp, cost: def.cost };
    }

    // 疾风：复用符印的 heroBuffTimer，和疾行铃叠加时取更强的一档
    this.heroBuffTimer = Math.max(this.heroBuffTimer, def.buffTime);
    this.heroBuffScale = Math.max(this.heroBuffScale, def.buffScale);
    this.hero.speedScale = this.heroBuffScale * (this.talentSpeed || 1);
    this.events.push({
      t: 'supply', kind: 'sprint', seconds: def.buffTime, scale: def.buffScale,
      cost: def.cost, uses: slot.uses, limit: def.limit
    });
    return { ok: true, seconds: def.buffTime, cost: def.cost };
  };

  /* ------------------------------ 出售撤销 ------------------------------ */

  Battle.prototype.canUndoSell = function () {
    return !!(this.state === 'prep' && this.lastSell && this.lastSell.timer > 0);
  };

  /** 撤销最近一次出售：把符印放回原格并扣回退款（只在准备阶段、5 秒内有效） */
  Battle.prototype.undoSell = function () {
    if (this.isTerminal()) return { ok: false, reason: 'ended' };
    if (this.state !== 'prep') return { ok: false, reason: 'phase' };
    if (!this.lastSell || this.lastSell.timer <= 0) return { ok: false, reason: 'expired' };
    var entry = this.lastSell;
    if (!this.board.isEmpty(entry.index)) return { ok: false, reason: 'occupied' };
    this.board.place(entry.index, entry.item);
    this.coins -= entry.refund;
    this.refunded -= entry.refund;
    this.sold -= 1;
    this.lastSell = null;
    this.events.push({
      t: 'undoSell', index: entry.index, type: entry.type, level: entry.level,
      refund: entry.refund
    });
    return { ok: true, index: entry.index, type: entry.type, level: entry.level };
  };

  /** 当前场上最高档位的怪物（渲染层用于首领血条） */
  Battle.prototype.boss = function () {    var best = null;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.alive || e.tier !== 'boss') continue;
      if (!best || e.hp > best.hp) best = e;
    }
    return best;
  };

  /** 场上是否有首领（首领在场时治疗减半，见 BOSS_CORRUPT_HEAL） */
  Battle.prototype.hasBoss = function () {
    return !!this.boss();
  };

  Battle.prototype.getScore = function () {
    return this.kills * 10
      + this.eliteKills * 15
      + this.bossKills * 80
      + this.waveCleared * 150
      + Math.round(this.baseHp * 4)
      + (this.state === 'victory' ? 600 : 0);
  };

  /**
   * 失败诊断（v2.15）：把「怎么输的」翻译成一句人话 + 一条可执行的下一步。
   * 只用本局已有的确定性数据（不掷骰子），所以同种子可复现、也能在测试里断言。
   * 返回 { code, title, line, tip, focus }，胜利时 code = 'clear'。
   */
  Battle.prototype.diagnose = function () {
    var items = this.board.items();
    var kinds = {};
    var levelSum = 0;
    for (var i = 0; i < items.length; i++) {
      var def = C.SIGILS[items[i].item.type];
      if (def) kinds[def.kind] = true;
      levelSum += items[i].item.level;
    }
    var avgLevel = items.length ? levelSum / items.length : 0;
    var cap = this.boardCap();
    var mergeable = this.board.mergeablePairs().length;
    var leftWaves = Math.max(0, this.totalWaves - this.wave);
    var poolHas = function (type) { return (this.level.pool || []).indexOf(type) >= 0; }.bind(this);

    if (this.state === 'victory') {
      return {
        code: 'clear', focus: 'clear',
        title: '这一夜守住了',
        line: '第 ' + this.wave + '/' + this.totalWaves + ' 波 · 篝火剩 '
          + Math.round((this.baseHp / (this.hpCap() || 1)) * 100) + '%',
        tip: '换个阵容再打一次，分数还能更高'
      };
    }
    if (this.defeatReason === 'dawn') {
      return {
        code: 'dawn', focus: 'dps',
        title: '天亮时兽潮还没清完',
        line: '第 ' + this.wave + '/' + this.totalWaves + ' 波 · 清场速度不够',
        tip: '群伤符印放到出怪最多的一侧，再用疾行铃把充能踩快'
      };
    }
    if (this.defeatReason === 'ember') {
      var needPct = Math.round(((this.level.rule || {}).finishHp || 0) * 100);
      return {
        code: 'ember', focus: 'sustain',
        title: '怪清完了，火却不旺',
        line: '黎明耐久 ' + Math.round((this.baseHp / (this.hpCap() || 1)) * 100)
          + '% / 需要 ' + needPct + '%',
        tip: '带月光草补耐久，别让怪贴到结界再打死'
      };
    }
    // 有钱、有空位却没买：典型的「攒利息攒到输」
    if (this.coins >= 40 && items.length < cap) {
      return {
        code: 'hoard', focus: 'economy',
        title: '还有 ' + this.coins + ' 余烬没花出去',
        line: '第 ' + this.wave + '/' + this.totalWaves + ' 波 · 棋盘还空着 '
          + (this.boardCap() - items.length) + ' 格',
        tip: '波末利息很香，但先补一枚符印或多合一阶，活着才有下一波'
      };
    }
    if (mergeable > 0 && avgLevel < 1.6) {
      return {
        code: 'no-merge', focus: 'merge',
        title: '格子铺满了，但都是 1 阶',
        line: '平均 ' + avgLevel.toFixed(1) + ' 阶 · 还能合 ' + mergeable + ' 组',
        tip: '同样多的钱，合成一阶的输出远高于多铺一枚'
      };
    }
    if (poolHas('frost') && !kinds.frost && this.affixSpawns > 0) {
      return {
        code: 'no-control', focus: 'control',
        title: '精英词缀一直没被处理',
        line: '本局精英带词缀 ' + this.affixSpawns + ' 只 · 没有霜纹',
        tip: '带一枚霜纹：冻住能打断再生、也让疾行怪走不动'
      };
    }
    return {
      code: 'thin-dps', focus: 'dps',
      title: '第 ' + this.wave + ' 波没顶住',
      line: '还剩 ' + leftWaves + ' 波 · 击杀 ' + this.kills + ' 只',
      tip: '把单体换成群伤，或先合成一枚 2 阶再开下一波'
    };
  };

  Battle.prototype.getSummary = function () {
    return {
      score: this.getScore(),
      victory: this.state === 'victory',
      defeat: this.state === 'defeat',
      defeatReason: this.defeatReason,
      diagnosis: this.diagnose(),
      synergies: this.activeSynergies().map(function (def) { return def.id; }),
      coins: this.coins,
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
      affixSpawns: this.affixSpawns,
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
      supplyUses: this.supplyUses,
      supplySpent: this.supplySpent,
      supplies: {
        repair: this.supplies.repair ? this.supplies.repair.uses : 0,
        sprint: this.supplies.sprint ? this.supplies.sprint.uses : 0
      },
      interestEarned: this.interestEarned,
      reinforceCount: this.reinforceCount,
      supplyBlocks: this.supplyBlocks,
      crateSqueeze: this.crateSqueeze,
      armorBroken: this.armorBroken,
      nightDrain: this.nightDrain,
      evolves: this.evolves,
      escorts: {
        spawned: this.escortSpawned, arrived: this.escortArrived,
        lost: this.escortLost, repair: this.escortRepair
      },
      crits: this.crits,
      critDamage: this.critDamage,
      pins: this.pins,
      dawnSurvived: this.dawnSurvived,
      herbEchoes: this.herbEchoes || 0,
      lampShield: this.lampShield,
      lampAbsorbed: this.lampAbsorbed,
      wardAbsorbed: this.wardAbsorbed,
      wardGained: this.wardGained,
      bought: this.bought,
      liveBuys: this.liveBuys,
      mergeBuys: this.mergeBuys,
      altarIndex: this.altarIndex,
      altarUsed: this.altarUsed,
      resistBlocked: Math.round(this.resistBlocked),
      perks: (this.level.rule && this.level.rule.perks) || [],
      resist: (this.level.rule && this.level.rule.resist) || {},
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
