/* 纯规则：属性计算、合成判定、波次排程、计分评级 —— 不依赖渲染，可 headless 测试 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'));
  } else {
    root.BMD = root.BMD || {};
    root.BMD.Rules = factory(root.BMD.Config);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  // 被动加成：三路升级的累计等级
  function passiveFactor(passive) {
    passive = passive || {};
    return {
      dmg: 1 + 0.15 * (passive.blade || 0),
      rate: 1 + 0.12 * (passive.drill || 0),
      wall: passive.wall || 0
    };
  }

  function unitStats(typeKey, level, passive, rarity) {
    var base = C.UNITS[typeKey];
    var i = Math.max(0, Math.min(C.LEVELS.max - 1, (level || 1) - 1));
    var f = passiveFactor(passive);
    var r = C.RARITY[rarity || 0] || C.RARITY[0];
    var rate = base.rate * C.LEVELS.rateMult[i] * f.rate;
    return {
      type: typeKey,
      glyph: base.glyph,
      level: level,
      rarity: rarity || 0,
      maxHp: Math.round(base.hp * C.LEVELS.hpMult[i] * r.mult),
      dmg: base.dmg * C.LEVELS.dmgMult[i] * f.dmg * r.mult,
      rate: rate,
      interval: 1 / rate,
      range: base.range,
      role: base.role,
      blocks: base.blocks,
      anim: base.anim,
      accent: base.accent
    };
  }

  /*
   * 合成的稀有度规则（确定性，方便玩家算、也方便测试）：
   *   同稀有度合成 → 提纯一档（白+白=绿，绿+绿=蓝，蓝+蓝=橙，橙+橙=橙）
   *   不同稀有度合成 → 取高者（白+蓝=蓝，不额外提纯）
   * 这样「要不要把两张蓝牌拿去合一张橙牌」是一个真实取舍，而不是纯随机。
   */
  function mergeRarity(a, b) {
    var max = C.RARITY.length - 1;
    a = a || 0;
    b = b || 0;
    if (a === b) return Math.min(max, a + 1);
    return Math.max(a, b);
  }

  function heroStats(heroKey, passive) {
    var h = C.HEROES[heroKey];
    var s = unitStats(h.type, C.LEVELS.max, passive);
    return {
      type: h.type,
      glyph: h.chars.join(''),
      hero: heroKey,
      name: h.name,
      level: C.LEVELS.max,
      maxHp: Math.round(s.maxHp * h.hpMult),
      dmg: s.dmg * h.dmgMult,
      rate: s.rate,
      interval: s.interval,
      range: h.range || s.range,
      role: h.role || s.role,
      desc: h.desc || '',
      knock: h.knock || 0,
      aura: h.aura || null,
      summon: h.summon || null,
      blocks: s.blocks,
      anim: s.anim,
      accent: h.color,
      skill: h.skill
    };
  }

  function canMergeUnit(a, b) {
    if (!a || !b) return false;
    if (a.hero || b.hero) return false;
    if (a.frag !== undefined || b.frag !== undefined) return false;
    if (a.type !== b.type) return false;
    if (a.level !== b.level) return false;
    return a.level < C.LEVELS.max;
  }

  // 碎片合体：已落格的是左字，新拖入的是右字；顺序反了则拒绝
  function fragmentMerge(a, b) {
    if (!a || !b) return null;
    if (a.frag === undefined || b.frag === undefined) return null;
    var fa = C.FRAGMENTS[a.frag], fb = C.FRAGMENTS[b.frag];
    if (!fa || !fb) return null;
    if (fa.hero !== fb.hero) return null;
    // 左字 + 右字，谁在上/谁被拖过去都算：
    // 玩家会按「张 → 飞」的阅读顺序把左字拖到右字上，旧版只认「右下左上」，于是变成换位。
    var pair = (fa.index === 0 && fb.index === 1) || (fa.index === 1 && fb.index === 0);
    if (!pair) return { error: 'pair' };
    return { hero: fa.hero };
  }

  function cellIndex(lane, col, cols) { return lane * cols + col; }

  // 铲子开格：必须与已解锁格上下左右相邻
  function canDig(unlocked, lane, col, lanes, cols) {
    if (unlocked[cellIndex(lane, col, cols)]) return false;
    var dirs = [[0, -1], [0, 1], [-1, 0], [1, 0]];
    for (var i = 0; i < dirs.length; i++) {
      var l = lane + dirs[i][0], c = col + dirs[i][1];
      if (l < 0 || l >= lanes || c < 0 || c >= cols) continue;
      if (unlocked[cellIndex(l, c, cols)]) return true;
    }
    return false;
  }

  /*
   * 波次排程：确定性生成 [{t, lane, kind}]。
   * 规则：按剩余数量加权抽取兵种；开局前 leadMelee 个只出近战；
   * 同一路不连续刷同一条线（多路时），避免单路堆叠过陡。
   * wave.stack：同列推进的概率（敌人成串压上）；wave.pack：一次刷 2~3 人的小队概率。
   */
  function buildWaveQueue(wave, rng) {
    var out = [];
    var remaining = wave.plan.map(function (p) {
      return { kind: p.kind, left: p.count, last: !!p.last, lanes: p.lanes || null };
    });
    var lanes = wave.lanes && wave.lanes.length ? wave.lanes : [3];
    var recent = {};
    lanes.forEach(function (l) { recent[l] = 0; });
    var t = wave.firstDelay;
    var lastLane = -1;
    var spawned = 0;
    var leadMelee = wave.leadMelee === undefined ? 2 : wave.leadMelee;
    var stack = wave.stack === undefined ? 0 : wave.stack;
    var pack = wave.pack === undefined ? 0 : wave.pack;
    var guard = 0;

    while (guard++ < 500) {
      var pool = remaining.filter(function (p) { return p.left > 0; });
      if (!pool.length) break;
      // plan 里标了 last 的条目（精英督军）压到最后一个出场：
      // 玩家先清杂兵、再把火力并到一条路，精英才不是「混在小怪里的一坨血」。
      var regular = pool.filter(function (p) { return !p.last; });
      if (regular.length) pool = regular;
      var pairs = [];
      for (var i = 0; i < pool.length; i++) {
        var p = pool[i];
        var isRanged = C.ENEMIES[p.kind].ranged;
        if (spawned < leadMelee && isRanged && pool.length > 1) continue;
        pairs.push([p, p.left]);
      }
      if (!pairs.length) pairs.push([pool[0], pool[0].left]);
      var chosen = rng.weighted(pairs);
      chosen.left -= 1;

      // 单条目可以指定自己的出场路（督军走最外侧两路），否则跟随整波的 lanes
      var ownLanes = chosen.lanes && chosen.lanes.length ? chosen.lanes : null;
      var entryLanes = ownLanes || lanes;
      var candidates = entryLanes.length > 1 ? entryLanes.filter(function (l) { return l !== lastLane; }) : entryLanes;
      if (!candidates.length) candidates = entryLanes;
      var wpairs = candidates.map(function (l) { return [l, 1 / (1 + (recent[l] || 0) * 1.4)]; });
      // wave.stack：0 = 尽量摊开（弓的窗口），1 = 尽量同列推进（近战/骑兵的窗口）。
      // 列推进让敌人成串压上，轻骑的贯穿（身后 4 名）与整列击退才有用武之地。
      var lane;
      if (!ownLanes && stack > 0 && lastLane >= 0 && rng.next() < stack) lane = lastLane;
      else lane = entryLanes.length > 1 ? rng.weighted(wpairs) : entryLanes[0];

      // wave.pack：偶尔来一小队（同路 2~3 人、间隔 0.32s）同时压上。
      // 这才是真正意义上的「一列推进」：同时到位，轻骑一冲能贯穿整串。
      var group = 1;
      if (pack > 0 && chosen.left > 0 && rng.next() < pack) {
        group = 2 + (chosen.left > 1 && rng.next() < 0.35 ? 1 : 0);
        chosen.left -= group - 1;
      }
      for (var g = 0; g < group; g++) out.push({ t: t + g * 0.32, lane: lane, kind: chosen.kind });

      recent[lane] += group;
      lastLane = lane;
      spawned += group;
      t += rng.range(wave.gap[0], wave.gap[1]);
    }
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  }

  function planCount(wave) {
    var n = 0;
    (wave.plan || []).forEach(function (p) { n += p.count; });
    return n;
  }

  // 波次"血压"：敌人总有效血量，用来验证难度不是线性递增
  function wavePressure(wave) {
    var enemyHp = 0, bossHp = 0;
    (wave.plan || []).forEach(function (p) {
      enemyHp += C.ENEMIES[p.kind].hp * p.count;
    });
    if (wave.boss) bossHp = C.ENEMIES.boss.hp;
    var adds = wave.bossAdds ? C.ENEMIES[wave.bossAdds.kind].hp * wave.bossAdds.count * 6 : 0;
    return (enemyHp + bossHp + adds) * (wave.scale || 1);
  }

  function computeScore(s) {
    var timeBonus = Math.max(0, 360 - (s.elapsed || 0)) * 3;
    var waveBonus = (s.wavesCleared || 0) * 300;
    var hpBonus = Math.max(0, s.baseHp || 0) * 150;
    var killBonus = (s.kills || 0) * 10;
    var goldBonus = Math.round((s.gold || 0) * 0.8);
    var mult = s.won ? 1 : 0.6;
    return Math.round((timeBonus + waveBonus + hpBonus + killBonus + goldBonus) * mult);
  }

  function ratingFor(score) {
    for (var i = 0; i < C.RATING.length; i++) {
      if (score >= C.RATING[i].min) return C.RATING[i];
    }
    return C.RATING[C.RATING.length - 1];
  }

  // 评级顺序：数字越小越好
  function ratingRank(key) {
    for (var i = 0; i < C.RATING.length; i++) if (C.RATING[i].key === key) return i;
    return C.RATING.length;
  }

  return {
    passiveFactor: passiveFactor,
    unitStats: unitStats,
    heroStats: heroStats,
    canMergeUnit: canMergeUnit,
    mergeRarity: mergeRarity,
    fragmentMerge: fragmentMerge,
    cellIndex: cellIndex,
    canDig: canDig,
    buildWaveQueue: buildWaveQueue,
    planCount: planCount,
    wavePressure: wavePressure,
    computeScore: computeScore,
    ratingFor: ratingFor,
    ratingRank: ratingRank
  };
});
