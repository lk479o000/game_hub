/*
 * 玩家机器人：用真实 Game API 打完整局，用来做「玩家视角审计」的量化基线。
 * 只调用与人类玩家相同的接口（recruit / deploy / moveUnit / castSkill / buyUpgrade），
 * 唯一例外是 typeOnly 机器人的「弃牌」直接置空手牌槽，用于单兵种对比实验。
 *
 * 机器人：
 *   greedy   —— 有钱就征兵、能合就合、能上阵就上阵、军功立刻升级
 *   saver    —— 攒钱：只在征兵费触底或金币 >= 3 倍费用时才征兵（检验「攒钱 vs 抽卡」）
 *   mergeOnly—— 只合不铺：除每路锚点外，只把兵牌叠到同兵同阶上（检验质量 vs 数量）
 *   type:xxx —— greedy 的变体，只保留单一兵种（检验是否存在最优兵种）
 */
'use strict';

var path = require('path');
var C = require(path.join(__dirname, '../../src/core/config.js'));
var Rules = require(path.join(__dirname, '../../src/core/rules.js'));
var GameMod = require(path.join(__dirname, '../../src/core/game.js'));

var B = C.LAYOUT.board;
var LANE_ORDER = [3, 2, 4, 1, 5, 0, 6];

function idx(lane, col) { return lane * B.cols + col; }
function inBounds(lane, col) { return lane >= 0 && lane < B.lanes && col >= 0 && col < B.cols; }

function maxCol(game, lane) {
  var m = -1;
  for (var c = 0; c < B.cols; c++) if (game.unlocked[idx(lane, c)]) m = c;
  return m;
}

function laneEnemies(game, lane) {
  var n = 0;
  for (var i = 0; i < game.enemies.length; i++) if (game.enemies[i].lane === lane && game.enemies[i].hp > 0) n++;
  return n;
}

function laneUnits(game, lane) {
  var n = 0;
  for (var c = 0; c < B.cols; c++) {
    var u = game.board[idx(lane, c)];
    if (u && !u.isFrag) n++;
  }
  return n;
}

// 找出可以叠上去的同兵同阶格
function findMergeCell(game, type, level) {
  var best = null;
  for (var lane = 0; lane < B.lanes; lane++) {
    for (var col = 0; col < B.cols; col++) {
      var u = game.board[idx(lane, col)];
      if (!u || u.isFrag || u.hero) continue;
      if (u.type !== type || u.level !== level) continue;
      if (level >= C.LEVELS.max) continue;
      // 优先敌人多的一路（合成后的战力更有用）；首领在的那一路额外加权
      var score = laneEnemies(game, lane) * 10 - col;
      if (game.boss && game.boss.hp > 0 && lane === game.boss.lane) score += 30;
      if (!best || score > best.score) best = { lane: lane, col: col, score: score };
    }
  }
  return best;
}

function findFragPartner(game, fragId) {
  var f = C.FRAGMENTS[fragId];
  if (!f || f.index !== 1) return null;
  for (var lane = 0; lane < B.lanes; lane++) {
    for (var col = 0; col < B.cols; col++) {
      var u = game.board[idx(lane, col)];
      if (!u || !u.isFrag) continue;
      var uf = C.FRAGMENTS[u.frag];
      if (uf && uf.hero === f.hero && uf.index === 0) return { lane: lane, col: col };
    }
  }
  return null;
}

function emptyCell(game, lane, col) {
  return inBounds(lane, col) && game.unlocked[idx(lane, col)] && !game.board[idx(lane, col)];
}

