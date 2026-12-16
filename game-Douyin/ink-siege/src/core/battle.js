/**
 * 战斗模拟（纯规则，不碰 canvas）。
 *
 * 本轮规则重做：
 * 1) 没有双方上下主城，地图中间的具名城池才是目标；2~5 个势力同场。
 * 2) 每张地图开局可占的城池固定（startPool），具体分到哪几座随机。
 * 3) 己方城池按属性定时产兵，兵绕城游走；敌人进观察范围才追、进攻击范围才打。
 * 4) 无主城池靠「送兵进去」填人口，填满归己方；己方城池继续填人口可升级。
 * 5) 城池层级 a/b/c/d = 最高可升 0/1/2/3 次，层级决定出兵效率与驻兵上限。
 * 6) 兵可圈选后下令移动；靠近敌城或敌兵按克制逻辑开打。
 * 7) 卡牌分 I/II/III 级；塔卡建在己方城池，兵卡在己方城池生成，法术全局/点选生效。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'), require('./rng.js'), require('./map.js'), require('./ai.js'));
  } else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Battle = factory(root.InkSiege.Config, root.InkSiege.Rng, root.InkSiege.Map, root.InkSiege.Ai);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Config, RngMod, MapMod, AiMod) {
  'use strict';

  var RULE = Config.RULE;
  var WORLD = Config.WORLD;
  var CLASSES = Config.CLASSES;
  var CARDS = Config.CARDS;
  var CITY_TYPES = Config.CITY_TYPES;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function dist2(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return dx * dx + dy * dy;
  }
  function dist(ax, ay, bx, by) { return Math.sqrt(dist2(ax, ay, bx, by)); }

  function Battle(opts) {
    opts = opts || {};
    var level = opts.level || Config.LEVELS[0];
    this.level = level;
    this.opts = opts;
    this.rng = RngMod.create(opts.seed === undefined ? 'ink-city' : opts.seed);
    this.t = 0;
    this.duration = opts.duration || level.duration || RULE.duration;
    this.status = 'running';
    this.endReason = '';
    this.place = 0;
    this.ranking = [];
    this.finalPhase = false;
    this.players = clamp(level.players || opts.players || 2, 2, 6);
    this.map = opts.map
      ? MapMod.create(opts.map)
      : (level.mapId && Config.MAPS[level.mapId] ? MapMod.create(level.mapId) : MapMod.pick(this.players, this.rng));
    if (this.map.capacity) this.players = clamp(this.map.capacity, 2, 6);
    /**
     * 城池视觉半径：由「本图最近两城间距」推导，永远小于间距的一半（含层级环 1.52r），
     * 所以再怎么密的图也不会重叠。渲染层再乘屏幕缩放，并用整图缩放保证点选热区。
     */
    this.minGap = this.map.minGap || 40;
    this.cityR = clamp(this.minGap * RULE.cityGapRatio, 5.5, 26);
    this.cardLevels = opts.cardLevels || {};
    this.nextId = 1;
    this.units = [];
    this.towers = [];
    this.mines = [];
    this.zones = [];
    this.fx = [];
    this.cities = this.map.cities.map(function (c) {
      var tier = clamp(c.tier !== undefined ? c.tier : (c.level || 1) - 1, 0, RULE.cityHp.length - 1);
      var maxLevel = clamp(c.maxLevel !== undefined ? Math.max(c.maxLevel, tier) : tier, tier, RULE.cityHp.length - 1);
      var maxHp = RULE.cityHp[tier];
      return {
        id: c.id, name: c.name, x: c.x, y: c.y, nx: c.nx, ny: c.ny,
        type: c.type, maxLevel: maxLevel, tier: tier,
        refTowers: (c.towers || []).slice(),
        owner: -1, pop: 0, popSide: -1,
        /** npc=true：投降后遗留的「无主 NPC 城」，与真正的空城（owner<0 && !npc）区分。 */
        npc: false, npcSpawnT: this.rng.range(2.5, 5),
        hp: maxHp, maxHp: maxHp,
        spawnT: this.rng.range(1.5, 3.5),
        atkCd: 0.8, trainT: 0, trainMul: 0, pulse: 0, hits: 0,
        fireT: 0, fireMul: 1
      };
    }, this);
    /**
     * 地形障碍（荆棘丛）：数据来自 data/ink-obstacles.js（派生坐标），
     * 语义对照参照 firepit：兵进半径逐次扣墨量，同势力不伤，耐久耗尽后消失。
     */
    this.hazards = (this.map.obstacles || []).map(function (o) {
      return {
        id: o.id, x: o.x, y: o.y, r: o.r,
        hp: RULE.hazardCharges, maxHp: RULE.hazardCharges,
        dmg: RULE.hazardDamage, cd: 0, pulse: 0, dead: false
      };
    });
    this.factions = [];
    for (var i = 0; i < this.players; i++) this.factions.push(this.makeFaction(i));
    this.stats = {
      deploys: 0, annihilated: 0, captures: 0, upgrades: 0,
      absorbs: 0, skills: 0, broken: 0, orders: 0,
      refTowers: 0, refTowersSkipped: 0,
      hazardHits: 0, hazardKills: 0, hazardsBurned: 0
    };
    this.assignStarts();
    this.spawnOpening();
    this.seedRefTowers();
    this.recount();
    this.ais = [];
    if (opts.ai !== false) {
      var skill = level.aiSkill || 1;
      for (var f = 1; f < this.players; f++) {
        this.ais.push(AiMod.create(this, f, skill));
      }
    }
    this.recomputeBuffs();
    this.pushFx({ t: 'start', level: level.id, players: this.players, map: this.map.name });
  }

  /* ---------------- 初始化 ---------------- */

  Battle.prototype.makeFaction = function (id) {
    var deck = this.makeDeck(id);
    var hand = deck.splice(0, RULE.handSize);
    var name = id === 0 ? '我' : (Config.AI_NAMES[(id - 1) % Config.AI_NAMES.length]);
    return {
      id: id,
      name: name,
      short: Config.FACTION_NAMES[id] || String(id + 1),
      color: Config.FACTION_COLORS[id] || '#1e1a17',
      tint: Config.FACTION_TINTS[id] || '#4a443d',
      ink: RULE.startInk,
      inkRate: RULE.baseInk,
      maxInk: RULE.maxInk,
      hand: hand,
      deck: deck,
      queue: [],
      deployCd: 0,
      buffs: { atk: 1, def: 1, speed: 1, inkBonus: 0, regen: 0 },
      cityCount: 0,
      popCount: 0,
      unitCount: 0,
      kills: 0,
      losses: 0,
      captures: 0,
      /** 破城数：打掉「本来有主」的城池次数（时间到的第二顺位比较项）。 */
      broken: 0,
      deployed: 0,
      spent: 0,
      alive: true,
      place: 0,
      /** 主动投降：城池转无主 NPC 城，本人退出争夺（参照包无此功能，本项目自定）。 */
      surrendered: false,
      surrenderT: 0
    };
  };

  /** 同一卡池：玩家用自己卡组，AI 从同一池子组 8 张，没有任何数值特权。 */
  Battle.prototype.makeDeck = function (id) {
    if (id === 0 && Config.validateDeck(this.opts.playerDeck)) return this.opts.playerDeck.slice();
    var units = this.rng.shuffle(Config.cardsOfCat('unit')).slice(0, 4);
    var towers = this.rng.shuffle(Config.cardsOfCat('tower')).slice(0, 2);
    var skills = (this.level.aiSkill || 1) >= 4
      ? ['rocket', 'reinforce']
      : this.rng.shuffle(Config.cardsOfCat('spell')).slice(0, 2);
    var deck = units.concat(towers, skills);
    if (!Config.validateDeck(deck)) return Config.DEFAULT_DECK.slice();
    return deck;
  };

  /** 起始归属：数据图按参照表的 owner 固定分配；旧手绘图仍从 startPool 随机抽。 */
  Battle.prototype.assignStarts = function () {
    var self = this;
    if (this.map.owners) {
      for (var c = 0; c < this.cities.length; c++) {
        var city = this.cities[c];
        var owner = this.map.cities[c].owner;
        city.owner = owner === undefined ? -1 : owner;
        city.pop = 0;
        city.popSide = -1;
        city.hp = city.maxHp;
      }
      this.recount();
      return;
    }
    var pool = this.map.startPool.filter(function (id) {
      for (var i = 0; i < self.cities.length; i++) if (self.cities[i].id === id) return true;
      return false;
    });
    pool = this.rng.shuffle(pool);
    var per = Math.min(RULE.startCities, Math.max(1, Math.floor(pool.length / this.players)));
    for (var f = 0; f < this.factions.length; f++) {
      for (var k = 0; k < per && pool.length; k++) {
        var cid = pool.shift();
        for (var i = 0; i < this.cities.length; i++) {
          if (this.cities[i].id !== cid) continue;
          this.cities[i].owner = f;
          this.cities[i].hp = this.cities[i].maxHp;
          this.cities[i].pop = 0;
          this.cities[i].popSide = -1;
          this.cities[i].tier = 0;
        }
      }
    }
    this.recount();
  };

  /** 开局每座起始城放 2 名守兵，另 1 名放在首城（刚好够去抢一座空城）。 */
  Battle.prototype.spawnOpening = function () {
    for (var f = 0; f < this.factions.length; f++) {
      var mine = this.ownCities(f);
      for (var i = 0; i < mine.length; i++) {
        var n = i === 0 ? 2 : 1;
        for (var k = 0; k < n; k++) {
          this.spawnUnit(f, this.produceClass(mine[i]), mine[i], { state: 'patrol' });
        }
      }
      // 首城多给 1 名，凑够 RULE.startUnits
      if (mine.length) {
        var extra = RULE.startUnits - (mine.length + 1);
        for (var e = 0; e < extra; e++) this.spawnUnit(f, 'spear', mine[0], { state: 'patrol' });
      }
    }
  };

  /**
   * 参照图的预置塔：extra 里的 1..10 直接查参照 tower 表。
   * 伤害换算 = 参照 atk × (我方兵平均墨量 / 参照兵血量 10)，射程 = 格数 × 25 × 盘面缩放。
   * atk=0 的两座功能塔（鬼爪/升星）参照里是纯功能塔，这里跳过并计数，等机制补齐再接。
   */
  Battle.prototype.refTowerStats = function (refId) {
    var ds = Config.DATASET;
    var ref = ds && ds.towerOf ? ds.towerOf(refId) : null;
    if (!ref || !ref.atk) return null;
    var fit = (ds && ds.FIT) || 0.537;
    var avgInk = (CLASSES.spear.ink + CLASSES.cav.ink + CLASSES.shield.ink + CLASSES.bow.ink + CLASSES.sword.ink) / 5;
    return {
      refId: ref.id,
      name: ref.name,
      range: Math.round(ref.range * 25 * fit * 10) / 10,
      interval: ref.shootTime,
      damage: Math.round(ref.atk * (avgInk / 10) * 100) / 100
    };
  };

  /** 给一座/全部城池铺预置塔；传 city 时先清掉该城旧塔（换手后重建）。 */
  Battle.prototype.seedRefTowers = function (city) {
    var list = city ? [city] : this.cities;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (!c.refTowers || !c.refTowers.length) continue;
      if (city) {
        for (var k = this.towers.length - 1; k >= 0; k--) {
          if (this.towers[k].cityId === c.id && this.towers[k].permanent) this.towers.splice(k, 1);
        }
      }
      for (var t = 0; t < c.refTowers.length; t++) {
        var st = this.refTowerStats(c.refTowers[t]);
        if (!st) { this.stats.refTowersSkipped++; continue; }
        var ang = Math.PI * 2 * (t / c.refTowers.length) - Math.PI / 2;
        this.towers.push({
          id: this.nextId++,
          faction: c.owner,
          cardId: 'ref' + st.refId,
          refId: st.refId,
          cityId: c.id,
          x: c.x + Math.cos(ang) * (RULE.cityRadius * 0.9),
          y: c.y + Math.sin(ang) * (RULE.cityRadius * 0.9),
          ink: 1e9, maxInk: 1e9,
          range: st.range, damage: st.damage, interval: st.interval,
          splash: 0, cd: 0.3 + t * 0.12, life: 1e9, flash: 0, permanent: true
        });
        this.stats.refTowers++;
      }
    }
  };

  Battle.prototype.pushFx = function (fx) {    fx.id = this.nextId++;
    this.fx.push(fx);
    if (this.fx.length > 260) this.fx.splice(0, this.fx.length - 260);
  };

  Battle.prototype.drainFx = function () {
    var out = this.fx;
    this.fx = [];
    return out;
  };

  /* ---------------- 查询 ---------------- */

  Battle.prototype.player = function () { return this.factions[0]; };

  Battle.prototype.cityById = function (id) {
    for (var i = 0; i < this.cities.length; i++) if (this.cities[i].id === id) return this.cities[i];
    return null;
  };

  Battle.prototype.ownCities = function (fid) {
    return this.cities.filter(function (c) { return c.owner === fid; });
  };

  Battle.prototype.produceClass = function (city) {
    var t = CITY_TYPES[city.type];
    return (t && t.produce) || 'spear';
  };

  Battle.prototype.nearestOwnCity = function (fid, x, y, maxDist) {
    var best = null, bd = Infinity;
    for (var i = 0; i < this.cities.length; i++) {
      var c = this.cities[i];
      if (c.owner !== fid) continue;
      var d = dist(x, y, c.x, c.y);
      if (d < bd) { bd = d; best = c; }
    }
    if (best && maxDist !== undefined && bd > maxDist) return null;
    return best;
  };

  /** 城池管辖范围（96）内的己方单位数 = 驻兵。 */
  Battle.prototype.garrisonOf = function (city) {
    var n = 0;
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.dead || u.faction !== city.owner) continue;
      if (dist2(u.x, u.y, city.x, city.y) <= RULE.cityRuleRadius * RULE.cityRuleRadius) n++;
    }
    return n;
  };

  Battle.prototype.captureNeed = function (city) {
    return RULE.neutralBase + city.maxLevel;
  };

  Battle.prototype.cardDef = function (cardId) {
    return Config.cardTier(cardId, this.cardLevels[cardId] || 1);
  };

  Battle.prototype.handDefs = function (fid) {
    var f = this.factions[fid];
    if (!f) return [];
    var out = [];
    for (var i = 0; i < f.hand.length; i++) out.push(this.cardDef(f.hand[i]));
    return out;
  };

  /* ---------------- 单位 ---------------- */

  Battle.prototype.spawnUnit = function (fid, cls, city, opts) {
    opts = opts || {};
    var proto = CLASSES[cls] || CLASSES.spear;
    var ang = this.rng.range(0, Math.PI * 2);
    var cx = opts.at ? opts.at.x : (city ? city.x : WORLD.w * 0.5);
    var cy = opts.at ? opts.at.y : (city ? city.y : WORLD.h * 0.5);
    var r = opts.at ? this.rng.range(2, 16) : (city ? RULE.cityRadius * 0.6 + this.rng.range(4, 16) : 16);
    var u = {
      id: this.nextId++,
      faction: fid,
      cls: cls,
      neutral: !!opts.neutral,
      ink: opts.ink || proto.ink,
      maxInk: opts.ink || proto.ink,
      x: cx + Math.cos(ang) * r,
      y: cy + Math.sin(ang) * r,
      homeCity: city ? city.id : null,
      tier: city && city.tier !== undefined ? city.tier : 0,
      state: opts.state || 'patrol',
      orbitAng: ang,
      orbitR: 26 + this.rng.range(0, 18),
      orderX: cx, orderY: cy,
      holdX: cx, holdY: cy,
      targetKind: null,
      targetId: null,
      retarget: 0,
      speed: proto.speed,
      range: proto.range,
      engaged: false,
      flash: 0,
      bob: this.rng.range(0, Math.PI * 2),
      born: this.t,
      boostT: 0,
      boostMul: 1,
      ordered: false,
      fromCard: !!opts.fromCard
    };
    this.units.push(u);
    return u;
  };

  Battle.prototype.buffsOf = function (fid) {
    var f = this.factions[fid];
    return f ? f.buffs : { atk: 1, def: 1, speed: 1, inkBonus: 0, regen: 0 };
  };

  /** 城池加成：攻/守/粮/驿/医各取已占同类最高值，中央大城额外三系小加成。 */
  Battle.prototype.recomputeBuffs = function () {
    for (var f = 0; f < this.factions.length; f++) {
      var b = { atk: 1, def: 1, speed: 1, inkBonus: 0, regen: 0 };
      for (var i = 0; i < this.cities.length; i++) {
        var c = this.cities[i];
        if (c.owner !== f) continue;
        var t = c.tier;
        if (c.type === 'attack') b.atk = Math.max(b.atk, 1 + 0.15 + 0.03 * t);
        else if (c.type === 'defense') b.def = Math.max(b.def, 1 + 0.15 + 0.03 * t);
        else if (c.type === 'resource') b.inkBonus = Math.max(b.inkBonus, 0.25 + 0.05 * t);
        else if (c.type === 'speed') b.speed = Math.max(b.speed, 1 + 0.10 + 0.02 * t);
        else if (c.type === 'medic') b.regen = Math.max(b.regen, 0.30 + 0.05 * t);
        else if (c.type === 'central') {
          b.atk = Math.max(b.atk, 1.12 + 0.02 * t);
          b.def = Math.max(b.def, 1.12 + 0.02 * t);
          b.inkBonus = Math.max(b.inkBonus, 0.22 + 0.02 * t);
        }
      }
      this.factions[f].buffs = b;
    }
  };

  Battle.prototype.recount = function () {
    for (var f = 0; f < this.factions.length; f++) {
      this.factions[f].cityCount = 0;
      this.factions[f].popCount = 0;
    }
    for (var i = 0; i < this.cities.length; i++) {
      var c = this.cities[i];
      if (c.owner >= 0 && this.factions[c.owner]) {
        this.factions[c.owner].cityCount++;
        this.factions[c.owner].popCount += c.pop;
      }
    }
    var uc = {};
    for (var k = 0; k < this.units.length; k++) {
      var u = this.units[k];
      if (u.dead) continue;
      uc[u.faction] = (uc[u.faction] || 0) + 1;
    }
    for (var g = 0; g < this.factions.length; g++) this.factions[g].unitCount = uc[g] || 0;
  };

  /* ---------------- 指令 ---------------- */

  /** 圈选：返回矩形内的己方（默认玩家）单位 id。 */
  Battle.prototype.selectUnits = function (x0, y0, x1, y1, fid) {
    fid = fid === undefined ? 0 : fid;
    var ax = Math.min(x0, x1), bx = Math.max(x0, x1);
    var ay = Math.min(y0, y1), by = Math.max(y0, y1);
    var out = [];
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.dead || u.faction !== fid) continue;
      if (u.x >= ax && u.x <= bx && u.y >= ay && u.y <= by) out.push(u.id);
    }
    return out;
  };

  /** 移动指令：把选中的兵派到某点（走过去会顺路填人口、打敌城）。 */
  Battle.prototype.orderMove = function (fid, ids, x, y) {
    if (this.status !== 'running') return 0;
    var p = this.clampPoint(x / WORLD.w, y / WORLD.h);
    var moved = 0;
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.dead || u.faction !== fid) continue;
      if (ids && ids.indexOf(u.id) < 0) continue;
      u.state = 'move';
      u.orderX = p.x;
      u.orderY = p.y;
      u.targetKind = null;
      u.targetId = null;
      u.ordered = true;
      moved++;
    }
    if (moved) {
      this.stats.orders++;
      this.pushFx({ t: 'order', faction: fid, x: p.x, y: p.y, n: moved });
    }
    return moved;
  };

  Battle.prototype.clampPoint = function (nx, ny) {
    return {
      x: clamp(nx, 0.03, 0.97) * WORLD.w,
      y: clamp(ny, 0.04, 0.96) * WORLD.h
    };
  };

  /* ---------------- 卡牌 ---------------- */

  Battle.prototype.deployHand = function (fid, index, nx, ny) {
    var f = this.factions[fid];
    if (!f || this.status !== 'running') return { ok: false, reason: 'over' };
    var cardId = f.hand[index];
    if (!cardId) return { ok: false, reason: 'card' };
    return this.deployCard(fid, cardId, nx, ny);
  };

  Battle.prototype.deployCard = function (fid, cardId, nx, ny) {
    var f = this.factions[fid];
    if (!f || this.status !== 'running') return { ok: false, reason: 'over' };
    var card = this.cardDef(cardId);
    if (!card) return { ok: false, reason: 'card' };
    var idx = f.hand.indexOf(cardId);
    if (idx < 0) return { ok: false, reason: 'hand' };
    if (f.ink + 1e-6 < card.cost) return { ok: false, reason: 'ink' };
    if (f.deployCd > 0) return { ok: false, reason: 'cd' };
    var p = this.clampPoint(nx, ny);

    if (card.cat === 'unit' && !card.kind) {
      var city = this.nearestOwnCity(fid, p.x, p.y, 200);
      if (!city) return { ok: false, reason: 'city' };
      this.payCard(f, card);
      var list = [];
      for (var i = 0; i < card.count; i++) {
        var u = this.spawnUnit(fid, card.cls, city, { state: 'patrol', fromCard: true });
        if (dist(city.x, city.y, p.x, p.y) > 60) {
          u.state = 'move';
          u.orderX = p.x;
          u.orderY = p.y;
        }
        list.push(u);
      }
      f.deployed += list.length;
      this.stats.deploys++;
      this.pushFx({ t: 'deploy', faction: fid, city: city.id, x: city.x, y: city.y, cls: card.cls, n: list.length, cardId: cardId });
      return { ok: true, cardId: cardId, city: city.id, n: list.length };
    }

    if (card.cat === 'tower') {
      var tcity = this.nearestOwnCity(fid, p.x, p.y, 200);
      if (!tcity) return { ok: false, reason: 'city' };
      this.payCard(f, card);
      var tower = {
        id: this.nextId++,
        faction: fid,
        cardId: cardId,
        cityId: tcity.id,
        x: tcity.x + this.rng.range(-14, 14),
        y: tcity.y - 26 + this.rng.range(-4, 4),
        ink: card.ink,
        maxInk: card.ink,
        range: card.range,
        damage: card.damage,
        interval: card.interval,
        splash: card.splash || 0,
        cd: 0.25,
        life: RULE.towerLife,
        flash: 0
      };
      this.towers.push(tower);
      this.stats.deploys++;
      this.pushFx({ t: 'build', faction: fid, x: tower.x, y: tower.y, cardId: cardId });
      return { ok: true, cardId: cardId, city: tcity.id };
    }

    // 法术 / 技能卡
    var res = this.castSpell(fid, card, p);
    if (!res.ok) return res;
    this.payCard(f, card);
    this.stats.skills++;
    this.pushFx({ t: 'cast', faction: fid, x: p.x, y: p.y, kind: card.id });
    return res;
  };

  Battle.prototype.payCard = function (f, card) {
    var idx = f.hand.indexOf(card.id);
    f.ink -= card.cost;
    f.spent += card.cost;
    f.deployCd = RULE.deployCd;
    var next = f.deck.shift();
    if (next) {
      f.hand[idx] = next;
      f.deck.push(card.id);
    } else {
      f.hand.splice(idx, 1);
    }
  };

  /** 修城：补血，不超过上限。 */
  Battle.prototype.healCity = function (city, amount) {
    city.hp = Math.min(city.maxHp, city.hp + amount);
    city.pulse = 0.8;
  };

  /** 补人口：与送兵填人口同一套规则，满了就升级。 */
  Battle.prototype.addPop = function (city, n, fid) {
    for (var i = 0; i < n; i++) {
      if (city.owner < 0) {
        if (city.popSide !== fid && city.pop > 0) {
          city.pop--;
        } else {
          city.popSide = fid;
          city.pop++;
        }
        if (city.pop >= this.captureNeed(city)) {
          city.owner = fid;
          city.pop = 0;
          city.popSide = -1;
          city.tier = 0;
          city.hp = city.maxHp;
          city.pulse = 1;
          if (this.factions[fid]) this.factions[fid].captures++;
          this.pushFx({ t: 'capture', city: city.id, name: city.name, x: city.x, y: city.y, faction: fid });
          this.recount();
          this.recomputeBuffs();
          this.seedRefTowers(city);
          return;
        }
        continue;
      }
      if (city.owner !== fid) return;
      var need = RULE.popNeed[Math.min(RULE.popNeed.length - 1, city.tier)];
      city.pop++;
      if (city.pop >= need && city.tier < city.maxLevel) {
        city.pop = 0;
        city.tier = Math.min(city.maxLevel, city.tier + 1);
        city.pulse = 1;
        city.maxHp = RULE.cityHp[city.tier];
        city.hp = Math.min(city.maxHp, city.hp + city.maxHp * 0.15);
        this.stats.upgrades++;
        this.pushFx({ t: 'upgrade', city: city.id, name: city.name, x: city.x, y: city.y, faction: fid, tier: city.tier });
      } else if (city.pop >= need) {
        city.pop = need;
      }
    }
    this.recount();
    this.recomputeBuffs();
  };

  /** 在某点附近放一批己方兵（法术召兵用）。 */
  Battle.prototype.spawnAt = function (fid, cls, p, n, opts) {
    var out = [];
    for (var i = 0; i < n; i++) {
      var u = this.spawnUnit(fid, cls, null, { at: p, state: 'patrol', fromCard: true, ink: (opts && opts.ink) || 0, neutral: opts && opts.neutral });
      if (opts && opts.ink) { u.ink = opts.ink; u.maxInk = opts.ink; }
      out.push(u);
    }
    return out;
  };

  /** 范围伤害（不分敌我之外的势力，只打敌人）。 */
  Battle.prototype.areaHit = function (fid, p, radius, damage, siege) {
    var hit = 0;
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.dead || u.faction === fid) continue;
      if (dist(u.x, u.y, p.x, p.y) > radius) continue;
      this.damageUnit(u, damage, fid);
      hit++;
    }
    var cities = 0;
    if (siege) {
      for (var k = 0; k < this.cities.length; k++) {
        var c = this.cities[k];
        if (c.owner === fid || c.owner < 0) continue;
        if (dist(c.x, c.y, p.x, p.y) > radius + RULE.cityRadius) continue;
        this.damageCity(c, siege, fid);
        cities++;
      }
    }
    this.pushFx({ t: 'boom', x: p.x, y: p.y, faction: fid, radius: radius, n: hit });
    return { units: hit, cities: cities };
  };

  /** 全城箭塔加速（射手/全军射击）。 */
  Battle.prototype.cityVolley = function (fid, duration, boost) {
    var n = 0;
    for (var i = 0; i < this.cities.length; i++) {
      var c = this.cities[i];
      if (c.owner !== fid) continue;
      c.fireT = Math.max(c.fireT, duration);
      c.fireMul = Math.min(c.fireMul, 1 - boost);
      n++;
    }
    return n;
  };

  Battle.prototype.castSpell = function (fid, card, p) {
    var kind = card.kind || '';
    var i, u, n = card.count || 0;

    if (kind === 'rocket') {
      var area = this.areaHit(fid, p, card.radius, card.damage, card.siege);
      return { ok: true, cardId: card.id, units: area.units, cities: area.cities };
    }

    if (kind === 'train') {
      var tc = this.nearestOwnCity(fid, p.x, p.y, 240);
      if (!tc) return { ok: false, reason: 'city' };
      tc.trainT = card.duration;
      tc.trainMul = card.boost;
      return { ok: true, cardId: card.id, city: tc.id };
    }

    if (kind === 'fortify' || kind === 'reorg' || kind === 'ward' ||
        kind === 'reinforce' || kind === 'summonAny' || kind === 'vanguard') {
      var cc = this.nearestOwnCity(fid, p.x, p.y, 240);
      if (!cc) return { ok: false, reason: 'city' };
      if (kind === 'fortify') this.healCity(cc, card.heal);
      if (kind === 'reorg') { this.healCity(cc, card.heal); this.addPop(cc, card.pop, fid); }
      if (kind === 'ward') {
        this.healCity(cc, card.heal);
        for (i = 0; i < n; i++) this.spawnUnit(fid, 'shield', cc, { state: 'patrol', fromCard: true });
      }
      if (kind === 'reinforce' || kind === 'summonAny') {
        var cls = this.produceClass(cc);
        for (i = 0; i < n; i++) this.spawnUnit(fid, cls, cc, { state: 'patrol', fromCard: true });
      }
      if (kind === 'vanguard') {
        for (i = 0; i < n; i++) this.spawnUnit(fid, 'sword', cc, { state: 'patrol', fromCard: true });
      }
      this.stats.summon = (this.stats.summon || 0) + (n || 0);
      this.pushFx({ t: 'summon', faction: fid, x: cc.x, y: cc.y, n: n, cardId: card.id });
      return { ok: true, cardId: card.id, city: cc.id, n: n };
    }

    if (kind === 'convert') {
      var flipped = 0;
      for (i = 0; i < this.units.length && flipped < n; i++) {
        u = this.units[i];
        if (u.dead || u.faction === fid || u.neutral) continue;
        if (dist(u.x, u.y, p.x, p.y) > card.radius) continue;
        u.faction = fid;
        u.state = 'patrol';
        u.homeCity = null;
        u.targetKind = null;
        u.targetId = null;
        flipped++;
        this.pushFx({ t: 'convert', x: u.x, y: u.y, faction: fid });
      }
      this.recount();
      return { ok: true, cardId: card.id, n: flipped };
    }

    if (kind === 'boar' || kind === 'ghost') {
      var clsSummon = kind === 'boar' ? 'boar' : 'ghost';
      var list = this.spawnAt(fid, clsSummon, p, n);
      this.stats.summon = (this.stats.summon || 0) + list.length;
      this.pushFx({ t: 'summon', faction: fid, x: p.x, y: p.y, n: list.length, kind: kind, cardId: card.id });
      return { ok: true, cardId: card.id, n: list.length };
    }

    if (kind === 'monster') {
      var beasts = this.spawnAt(-1, 'beast', p, n, { ink: card.ink || 3, neutral: true });
      this.pushFx({ t: 'monster', x: p.x, y: p.y, n: beasts.length });
      return { ok: true, cardId: card.id, n: beasts.length };
    }

    if (kind === 'mine') {
      for (i = 0; i < n; i++) {
        this.mines.push({
          id: this.nextId++,
          faction: fid,
          x: p.x + this.rng.range(-34, 34),
          y: p.y + this.rng.range(-34, 34),
          radius: card.radius,
          damage: card.damage,
          arm: 0.5,
          pulse: 0
        });
      }
      this.pushFx({ t: 'mine', x: p.x, y: p.y, faction: fid, n: n });
      return { ok: true, cardId: card.id, n: n };
    }

    if (kind === 'firepit') {
      this.zones.push({
        id: this.nextId++,
        faction: fid,
        x: p.x, y: p.y,
        radius: card.radius,
        damage: card.damage,
        t: card.duration,
        tick: 0
      });
      this.pushFx({ t: 'firepit', x: p.x, y: p.y, faction: fid, radius: card.radius });
      return { ok: true, cardId: card.id };
    }

    if (kind === 'volley') {
      var cities = this.cityVolley(fid, card.duration, card.boost);
      this.pushFx({ t: 'volley', faction: fid, n: cities });
      return { ok: true, cardId: card.id, cities: cities };
    }

    if (kind === 'chain') {
      var shots = 0;
      for (i = 0; i < this.cities.length; i++) {
        var ch = this.cities[i];
        if (ch.owner !== fid) continue;
        var hitN = 0;
        for (var ui = 0; ui < this.units.length && hitN < n; ui++) {
          u = this.units[ui];
          if (u.dead || u.faction === fid) continue;
          if (dist(u.x, u.y, ch.x, ch.y) > 170) continue;
          this.damageUnit(u, card.damage, fid);
          this.pushFx({ t: 'arrow', x0: ch.x, y0: ch.y, x1: u.x, y1: u.y, faction: fid });
          hitN++;
          shots++;
        }
      }
      if (!shots) return { ok: false, reason: 'empty' };
      return { ok: true, cardId: card.id, n: shots };
    }

    if (kind === 'haste' || kind === 'charge') {
      var boosted = 0;
      for (i = 0; i < this.units.length; i++) {
        u = this.units[i];
        if (u.dead || u.faction !== fid) continue;
        if (dist(u.x, u.y, p.x, p.y) > card.radius) continue;
        if (kind === 'charge' && (u.range || 24) > 40) continue;
        u.boostT = Math.max(u.boostT, card.duration);
        u.boostMul = Math.max(u.boostMul || 1, 1 + card.boost);
        if (kind === 'charge') u.atkMul = card.atk;
        boosted++;
      }
      this.pushFx({ t: kind === 'charge' ? 'charge' : 'march', x: p.x, y: p.y, faction: fid, radius: card.radius, n: boosted });
      return { ok: true, cardId: card.id, n: boosted };
    }

    return { ok: false, reason: 'card' };
  };

  Battle.prototype.queueCard = function (fid, cardId, nx, ny) {
    var f = this.factions[fid];
    if (!f || this.status !== 'running') return false;
    if (f.queue.length >= RULE.queueMax) return false;
    f.queue.push({ cardId: cardId, nx: nx, ny: ny });
    return true;
  };

  Battle.prototype.refresh = function (fid) {
    var f = this.factions[fid];
    if (!f || this.status !== 'running') return false;
    if (f.ink < RULE.refreshCost) return false;
    f.ink -= RULE.refreshCost;
    for (var i = 0; i < f.hand.length; i++) f.deck.push(f.hand[i]);
    f.hand = f.deck.splice(0, RULE.handSize);
    this.pushFx({ t: 'refresh', faction: fid });
    return true;
  };

  /* ---------------- 战斗结算 ---------------- */

  Battle.prototype.damageUnit = function (u, amount, byFaction) {
    if (u.dead) return;
    u.ink -= amount;
    u.flash = 0.16;
    if (u.ink <= 0.14) {
      u.ink = 0;
      u.dead = true;
      if (this.factions[u.faction]) this.factions[u.faction].losses++;
      if (byFaction !== undefined && this.factions[byFaction]) this.factions[byFaction].kills++;
      this.stats.annihilated++;
      this.pushFx({ t: 'annihilate', x: u.x, y: u.y, faction: u.faction, cls: u.cls, by: byFaction });
    }
  };

  /**
   * 荆棘丛：每 0.24 秒对半径内所有兵扣一次墨量（不分敌我，同参照 firepit 只不伤自己人），
   * 每伤到一个兵消耗 1 点耐久，耐久归零后消失（兵把荆棘踩秃）。
   * 3 级及以上城出的兵披甲，伤害减半 → 高等级城能顶着荆棘推进。
   */
  Battle.prototype.stepHazards = function (dt) {
    if (!this.hazards || !this.hazards.length) return;
    for (var hi = 0; hi < this.hazards.length; hi++) {
      var hz = this.hazards[hi];
      if (hz.dead) continue;
      if (hz.cd > 0) hz.cd -= dt;
      hz.pulse = Math.max(0, hz.pulse - dt * 2.5);
      if (hz.cd > 0) continue;
      var hit = false;
      for (var ui = 0; ui < this.units.length; ui++) {
        var u = this.units[ui];
        if (u.dead || u.neutral) continue;
        if (dist2(u.x, u.y, hz.x, hz.y) > hz.r * hz.r) continue;
        var armor = (u.tier || 0) >= RULE.hazardArmorTier ? RULE.hazardArmor : 1;
        this.damageUnit(u, hz.dmg * armor, -1);
        this.stats.hazardHits++;
        if (u.dead) this.stats.hazardKills++;
        hz.hp -= 1;
        hit = true;
        if (hz.hp <= 0) break;
      }
      if (hit) {
        hz.cd = RULE.hazardHit;
        hz.pulse = 1;
        this.pushFx({ t: 'thorn', x: hz.x, y: hz.y });
      }
      if (hz.hp <= 0) {
        hz.dead = true;
        this.stats.hazardsBurned++;
        this.pushFx({ t: 'thornGone', x: hz.x, y: hz.y });
      }
    }
  };

  Battle.prototype.damageCity = function (city, amount, byFaction) {
    if ((city.owner < 0 && !city.npc) || this.status !== 'running') return;
    city.hp -= amount;
    city.hits += amount;
    if (city.hp > 0) return;
    var old = city.owner;
    var wasNpc = !!city.npc;
    city.owner = byFaction;
    city.npc = false;
    city.hp = city.maxHp * 0.55;
    city.tier = 0;
    city.pop = 0;
    city.popSide = -1;
    city.pulse = 1;
    this.stats.broken++;
    // 归属一换，城上的塔必须跟着换色/清掉，否则会留一片旧势力的塔与光效
    this.clearCityTowers(city);
    if (this.factions[byFaction]) {
      this.factions[byFaction].captures++;
      if (old >= 0 && old !== byFaction) this.factions[byFaction].broken++;
    }
    this.pushFx({ t: 'broken', city: city.id, name: city.name, x: city.x, y: city.y, faction: byFaction, from: old, npc: wasNpc });
    this.recount();
    this.recomputeBuffs();
  };

  /** 清掉某城上的所有塔（含预置塔），易主时调用，避免旧色残留。 */
  Battle.prototype.clearCityTowers = function (city) {
    for (var i = this.towers.length - 1; i >= 0; i--) {
      if (this.towers[i].cityId !== city.id) continue;
      this.pushFx({ t: 'towerGone', x: this.towers[i].x, y: this.towers[i].y, faction: this.towers[i].faction });
      this.towers.splice(i, 1);
    }
  };

  /**
   * 投降后留下的 NPC 城：按原等级继续产兵，守军只在本城领地内活动。
   * 与真正的空城（不产兵、送兵即占）区分；占领它必须先打掉城防。
   */
  Battle.prototype.stepNpcCity = function (c, dt) {
    var cap = RULE.npcGarrisonCap + Math.floor(c.tier / 2);
    var guard = 0;
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.dead || !u.defendOnly || u.homeCity !== c.id) continue;
      guard++;
    }
    if (guard >= cap) return;
    c.npcSpawnT -= dt;
    if (c.npcSpawnT > 0) return;
    c.npcSpawnT = RULE.production[Math.min(RULE.production.length - 1, c.tier)] * RULE.npcSpawnMul;
    var unit = this.spawnUnit(-1, this.produceClass(c), c, { state: 'patrol' });
    unit.defendOnly = true;
    unit.homeCity = c.id;
    unit.orbitR = RULE.cityRuleRadius * 0.75;
    this.pushFx({ t: 'spawn', faction: -1, city: c.id, x: c.x, y: c.y });
  };

  /** 成对结算：异色兵相遇双向同时掉墨，保证「同墨同归于尽」。 */
  Battle.prototype.resolveCombat = function (dt) {
    var i, j;
    for (i = 0; i < this.units.length; i++) {
      this.units[i].engaged = false;
      this.units[i].dmg = 0;
    }
    for (i = 0; i < this.units.length; i++) {
      var a = this.units[i];
      if (a.dead) continue;
      for (j = i + 1; j < this.units.length; j++) {
        var b = this.units[j];
        if (b.dead || b.faction === a.faction) continue;
        var d = dist(a.x, a.y, b.x, b.y);
        if (d > a.range + 2 && d > b.range + 2) continue;
        var ba = this.buffsOf(a.faction);
        var bb = this.buffsOf(b.faction);
        if (d <= a.range + 2) {
          a.engaged = true;
          b.dmg += RULE.inkDrainRate * dt * Config.counterMultiplier(a.cls, b.cls) * ba.atk * (a.atkMul || 1) / Math.max(0.2, bb.def);
        }
        if (d <= b.range + 2) {
          b.engaged = true;
          a.dmg += RULE.inkDrainRate * dt * Config.counterMultiplier(b.cls, a.cls) * bb.atk * (b.atkMul || 1) / Math.max(0.2, ba.def);
        }
      }
    }
    for (i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.dead) continue;
      if (u.dmg > 0) this.damageUnit(u, u.dmg, null);
      u.dmg = 0;
    }
  };

  Battle.prototype.findTarget = function (u) {
    var bestUnit = null, bd = RULE.sight * RULE.sight;
    for (var i = 0; i < this.units.length; i++) {
      var o = this.units[i];
      if (o.dead || o.faction === u.faction) continue;
      var d = dist2(u.x, u.y, o.x, o.y);
      if (d < bd) { bd = d; bestUnit = o; }
    }
    var bestCity = null, cd = (RULE.sight + RULE.cityRadius) * (RULE.sight + RULE.cityRadius);
    for (var k = 0; !u.neutral && !u.defendOnly && k < this.cities.length; k++) {
      var c = this.cities[k];
      if (c.owner === u.faction || (c.owner < 0 && !c.npc)) continue;
      var d2 = dist2(u.x, u.y, c.x, c.y);
      if (d2 < cd) { cd = d2; bestCity = c; }
    }
    if (bestUnit && (!bestCity || bd <= cd)) {
      u.targetKind = 'unit';
      u.targetId = bestUnit.id;
      return true;
    }
    if (bestCity) {
      u.targetKind = 'city';
      u.targetId = bestCity.id;
      return true;
    }
    return false;
  };

  Battle.prototype.targetPos = function (u) {
    if (u.targetKind === 'unit') {
      for (var i = 0; i < this.units.length; i++) {
        var o = this.units[i];
        if (o.id === u.targetId && !o.dead) return o;
      }
      return null;
    }
    if (u.targetKind === 'city') {
      var c = this.cityById(u.targetId);
      if (c && c.owner >= 0 && c.owner !== u.faction) return c;
      return null;
    }
    return null;
  };

  Battle.prototype.unitStep = function (u, dt) {
    if (u.dead) return;
    u.flash = Math.max(0, u.flash - dt);
    u.boostT = Math.max(0, u.boostT - dt);
    if (u.boostT <= 0) { u.boostMul = 1; u.atkMul = 1; }
    u.retarget = Math.max(0, (u.retarget || 0) - dt);
    if (u.engaged) {
      u.bob += dt * 5.2;
      return;
    }
    var b = this.buffsOf(u.faction);
    var sp = u.speed * b.speed * (u.boostT > 0 ? u.boostMul : 1);

    if (u.state === 'patrol' && u.neutral) {
      if (u.retarget <= 0) {
        u.retarget = 0.4;
        if (this.findTarget(u)) u.state = 'chase';
      }
      if (u.state === 'patrol') {
        var hx = WORLD.w * 0.5, hy = WORLD.h * 0.5;
        if (dist(u.x, u.y, hx, hy) > 70) this.stepToward(u, hx, hy, sp * 0.5, dt);
        else u.bob += dt;
      }
      return;
    }

    if (u.state === 'patrol') {
      var home = u.homeCity ? this.cityById(u.homeCity) : null;
      if (!home || home.owner !== u.faction) {
        home = this.nearestOwnCity(u.faction, u.x, u.y);
        u.homeCity = home ? home.id : null;
      }
      if (u.retarget <= 0) {
        u.retarget = 0.35;
        if (this.findTarget(u)) {
          // NPC 守军只在本城领地半径内反击（参照的无主城根本不出兵，这里是有意加强）
          if (u.defendOnly && home) {
            var tp = this.targetPos(u);
            if (!tp || dist(tp.x, tp.y, home.x, home.y) > RULE.npcTerritory) {
              u.targetKind = null;
              u.targetId = null;
            } else {
              u.state = 'chase';
            }
          } else {
            u.state = 'chase';
          }
        }
      }
      if (u.state === 'patrol') {
        if (home) {
          u.orbitAng += dt * (0.55 + u.speed / 300);
          var tx = home.x + Math.cos(u.orbitAng) * u.orbitR;
          var ty = home.y + Math.sin(u.orbitAng) * u.orbitR * 0.8;
          this.stepToward(u, tx, ty, sp * 0.55, dt);
        } else {
          u.bob += dt;
        }
        return;
      }
    }

    if (u.state === 'move') {
      var d = dist(u.x, u.y, u.orderX, u.orderY);
      if (d < 6) {
        u.state = 'hold';
        u.holdX = u.orderX;
        u.holdY = u.orderY;
      } else {
        this.stepToward(u, u.orderX, u.orderY, sp, dt);
        return;
      }
    }

    if (u.state === 'chase') {
      var tgt = this.targetPos(u);
      if (!tgt) {
        u.state = 'return';
        u.targetKind = null;
        u.targetId = null;
        return;
      }
      var td = dist(u.x, u.y, tgt.x, tgt.y);
      var reach = (u.range || 24) + (u.targetKind === 'city' ? RULE.cityRadius : 4);
      if (td > reach) this.stepToward(u, tgt.x, tgt.y, sp, dt);
      return;
    }

    if (u.state === 'return') {
      var h2 = u.homeCity ? this.cityById(u.homeCity) : null;
      if (!h2 || h2.owner !== u.faction) {
        h2 = this.nearestOwnCity(u.faction, u.x, u.y);
        u.homeCity = h2 ? h2.id : null;
      }
      if (!h2) { u.state = 'hold'; return; }
      if (dist(u.x, u.y, h2.x, h2.y) < RULE.cityRadius + 12) {
        u.state = 'patrol';
      } else {
        this.stepToward(u, h2.x, h2.y, sp, dt);
      }
      return;
    }

    // hold：原地待命，敌人进观察范围才动
    if (u.retarget <= 0) {
      u.retarget = 0.4;
      if (this.findTarget(u)) u.state = 'chase';
    }
    u.bob += dt * 1.4;
  };

  Battle.prototype.stepToward = function (u, tx, ty, sp, dt) {
    var dx = tx - u.x, dy = ty - u.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    if (len > 2) {
      u.x += dx / len * sp * dt;
      u.y += dy / len * sp * dt;
      u.bob += dt * (sp / 14);
    }
    u.x = clamp(u.x, 12, WORLD.w - 12);
    u.y = clamp(u.y, 20, WORLD.h - 20);
  };

  /* ---------------- 主循环 ---------------- */

  Battle.prototype.update = function (dt) {
    if (this.status !== 'running') return;
    dt = Math.min(dt, 0.05);
    this.t += dt;
    var self = this;
    if (!this.finalPhase && this.duration - this.t <= RULE.finalSeconds) {
      this.finalPhase = true;
      this.pushFx({ t: 'final', at: this.duration - this.t });
    }
    var econ = this.finalPhase ? RULE.finalBoost : 1;

    // 1) 经济与队列
    for (var f = 0; f < this.factions.length; f++) {
      var fac = this.factions[f];
      fac.ink = Math.min(fac.maxInk, fac.ink + (fac.inkRate + fac.buffs.inkBonus) * econ * dt);
      fac.deployCd = Math.max(0, fac.deployCd - dt);
      if (fac.queue.length) {
        var order = fac.queue[0];
        var res = this.deployCard(f, order.cardId, order.nx, order.ny);
        if (res.ok) fac.queue.shift();
        else if (res.reason !== 'ink' && res.reason !== 'cd') fac.queue.shift();
      }
    }

    // 2) 城池产兵（NPC 城按原等级继续出兵，但只在领地内防守；真正的空城不产兵）
    for (var ci = 0; ci < this.cities.length; ci++) {
      var c = this.cities[ci];
      c.pulse = Math.max(0, c.pulse - dt * 1.4);
      if (c.owner < 0) {
        if (c.npc) this.stepNpcCity(c, dt);
        continue;
      }
      c.trainT = Math.max(0, c.trainT - dt);
      var cap = RULE.garrisonCap[c.tier];
      if (this.garrisonOf(c) >= cap) { c.spawnT = Math.min(c.spawnT, 1.2); continue; }
      var speedUp = c.trainT > 0 ? (1 - c.trainMul) : 1;
      c.spawnT -= dt / Math.max(0.3, speedUp);
      if (c.spawnT <= 0) {
        c.spawnT = RULE.production[c.tier];
        this.spawnUnit(c.owner, this.produceClass(c), c, { state: 'patrol' });
        this.pushFx({ t: 'spawn', faction: c.owner, city: c.id, x: c.x, y: c.y });
      }
    }

    // 3) AI
    for (var ai = 0; ai < this.ais.length; ai++) this.ais[ai].update(dt);
    if (this.opts.factionAi) this.opts.factionAi(this, dt);

    // 4) 兵与兵
    this.resolveCombat(dt);

    // 4.5) 荆棘丛
    this.stepHazards(dt);

    // 5) 兵与城
    for (var ui = 0; ui < this.units.length; ui++) {
      var u = this.units[ui];
      if (u.dead) continue;
      for (var k = 0; k < this.cities.length; k++) {
        var city = this.cities[k];
        if ((city.owner < 0 && !city.npc) || city.owner === u.faction) continue;
        var d = dist(u.x, u.y, city.x, city.y);
        if (d > RULE.cityRadius + u.range + 2) continue;
        var atk = this.buffsOf(u.faction).atk;
        this.damageCity(city, RULE.inkDrainRate * RULE.citySiege * atk * dt, u.faction);
        if (this.rng.chance(dt * 1.6)) this.pushFx({ t: 'siege', x: city.x, y: city.y, faction: u.faction });
      }
    }

    // 6) 城池放箭（NPC 城也守城放箭，只是不主动出兵进攻）
    for (var si = 0; si < this.cities.length; si++) {
      var sc = this.cities[si];
      if (sc.owner < 0 && !sc.npc) continue;
      var rate = sc.type === 'archery' ? 0.9 : (sc.type === 'central' ? 0.8 : (sc.type === 'attack' ? 1.1 : 1.45));
      sc.fireT = Math.max(0, sc.fireT - dt);
      if (sc.fireT <= 0) sc.fireMul = 1;
      rate *= sc.fireMul;
      sc.atkCd = Math.max(0, sc.atkCd - dt);
      var tgtU = null, bd2 = 132 * 132;
      for (var uj = 0; uj < this.units.length; uj++) {
        var eu = this.units[uj];
        if (eu.dead || eu.faction === sc.owner) continue;
        var dd = dist2(eu.x, eu.y, sc.x, sc.y);
        if (dd < bd2) { bd2 = dd; tgtU = eu; }
      }
      if (tgtU && sc.atkCd <= 0) {
        sc.atkCd = rate;
        this.damageUnit(tgtU, 1.05 + 0.18 * sc.tier, sc.owner);
        this.pushFx({ t: 'arrow', x0: sc.x, y0: sc.y, x1: tgtU.x, y1: tgtU.y, faction: sc.owner });
      }
    }

    // 7) 塔
    for (var ti = this.towers.length - 1; ti >= 0; ti--) {
      var tw = this.towers[ti];
      tw.life -= dt;
      tw.cd -= dt;
      tw.flash = Math.max(0, tw.flash - dt);
      // 塔同时清理射程内的荆棘（反制手段：塔能烧掉障碍）
      if (this.hazards && this.hazards.length) {
        for (var hb = 0; hb < this.hazards.length; hb++) {
          var hzz = this.hazards[hb];
          if (hzz.dead) continue;
          var br = tw.range + hzz.r;
          if (dist2(tw.x, tw.y, hzz.x, hzz.y) > br * br) continue;
          hzz.hp -= RULE.hazardBurn * dt;
          if (hzz.hp <= 0) {
            hzz.dead = true;
            this.stats.hazardsBurned++;
            this.pushFx({ t: 'thornGone', x: hzz.x, y: hzz.y });
          }
        }
      }
      if (tw.life <= 0 || tw.ink <= 0) {
        this.pushFx({ t: 'towerGone', x: tw.x, y: tw.y, faction: tw.faction });
        this.towers.splice(ti, 1);
        continue;
      }
      for (var uk = 0; uk < this.units.length; uk++) {
        var au = this.units[uk];
        if (au.dead || au.faction === tw.faction) continue;
        if (dist(au.x, au.y, tw.x, tw.y) < 30) {
          tw.ink -= 2.0 * dt;
          tw.flash = 0.12;
        }
      }
      if (tw.cd > 0) continue;
      var pickU = null, pickD = tw.range * tw.range;
      for (var uq = 0; uq < this.units.length; uq++) {
        var tu = this.units[uq];
        if (tu.dead || tu.faction === tw.faction) continue;
        var d3 = dist2(tu.x, tu.y, tw.x, tw.y);
        if (d3 < pickD) { pickD = d3; pickU = tu; }
      }
      if (!pickU) continue;
      tw.cd = tw.interval;
      if (tw.splash > 0) {
        for (var us = 0; us < this.units.length; us++) {
          var su = this.units[us];
          if (su.dead || su.faction === tw.faction) continue;
          if (dist(su.x, su.y, pickU.x, pickU.y) <= tw.splash) this.damageUnit(su, tw.damage, tw.faction);
        }
        this.pushFx({ t: 'boom', x: pickU.x, y: pickU.y, faction: tw.faction, radius: tw.splash });
      } else {
        this.damageUnit(pickU, tw.damage, tw.faction);
        this.pushFx({ t: 'arrow', x0: tw.x, y0: tw.y, x1: pickU.x, y1: pickU.y, faction: tw.faction });
      }
    }

    // 8) 医城：脱战部队缓慢回墨
    for (var mf = 0; mf < this.factions.length; mf++) {
      var regen = this.factions[mf].buffs.regen;
      if (!regen) continue;
      for (var ru = 0; ru < this.units.length; ru++) {
        var rr = this.units[ru];
        if (rr.dead || rr.faction !== mf || rr.engaged) continue;
        if (rr.ink < rr.maxInk) rr.ink = Math.min(rr.maxInk, rr.ink + regen * dt);
      }
    }

    // 8.5) 地雷与火坑
    for (var mn = this.mines.length - 1; mn >= 0; mn--) {
      var mine = this.mines[mn];
      mine.arm = Math.max(0, mine.arm - dt);
      mine.pulse = Math.max(0, mine.pulse - dt * 2);
      if (mine.arm > 0) continue;
      var boom = null;
      for (var mu = 0; mu < this.units.length; mu++) {
        var vu = this.units[mu];
        if (vu.dead || vu.faction === mine.faction) continue;
        if (dist2(vu.x, vu.y, mine.x, mine.y) > mine.radius * mine.radius) continue;
        boom = vu;
        break;
      }
      if (!boom) continue;
      for (var ms = 0; ms < this.units.length; ms++) {
        var su2 = this.units[ms];
        if (su2.dead || su2.faction === mine.faction) continue;
        if (dist(su2.x, su2.y, mine.x, mine.y) > mine.radius) continue;
        this.damageUnit(su2, mine.damage, mine.faction);
      }
      this.pushFx({ t: 'boom', x: mine.x, y: mine.y, faction: mine.faction, radius: mine.radius });
      this.mines.splice(mn, 1);
    }
    for (var zn = this.zones.length - 1; zn >= 0; zn--) {
      var zone = this.zones[zn];
      zone.t -= dt;
      zone.tick -= dt;
      if (zone.tick <= 0) {
        zone.tick = 0.4;
        for (var zu = 0; zu < this.units.length; zu++) {
          var fu = this.units[zu];
          if (fu.dead || fu.faction === zone.faction) continue;
          if (dist(fu.x, fu.y, zone.x, zone.y) > zone.radius) continue;
          this.damageUnit(fu, zone.damage, zone.faction);
        }
      }
      if (zone.t <= 0) this.zones.splice(zn, 1);
    }

    // 9) 移动
    for (var mi = 0; mi < this.units.length; mi++) this.unitStep(this.units[mi], dt);

    // 10) 送兵填人口
    this.resolveAbsorb();

    // 11) 清理
    for (var di = this.units.length - 1; di >= 0; di--) {
      if (this.units[di].dead) this.units.splice(di, 1);
    }

    this.recount();
    this.recomputeBuffs();
    this.checkEnd();
  };

  /** 玩家/AI 下令走到城池附近的兵会被城池「吸收」：无主城填人口，己方城填人口升级。 */
  Battle.prototype.resolveAbsorb = function () {
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.dead) continue;
      if (u.state !== 'move' && u.state !== 'hold') continue;
      for (var k = 0; k < this.cities.length; k++) {
        var c = this.cities[k];
        if (dist2(u.x, u.y, c.x, c.y) > RULE.absorbRadius * RULE.absorbRadius) continue;
        if (c.owner === u.faction) {
          // 只有被明确下令送回来的兵才算「填充人口」，自家产出的兵不会被自家城吃掉；
          // 目的地不在城边的（只是路过/开拔）也不吸收，避免刚下令就被自家城吞了。
          if (!u.ordered) continue;
          if (dist(u.orderX, u.orderY, c.x, c.y) > RULE.absorbRadius) continue;
          this.absorbInto(u, c);
          break;
        }
        if (c.owner < 0 && !c.npc) {
          // 只有真正的空城能靠送兵填人口；投降后的 NPC 城必须先打掉城防
          this.absorbInto(u, c);
          break;
        }
      }
    }
  };

  Battle.prototype.absorbInto = function (u, city) {
    u.dead = true;
    this.stats.absorbs++;
    if (city.owner < 0) {
      if (city.pop > 0 && city.popSide !== u.faction) {
        city.pop--;
        if (city.pop <= 0) { city.pop = 0; city.popSide = u.faction; }
      } else {
        city.popSide = u.faction;
        city.pop++;
      }
      this.pushFx({ t: 'absorb', city: city.id, x: city.x, y: city.y, faction: u.faction, pop: city.pop, need: this.captureNeed(city) });
      if (city.pop >= this.captureNeed(city)) {
        city.owner = u.faction;
        city.pop = 0;
        city.popSide = -1;
        city.tier = 0;
        city.hp = city.maxHp;
        city.pulse = 1;
        if (this.factions[u.faction]) this.factions[u.faction].captures++;
        this.stats.captures++;
        this.pushFx({ t: 'capture', city: city.id, name: city.name, x: city.x, y: city.y, faction: u.faction });
        this.recount();
        this.recomputeBuffs();
        this.seedRefTowers(city);
      }
      return;
    }
    // 己方城：填人口升级（层级越高需要越多）
    var need = RULE.popNeed[Math.min(RULE.popNeed.length - 1, city.tier)];
    if (city.tier >= city.maxLevel) {
      city.pop = Math.min(need, city.pop + 1);
      this.pushFx({ t: 'absorb', city: city.id, x: city.x, y: city.y, faction: u.faction, pop: city.pop, need: need });
      return;
    }
    city.pop++;
    this.pushFx({ t: 'absorb', city: city.id, x: city.x, y: city.y, faction: u.faction, pop: city.pop, need: need });
    if (city.pop >= need) {
      city.pop = 0;
      city.tier = Math.min(city.maxLevel, city.tier + 1);
      city.pulse = 1;
      city.maxHp = RULE.cityHp[city.tier];
      city.hp = Math.min(city.maxHp, city.hp + city.maxHp * 0.15);
      this.stats.upgrades++;
      this.pushFx({ t: 'upgrade', city: city.id, name: city.name, x: city.x, y: city.y, faction: u.faction, tier: city.tier });
      this.recomputeBuffs();
    }
  };

  /* ---------------- 胜负 ---------------- */

  Battle.prototype.scoreOf = function (f) {
    var fac = this.factions[f];
    var hpSum = 0;
    for (var i = 0; i < this.cities.length; i++) if (this.cities[i].owner === f) hpSum += this.cities[i].hp;
    return fac.cityCount * 1000 + fac.popCount * 40 + fac.unitCount * 12 + hpSum * 0.05;
  };

  /**
   * 时间到的结算键：城数 → 人口 → 破城数，逐级比较，三项全同才算平局。
   * 不再用加权总分凑「差 0.5 算平」，避免玩家明明多一座城却被判和。
   */
  Battle.prototype.verdictOf = function (f) {
    var fac = this.factions[f];
    return [fac.cityCount, fac.popCount, fac.broken];
  };

  Battle.prototype.compareVerdict = function (a, b) {
    for (var i = 0; i < 3; i++) {
      if (a[i] !== b[i]) return a[i] > b[i] ? -1 : 1;
    }
    return 0;
  };

  /** 当前名次快照（HUD 的结算预告与结算页共用）。 */
  Battle.prototype.standings = function () {
    var rows = [];
    for (var f = 0; f < this.factions.length; f++) {
      var key = this.verdictOf(f);
      rows.push({ id: f, cities: key[0], pop: key[1], broken: key[2], alive: this.factions[f].alive, score: this.scoreOf(f), surrendered: this.factions[f].surrendered });
    }
    var self = this;
    rows.sort(function (a, b) { return self.compareVerdict([a.cities, a.pop, a.broken], [b.cities, b.pop, b.broken]); });
    return rows;
  };

  Battle.prototype.aliveFactions = function () {
    var out = [];
    for (var i = 0; i < this.factions.length; i++) if (this.factions[i].alive) out.push(i);
    return out;
  };

  /** 除自己以外还剩几个活着的玩家（观战只在这个数 >=1 时可用）。 */
  Battle.prototype.othersAlive = function (except) {
    var n = 0;
    for (var i = 0; i < this.factions.length; i++) {
      if (i === except) continue;
      if (this.factions[i].alive) n++;
    }
    return n;
  };

  /**
   * 主动投降：己方城池转「无主 NPC 城」（保留等级、继续出兵、只守不攻），
   * 本人退出争夺。参照包没有主动投降，这是本项目自定规则。
   */
  Battle.prototype.surrender = function (fid) {
    var f = this.factions[fid];
    if (!f || !f.alive || this.status !== 'running') return false;
    f.surrendered = true;
    f.surrenderT = this.t;
    var i;
    for (i = 0; i < this.cities.length; i++) {
      var c = this.cities[i];
      if (c.owner !== fid) continue;
      c.owner = -1;
      c.npc = true;
      c.npcSpawnT = this.rng.range(1.5, 4);
      c.pop = 0;
      c.popSide = -1;
      c.hp = Math.max(1, c.hp);
      this.pushFx({ t: 'surrender', city: c.id, name: c.name, x: c.x, y: c.y, faction: fid });
    }
    // 塔随城走：全部转成无主塔，颜色跟着归属变灰
    for (i = 0; i < this.towers.length; i++) {
      if (this.towers[i].faction === fid) this.towers[i].faction = -1;
    }
    // 野战部队解散（只有城中留下的残部继续守）
    for (i = this.units.length - 1; i >= 0; i--) {
      if (this.units[i].faction !== fid) continue;
      this.units.splice(i, 1);
    }
    f.alive = false;
    f.hand = [];
    f.queue.length = 0;
    this.pushFx({ t: 'surrenderFaction', faction: fid, name: f.name, at: this.t });
    this.recount();
    this.recomputeBuffs();
    this.checkEnd();
    return true;
  };

  /** 败后「继续观战」：只有还有别的玩家活着才允许；全灭立即结束（不留在观战态）。 */
  Battle.prototype.spectate = function () {
    if (this.status === 'running') return false;
    if (this.othersAlive(0) < 1) return false;
    this.spectating = true;
    this.status = 'running';
    this.pushFx({ t: 'spectate' });
    return true;
  };

  Battle.prototype.checkEnd = function () {
    if (this.status !== 'running') return;
    var f, fac;
    for (f = 0; f < this.factions.length; f++) {
      fac = this.factions[f];
      if (!fac.alive) continue;
      if (fac.cityCount === 0 && fac.unitCount === 0) {
        fac.alive = false;
        this.pushFx({ t: 'eliminate', faction: f });
      }
    }
    var alive = this.aliveFactions();

    if (this.spectating) {
      // 观战态也要收尾：剩余玩家全部阵亡或时间到，立即结束，绝不停在观战
      if (alive.length === 0 || this.t >= this.duration) {
        this.spectating = false;
        this.status = 'lose';
        this.endReason = alive.length ? '观战结束 · 时间到' : '观战结束 · 全势力覆灭';
        this.finishRanking();
      }
      return;
    }

    if (!this.factions[0].alive) {
      this.status = 'lose';
      this.endReason = this.factions[0].surrendered ? '我军投降 · 城归残部' : '全军覆没';
      this.finishRanking();
      return;
    }
    if (alive.length <= 1) {
      this.status = 'win';
      this.endReason = '一统群雄';
      this.finishRanking();
      return;
    }
    if (this.t >= this.duration) {
      var self = this;
      var rows = [];
      for (f = 0; f < this.factions.length; f++) {
        if (!this.factions[f].alive) continue;
        var key = this.verdictOf(f);
        rows.push({ id: f, score: this.scoreOf(f), cities: key[0], pop: key[1], broken: key[2] });
      }
      rows.sort(function (a, b) {
        return self.compareVerdict([a.cities, a.pop, a.broken], [b.cities, b.pop, b.broken]) ||
          (b.score - a.score);
      });
      var tied = rows.length > 1 &&
        this.compareVerdict(
          [rows[0].cities, rows[0].pop, rows[0].broken],
          [rows[1].cities, rows[1].pop, rows[1].broken]) === 0;
      if (tied) {
        this.status = 'draw';
        this.endReason = '势均力敌';
      } else {
        this.status = rows[0].id === 0 ? 'win' : 'lose';
        this.endReason = rows[0].id === 0
          ? '城数压阵（' + rows[0].cities + ' 城 / ' + rows[0].pop + ' 人 / 破 ' + rows[0].broken + ' 城）'
          : '城数落败（' + rows[0].cities + ' 城）';
      }
      this.finishRanking(rows);
    }
  };

  Battle.prototype.finishRanking = function (rows) {
    var self = this;
    if (!rows) {
      rows = [];
      for (var f = 0; f < this.factions.length; f++) {
        var key = this.verdictOf(f);
        rows.push({
          id: f, score: this.factions[f].alive ? this.scoreOf(f) : -1 - f,
          cities: key[0], pop: key[1], broken: key[2],
          alive: this.factions[f].alive, surrendered: this.factions[f].surrendered
        });
      }
      // 淘汰结束也按「城数 → 人口 → 破城」排，分数只做最后打平用
      rows.sort(function (a, b) {
        return self.compareVerdict([a.cities, a.pop, a.broken], [b.cities, b.pop, b.broken]) ||
          (b.score - a.score);
      });
    }
    this.ranking = rows;
    for (var i = 0; i < rows.length; i++) {
      this.factions[rows[i].id].place = i + 1;
      if (rows[i].id === 0) this.place = i + 1;
    }
    this.pushFx({ t: 'end', status: this.status, reason: this.endReason, place: this.place });
  };

  Battle.prototype.debugInfo = function () {
    var self = this;
    return {
      status: this.status,
      t: this.t,
      place: this.place,
      players: this.players,
      map: this.map.name,
      finalPhase: this.finalPhase,
      units: this.units.length,
      towers: this.towers.length,
      cities: this.cities.map(function (c) {
        return {
          id: c.id, name: c.name, owner: c.owner, tier: c.tier, maxLevel: c.maxLevel,
          pop: c.pop, popSide: c.popSide, hp: Math.round(c.hp), maxHp: c.maxHp,
          npc: !!c.npc,
          garrison: self.garrisonOf(c)
        };
      }),
      factions: this.factions.map(function (f) {
        return {
          id: f.id, name: f.name, ink: Math.round(f.ink * 100) / 100,
          hand: f.hand.slice(), queue: f.queue.length,
          cities: f.cityCount, pop: f.popCount, units: f.unitCount,
          alive: f.alive, place: f.place, surrendered: f.surrendered
        };
      })
    };
  };

  Battle.prototype.fastForward = function (seconds, dt, onStep) {
    dt = dt || 1 / 60;
    var steps = Math.ceil(seconds / dt);
    for (var i = 0; i < steps && this.status === 'running'; i++) {
      this.update(dt);
      if (onStep) onStep(this);
    }
    return this;
  };

  function create(opts) { return new Battle(opts); }

  return { create: create, Battle: Battle, dist: dist };
}));
