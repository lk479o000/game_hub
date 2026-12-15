/**
 * AI 对手：与玩家共享同一套墨、卡池、据点与升阶时钟，不做数值加成。
 * 难度只体现在“脑力”：
 *   think 间隔、克制识别概率、守家优先级、绕后概率、留墨组织进攻、会用塔/技卡。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./config.js'));
  else {
    root.InkSiege = root.InkSiege || {};
    root.InkSiege.Ai = factory(root.InkSiege.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Config) {
  'use strict';

  var CLASSES = Config.CLASSES;
  var CARDS = Config.CARDS;
  var WORLD = Config.WORLD;

  function dist2(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return dx * dx + dy * dy;
  }

  function Ai(battle, sideId, skill) {
    this.b = battle;
    this.side = sideId;
    this.foe = sideId === 'blue' ? 'red' : 'blue';
    this.skill = Math.max(1, Math.min(10, skill || 1));
    this.cd = 1.4 + battle.rng.range(0, 0.2);
    // 新手关的宽限与“只守不攻”只作用于敌方 AI，不限制玩家（含测试里的蓝方机器人）
    this.passive = (this.side === 'red' && battle.level.aiPassive) ? battle.level.aiPassive : 0;
    this.mode = (this.side === 'red' && battle.level.aiMode) ? battle.level.aiMode : 'normal';
    this.bank = false;
    this.targetId = null;
    this.retarget = 0;
  }

  Ai.prototype.interval = function () {
    return 3.6 - 0.31 * this.skill;
  };

  Ai.prototype.unitsOf = function (sideId) {
    var out = [];
    for (var i = 0; i < this.b.units.length; i++) {
      if (!this.b.units[i].dead && this.b.units[i].side === sideId) out.push(this.b.units[i]);
    }
    return out;
  };

  Ai.prototype.centroid = function (list) {
    if (!list.length) return null;
    var x = 0, y = 0;
    for (var i = 0; i < list.length; i++) { x += list[i].x; y += list[i].y; }
    return { x: x / list.length, y: y / list.length };
  };

  Ai.prototype.dominantClass = function (list) {
    var tally = { spear: 0, cav: 0, shield: 0, bow: 0 };
    for (var i = 0; i < list.length; i++) {
      var cls = list[i].cls;
      if (tally[cls] === undefined) continue;
      tally[cls] += list[i].ink;
    }
    var best = null, bestV = 0;
    for (var k in tally) if (tally[k] > bestV) { bestV = tally[k]; best = k; }
    return best;
  };

  Ai.prototype.affordable = function (unitOnly) {
    var side = this.b.sides[this.side];
    var out = [];
    for (var i = 0; i < side.hand.length; i++) {
      var card = CARDS[side.hand[i]];
      if (!card) continue;
      if (unitOnly && card.cat !== 'unit') continue;
      if (card.cost <= side.ink + 1e-6) out.push({ index: i, card: card });
    }
    return out;
  };

  Ai.prototype.clsCard = function (cls, affordable) {
    for (var i = 0; i < affordable.length; i++) {
      if (affordable[i].card.cat === 'unit' && affordable[i].card.cls === cls) return affordable[i];
    }
    return null;
  };

  Ai.prototype.firstOfCat = function (cat, affordable) {
    var fallback = null;
    for (var i = 0; i < affordable.length; i++) {
      if (affordable[i].card.cat === cat) {
        if (cat === 'unit') return affordable[i];
        fallback = affordable[i];
      }
    }
    return fallback;
  };

  /**
   * 主决策：一次最多下一张牌。
   * 低难度：反应慢、会发呆、乱选落点、不认克制；
   * 高难度：反应快、认克制、优先救家、会集火/绕后/用塔与技卡。
   */
  Ai.prototype.update = function (dt) {
    var b = this.b;
    if (b.status !== 'running') return;
    // 新手关开场给玩家一点喘息：只有前三关有 aiPassive
    if (b.t < this.passive) return;
    this.cd -= dt;
    if (this.cd > 0) return;
    this.cd = this.interval();

    // 低难度会发呆
    var skipChance = Math.max(0, 0.26 - 0.028 * this.skill);
    if (b.rng.chance(skipChance)) return;

    var side = b.sides[this.side];
    var foeSide = b.sides[this.foe];
    var myUnits = this.unitsOf(this.side);
    var foeUnits = this.unitsOf(this.foe);
    var affordable = this.affordable(false);
    if (!affordable.length) {
      // 手牌全买不起：只有高难度会在攒够墨后重整手牌（新手只会干等）
      var minCost = 99;
      for (var hi = 0; hi < side.hand.length; hi++) {
        if (CARDS[side.hand[hi]]) minCost = Math.min(minCost, CARDS[side.hand[hi]].cost);
      }
      if (this.skill >= 5 && side.ink >= 4 && minCost >= 6 && side.ink < side.maxInk - 0.5 && b.rng.chance(0.4)) {
        b.refresh(this.side);
      }
      return;
    }

    var myCore = side.core;
    var ownHalf = this.side === 'red'
      ? function (u) { return u.y < WORLD.h * 0.58; }
      : function (u) { return u.y > WORLD.h * 0.42; };

    var incoming = foeUnits.filter(ownHalf);
    var threat = this.centroid(incoming);

    var nearCore = [];
    for (var ni = 0; ni < foeUnits.length; ni++) {
      if (dist2(foeUnits[ni].x, foeUnits[ni].y, myCore.x, myCore.y) < 270 * 270) nearCore.push(foeUnits[ni]);
    }

    var threatened = null, threatenedD = Infinity;
    for (var n = 0; n < b.nodes.length; n++) {
      var node = b.nodes[n];
      if (node.owner !== this.side) continue;
      for (var f = 0; f < foeUnits.length; f++) {
        var d = dist2(foeUnits[f].x, foeUnits[f].y, node.x, node.y);
        if (d < 120 * 120 && d < threatenedD) { threatenedD = d; threatened = node; }
      }
    }

    // 新手关的教学对手：只守不攻，等玩家先压过来才还手
    if (this.mode === 'defend' && !incoming.length && !nearCore.length) return;

    // 1) 守家：高难度几乎必救，低难度常常装看不见
    var defendChance = 0.08 + 0.089 * this.skill;
    if (nearCore.length && b.rng.chance(defendChance)) {
      var pick = this.pickCard(this.dominantClass(nearCore), affordable, true);
      if (pick) {
        var anchor = this.centroid(nearCore);
        var spread = Math.max(8, 90 - 8 * this.skill);
        var px = anchor.x + b.rng.range(-spread, spread);
        var py = anchor.y + (this.side === 'red' ? -54 : 54) + b.rng.range(-20, 20);
        px = Math.max(30, Math.min(WORLD.w - 30, px));
        py = Math.max(50, Math.min(WORLD.h - 50, py));
        b.deployCard(this.side, pick.card.id, px / WORLD.w, py / WORLD.h);
        return;
      }
    }

    // 2) 守据点：中高难度才会主动回防
    if (threatened && b.rng.chance(0.18 + 0.075 * this.skill)) {
      var tp = this.pickCard(this.dominantClass(incoming), affordable, true);
      if (tp) {
        var ssx = threatened.x + b.rng.range(-20, 20);
        var ssy = threatened.y + (this.side === 'red' ? -40 : 40);
        b.deployCard(this.side, tp.card.id, ssx / WORLD.w, ssy / WORLD.h);
        return;
      }
    }

    // 3) 技卡：按“协同/反制”而不是随手丢
    if (this.skill >= 3) {
      var skills = [];
      for (var si = 0; si < affordable.length; si++) {
        if (affordable[si].card.cat === 'skill') skills.push(affordable[si]);
      }
      var byKind = {};
      for (var sk = 0; sk < skills.length; sk++) byKind[skills[sk].card.skill.kind] = skills[sk];

      // 蒸腾连招：先墨雨打湿，再火计引爆；已有湿身目标就直接火计
      var wetFoe = foeUnits.filter(function (u) { return u.wet > 0; });
      if (byKind.fire && wetFoe.length >= 2) {
        var wc = this.centroid(wetFoe);
        b.deployCard(this.side, byKind.fire.card.id, wc.x / WORLD.w, wc.y / WORLD.h);
        return;
      }
      // 手里只有墨雨：高难度会花 1 墨重整手牌去找火计（与玩家同规则的换牌）
      if (byKind.rain && !byKind.fire && this.skill >= 6 && side.ink >= 6 && b.rng.chance(0.5)) {
        b.refresh(this.side);
        return;
      }
      if (byKind.rain && byKind.fire && foeUnits.length >= 3 && b.rng.chance(0.55)) {
        var rc = this.bestCluster(foeUnits, 90);
        if (rc && rc.count >= 3) {
          b.deployCard(this.side, byKind.rain.card.id, rc.x / WORLD.w, rc.y / WORLD.h);
          return;
        }
      }
      // 绊马索：对面骑兵多，或正在冲脸
      if (byKind.snare && foeUnits.length >= 2 && (this.dominantClass(foeUnits) === 'cav' || nearCore.length)) {
        var sc = this.bestCluster(foeUnits, 92);
        if (sc) {
          b.deployCard(this.side, byKind.snare.card.id, sc.x / WORLD.w, sc.y / WORLD.h);
          return;
        }
      }
      // 铁壁/鼓阵：加在自家部队最密处（没兵就加在门口）
      if ((byKind.wall || byKind.drum) && this.skill >= 4) {
        var allies = myUnits;
        var anchor = this.centroid(allies);
        var buffCard = byKind.wall && nearCore.length ? byKind.wall : (byKind.drum || byKind.wall);
        var bx = anchor ? anchor.x : myCore.x;
        var by = anchor ? anchor.y : myCore.y + (this.side === 'red' ? 60 : -60);
        var holdChance = nearCore.length ? 0.8 : 0.45;
        if (allies.length >= 2 && b.rng.chance(holdChance)) {
          b.deployCard(this.side, buffCard.card.id, bx / WORLD.w, by / WORLD.h);
          return;
        }
      }
      // 征兵令：救家 / 抢空点
      if (byKind.conscript) {
        if (nearCore.length) {
          var nc = this.centroid(nearCore);
          var nx2 = Math.max(0.06, Math.min(0.94, nc.x / WORLD.w));
          var ny2 = Math.max(0.08, Math.min(0.92, (nc.y + (this.side === 'red' ? 30 : -30)) / WORLD.h));
          b.deployCard(this.side, byKind.conscript.card.id, nx2, ny2);
          return;
        }
        if (this.skill >= 5) {
          var tnode = this.pickTargetNode(myUnits);
          if (tnode && tnode.owner !== this.side && b.rng.chance(0.4)) {
            b.deployCard(this.side, byKind.conscript.card.id, tnode.nx, tnode.ny);
            return;
          }
        }
      }
      // 兜底：范围伤害技卡砸人堆
      var aoe = byKind.rain || byKind.fire;
      if (aoe && foeUnits.length >= 3) {
        var cluster0 = this.bestCluster(foeUnits, aoe.card.skill.radius || 90);
        if (cluster0 && cluster0.count >= 3) {
          b.deployCard(this.side, aoe.card.id, cluster0.x / WORLD.w, cluster0.y / WORLD.h);
          return;
        }
      }
    }

    // 4) 塔卡：只在真的被压时起塔，避免浪费墨
    var towerPick = this.firstOfCat('tower', affordable);
    if (towerPick && this.skill >= 5 && threatened && b.rng.chance(0.45)) {
      var gx = threatened.x + b.rng.range(-14, 14);
      var gy = threatened.y + (this.side === 'red' ? -30 : 30);
      b.deployCard(this.side, towerPick.card.id, gx / WORLD.w, gy / WORLD.h);
      return;
    }

    // 5) 进攻
    var targetNode = this.pickTargetNode(myUnits);
    var unitPick = this.pickCard(this.dominantClass(foeUnits), affordable, true) || affordable[0];
    if (!targetNode) {
      // 所有据点都归我方：直接压城门
      var foeCore = foeSide.core;
      if (unitPick) {
        b.deployCard(this.side, unitPick.card.id,
          (foeCore.x + b.rng.range(-40, 40)) / WORLD.w,
          (foeCore.y + (this.side === 'red' ? 120 : -120)) / WORLD.h);
      }
      return;
    }
    if (unitPick.card.cat !== 'unit') {
      b.deployCard(this.side, unitPick.card.id, targetNode.x / WORLD.w, targetNode.y / WORLD.h);
      return;
    }

    var spread2 = Math.max(12, 130 - 12 * this.skill);
    var dropY = targetNode.y + (this.side === 'red' ? -58 : 58) + b.rng.range(-spread2 * 0.4, spread2 * 0.4);
    var dropX = targetNode.x + b.rng.range(-spread2, spread2);
    // 低难度常常把兵丢在自家门口，走上半张图才接敌
    if (this.skill <= 3 && b.rng.chance(0.45)) {
      dropX = myCore.x + b.rng.range(-60, 60);
      dropY = myCore.y + (this.side === 'red' ? -80 : 80);
    }
    // 绕后：高难度会把兵压到更靠近敌方城门的位置
    if (this.skill >= 7 && b.rng.chance(0.18 + 0.022 * this.skill)) {
      dropY = targetNode.y + (this.side === 'red' ? 46 : -46);
    }
    dropX = Math.max(30, Math.min(WORLD.w - 30, dropX));
    dropY = Math.max(50, Math.min(WORLD.h - 50, dropY));
    b.deployCard(this.side, unitPick.card.id, dropX / WORLD.w, dropY / WORLD.h);

    // 6) 高难度会在墨多时连下第二手，形成真正的双线压力
    if (this.skill >= 8 && side.ink >= 4 && b.rng.chance(0.18 + 0.05 * this.skill)) {
      var again = this.affordable(true);
      if (again.length) {
        var second = again[0];
        b.deployCard(this.side, second.card.id,
          (targetNode.x + b.rng.range(-70, 70)) / WORLD.w,
          (targetNode.y + (this.side === 'red' ? -34 : 34)) / WORLD.h);
      }
    }
  };

  Ai.prototype.pickCard = function (enemyCls, affordable, allowOther) {
    var counterCls = enemyCls ? Config.counterOf(enemyCls) : null;
    var pCounter = 0.12 + 0.088 * this.skill;
    if (counterCls && this.b.rng.chance(Math.min(0.97, pCounter))) {
      var c = this.clsCard(counterCls, affordable);
      if (c) return c;
    }
    var unit = this.firstOfCat('unit', affordable);
    if (unit) return unit;
    return allowOther ? affordable[0] : null;
  };

  Ai.prototype.frontNode = function () {
    var best = null, bestD = Infinity;
    for (var i = 0; i < this.b.nodes.length; i++) {
      var n = this.b.nodes[i];
      if (n.owner !== this.side) continue;
      var d = this.side === 'red' ? n.y : (WORLD.h - n.y);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  };

  Ai.prototype.pickTargetNode = function (myUnits) {
    var b = this.b;
    var foeSide = this.foe;
    var mine = this.side === 'red' ? 0 : WORLD.h;
    var best = null, bestScore = -Infinity;
    var pool = [];
    for (var i = 0; i < b.nodes.length; i++) {
      if (b.nodes[i].owner !== this.side) pool.push(b.nodes[i]);
    }
    // 低难度乱打：随机挑一个据点，不做集火
    if (this.skill <= 2) return pool.length ? b.rng.pick(pool) : null;
    for (var i2 = 0; i2 < b.nodes.length; i2++) {
      var n = b.nodes[i2];
      if (n.owner === this.side) continue;
      var d = Math.abs(n.y - mine);
      var score = 600 - d;
      if (n.owner === 'neutral') score += 90;
      if (n.type === 'attack') score += 40;
      if (n.type === 'central') score += 60;
      // 高难度更偏向“守军薄弱”的据点（含中立守军）
      if (this.skill >= 4) {
        var guard = 0;
        for (var f = 0; f < b.units.length; f++) {
          var u = b.units[f];
          if (u.dead) continue;
          if (u.side !== foeSide && u.side !== 'neutral') continue;
          if (dist2(u.x, u.y, n.x, n.y) < 130 * 130) guard += u.ink;
        }
        score -= guard * 6;
      }
      // 我方已有部队在附近则加分（顺势推进）
      for (var m = 0; m < myUnits.length; m++) {
        if (dist2(myUnits[m].x, myUnits[m].y, n.x, n.y) < 120 * 120) { score += 45; break; }
      }
      if (score > bestScore) { bestScore = score; best = n; }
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

  function create(battle, sideId, skill) {
    return new Ai(battle, sideId || 'red', skill);
  }

  return { create: create, Ai: Ai };
}));
