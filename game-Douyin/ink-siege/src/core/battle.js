/**
 * 战斗模拟（纯规则，不碰 canvas）。
 *
 * 核心机制：
 * 1) 墨相消：红墨与黑墨相遇，按每秒 inkDrainRate 互相溶掉对方的墨；墨尽即散。
 * 2) 兵种克制：枪→骑→盾→弓→枪，克制方伤害 ×1.65、被克方 ×0.62。
 * 3) 据点：站在据点圈内积累占领进度；占领后按类型给全军加成，同类型只取最高。
 * 4) 基地：兵冲到敌方城门会把整份墨灌进去造成伤害，城门塔同时放箭。
 * 5) 公平：双方同一套经济、卡池、升阶时钟；AI 只强在决策，不吃数值。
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

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function dist2(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return dx * dx + dy * dy;
  }
  function dist(ax, ay, bx, by) { return Math.sqrt(dist2(ax, ay, bx, by)); }

  function other(side) { return side === 'blue' ? 'red' : 'blue'; }

  function Battle(opts) {
    opts = opts || {};
    var level = opts.level || Config.LEVELS[0];
    this.level = level;
    this.rng = RngMod.create(opts.seed === undefined ? 'ink-siege' : opts.seed);
    this.t = 0;
    this.duration = level.duration || RULE.duration;
    this.status = 'running';
    this.endReason = '';
    this.nextId = 1;
    this.units = [];
    this.towers = [];
    this.zones = [];
    this.fx = [];
    this.nodes = MapMod.create(level.map).map(function (n) {
      return {
        id: n.id, name: n.name, x: n.x, y: n.y,
        nx: n.x / WORLD.w, ny: n.y / WORLD.h,
        type: n.type, buff: n.buff,
        owner: 'neutral', cap: 0, capSide: null,
        pulse: 0, towerCd: 0
      };
    });
    this.sides = {
      blue: this.makeSide('blue'),
      red: this.makeSide('red')
    };
    this.ai = opts.ai === false ? null : AiMod.create(this, 'red', level.aiSkill || 1);
    this.blueAi = opts.blueAi ? AiMod.create(this, 'blue', opts.blueAi) : null;
    this.stats = { deploys: 0, annihilated: 0, captures: 0 };
    this.recomputeBuffs();
    this.pushFx({ t: 'start', level: level.id });
  }

  Battle.prototype.makeSide = function (id) {
    var deck = this.rng.shuffle(Config.CARD_IDS);
    var hand = deck.splice(0, RULE.handSize);
    var core = id === 'blue' ? { x: WORLD.w * 0.5, y: WORLD.h - 64 } : { x: WORLD.w * 0.5, y: 64 };
    var coreMax = this.level.coreHp || RULE.coreHp;
    return {
      id: id,
      ink: RULE.startInk,
      inkRate: RULE.baseInk,
      maxInk: RULE.maxInk,
      hand: hand,
      deck: deck,
      core: core,
      coreHp: coreMax,
      coreMax: coreMax,
      coreCd: 0.9,
      deployCd: 0,
      queue: [],
      buffs: { atk: 1, def: 1, inkBonus: 0 },
      nodeCount: 0,
      captures: 0,
      kills: 0,
      losses: 0,
      deployed: 0
    };
  };

  Battle.prototype.pushFx = function (fx) {
    fx.id = this.nextId++;
    this.fx.push(fx);
    if (this.fx.length > 240) this.fx.splice(0, this.fx.length - 240);
    return fx;
  };

  Battle.prototype.drainFx = function () {
    var out = this.fx;
    this.fx = [];
    return out;
  };

  Battle.prototype.rank = function () {
    return Math.min(RULE.maxRank, 1 + Math.floor(this.t / RULE.rankSeconds));
  };

  Battle.prototype.unitInkMul = function () {
    return 1 + RULE.rankInk * (this.rank() - 1);
  };

  /** 同类型取最高：攻/守/粮各取所有己方据点里的最大值，再各自生效。 */
  Battle.prototype.recomputeBuffs = function () {
    var self = this;
    ['blue', 'red'].forEach(function (id) {
      var side = self.sides[id];
      var atk = 0, def = 0, ink = 0, count = 0;
      for (var i = 0; i < self.nodes.length; i++) {
        var n = self.nodes[i];
        if (n.owner !== id) continue;
        count++;
        if (n.buff && n.buff.atk) atk = Math.max(atk, n.buff.atk);
        if (n.buff && n.buff.def) def = Math.max(def, n.buff.def);
        if (n.buff && n.buff.ink) ink = Math.max(ink, n.buff.ink);
      }
      side.buffs = { atk: 1 + atk, def: 1 + def, inkBonus: ink, nodeCount: count };
      side.inkRate = RULE.baseInk + ink;
      side.nodeCount = count;
    });
  };

  Battle.prototype.clampPoint = function (nx, ny) {
    return {
      x: clamp(nx, 0.04, 0.96) * WORLD.w,
      y: clamp(ny, 0.05, 0.95) * WORLD.h
    };
  };

  Battle.prototype.chooseTargetNode = function (sideId, x, y) {
    var best = null, bestScore = Infinity;
    for (var i = 0; i < this.nodes.length; i++) {
      var n = this.nodes[i];
      if (n.owner === sideId) continue;
      var d = dist(x, y, n.x, n.y);
      var score = d + (n.owner === other(sideId) ? -50 : 0) + (n.type === 'central' ? 30 : 0);
      if (score < bestScore) { bestScore = score; best = n; }
    }
    return best;
  };

  Battle.prototype.spawnSquad = function (sideId, card, x, y) {
    var side = this.sides[sideId];
    var cls = CLASSES[card.cls];
    var inkMul = this.unitInkMul() * side.buffs.def;
    var foeCore = this.sides[other(sideId)].core;
    if (dist(x, y, foeCore.x, foeCore.y) < 96) {
      var ang = Math.atan2(y - foeCore.y, x - foeCore.x);
      x = clamp(foeCore.x + Math.cos(ang) * 96, 24, WORLD.w - 24);
      y = clamp(foeCore.y + Math.sin(ang) * 96, 40, WORLD.h - 40);
    }
    var count = card.count;
    var cols = Math.ceil(Math.sqrt(count));
    var spawned = [];
    for (var i = 0; i < count; i++) {
      var ox = ((i % cols) - (cols - 1) / 2) * 16;
      var oy = (Math.floor(i / cols) - (cols - 1) / 2) * 16;
      var u = {
        id: this.nextId++,
        side: sideId,
        cls: card.cls,
        ink: cls.ink * inkMul,
        maxInk: cls.ink * inkMul,
        x: side.core.x + ox + this.rng.range(-4, 4),
        y: side.core.y + (sideId === 'blue' ? 26 : -26) + oy + this.rng.range(-4, 4),
        tx: x + ox * 0.6,
        ty: y + oy * 0.6,
        phase: 'order',
        target: null,
        speed: cls.speed,
        range: cls.range,
        engaged: false,
        flash: 0,
        bob: this.rng.range(0, 6.28),
        born: this.t,
        orderX: x,
        orderY: y
      };
      this.units.push(u);
      spawned.push(u);
    }
    side.deployed += count;
    this.stats.deploys++;
    this.pushFx({ t: 'deploy', side: sideId, x: side.core.x, y: side.core.y, cls: card.cls, n: count });
    return spawned;
  };

  Battle.prototype.spawnTower = function (sideId, card, x, y) {
    var tower = {
      id: this.nextId++,
      side: sideId,
      cardId: card.id,
      x: x,
      y: y,
      ink: card.tower.ink,
      maxInk: card.tower.ink,
      range: card.tower.range,
      damage: card.tower.damage,
      interval: card.tower.interval,
      cd: 0.2,
      life: RULE.towerLife,
      flash: 0
    };
    this.towers.push(tower);
    this.pushFx({ t: 'build', side: sideId, x: x, y: y, cardId: card.id });
    return tower;
  };

  Battle.prototype.spawnZone = function (sideId, card, x, y) {
    var zone = {
      id: this.nextId++,
      side: sideId,
      kind: card.skill.kind,
      x: x,
      y: y,
      radius: card.skill.radius,
      left: card.skill.duration,
      total: card.skill.duration,
      dps: card.skill.dps || 0,
      atk: card.skill.atk || 0,
      tick: 0
    };
    this.zones.push(zone);
    this.pushFx({ t: 'cast', side: sideId, x: x, y: y, kind: zone.kind });
    return zone;
  };

  /** 卡牌索引出牌（HUD 与 AI 共用）。 */
  Battle.prototype.deployHand = function (sideId, index, nx, ny) {
    var side = this.sides[sideId];
    if (!side || this.status !== 'running') return { ok: false, reason: 'over' };
    var cardId = side.hand[index];
    if (!cardId) return { ok: false, reason: 'card' };
    return this.deployCard(sideId, cardId, nx, ny);
  };

  Battle.prototype.deployCard = function (sideId, cardId, nx, ny) {
    var side = this.sides[sideId];
    var card = CARDS[cardId];
    if (!side || !card) return { ok: false, reason: 'card' };
    if (this.status !== 'running') return { ok: false, reason: 'over' };
    var idx = side.hand.indexOf(cardId);
    if (idx < 0) return { ok: false, reason: 'hand' };
    if (side.ink + 1e-6 < card.cost) return { ok: false, reason: 'ink' };
    if (side.deployCd > 0) return { ok: false, reason: 'cd' };
    var p = this.clampPoint(nx, ny);
    side.ink -= card.cost;
    side.deployCd = RULE.deployCd;
    side.hand[idx] = side.deck.shift();
    side.deck.push(cardId);
    if (!side.hand[idx]) {
      side.hand.splice(idx, 1);
    }
    if (card.cat === 'unit') this.spawnSquad(sideId, card, p.x, p.y);
    else if (card.cat === 'tower') this.spawnTower(sideId, card, p.x, p.y);
    else this.spawnZone(sideId, card, p.x, p.y);
    return { ok: true, cardId: cardId, x: p.x, y: p.y };
  };

  /** 墨不够时进队列，回墨后自动出牌（最多 3 条）。 */
  Battle.prototype.queueCard = function (sideId, cardId, nx, ny) {
    var side = this.sides[sideId];
    if (!side || this.status !== 'running') return false;
    if (side.queue.length >= RULE.queueMax) return false;
    side.queue.push({ cardId: cardId, nx: nx, ny: ny });
    return true;
  };

  Battle.prototype.refresh = function (sideId) {
    var side = this.sides[sideId];
    if (!side || this.status !== 'running') return false;
    if (side.ink < RULE.refreshCost) return false;
    side.ink -= RULE.refreshCost;
    for (var i = 0; i < side.hand.length; i++) side.deck.push(side.hand[i]);
    side.hand = side.deck.splice(0, RULE.handSize);
    this.pushFx({ t: 'refresh', side: sideId });
    return true;
  };

  Battle.prototype.damageUnit = function (u, amount, bySide) {
    if (u.dead) return;
    u.ink -= amount;
    u.flash = 0.16;
    if (u.ink <= 0.14) {
      u.ink = 0;
      u.dead = true;
      var enemy = this.sides[other(u.side)];
      enemy.kills++;
      this.sides[u.side].losses++;
      this.stats.annihilated++;
      this.pushFx({ t: 'annihilate', x: u.x, y: u.y, side: u.side, cls: u.cls, by: bySide || other(u.side) });
    }
  };

  /**
   * 成对结算：异色兵相遇时双向同时结算，保证“同墨同归于尽”，
   * 而不是先手方多打一帧。射程不同则各打各的（弓能隔空占便宜）。
   */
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
        if (b.dead || b.side === a.side) continue;
        var d = dist(a.x, a.y, b.x, b.y);
        var aHit = d <= a.range + 2;
        var bHit = d <= b.range + 2;
        if (!aHit && !bHit) continue;
        var ba = this.sides[a.side].buffs;
        var bb = this.sides[b.side].buffs;
        if (aHit) {
          a.engaged = true;
          var effA = Config.counterMultiplier(a.cls, b.cls) * ba.atk * (a.buffT > 0 ? (a.buffMul || 1) : 1);
          b.dmg += RULE.inkDrainRate * dt * effA / Math.max(0.2, bb.def);
        }
        if (bHit) {
          b.engaged = true;
          var effB = Config.counterMultiplier(b.cls, a.cls) * bb.atk * (b.buffT > 0 ? (b.buffMul || 1) : 1);
          a.dmg += RULE.inkDrainRate * dt * effB / Math.max(0.2, ba.def);
        }
      }
    }
    for (i = 0; i < this.units.length; i++) {
      var u = this.units[i];
      if (u.dead) continue;
      if (u.dmg > 0) this.damageUnit(u, u.dmg, other(u.side));
      u.dmg = 0;
    }
  };

  Battle.prototype.unitStep = function (u, dt) {
    var foeSide = other(u.side);
    var i;
    u.buffT = Math.max(0, (u.buffT || 0) - dt);
    if (u.dead) return;

    if (u.engaged) {
      u.bob += dt * 5.2;
      return;
    }

    if (u.phase === 'order') {
      if (dist2(u.x, u.y, u.tx, u.ty) < 18 * 18) {
        u.phase = 'assault';
        u.target = null;
      }
    }
    if (u.phase === 'assault') {
      var needRetarget = !u.target;
      if (u.target && u.target !== 'core') {
        var tn = null;
        for (i = 0; i < this.nodes.length; i++) if (this.nodes[i].id === u.target) tn = this.nodes[i];
        if (!tn || tn.owner === u.side) needRetarget = true;
      }
      if (needRetarget) {
        var next = this.chooseTargetNode(u.side, u.x, u.y);
        if (next) {
          u.target = next.id;
          u.tx = next.x; u.ty = next.y;
        } else {
          var ec = this.sides[foeSide].core;
          u.target = 'core';
          u.tx = ec.x; u.ty = ec.y;
        }
      } else if (u.target === 'core') {
        var fc = this.sides[foeSide].core;
        u.tx = fc.x; u.ty = fc.y;
      }
    }

    var dx = u.tx - u.x, dy = u.ty - u.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var sp = u.speed * (u.phase === 'order' ? 1.06 : 1);
    if (len > 2) {
      u.x += dx / len * sp * dt;
      u.y += dy / len * sp * dt;
      u.bob += dt * (sp / 12);
    }
    u.x = clamp(u.x, 12, WORLD.w - 12);
    u.y = clamp(u.y, 26, WORLD.h - 26);
  };

  Battle.prototype.update = function (dt) {
    if (this.status !== 'running') return;
    dt = Math.min(dt, 0.05);
    this.t += dt;
    var self = this;

    ['blue', 'red'].forEach(function (id) {
      var s = self.sides[id];
      s.ink = Math.min(s.maxInk, s.ink + s.inkRate * dt);
      s.deployCd = Math.max(0, s.deployCd - dt);
      s.coreCd -= dt;
      if (s.queue.length) {
        var order = s.queue[0];
        var res = self.deployCard(id, order.cardId, order.nx, order.ny);
        if (res.ok) s.queue.shift();
        else if (res.reason !== 'ink' && res.reason !== 'cd') s.queue.shift();
      }
      var foe = self.sides[other(id)];
      if (s.coreCd <= 0) {
        var target = null, best = Infinity;
        for (var i = 0; i < self.units.length; i++) {
          var u = self.units[i];
          if (u.dead || u.side === id) continue;
          var d = dist(u.x, u.y, s.core.x, s.core.y);
          if (d < RULE.coreTowerRange && d < best) { best = d; target = u; }
        }
        if (target) {
          s.coreCd = RULE.coreTowerInterval;
          self.damageUnit(target, RULE.coreTowerDamage * (1 + 0.12 * (self.rank() - 1)), id);
          self.pushFx({ t: 'arrow', x0: s.core.x, y0: s.core.y, x1: target.x, y1: target.y, side: id });
        } else {
          s.coreCd = 0.3;
        }
      }
    });

    if (this.ai) this.ai.update(dt);
    if (this.blueAi) this.blueAi.update(dt);

    this.resolveCombat(dt);

    var i, u;
    for (i = 0; i < this.units.length; i++) {
      u = this.units[i];
      if (u.dead) continue;
      u.flash = Math.max(0, u.flash - dt);
      this.unitStep(u, dt);
    }

    for (i = this.towers.length - 1; i >= 0; i--) {
      var tw = this.towers[i];
      tw.life -= dt;
      tw.cd -= dt;
      tw.flash = Math.max(0, tw.flash - dt);
      if (tw.life <= 0 || tw.ink <= 0) {
        this.pushFx({ t: 'towerGone', x: tw.x, y: tw.y, side: tw.side });
        this.towers.splice(i, 1);
        continue;
      }
      for (var k = 0; k < this.units.length; k++) {
        var au = this.units[k];
        if (au.dead || au.side === tw.side) continue;
        if (dist(au.x, au.y, tw.x, tw.y) < 34) {
          tw.ink -= 2.2 * dt;
          tw.flash = 0.12;
        }
      }
      if (tw.cd <= 0) {
        var pickU = null, pickD = Infinity;
        for (var j = 0; j < this.units.length; j++) {
          var eu = this.units[j];
          if (eu.dead || eu.side === tw.side) continue;
          var dd = dist(eu.x, eu.y, tw.x, tw.y);
          if (dd < tw.range && dd < pickD) { pickD = dd; pickU = eu; }
        }
        if (pickU) {
          tw.cd = tw.interval;
          this.damageUnit(pickU, tw.damage, tw.side);
          this.pushFx({ t: 'arrow', x0: tw.x, y0: tw.y, x1: pickU.x, y1: pickU.y, side: tw.side });
        } else {
          tw.cd = 0.2;
        }
      }
    }

    // 中央要塞：被占领后自动向圈内敌军放箭
    for (i = 0; i < this.nodes.length; i++) {
      var cn = this.nodes[i];
      if (cn.type !== 'central' || cn.owner === 'neutral') continue;
      cn.towerCd = Math.max(0, (cn.towerCd || 0) - dt);
      if (cn.towerCd > 0) continue;
      var cnTarget = null, cnD = Infinity;
      for (var ci = 0; ci < this.units.length; ci++) {
        var cu2 = this.units[ci];
        if (cu2.dead || cu2.side === cn.owner) continue;
        var cdd = dist(cu2.x, cu2.y, cn.x, cn.y);
        if (cdd < 152 && cdd < cnD) { cnD = cdd; cnTarget = cu2; }
      }
      if (cnTarget) {
        cn.towerCd = 1.15;
        this.damageUnit(cnTarget, 1.05 * (1 + 0.12 * (this.rank() - 1)), cn.owner);
        this.pushFx({ t: 'arrow', x0: cn.x, y0: cn.y, x1: cnTarget.x, y1: cnTarget.y, side: cn.owner });
      } else {
        cn.towerCd = 0.3;
      }
    }

    for (i = this.zones.length - 1; i >= 0; i--) {
      var z = this.zones[i];
      z.left -= dt;
      z.tick -= dt;
      if (z.kind === 'rain') {
        if (z.tick <= 0) {
          z.tick = 0.2;
          for (var m = 0; m < this.units.length; m++) {
            var zu = this.units[m];
            if (zu.dead || zu.side === z.side) continue;
            if (dist(zu.x, zu.y, z.x, z.y) < z.radius) {
              this.damageUnit(zu, z.dps * 0.2, z.side);
            }
          }
          this.pushFx({ t: 'rainTick', x: z.x, y: z.y, radius: z.radius, side: z.side });
        }
      } else if (z.kind === 'drum' && z.tick <= 0) {
        z.tick = 0.4;
        for (var q = 0; q < this.units.length; q++) {
          var du = this.units[q];
          if (du.dead || du.side !== z.side) continue;
          if (dist(du.x, du.y, z.x, z.y) < z.radius) {
            du.buffT = Math.max(du.buffT || 0, 0.7);
            du.buffMul = 1 + z.atk;
          }
        }
      }
      if (z.left <= 0) this.zones.splice(i, 1);
    }

    // 城门吃墨：兵冲到城门，把整份墨灌进去
    for (i = 0; i < this.units.length; i++) {
      u = this.units[i];
      if (u.dead) continue;
      var foeCore = this.sides[other(u.side)].core;
      if (dist(u.x, u.y, foeCore.x, foeCore.y) <= RULE.coreHitRadius) {
        var dmg = u.ink * RULE.coreDamagePerInk * (1 + RULE.rankDamage * (this.rank() - 1));
        var fs = this.sides[other(u.side)];
        fs.coreHp = Math.max(0, fs.coreHp - dmg);
        u.ink = 0;
        u.dead = true;
        this.sides[u.side].losses++;
        this.pushFx({ t: 'gateHit', x: foeCore.x, y: foeCore.y, side: u.side, amount: dmg });
      }
    }

    // 据点占领
    this.recomputeBuffs();
    for (i = 0; i < this.nodes.length; i++) {
      var n = this.nodes[i];
      n.pulse = Math.max(0, n.pulse - dt);
      var inkB = 0, inkR = 0;
      for (var ui = 0; ui < this.units.length; ui++) {
        var cu = this.units[ui];
        if (cu.dead) continue;
        if (dist2(cu.x, cu.y, n.x, n.y) > RULE.captureRadius * RULE.captureRadius) continue;
        if (cu.side === 'blue') inkB += cu.ink; else inkR += cu.ink;
      }
      if (inkB > 0 && inkR === 0) this.captureStep(n, 'blue', inkB, dt);
      else if (inkR > 0 && inkB === 0) this.captureStep(n, 'red', inkR, dt);
      else if (n.cap > 0) n.cap = Math.max(0, n.cap - dt * 0.35);
    }

    for (i = this.units.length - 1; i >= 0; i--) {
      if (this.units[i].dead) this.units.splice(i, 1);
    }

    this.checkEnd();
  };

  Battle.prototype.captureStep = function (n, sideId, ink, dt) {
    if (n.owner === sideId) {
      n.cap = Math.max(0, n.cap - dt * 0.7);
      return;
    }
    if (n.capSide !== sideId) {
      n.cap = Math.max(0, n.cap - dt * 0.8);
      if (n.cap <= 0.001) n.capSide = sideId;
    }
    if (n.capSide !== sideId) return;
    n.cap += dt * (RULE.captureRate + RULE.captureInkRate * Math.min(24, ink));
    if (n.cap >= 1) {
      var old = n.owner;
      n.owner = sideId;
      n.cap = 0;
      n.capSide = null;
      n.pulse = 1;
      this.sides[sideId].captures++;
      this.stats.captures++;
      this.pushFx({ t: 'capture', node: n.id, x: n.x, y: n.y, side: sideId, from: old });
      this.recomputeBuffs();
      // 拿下据点后，附近我方部队改压下一个目标
      for (var i = 0; i < this.units.length; i++) {
        var u = this.units[i];
        if (u.dead || u.side !== sideId) continue;
        if (u.target === n.id) u.target = null;
      }
    }
  };

  Battle.prototype.checkEnd = function () {
    if (this.status !== 'running') return;
    var blue = this.sides.blue, red = this.sides.red;
    if (red.coreHp <= 0) {
      this.status = 'win';
      this.endReason = '城破';
    } else if (blue.coreHp <= 0) {
      this.status = 'lose';
      this.endReason = '失守';
    } else if (this.t >= this.duration) {
      var br = blue.coreHp / blue.coreMax;
      var rr = red.coreHp / red.coreMax;
      if (Math.abs(br - rr) < 0.02) this.status = 'draw';
      else this.status = br > rr ? 'win' : 'lose';
      this.endReason = this.status === 'draw' ? '势均力敌' : '鏖战到底';
    }
    if (this.status !== 'running') {
      this.pushFx({ t: 'end', status: this.status, reason: this.endReason });
    }
  };

  Battle.prototype.other = other;

  Battle.prototype.debugInfo = function () {
    return {
      status: this.status,
      t: this.t,
      rank: this.rank(),
      units: this.units.length,
      towers: this.towers.length,
      zones: this.zones.length,
      blue: {
        ink: this.sides.blue.ink,
        hp: this.sides.blue.coreHp,
        hand: this.sides.blue.hand.slice(),
        queue: this.sides.blue.queue.length,
        nodes: this.sides.blue.nodeCount,
        buffs: this.sides.blue.buffs
      },
      red: {
        ink: this.sides.red.ink,
        hp: this.sides.red.coreHp,
        hand: this.sides.red.hand.slice(),
        nodes: this.sides.red.nodeCount,
        buffs: this.sides.red.buffs
      }
    };
  };

  Battle.prototype.ownerOf = function (nodeId) {
    for (var i = 0; i < this.nodes.length; i++) if (this.nodes[i].id === nodeId) return this.nodes[i].owner;
    return null;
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

  function create(opts) {
    return new Battle(opts);
  }

  return { create: create, Battle: Battle, other: other, dist: dist };
}));
