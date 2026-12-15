/**
 * 战斗模拟（纯逻辑，不碰 canvas / DOM / Math.random）。
 *
 * 世界坐标：x 从 0 到 1000，三条兵道（lane 0/1/2）；我方主城在左，敌方主城在右。
 * 循环：
 *   出兵（兵符）→ 行军 → 遇敌互砍（墨水相消）→ 攻打关隘 → 占城 → 推进 → 破敌主城
 *   同字同阶的两个兵撞在一起会合成高一阶的字。
 *
 * 失败条件：我方主城 HP 归零；胜利条件：敌方主城 HP 归零。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./rng.js'), require('./units.js'), require('./boons.js'));
  } else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Battle = factory(root.ZiBing.RNG, root.ZiBing.Units, root.ZiBing.Boons);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (RNG, Units, Boons) {
  'use strict';

  var FIELD = 1000;
  var LANES = 3;
  var PLAYER_BASE_X = 62;
  var ENEMY_BASE_X = 938;
  var STEP = 1 / 60;
  var SPAWN_LOCK = 0.34;
  var ATTACK_DUR = 0.46;
  var ATTACK_HIT = 0.17;
  var DIE_DUR = 0.9;
  // 空间尺度：一个兵的身宽约 80 世界单位（战场宽 1000），
  // 这样字形之间不会糊成一团，近战距离也正好是一个身位。
  var BODY = 80;
  var FRIEND_GAP = 92;
  var MERGE_GAP = 100;
  var FORT_STOP = 78;
  var FORT_REACH = 150;
  var BASE_STOP = 96;
  var BASE_REACH = 160;
  var OVERLAP_REACH = 42;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function Battle() {
    this.reset(null, 1);
  }

  Battle.prototype.reset = function (level, seed, boon) {
    this.level = level;
    this.rng = new RNG(seed === undefined ? 1 : seed);
    this.boon = Boons.normalize(boon);
    this.time = 0;
    this.acc = 0;
    this.status = 'playing';
    this.nextId = 1;
    this.units = [];
    this.shots = [];
    this.events = [];
    this.mods = (level && level.mods) || [];
    this.forts = [];
    var i;
    if (level && level.forts) {
      for (i = 0; i < level.forts.length; i++) {
        var f = level.forts[i];
        this.forts.push({
          id: 'f' + i,
          x: f.x,
          hp: f.hp,
          maxHp: f.hp,
          owner: f.owner || 'neutral',
          towerCd: 0,
          tower: f.tower || null
        });
      }
    }
    this.sides = {
      player: this.makeSide(level, 'player'),
      enemy: this.makeSide(level, 'enemy')
    };
    return this;
  };

  Battle.prototype.makeSide = function (level, side) {
    var isPlayer = side === 'player';
    var cfg = isPlayer ? (level && level.supply) : (level && level.enemy);
    cfg = cfg || {};
    var baseHp = isPlayer
      ? ((level && level.base && level.base.hp) || 1000)
      : (cfg.baseHp || 800);
    var maxSupply = cfg.max || (isPlayer ? 12 : 10);
    var boon = isPlayer ? this.boon : null;
    var supplyRate = cfg.rate === undefined ? (isPlayer ? 0.62 : 0.5) : cfg.rate;
    var inkRate = isPlayer ? 0.45 : 0;
    if (boon) {
      supplyRate *= 1 + (boon.supplyRate || 0);
      inkRate *= 1 + (boon.inkRate || 0);
      baseHp = Math.round(baseHp * (1 + (boon.baseHp || 0)));
    }
    return {
      side: side,
      supply: cfg.start === undefined ? (isPlayer ? 6 : 0) : cfg.start,
      maxSupply: maxSupply,
      supplyRate: supplyRate,
      ink: isPlayer ? ((level && level.ink) || 8) : 0,
      inkRate: inkRate,
      baseHp: baseHp,
      baseMaxHp: baseHp,
      baseTower: (isPlayer ? (level && level.base && level.base.tower) : (level && level.enemy && level.enemy.tower)) || null,
      baseTowerCd: 1.4,
      upgrades: {},
      cooldowns: {},
      kills: 0,
      lost: 0,
      captures: 0,
      buff: 0,
      skillCd: 0,
      aiTimer: 1.1
    };
  };

  Battle.prototype.getType = function (key) {
    return Units.def(key);
  };

  Battle.prototype.availableKeys = function () {
    var level = this.level;
    var list = (level && level.unlock) || Units.ORDER;
    var out = [];
    for (var i = 0; i < list.length; i++) {
      if (Units.def(list[i])) out.push(list[i]);
    }
    return out;
  };

  Battle.prototype.upgradeCost = function (key) {
    var lv = this.sides.player.upgrades[key] || 0;
    return 6 + lv * 4;
  };

  Battle.prototype.upgradeLevel = function (key) {
    return this.sides.player.upgrades[key] || 0;
  };

  Battle.prototype.canDeploy = function (key, side) {
    var s = this.sides[side || 'player'];
    var t = Units.def(key);
    if (!t || this.status !== 'playing') return false;
    if (side !== 'enemy') {
      var avail = this.availableKeys();
      if (avail.indexOf(key) < 0) return false;
    }
    if (s.supply < t.cost) return false;
    if ((s.cooldowns[key] || 0) > 0) return false;
    return true;
  };

  /** 单位在「当前关卡 + 兵种升级 + 玩家词条 + 战场词条」下的实际数值。 */
  Battle.prototype.unitStats = function (side, key, tier) {
    var s = this.sides[side];
    var lv = (s && s.upgrades[key]) || 0;
    var st = Units.stats(key, tier, lv, this.auraFor(side));
    if (!st) return null;
    var e = (side === 'enemy' && this.level && this.level.enemy) || {};
    var b = side === 'player' ? this.boon : null;
    var storm = this.mods.indexOf('storm') >= 0 && st.ranged;
    return {
      hp: Math.round(st.hp * (e.hpMul || 1) * (b ? 1 + b.hp : 1)),
      atk: st.atk * (e.atkMul || 1) * (b ? 1 + b.atk : 1),
      range: st.range * (b ? 1 + b.range : 1),
      speed: st.speed * (e.speedMul || 1) * (b ? 1 + b.speed : 1),
      interval: st.interval * (storm ? 1.35 : 1),
      size: st.size,
      glyph: st.glyph,
      style: st.style,
      ranged: st.ranged,
      fortMul: st.fortMul || 1
    };
  };

  Battle.prototype.spawnUnit = function (side, key, tier, lane, x) {
    var type = Units.def(key);
    if (!type) return null;
    var st = this.unitStats(side, key, tier || 1);
    if (!st) return null;
    var unit = {
      id: this.nextId++,
      side: side,
      key: key,
      tier: tier || 1,
      lane: lane || 0,
      x: x === undefined ? (side === 'player' ? PLAYER_BASE_X + 26 : ENEMY_BASE_X - 26) : x,
      glyph: st.glyph,
      size: st.size,
      style: st.style,
      ranged: st.ranged,
      fortMul: st.fortMul,
      maxHp: st.hp,
      hp: st.hp,
      atk: st.atk,
      range: st.range,
      speed: st.speed,
      interval: st.interval,
      cd: 0.35,
      state: 'spawn',
      age: 0,
      stateT: 0,
      animT: this.rng.next() * 3,
      hitFlash: 0,
      pending: false,
      targetId: 0,
      dead: false
    };
    this.units.push(unit);
    this.events.push({ type: 'spawn', side: side, id: unit.id, x: unit.x, lane: unit.lane, glyph: unit.glyph });
    return unit;
  };

  Battle.prototype.auraFor = function (side) {
    var best = null;
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.side !== side || u.dead) continue;
      var t = Units.def(u.key);
      if (t && t.aura) best = t.aura;
    }
    return best;
  };

  Battle.prototype.deploy = function (key, lane) {
    if (!this.canDeploy(key, 'player')) return false;
    var t = Units.def(key);
    var s = this.sides.player;
    s.supply -= t.cost;
    s.cooldowns[key] = t.cd;
    var unit = this.spawnUnit('player', key, 1, clamp(lane || 0, 0, LANES - 1));
    if (unit) this.events.push({ type: 'deploy', key: key, lane: unit.lane, id: unit.id });
    return !!unit;
  };

  Battle.prototype.upgrade = function (key) {
    var s = this.sides.player;
    if (this.status !== 'playing') return false;
    if (this.availableKeys().indexOf(key) < 0) return false;
    var cost = this.upgradeCost(key);
    var lv = s.upgrades[key] || 0;
    if (lv >= 4 || s.ink < cost) return false;
    s.ink -= cost;
    s.upgrades[key] = lv + 1;
    // 已上场的同兵种按比例补强，避免升级只惠及新兵
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.side !== 'player' || u.key !== key || u.dead) continue;
      var ratio = u.hp / u.maxHp;
      var st = this.unitStats('player', key, u.tier);
      if (!st) continue;
      u.maxHp = st.hp;
      u.hp = Math.round(u.maxHp * ratio + (u.maxHp - u.maxHp * ratio) * 0.5);
      u.atk = st.atk;
      u.range = st.range;
    }
    this.events.push({ type: 'upgrade', key: key, level: s.upgrades[key] });
    return true;
  };

  Battle.prototype.skillCost = function () {
    return Math.max(4, 8 + (this.boon ? this.boon.skillCost || 0 : 0));
  };

  Battle.prototype.skill = function () {
    var s = this.sides.player;
    var cost = this.skillCost();
    if (this.status !== 'playing' || s.ink < cost || s.skillCd > 0) return false;
    s.ink -= cost;
    s.skillCd = 20 * (this.boon ? this.boon.skillCdMul || 1 : 1);
    s.buff = 6;
    this.events.push({ type: 'skill', side: 'player' });
    return true;
  };

  Battle.prototype.enemyTier = function () {
    var level = this.level;
    var table = (level && level.enemy && level.enemy.tierByTime) || [[0, 1]];
    var tier = 1;
    for (var i = 0; i < table.length; i++) {
      if (this.time >= table[i][0]) tier = table[i][1];
    }
    return tier;
  };

  Battle.prototype.enemyTick = function (dt) {
    var s = this.sides.enemy;
    var level = this.level || {};
    var cfg = level.enemy || {};
    s.aiTimer -= dt;
    if (s.aiTimer > 0) return;
    var jitter = 0.82 + this.rng.next() * 0.42;
    s.aiTimer = (cfg.interval || 2.4) * jitter;
    var pool = cfg.pool || ['zu'];
    var tier = this.enemyTier();
    var affordable = [];
    for (var i = 0; i < pool.length; i++) {
      var t = Units.def(pool[i]);
      if (t && s.supply >= t.cost) affordable.push(pool[i]);
    }
    if (!affordable.length) return;
    // 越到后面越倾向贵兵种
    var pickKey = affordable[affordable.length - 1];
    if (this.rng.chance(0.62)) pickKey = this.rng.pick(affordable);
    var candidates = [];
    for (var l = 0; l < LANES; l++) {
      var front = null;
      var enemies = 0;
      var own = 0;
      for (var k = 0; k < this.units.length; k++) {
        var u = this.units[k];
        if (u.lane !== l || u.dead) continue;
        if (u.side === 'enemy') {
          own++;
          if (front === null || u.x < front) front = u.x;
        } else {
          enemies++;
        }
      }
      // 打分：路越空越好，自己人越少越好，敌人在哪条路就往哪条路压（带一点随机避免呆板）
      candidates.push({
        lane: l,
        front: front === null ? ENEMY_BASE_X : front,
        enemies: enemies,
        own: own,
        score: enemies * 1.6 + own * 1.1 + this.rng.next() * 0.8
      });
    }
    candidates.sort(function (a, b) { return a.score - b.score; });
    var lane = candidates[0].lane;
    var type = Units.def(pickKey);
    s.supply -= type.cost;
    this.spawnUnit('enemy', pickKey, tier, lane, ENEMY_BASE_X - 26);
  };

  Battle.prototype.step = function (dt) {
    if (this.status !== 'playing') return;
    this.time += dt;
    var s, i, u;

    // 资源
    for (var side in this.sides) {
      if (!Object.prototype.hasOwnProperty.call(this.sides, side)) continue;
      s = this.sides[side];
      s.supply = Math.min(s.maxSupply, s.supply + s.supplyRate * dt);
      s.ink += s.inkRate * dt;
      s.buff = Math.max(0, s.buff - dt);
      s.skillCd = Math.max(0, s.skillCd - dt);
      for (var ck in s.cooldowns) {
        if (Object.prototype.hasOwnProperty.call(s.cooldowns, ck)) {
          s.cooldowns[ck] = Math.max(0, s.cooldowns[ck] - dt);
        }
      }
    }

    this.enemyTick(dt);

    // 单位
    for (i = 0; i < this.units.length; i++) {
      u = this.units[i];
      if (u.dead) continue;
      u.age += dt;
      u.animT += dt;
      u.hitFlash = Math.max(0, u.hitFlash - dt * 3.4);
      u.cd = Math.max(0, u.cd - dt);

      if (u.state === 'die') {
        if (u.age >= DIE_DUR) u.dead = true;
        continue;
      }
      if (u.state === 'spawn') {
        if (u.age >= SPAWN_LOCK) {
          u.state = 'walk';
          u.stateT = 0;
        }
        continue;
      }
      if (u.state === 'attack') {
        u.stateT += dt;
        if (u.pending && u.stateT >= ATTACK_HIT) {
          u.pending = false;
          this.resolveAttack(u);
        }
        if (u.stateT >= ATTACK_DUR) {
          u.state = 'walk';
          u.stateT = 0;
        }
        continue;
      }

      this.moveUnit(u, dt);
    }

    this.updateShots(dt);
    this.updateForts(dt);
    this.updateBaseTowers(dt);
    this.mergePass();
    this.cleanup();
    this.fireMods(dt);
    this.checkEnd();
  };

  Battle.prototype.attackStats = function (u) {
    var s = this.sides[u.side];
    var boost = s.buff > 0 ? 1.3 : 1;
    // 占城士气：每占一座关隘全军攻击 +5%，最多叠 3 层
    var morale = 1 + Math.min(3, s.captures || 0) * 0.05;
    return { atk: u.atk * boost * morale, speed: u.speed * (s.buff > 0 ? 1.2 : 1) };
  };

  Battle.prototype.moveUnit = function (u, dt) {
    var dir = u.side === 'player' ? 1 : -1;
    var blockedByFriend = this.friendlyBlock(u) !== null;
    // 被友军挤在后面时，长兵仍能越过前排砍到敌人（保证一条兵道是一排在打，而不是只有最前面一个）
    var reach = u.range + (blockedByFriend ? OVERLAP_REACH : 0);
    var target = this.nearestEnemyUnit(u);
    if (target) {
      var d = Math.abs(target.x - u.x);
      if (d <= reach) {
        if (u.cd <= 0) this.beginAttack(u, target);
        return;
      }
    }
    // 前方关隘拦路
    var wall = this.frontObstacle(u);
    if (wall !== null && Math.abs(wall - u.x) <= FORT_REACH && u.cd <= 0) {
      var fort = this.fortAt(wall);
      if (fort && fort.owner !== u.side) {
        this.beginAttack(u, fort);
        return;
      }
    }
    var limit = u.side === 'player' ? ENEMY_BASE_X - BASE_STOP : PLAYER_BASE_X + BASE_STOP;
    if (wall !== null) {
      limit = wall - dir * FORT_STOP;
    }
    // 友军挡路
    var block = this.friendlyBlock(u);
    if (block !== null) {
      limit = dir > 0 ? Math.min(limit, block - FRIEND_GAP) : Math.max(limit, block + FRIEND_GAP);
    }
    var baseX = u.side === 'player' ? ENEMY_BASE_X : PLAYER_BASE_X;
    if (Math.abs(u.x - (baseX - dir * BASE_STOP)) <= BASE_REACH && u.cd <= 0) {
      this.beginAttack(u, this.sides[u.side === 'player' ? 'enemy' : 'player']);
      return;
    }
    var speed = this.attackStats(u).speed;
    var next = u.x + dir * speed * dt;
    if (dir > 0) next = Math.min(next, limit);
    else next = Math.max(next, limit);
    if (dir > 0 ? next > u.x : next < u.x) u.x = next;
  };

  Battle.prototype.fortAt = function (x) {
    for (var i = 0; i < this.forts.length; i++) {
      if (Math.abs(this.forts[i].x - x) < 1) return this.forts[i];
    }
    return null;
  };

  Battle.prototype.frontObstacle = function (u) {
    var dir = u.side === 'player' ? 1 : -1;
    var best = null;
    var bestD = 1e9;
    for (var i = 0; i < this.forts.length; i++) {
      var f = this.forts[i];
      if (f.owner === u.side) continue;
      var ahead = (f.x - u.x) * dir;
      if (ahead < -1) continue;
      if (ahead < bestD) {
        bestD = ahead;
        best = f.x;
      }
    }
    return best;
  };

  Battle.prototype.friendlyBlock = function (u) {
    var dir = u.side === 'player' ? 1 : -1;
    var best = null;
    for (var i = 0; i < this.units.length; i++) {
      var o = this.units[i];
      if (o === u || o.dead || o.side !== u.side || o.lane !== u.lane) continue;
      var ahead = (o.x - u.x) * dir;
      if (ahead <= 0) continue;
      if (ahead < FRIEND_GAP && (best === null || o.x * dir < best * dir)) best = o.x;
    }
    return best;
  };

  Battle.prototype.nearestEnemyUnit = function (u) {
    var best = null;
    var bestD = 1e9;
    for (var i = 0; i < this.units.length; i++) {
      var o = this.units[i];
      if (o.dead || o.side === u.side || o.lane !== u.lane || o.state === 'die') continue;
      var d = Math.abs(o.x - u.x);
      if (d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  };

  Battle.prototype.beginAttack = function (u, target) {
    u.state = 'attack';
    u.stateT = 0;
    u.pending = true;
    u.cd = u.interval;
    u.targetId = target.id === undefined ? -1 : target.id;
    this.events.push({ type: 'swing', id: u.id, x: u.x, lane: u.lane, style: u.style, side: u.side });
  };

  Battle.prototype.resolveAttack = function (u) {
    var dmg = this.attackStats(u).atk;
    var tgt = this.unitById(u.targetId);
    if (tgt && !tgt.dead && tgt.state !== 'die') {
      if (u.ranged) {
        this.shots.push({
          id: this.nextId++,
          x: u.x,
          lane: u.lane,
          tx: tgt.x,
          dmg: dmg,
          side: u.side,
          targetId: u.targetId,
          life: 0,
          speed: 900
        });
        this.events.push({ type: 'shot', x: u.x, lane: u.lane, side: u.side });
      } else {
        this.damageUnit(tgt, dmg, u);
      }
      return;
    }
    // 目标已散架：改打关隘 / 主城（远程同样要能破墙，否则弓手会卡死在城下）
    var fort = this.fortNear(u);
    if (fort && fort.owner !== u.side) {
      var fortDmg = dmg * (1 + (this.boon ? this.boon.fortDmg || 0 : 0)) * (u.fortMul || 1);
      if (u.ranged) {
        this.shots.push({
          id: this.nextId++, x: u.x, lane: u.lane, tx: fort.x, dmg: fortDmg,
          side: u.side, targetId: 0, fortX: fort.x, life: 0, speed: 900
        });
        this.events.push({ type: 'shot', x: u.x, lane: u.lane, side: u.side });
      } else {
        this.damageFort(fort, fortDmg, u);
      }
      return;
    }
    var foe = this.sides[u.side === 'player' ? 'enemy' : 'player'];
    var baseX = u.side === 'player' ? ENEMY_BASE_X : PLAYER_BASE_X;
    if (Math.abs(u.x - baseX) <= BASE_REACH) this.damageBase(foe, dmg, u);
  };

  Battle.prototype.unitById = function (id) {
    for (var i = 0; i < this.units.length; i++) {
      if (this.units[i].id === id) return this.units[i];
    }
    return null;
  };

  Battle.prototype.damageUnit = function (target, dmg, source) {
    if (target.dead || target.state === 'die') return;
    target.hp -= dmg;
    target.hitFlash = 1;
    this.events.push({ type: 'hit', id: target.id, x: target.x, lane: target.lane, dmg: Math.round(dmg), side: target.side });
    if (target.hp <= 0) {
      target.hp = 0;
      target.state = 'die';
      target.age = 0;
      target.stateT = 0;
      var killer = this.sides[source.side];
      killer.kills++;
      if (source.side === 'player') killer.ink += 1;
      var victim = this.sides[target.side];
      victim.lost++;
      this.events.push({ type: 'kill', id: target.id, x: target.x, lane: target.lane, glyph: target.glyph, side: target.side, tier: target.tier });
    }
  };

  Battle.prototype.damageFort = function (fort, dmg, source) {
    if (fort.owner === source.side) return;
    fort.hp -= dmg;
    fort.hitFlash = 1;
    this.events.push({ type: 'fortHit', x: fort.x, side: source.side, dmg: Math.round(dmg) });
    if (fort.hp <= 0) {
      var first = fort.owner === 'neutral';
      fort.hp = Math.round(fort.maxHp * 0.55);
      fort.owner = source.side;
      var s = this.sides[source.side];
      // 首次占领才给产出加成；反复易手只补一点兵符，避免滚雪球
      s.supply = Math.min(s.maxSupply, s.supply + (first ? 3 : 1));
      if (first) s.supplyRate += 0.12;
      if (source.side === 'player') s.ink += first ? 5 : 2;
      s.captures = (s.captures || 0) + 1;
      // 占城回血：己方场上单位回复 12% 最大生命，「抢关」比「死守」更有收益
      for (var i = 0; i < this.units.length; i++) {
        var u = this.units[i];
        if (u.side !== source.side || u.dead || u.state === 'die') continue;
        u.hp = Math.min(u.maxHp, u.hp + u.maxHp * 0.12);
      }
      this.events.push({ type: 'capture', x: fort.x, side: source.side, first: first, heal: true });
    }
  };

  Battle.prototype.damageBase = function (side, dmg, source) {
    if (side.baseHp <= 0) return;
    side.baseHp = Math.max(0, side.baseHp - dmg);
    this.events.push({ type: 'baseHit', side: side.side, dmg: Math.round(dmg), x: source.x });
  };

  Battle.prototype.fortNear = function (u) {
    for (var i = 0; i < this.forts.length; i++) {
      var f = this.forts[i];
      if (f.owner === u.side) continue;
      if (Math.abs(f.x - u.x) < 100) return f;
    }
    return null;
  };

  Battle.prototype.updateShots = function (dt) {
    for (var i = this.shots.length - 1; i >= 0; i--) {
      var s = this.shots[i];
      s.life += dt;
      var dir = s.side === 'player' ? 1 : -1;
      s.x += dir * s.speed * dt;
      var reach = (s.x - s.tx) * dir >= 0;
      if (reach || s.life > 1.6) {
        this.shots.splice(i, 1);
        if (s.fortX !== undefined) {
          var f = this.fortAt(s.fortX);
          if (f && f.owner !== s.side) this.damageFort(f, s.dmg, { side: s.side });
          continue;
        }
        var t = this.unitById(s.targetId);
        if (t && !t.dead) this.damageUnit(t, s.dmg, { side: s.side });
      }
    }
  };

  Battle.prototype.updateForts = function (dt) {
    for (var i = 0; i < this.forts.length; i++) {
      var f = this.forts[i];
      if (f.hitFlash) f.hitFlash = Math.max(0, f.hitFlash - dt * 3);
      if (!f.tower) continue;
      f.towerCd -= dt;
      if (f.towerCd > 0) continue;
      var foe = f.owner === 'player' ? 'enemy' : f.owner === 'enemy' ? 'player' : null;
      if (!foe) continue;
      var target = null;
      var bestD = 1e9;
      for (var k = 0; k < this.units.length; k++) {
        var u = this.units[k];
        if (u.dead || u.side !== foe || u.state === 'die') continue;
        var d = Math.abs(u.x - f.x);
        if (d < 300 && d < bestD) {
          bestD = d;
          target = u;
        }
      }
      if (!target) continue;
      f.towerCd = f.tower.interval || 2.4;
      this.shots.push({
        id: this.nextId++,
        x: f.x,
        lane: target.lane,
        tx: target.x,
        dmg: f.tower.dmg || 10,
        side: f.owner,
        targetId: target.id,
        life: 0,
        speed: 1000
      });
    }
  };

  Battle.prototype.updateBaseTowers = function (dt) {
    var map = [
      { side: 'player', x: PLAYER_BASE_X },
      { side: 'enemy', x: ENEMY_BASE_X }
    ];
    for (var i = 0; i < map.length; i++) {
      var info = map[i];
      var s = this.sides[info.side];
      if (!s.baseTower || s.baseHp <= 0) continue;
      s.baseTowerCd -= dt;
      if (s.baseTowerCd > 0) continue;
      var target = null;
      var bestD = 1e9;
      var foe = info.side === 'player' ? 'enemy' : 'player';
      for (var k = 0; k < this.units.length; k++) {
        var u = this.units[k];
        if (u.dead || u.side !== foe || u.state === 'die') continue;
        var d = Math.abs(u.x - info.x);
        if (d < (s.baseTower.range || 320) && d < bestD) {
          bestD = d;
          target = u;
        }
      }
      if (!target) continue;
      s.baseTowerCd = s.baseTower.interval || 2.4;
      this.shots.push({
        id: this.nextId++,
        x: info.x,
        lane: target.lane,
        tx: target.x,
        dmg: s.baseTower.dmg || 8,
        side: info.side,
        targetId: target.id,
        life: 0,
        speed: 1000
      });
    }
  };

  Battle.prototype.mergePass = function () {
    for (var i = 0; i < this.units.length; i++) {
      var a = this.units[i];
      if (a.dead || a.state === 'die' || a.state === 'spawn') continue;
      for (var j = i + 1; j < this.units.length; j++) {
        var b = this.units[j];
        if (b.dead || b.state === 'die' || b.state === 'spawn') continue;
        if (a.side !== b.side || a.key !== b.key || a.tier !== b.tier || a.lane !== b.lane) continue;
        if (Math.abs(a.x - b.x) > MERGE_GAP) continue;
        var res = Units.mergeResult(a.key, a.tier);
        var st = this.unitStats(a.side, a.key, res.tier);
        a.tier = res.tier;
        a.glyph = st.glyph;
        a.size = st.size;
        a.maxHp = st.hp;
        a.hp = a.maxHp;
        a.atk = st.atk;
        a.range = st.range;
        a.speed = st.speed;
        a.interval = st.interval;
        // 「合流」词条：合成后的兵攻击 +10%（每个兵最多合两次，不会无限叠）
        if (a.side === 'player' && this.boon && this.boon.mergeAtk) {
          a.atk *= 1 + this.boon.mergeAtk;
        }
        a.state = 'walk';
        a.stateT = 0;
        b.dead = true;
        this.events.push({
          type: 'merge',
          x: (a.x + b.x) / 2,
          lane: a.lane,
          side: a.side,
          glyph: a.glyph,
          tier: res.tier,
          upgraded: res.upgraded
        });
        break;
      }
    }
  };

  Battle.prototype.fireMods = function (dt) {
    // 暴雨天火油点不着
    if (this.mods.indexOf('fire') < 0 || this.mods.indexOf('storm') >= 0) return;
    this.fireTick = (this.fireTick || 0) + dt;
    if (this.fireTick < 7) return;
    this.fireTick = 0;
    var target = null;
    for (var i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.side !== 'player' || u.dead || u.state === 'die') continue;
      if (!target || u.x > target.x) target = u;
    }
    if (!target) return;
    this.events.push({ type: 'fireOil', x: target.x, lane: target.lane });
    this.damageUnit(target, 26, { side: 'enemy' });
  };

  Battle.prototype.cleanup = function () {
    var out = [];
    for (var i = 0; i < this.units.length; i++) {
      if (!this.units[i].dead) out.push(this.units[i]);
    }
    this.units = out;
  };

  Battle.prototype.checkEnd = function () {
    if (this.status !== 'playing') return;
    if (this.sides.enemy.baseHp <= 0) {
      this.status = 'win';
      this.events.push({ type: 'win' });
    } else if (this.sides.player.baseHp <= 0) {
      this.status = 'lose';
      this.events.push({ type: 'lose' });
    }
  };

  Battle.prototype.drain = function (out) {
    for (var i = 0; i < this.events.length; i++) out.push(this.events[i]);
    this.events.length = 0;
  };

  Battle.prototype.update = function (dt) {
    var events = [];
    this.drain(events);
    if (this.status !== 'playing') return events;
    this.acc += Math.min(0.25, dt);
    var guard = 0;
    while (this.acc >= STEP && guard < 12) {
      this.step(STEP);
      this.drain(events);
      this.acc -= STEP;
      guard++;
      if (this.status !== 'playing') break;
    }
    return events;
  };

  Battle.prototype.snapshot = function () {
    return {
      time: this.time,
      status: this.status,
      player: this.sides.player,
      enemy: this.sides.enemy,
      forts: this.forts,
      units: this.units,
      shots: this.shots
    };
  };

  Battle.FIELD = FIELD;
  Battle.LANES = LANES;
  Battle.PLAYER_BASE_X = PLAYER_BASE_X;
  Battle.ENEMY_BASE_X = ENEMY_BASE_X;
  Battle.STEP = STEP;

  return Battle;
}));
