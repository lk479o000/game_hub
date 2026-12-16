/**
 * AI 势力：每局按人数补齐（3/4/5 人局就是 2/3/4 个 AI），每个 AI 控制一个势力。
 * 与玩家同卡池、同回墨、同城池规则，不做数值加成；难度只体现在「脑力」：
 * 思考间隔、会不会看克制、会不会回防、会不会集结兵力去打空城/破城。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./config.js'));
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Ai = factory(root.InkSiege.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Config) {
  'use strict';

  var RULE = Config.RULE;
  var WORLD = Config.WORLD;

  function dist2(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return dx * dx + dy * dy;
  }

  function Ai(battle, factionId, skill) {
    this.b = battle;
    this.side = factionId;
    this.skill = Math.max(1, Math.min(10, skill || 1));
    this.cd = 1.6 + battle.rng.range(0, 0.6);
    this.orderCd = 2.2 + battle.rng.range(0, 1);
    this.bank = false;
  }

  Ai.prototype.interval = function () {
    return 3.6 - 0.31 * this.skill;
  };

  Ai.prototype.unitsOf = function (fid) {
    var out = [];
    for (var i = 0; i < this.b.units.length; i++) {
      if (!this.b.units[i].dead && this.b.units[i].faction === fid) out.push(this.b.units[i]);
    }
    return out;
  };

  Ai.prototype.centroid = function (list) {
    if (!list || !list.length) return null;
    var x = 0, y = 0;
    for (var i = 0; i < list.length; i++) { x += list[i].x; y += list[i].y; }
    return { x: x / list.length, y: y / list.length };
  };

  Ai.prototype.dominantClass = function (list) {
    var tally = { spear: 0, cav: 0, shield: 0, bow: 0, sword: 0 };
    for (var i = 0; i < list.length; i++) {
      if (tally[list[i].cls] === undefined) continue;
      tally[list[i].cls] += list[i].ink;
    }
    var best = null, bestV = 0;
    for (var k in tally) if (tally[k] > bestV) { bestV = tally[k]; best = k; }
    return best;
  };

  Ai.prototype.affordable = function () {
    var f = this.b.factions[this.side];
    var out = [];
    if (!f) return out;
    for (var i = 0; i < f.hand.length; i++) {
      var def = this.b.cardDef(f.hand[i]);
      if (!def) continue;
      if (def.cost <= f.ink + 1e-6) out.push({ index: i, def: def });
    }
    return out;
  };

  Ai.prototype.firstOfCat = function (cat, list) {
    for (var i = 0; i < list.length; i++) if (list[i].def.cat === cat) return list[i];
    return null;
  };

  Ai.prototype.clsCard = function (cls, list) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].def.cat === 'unit' && list[i].def.cls === cls) return list[i];
    }
    return null;
  };

  Ai.prototype.update = function (dt) {
    var b = this.b;
    if (b.status !== 'running') return;
    this.cd -= dt;
    this.orderCd -= dt;
    if (this.orderCd <= 0) {
      this.orderCd = 2.6 - 0.17 * this.skill;
      this.command();
    }
    if (this.cd > 0) return;
    this.cd = this.interval();
    if (b.rng.chance(Math.max(0, 0.22 - 0.024 * this.skill))) return;
    this.play();
  };

  Ai.prototype.foeUnits = function () {
    var out = [];
    for (var i = 0; i < this.b.units.length; i++) {
      var u = this.b.units[i];
      if (!u.dead && u.faction !== this.side) out.push(u);
    }
    return out;
  };

  Ai.prototype.threatenedCity = function () {
    var b = this.b;
    var foe = this.foeUnits();
    var best = null, bestD = Infinity;
    for (var i = 0; i < b.cities.length; i++) {
      var c = b.cities[i];
      if (c.owner !== this.side) continue;
      for (var k = 0; k < foe.length; k++) {
        var d = dist2(foe[k].x, foe[k].y, c.x, c.y);
        if (d < 170 * 170 && d < bestD) { bestD = d; best = c; }
      }
    }
    return best;
  };

  /** 目标城：优先空城（填人口），其次最弱的敌城；低难度随机乱打。 */
  Ai.prototype.pickTarget = function () {
    var b = this.b;
    var mine = this.centroid(this.unitsOf(this.side));
    var pool = [];
    for (var i = 0; i < b.cities.length; i++) {
      var c = b.cities[i];
      if (c.owner === this.side) continue;
      pool.push(c);
    }
    if (!pool.length) return null;
    if (this.skill <= 2) return b.rng.pick(pool);
    var best = null, bestScore = -Infinity;
    for (var k = 0; k < pool.length; k++) {
      var c2 = pool[k];
      var score = 0;
      if (c2.owner < 0 && c2.npc) score += 70 + (1 - c2.hp / c2.maxHp) * 60;   // 降城：有守军，要先打
      else if (c2.owner < 0) score += 140 - c2.maxLevel * 8;                    // 空城：送兵即可占
      else score += 60 + (1 - c2.hp / c2.maxHp) * 90;
      if (mine) score -= Math.sqrt(dist2(mine.x, mine.y, c2.x, c2.y)) * 0.22;
      if (this.skill >= 4 && c2.owner >= 0) {
        var guard = 0;
        var foes = this.unitsOf(c2.owner);
        for (var g = 0; g < foes.length; g++) {
          if (dist2(foes[g].x, foes[g].y, c2.x, c2.y) < 130 * 130) guard += foes[g].ink;
        }
        score -= guard * 2.4;
      }
      if (score > bestScore) { bestScore = score; best = c2; }
    }
    return best;
  };

  /** 下达移动指令：集结最近的若干兵去打目标城，或回防被压的城。 */
  Ai.prototype.command = function () {
    var b = this.b;
    var mine = this.unitsOf(this.side);
    if (!mine.length) return;
    var threat = this.threatenedCity();
    var target = threat || this.pickTarget();
    if (!target) return;
    var available = [];
    for (var i = 0; i < mine.length; i++) {
      var u = mine[i];
      if (u.state === 'move' || u.state === 'chase' || u.engaged) continue;
      available.push(u);
    }
    if (!available.length) return;
    available.sort(function (a, c) {
      return dist2(a.x, a.y, target.x, target.y) - dist2(c.x, c.y, target.x, target.y);
    });
    var send = Math.min(available.length, 1 + Math.floor(this.skill / 2));
    if (this.skill <= 2 && b.rng.chance(0.45)) return;
    var ids = [];
    for (var k = 0; k < send; k++) ids.push(available[k].id);
    if (!ids.length) return;
    var jx = b.rng.range(-14, 14);
    var jy = b.rng.range(-14, 14);
    if (this.skill <= 3 && b.rng.chance(0.4)) {
      // 低难度：把兵丢在自家门口附近，走很久才接敌
      var home = b.nearestOwnCity(this.side, target.x, target.y);
      if (home) {
        b.orderMove(this.side, ids, home.x + b.rng.range(-50, 50), home.y + b.rng.range(-50, 50));
        return;
      }
    }
    b.orderMove(this.side, ids, target.x + jx, target.y + jy);
  };

  /** 出牌：兵卡补兵、塔卡守城、法术砸人堆或给自家加速。 */
  Ai.prototype.play = function () {
    var b = this.b;
    var f = b.factions[this.side];
    if (!f) return;
    var aff = this.affordable();
    if (!aff.length) {
      if (this.skill >= 5 && f.ink >= 7 && b.rng.chance(0.35)) b.refresh(this.side);
      return;
    }
    var foes = this.foeUnits();
    var threat = this.threatenedCity();
    var mine = this.unitsOf(this.side);
    var counterCls = this.dominantClass(foes);
    var wantCounter = counterCls ? Config.counterOf(counterCls) : null;

    // 1) 火箭：砸人堆 / 补刀残城
    if (this.skill >= 3) {
      var rocket = null;
      for (var r = 0; r < aff.length; r++) if (aff[r].def.id === 'rocket') rocket = aff[r];
      if (rocket) {
        var cluster = this.bestCluster(foes, rocket.def.radius || 90);
        if (cluster && cluster.count >= (this.skill >= 6 ? 2 : 3)) {
          b.deployCard(this.side, 'rocket', cluster.x / WORLD.w, cluster.y / WORLD.h);
          return;
        }
        for (var i = 0; i < b.cities.length; i++) {
          var c = b.cities[i];
          if (c.owner < 0 || c.owner === this.side) continue;
          if (c.hp < rocket.def.siege * 1.6) {
            b.deployCard(this.side, 'rocket', c.x / WORLD.w, c.y / WORLD.h);
            return;
          }
        }
      }
    }

    // 2) 被压城：先补兵，再考虑起塔
    if (threat) {
      var pick = wantCounter && b.rng.chance(0.2 + 0.08 * this.skill)
        ? this.clsCard(wantCounter, aff)
        : this.firstOfCat('unit', aff);
      if (pick) {
        b.deployCard(this.side, pick.def.id,
          (threat.x + b.rng.range(-24, 24)) / WORLD.w,
          (threat.y + b.rng.range(-24, 24)) / WORLD.h);
        return;
      }
      if (this.skill >= 5) {
        var tower = this.firstOfCat('tower', aff);
        if (tower && b.rng.chance(0.5)) {
          b.deployCard(this.side, tower.def.id, threat.x / WORLD.w, threat.y / WORLD.h);
          return;
        }
      }
      var heal = this.cardById('ward', aff);
      if (heal && mine.length >= 2) {
        var mc = this.centroid(mine);
        b.deployCard(this.side, 'ward', mc.x / WORLD.w, mc.y / WORLD.h);
        return;
      }
    }

    // 3) 练兵加速：给前线城
    var train = this.cardById('drill', aff);
    if (train && this.skill >= 4 && b.rng.chance(0.4)) {
      var front = this.frontCity();
      if (front) {
        b.deployCard(this.side, 'drill', front.x / WORLD.w, front.y / WORLD.h);
        return;
      }
    }

    // 4) 援军：前线城直接补兵
    var conscript = this.cardById('reinforce', aff);
    if (conscript) {
      var fc = this.frontCity();
      if (fc && (threat || b.rng.chance(0.35))) {
        b.deployCard(this.side, 'reinforce', fc.x / WORLD.w, fc.y / WORLD.h);
        return;
      }
    }

    // 5) 神速行军：把集结中的兵送快一点
    var march = this.cardById('march', aff);
    if (march && mine.length >= 2 && b.rng.chance(0.3)) {
      var anchor = this.centroid(mine);
      b.deployCard(this.side, 'march', anchor.x / WORLD.w, anchor.y / WORLD.h);
      return;
    }

    // 6) 默认：出兵卡，往目标城方向补兵
    var unitPick = (wantCounter && b.rng.chance(0.15 + 0.08 * this.skill))
      ? this.clsCard(wantCounter, aff)
      : this.firstOfCat('unit', aff);
    if (!unitPick) unitPick = aff[0];
    var dest = this.frontCity() || (b.ownCities(this.side)[0]);
    if (!dest) return;
    b.deployCard(this.side, unitPick.def.id, dest.x / WORLD.w, dest.y / WORLD.h);
  };

  Ai.prototype.cardById = function (id, list) {
    for (var i = 0; i < list.length; i++) if (list[i].def.id === id) return list[i];
    return null;
  };

  Ai.prototype.frontCity = function () {
    var b = this.b;
    var enemies = [];
    for (var i = 0; i < b.cities.length; i++) {
      if (b.cities[i].owner !== this.side && b.cities[i].owner >= 0) enemies.push(b.cities[i]);
    }
    var best = null, bestScore = -Infinity;
    var own = b.ownCities(this.side);
    for (var k = 0; k < own.length; k++) {
      var c = own[k];
      var score = 0;
      for (var e = 0; e < enemies.length; e++) {
        score += 900 - Math.sqrt(dist2(c.x, c.y, enemies[e].x, enemies[e].y));
      }
      for (var u = 0; u < b.cities.length; u++) {
        var n = b.cities[u];
        if (n.owner >= 0) continue;
        score += 260 - Math.sqrt(dist2(c.x, c.y, n.x, n.y)) * 1.4;
      }
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  };

  Ai.prototype.bestCluster = function (units, radius) {
    var best = null, bestCount = 0;
    for (var i = 0; i < units.length; i++) {
      var count = 0, cx = 0, cy = 0;
      for (var j = 0; j < units.length; j++) {
        if (dist2(units[i].x, units[i].y, units[j].x, units[j].y) < radius * radius) {
          count++; cx += units[j].x; cy += units[j].y;
        }
      }
      if (count > bestCount) {
        bestCount = count;
        best = { x: cx / count, y: cy / count, count: count };
      }
    }
    return best;
  };

  Ai.prototype.debug = function () {
    return { side: this.side, skill: this.skill, interval: this.interval() };
  };

  function create(battle, factionId, skill) {
    return new Ai(battle, factionId === undefined || factionId === null ? 1 : factionId, skill);
  }

  return { create: create, Ai: Ai };
}));