// 目标落点：近战/骑兵站最前一列，弓/枪靠后。
// 玩家会先守住「正在来敌」的路，再在同一路叠兵；没有来敌时才按中间优先铺路。
function desiredCell(game, type) {
  var base = C.UNITS[type];
  var threatened = [];
  for (var l = 0; l < B.lanes; l++) if (laneEnemies(game, l) > 0) threatened.push(l);
  if (!threatened.length) {
    // 场上没敌人时，玩家会按「下一波从哪条路来」提前布防
    var next = game.queue && game.queue[game.spawned];
    if (next && next.lane !== undefined) threatened.push(next.lane);
  }
  var lanes = threatened.length ? threatened : LANE_ORDER.slice();
  var bossLane = game.boss && game.boss.hp > 0 ? game.boss.lane : -1;
  lanes.sort(function (a, b) {
    var ua = laneUnits(game, a) + (a === bossLane ? -0.5 : 0);
    var ub = laneUnits(game, b) + (b === bossLane ? -0.5 : 0);
    if (ua !== ub) return ua - ub;
    var ea = laneEnemies(game, a), eb = laneEnemies(game, b);
    if (eb !== ea) return eb - ea;
    return LANE_ORDER.indexOf(a) - LANE_ORDER.indexOf(b);
  });
  for (var i = 0; i < lanes.length; i++) {
    var lane = lanes[i];
    var mc = maxCol(game, lane);
    if (mc < 0) continue;
    var prefCol = base.blocks ? mc : 0;
    // 长枪（2.1 格）站在刀盾后面一格：不挨打、还能戳到贴脸的敌人。
    // 之前机器人把枪也顶在最前排，等于放弃了它的射程——这是审计口径的修正，
    // 前/后两组用同一版机器人，所以对照仍然成立。
    if (base.blocks && base.range > 1.5 && mc > 0 && game.board[idx(lane, mc)] &&
        emptyCell(game, lane, mc - 1)) prefCol = mc - 1;
    if (emptyCell(game, lane, prefCol)) return { lane: lane, col: prefCol };
  }
  for (var l2 = 0; l2 < lanes.length; l2++) {
    for (var c = maxCol(game, lanes[l2]); c >= 0; c--) {
      if (emptyCell(game, lanes[l2], c)) return { lane: lanes[l2], col: c };
    }
  }
  return null;
}

function digTarget(game) {
  var best = null;
  for (var i = 0; i < LANE_ORDER.length; i++) {
    var lane = LANE_ORDER[i];
    var mc = maxCol(game, lane);
    var col = mc + 1;
    if (col >= B.cols) continue;
    if (!Rules.canDig(game.unlocked, lane, col, B.lanes, B.cols)) continue;
    var score = laneEnemies(game, lane) * 2 - col;
    if (!best || score > best.score) best = { lane: lane, col: col, score: score };
  }
  return best;
}

function boardUnitTypes(game) {
  var seen = {};
  for (var i = 0; i < game.board.length; i++) {
    var u = game.board[i];
    if (u && u.type) seen[u.type] = (seen[u.type] || 0) + 1;
  }
  return seen;
}

/* ---------------- 机器人 ---------------- */

function cx(col) { return B.x + col * B.cell + B.cell / 2; }

// 玩家会把同兵同阶的两个兵拖到一起：机器人也必须会，否则永远合不出高阶。
// 但只在「同一排」或「被拖走的那排暂时没敌人」时才合，避免为了合成把防线拉空。
function consolidate(game, meta) {
  var groups = {};
  for (var i = 0; i < game.board.length; i++) {
    var u = game.board[i];
    if (!u || u.isFrag || u.hero) continue;
    if (u.level >= C.LEVELS.max) continue;
    var k = u.type + ':' + u.level;
    if (!groups[k]) groups[k] = [];
    groups[k].push(i);
  }
  var keys = Object.keys(groups);
  for (var gi = 0; gi < keys.length; gi++) {
    var arr = groups[keys[gi]];
    if (arr.length < 2) continue;
    var pairs = [];
    for (var a = 0; a < arr.length; a++) {
      for (var b = a + 1; b < arr.length; b++) {
        var la = Math.floor(arr[a] / B.cols), lb = Math.floor(arr[b] / B.cols);
        var sameLane = la === lb;
        var safe = laneEnemies(game, la) === 0 || laneUnits(game, la) >= 2;
        if (!sameLane && !safe) continue;
        pairs.push({ dst: arr[a], src: arr[b], score: (sameLane ? 100 : 0) + laneEnemies(game, lb) * 10 - (arr[a] % B.cols) });
      }
    }
    if (!pairs.length) continue;
    pairs.sort(function (x, y) { return y.score - x.score; });
    var pr = pairs[0];
    var r = game.moveUnit(Math.floor(pr.src / B.cols), pr.src % B.cols, Math.floor(pr.dst / B.cols), pr.dst % B.cols);
    if (r.ok && r.kind === 'merge') meta.merges += 1;
  }
}

// 玩家看到红圈会把兵拖走：首领蓄力时把危险格里的兵向左挪
function dodgeStomp(game, meta) {
  var boss = game.boss;
  if (!boss || !boss.stompWarn) return;
  var radius = C.ENEMIES.boss.stomp.radius * B.cell;
  for (var lane = boss.lane - 1; lane <= boss.lane + 1; lane++) {
    if (lane < 0 || lane >= B.lanes) continue;
    for (var col = 0; col < B.cols; col++) {
      var u = game.board[idx(lane, col)];
      if (!u || u.isFrag) continue;
      if (Math.abs(cx(col) - boss.x) > radius) continue;
      for (var c2 = col - 1; c2 >= 0; c2--) {
        if (Math.abs(cx(c2) - boss.x) <= radius) continue;
        if (!game.unlocked[idx(lane, c2)] || game.board[idx(lane, c2)]) continue;
        var r = game.moveUnit(lane, col, lane, c2);
        if (r.ok) meta.dodges = (meta.dodges || 0) + 1;
        break;
      }
    }
  }
}


function makeBot(kind) {
  var typeOnly = null;
  var banned = null;
  if (kind.indexOf('type:') === 0) {
    typeOnly = kind.slice(5);
    kind = 'greedy';
  } else if (kind.indexOf('ban:') === 0) {
    banned = kind.slice(4);
    kind = 'greedy';
  }
  var mode = kind;

  function allowType(t) { return (!typeOnly || t === typeOnly) && t !== banned; }

  function discardOther(game) {
    if (!typeOnly && !banned) return;
    for (var i = 0; i < game.tray.length; i++) {
      var p = game.tray[i];
      if (p && p.kind === 'unit' && !allowType(p.type)) game.tray[i] = null;
    }
  }

  function recruitPolicy(game) {
    var cost = game.recruitCost();
    var free = game.freeSlot();
    if (free < 0) return;
    if (mode === 'saver') {
      // 攒钱派：只在费用触底（<=12）或金币够抽三次时才抽
      if (cost > C.ECON.recruitMin && game.gold < cost * 3) return;
      if (game.gold < cost) return;
      game.recruit();
      return;
    }
    if (game.gold < cost) return;
    game.recruit();
    if (game.gold >= cost + C.ECON.recruitStep) game.recruit();
  }

  function upgradePolicy(game, meta) {
    // 军功是稀缺资源，顺序就是机器人的「构筑偏好」：
    // 先通用伤害，再给弓点一条箭术（第九轮新增的第 4 条升级），最后攻速/城防。
    var order = ['blade', 'archery', 'drill', 'wall'];
    if (game.baseHp <= 3) order = ['wall', 'blade', 'archery', 'drill'];
    for (var i = 0; i < order.length; i++) {
      var info = game.upgradeInfo(order[i]);
      if (!info || info.level >= info.max) continue;
      if (game.merit >= info.cost) {
        var r = game.buyUpgrade(order[i]);
        if (r.ok) meta.upgrades += 1;
      }
    }
  }

  function skillPolicy(game, meta) {
    var alive = 0;
    for (var i = 0; i < game.enemies.length; i++) if (game.enemies[i].hp > 0) alive++;
    var need = mode === 'saver' ? 5 : 3;
    if (alive >= need && game.skillCd <= 0) {
      var r = game.castSkill();
      if (r.ok) meta.skillUses += 1;
    }
  }

  function playTray(game, meta) {
    discardOther(game);
    var placed = true;
    var guard = 0;
    while (placed && guard++ < 12) {
      placed = false;
      for (var i = 0; i < game.tray.length; i++) {
        var p = game.tray[i];
        if (!p) continue;

        if (p.kind === 'shovel') {
          var d = digTarget(game);
          if (d) {
            var dr = game.deploy(i, d.lane, d.col);
            if (dr.ok) { meta.digs += 1; placed = true; break; }
          }
          continue;
        }

        if (p.kind === 'frag') {
          var partner = findFragPartner(game, p.frag);
          if (partner) {
            var fr = game.deploy(i, partner.lane, partner.col);
            if (fr.ok) { meta.heroes += (fr.kind === 'hero' ? 1 : 0); placed = true; break; }
          }
          if (mode === 'mergeOnly') continue;
          var cell = desiredCell(game, 'blade');
          if (cell) {
            var rr = game.deploy(i, cell.lane, cell.col);
            if (rr.ok) { placed = true; break; }
          }
          continue;
        }

        var merge = findMergeCell(game, p.type, p.level);
        if (merge) {
          var mr = game.deploy(i, merge.lane, merge.col);
          if (mr.ok) { meta.merges += 1; placed = true; break; }
        }
        if (mode === 'mergeOnly') {
          // 只合不铺：每路最多一个锚点，且只补空路
          if (!allowType(p.type)) { game.tray[i] = null; placed = true; break; }
          var anchors = boardUnitTypes(game);
          var total = 0;
          for (var k in anchors) total += anchors[k];
          if (total >= B.lanes) continue;
          var laneEmpty = false, target = null;
          for (var ln = 0; ln < B.lanes; ln++) {
            if (laneUnits(game, ln) === 0) { laneEmpty = true; target = ln; break; }
          }
          if (!laneEmpty) continue;
          var colA = maxCol(game, target);
          if (colA >= 0 && emptyCell(game, target, colA)) {
            var ar = game.deploy(i, target, colA);
            if (ar.ok) { placed = true; break; }
          }
          continue;
        }
        if (!allowType(p.type)) { game.tray[i] = null; placed = true; break; }
        var tgt = desiredCell(game, p.type);
        if (!tgt) continue;
        var pr = game.deploy(i, tgt.lane, tgt.col);
        if (pr.ok) { meta.deploys += 1; placed = true; break; }
      }
    }
  }

  return {
    name: mode + (typeOnly ? ':' + typeOnly : '') + (banned ? ':no-' + banned : ''),
    step: function (game, meta) {
      recruitPolicy(game);
      playTray(game, meta);
      consolidate(game, meta);
      upgradePolicy(game, meta);
      skillPolicy(game, meta);
      dodgeStomp(game, meta);
    }
  };
}

/* ---------------- 跑一局 ---------------- */

function runOne(kind, seed, opts) {
  opts = opts || {};
  var dt = opts.dt || 1 / 30;
  var maxT = opts.maxT || 900;
  var game = new GameMod.Game({ seed: seed });
  var bot = makeBot(kind);
  var meta = { merges: 0, digs: 0, deploys: 0, upgrades: 0, skillUses: 0, heroes: 0 };
  var trace = {
    firstKillT: null, firstMergeT: null, firstDeployT: null, firstDigT: null,
    firstUpgradeT: null, firstSkillT: null,
    goldAt: {}, unitsAt: {}, rejects: {},
    costPaid: [], leaks: 0, stomps: 0, firstWaveClearT: null, blockedT: 0,
    frags: 0, shovels: 0, bossSpawnT: null, bossDownT: null, summons: 0,
    maxCol: 1, maxLevel: 1, traySum: 0, traySamples: 0, skillUses: 0, upgrades: 0,
    draws: {}, mergesByLevel: {}, chargeHits: 0, chargeEvents: 0,
    elites: 0, eliteKills: 0, eliteReward: 0,
    dmgByAnim: { slash: 0, thrust: 0, shoot: 0, charge: 0 }, dmgByType: {}
  };
  var waveLog = [];
  var curWave = null;
  var lastWaveId = -1;
  var acc = 0;
  var stepDecide = 0.2;

  function note(track, t) {
    if (trace[track] === null) trace[track] = Math.round(t * 10) / 10;
  }

  while (game.phase === 'battle' && game.elapsed < maxT) {
    if (game.wave.id !== lastWaveId) {
      lastWaveId = game.wave.id;
      curWave = {
        id: game.wave.id, title: game.wave.title, start: game.elapsed, hpBefore: game.baseHp,
        cleared: false, firstSpawnT: game.queue.length ? game.queue[0].t : null, firstAtk: null,
        lastSpawnT: game.queue.length ? game.queue[game.queue.length - 1].t : null,
        spawnCount: game.queue.length, lastDeath: null
      };
      waveLog.push(curWave);
    }
    acc += dt;
    if (acc >= stepDecide) {
      acc = 0;
      var beforeEvents = game.events.length;
      bot.step(game, meta);
      // 统计玩家操作触发的拒收
      for (var ei = beforeEvents; ei < game.events.length; ei++) {
        var ev = game.events[ei];
        if (ev.type === 'reject') trace.rejects[ev.text] = (trace.rejects[ev.text] || 0) + 1;
      }
    }
    // 手牌满且有钱：抽不了牌的空转时间（玩家会感到「卡住」）
    if (game.freeSlot() < 0 && game.gold >= game.recruitCost()) trace.blockedT += dt;
    trace.traySum += game.tray.filter(function (p) { return !!p; }).length;
    trace.traySamples += 1;

    game.tick(dt);
    for (var bi0 = 0; bi0 < game.board.length; bi0++) {
      var u0 = game.board[bi0];
      if (u0 && !u0.isFrag && !u0.hero && u0.level > trace.maxLevel) trace.maxLevel = u0.level;
    }
    if (game.boss) {
      if (trace.bossMinHp === undefined || game.boss.hp < trace.bossMinHp) trace.bossMinHp = Math.round(game.boss.hp);
      trace.bossMaxHp = game.boss.maxHp;
    }

    // 事件统计
    var evs = game.events;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'enemyDead') {
        note('firstKillT', game.elapsed);
        if (curWave) curWave.lastDeath = Math.round((game.elapsed - curWave.start) * 10) / 10;
      }
      else if (e.type === 'dmg') {
        // 按来源统计真实伤害（含贯穿/反击），比 unitAttack 事件更准
        var src = e.tag === 'thorns' ? 'thorns' : (e.by || 'none');
        trace.dmgByType[src] = (trace.dmgByType[src] || 0) + (e.value || 0);
      }
      else if (e.type === 'unitAttack') {
        // 伤害构成：按攻击动作归类（slash=刀 / thrust=枪 / shoot=弓 / charge=骑）。
        // 注意 e.dmg 是本次主目标的伤害；骑兵冲锋时已含 2.4 倍与击退，
        // 但贯穿身后目标的 70% 额外伤害不在事件里（偏低估近战占比 <2%）。
        var an = e.anim || 'slash';
        trace.dmgByAnim[an] = (trace.dmgByAnim[an] || 0) + (e.dmg || 0);
        if (curWave && curWave.firstAtk === null) {
          curWave.firstAtk = Math.round((game.elapsed - curWave.start) * 10) / 10;
        }
      }
      else if (e.type === 'merge') {
        note('firstMergeT', game.elapsed);
        trace.mergesByLevel[e.level] = (trace.mergesByLevel[e.level] || 0) + 1;
      }
      else if (e.type === 'charge') trace.chargeEvents += 1;
      else if (e.type === 'chargeHit') trace.chargeHits += (e.count || 1);
      else if (e.type === 'place') note('firstDeployT', game.elapsed);
      else if (e.type === 'dig') {
        note('firstDigT', game.elapsed);
        if (e.col > trace.maxCol) trace.maxCol = e.col;
      }
      else if (e.type === 'upgrade') { note('firstUpgradeT', game.elapsed); trace.upgrades += 1; }
      else if (e.type === 'skill') { note('firstSkillT', game.elapsed); trace.skillUses += 1; }
      else if (e.type === 'baseHit') trace.leaks += e.hearts || 1;
      else if (e.type === 'stomp') trace.stomps += 1;
      else if (e.type === 'summon') trace.summons += 1;
      else if (e.type === 'bossSpawn') trace.bossSpawnT = Math.round(game.elapsed * 10) / 10;
      else if (e.type === 'eliteSpawn') trace.elites += 1;
      else if (e.type === 'eliteDown') { trace.eliteKills += 1; trace.eliteReward += (e.merit || 0); }
      else if (e.type === 'bossDown') trace.bossDownT = Math.round(game.elapsed * 10) / 10;
      else if (e.type === 'recruit') {
        trace.costPaid.push(e.cost);
        if (e.piece && e.piece.kind === 'frag') trace.frags += 1;
        if (e.piece && e.piece.kind === 'shovel') trace.shovels += 1;
        if (e.piece && e.piece.kind === 'unit') {
          var d = trace.draws[e.piece.type] || (trace.draws[e.piece.type] = { pieces: 0, eq: 0 });
          d.pieces += 1;
          d.eq += Math.pow(2, e.piece.level - 1);
        }
      }
      else if (e.type === 'heroForm') trace.heroFormed = (trace.heroFormed || 0) + 1;
      else if (e.type === 'waveClear') {
        if (trace.firstWaveClearT === null) trace.firstWaveClearT = Math.round(game.elapsed * 10) / 10;
        if (curWave && curWave.id === e.wave) {
          curWave.cleared = true; curWave.end = game.elapsed;
          curWave.dur = Math.round((game.elapsed - curWave.start) * 10) / 10;
          curWave.hpAfter = game.baseHp;
        }
      }
    }
    game.events.length = 0;

    // 时间采样
    var sec = Math.floor(game.elapsed);
    if (sec % 10 === 0 && trace.goldAt[sec] === undefined) {
      trace.goldAt[sec] = game.gold;
      var alive = 0;
      for (var bi = 0; bi < game.board.length; bi++) if (game.board[bi] && !game.board[bi].isFrag) alive++;
      trace.unitsAt[sec] = alive;
    }
  }

  var last = waveLog[waveLog.length - 1];
  if (last && !last.cleared) {
    last.end = game.elapsed;
    last.dur = Math.round((game.elapsed - last.start) * 10) / 10;
    last.hpAfter = game.baseHp;
    last.failed = true;
  }

  var costs = trace.costPaid;
  var avgCost = costs.length ? costs.reduce(function (a, b) { return a + b; }, 0) / costs.length : 0;

  return {
    bot: bot.name, seed: seed,
    won: game.phase === 'won',
    elapsed: Math.round(game.elapsed * 10) / 10,
    wavesCleared: game.wavesCleared,
    failWave: game.phase === 'won' ? null : game.wave.id,
    baseHp: game.baseHp,
    score: game.score,
    rating: game.rating ? game.rating.key : null,
    kills: game.kills,
    deaths: game.deaths,
    recruits: game.recruitCount,
    avgCost: Math.round(avgCost * 10) / 10,
    minCost: costs.length ? Math.min.apply(null, costs) : 0,
    maxCost: costs.length ? Math.max.apply(null, costs) : 0,
    blockedT: Math.round(trace.blockedT * 10) / 10,
    trayAvg: Math.round(trace.traySum / Math.max(1, trace.traySamples) * 100) / 100,
    maxCol: trace.maxCol, maxLevel: trace.maxLevel || 1, dodges: meta.dodges || 0,
    frags: trace.frags, shovels: trace.shovels,
    draws: trace.draws, mergesByLevel: trace.mergesByLevel,
    chargeEvents: trace.chargeEvents, chargeHits: trace.chargeHits,
    dmgByAnim: trace.dmgByAnim, dmgByType: trace.dmgByType,
    drawEqTotal: (function () { var n = 0; for (var k in trace.draws) n += trace.draws[k].eq; return n; })(),
    drawEqMax: (function () { var m = 0; for (var k in trace.draws) m = Math.max(m, trace.draws[k].eq); return m; })(),
    bossSpawnT: trace.bossSpawnT, bossDownT: trace.bossDownT,
    elites: trace.elites, eliteKills: trace.eliteKills, eliteReward: trace.eliteReward,
    bossMinHp: trace.bossMinHp === undefined ? null : trace.bossMinHp,
    bossMaxHp: trace.bossMaxHp || null,
    stomps: trace.stomps, summons: trace.summons, leaks: trace.leaks,
    goldLeft: game.gold,
    meritLeft: game.merit,
    passive: { blade: game.passive.blade, drill: game.passive.drill, wall: game.passive.wall, archery: game.passive.archery || 0 },
    meta: meta,
    trace: trace,
    waves: waveLog
  };
}

module.exports = { runOne: runOne, makeBot: makeBot };
