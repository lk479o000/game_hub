/*
 * 局内 —— 守塔对战（规则源：docs/reference/）
 * - 双方阿斗血量；沿道自动出怪；无「出兵」按钮
 * - 士兵只布己方 1_0 / 对方 1_1；先失守者负
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./config.js'), require('./rng.js'), require('./rules.js'), require('./maps.js'),
      require('./boss_skills.js')
    );
  } else {
    root.BD = root.BD || {};
    root.BD.Game = factory(root.BD.Config, root.BD.Rng, root.BD.Rules, root.BD.Maps, root.BD.BossSkills);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, Rng, R, Maps, Boss) {
  'use strict';

  var B = C.LAYOUT.board;

  function Game(opts) {
    opts = opts || {};
    this.seed = (opts.seed === undefined ? (Date.now() % 2147483647) : opts.seed) >>> 0;
    this.mode = opts.mode || 'solo';
    this.mapId = opts.mapId || C.LAYOUT.mapId || 'julu';
    this.uid = 1;
    this.events = [];
    this.reset();
  }

  Game.prototype.reset = function () {
    this.rng = Rng.create(this.seed);
    this.map = Maps.get(this.mapId);
    B.cols = this.map.cols;
    B.rows = this.map.rows;
    var CELLS = B.cols * B.rows;

    this.events = [];
    this.phase = 'battle';
    this.elapsed = 0;
    this.waveIndex = 0;
    this.wave = C.WAVES[0];
    this.wavePhase = 'intro';
    this.introT = 0;
    this.clearT = 0;
    this.waveT = 0;
    this.spawnAcc = 0;
    this.wavesCleared = 0;
    this.playerHp = C.BASE.hp;
    this.enemyHp = this.mode === 'endless' ? 9999 : C.BASE.hp;
    this.playerMax = C.BASE.maxHp;
    this.enemyMax = this.mode === 'endless' ? 9999 : C.BASE.maxHp;
    this.gold = C.ECON.startGold;
    this.enemyGold = Math.round(C.ECON.startGold * C.AI.goldMult);
    this.kills = 0;
    this.recruitCount = 0;
    this.enemyRecruitCount = 0;
    this.board = [];
    this.unlockedEmpty = [];
    this.tray = [];
    this.enemyTray = [];
    this.enemies = []; // 路上的出怪（双方都有）
    this.enemySeq = 1;
    this.props = {
      active: [C.PROP_LOADOUT[0], C.PROP_LOADOUT[1]],
      passive: [C.PROP_LOADOUT[2], C.PROP_LOADOUT[3]],
      cd: {},
      uses: {}
    };
    var pi, pk;
    for (pi = 0; pi < C.PROP_LOADOUT.length; pi++) {
      pk = C.PROP_LOADOUT[pi];
      this.props.cd[pk] = 0;
      this.props.uses[pk] = 2;
    }
    this.buffs = { atkMult: 1, atkT: 0, rangeAdd: 0, slowEnemy: 1, fogT: 0 };
    this.demolished = [];
    // reference/12：随机一条出兵策略
    var ni = C.SPAWN.ni;
    this.spawnOs = ni[this.rng.int(0, ni.length - 1)].slice();
    this.waveSpawnLeft = 0;
    this._applyPassives();
    this.won = false;
    this.lostCause = null;
    this.score = 0;
    this.rating = null;
    this.hint = null;
    this.paused = false;
    this.pvpMirror = [];

    var i;
    for (i = 0; i < CELLS; i++) {
      this.board.push(null);
      this.unlockedEmpty.push(false);
      this.demolished.push(false);
    }
    for (i = 0; i < C.LAYOUT.tray.count; i++) {
      this.tray.push(null);
      this.enemyTray.push(null);
    }
    this._startWave(0);
    return this;
  };

  Game.prototype.restart = function (seed, mode) {
    if (seed !== undefined) this.seed = seed >>> 0;
    if (mode) this.mode = mode;
    this.uid = 1;
    this.events = [];
    return this.reset();
  };

  Game.prototype._emit = function (ev) {
    ev.t = this.elapsed;
    this.events.push(ev);
    return ev;
  };

  Game.prototype._piece = function (kind, type, level) {
    var isGen = !!(C.GENERALS && C.GENERALS[type]);
    return {
      uid: this.uid++,
      kind: isGen ? 'general' : (kind || 'unit'),
      type: type,
      level: level || 1,
      side: 'player'
    };
  };

  Game.prototype._drawRecruitType = function (side) {
    var weights = C.DRAW_WEIGHTS.slice();
    var pass = this.props.passive || [];
    var bias = 1;
    for (var i = 0; i < pass.length; i++) {
      var p = C.PROPS[pass[i]];
      if (p && p.effect === 'generalBias') bias = p.mult || 2;
    }
    if (C.GENERAL_ENABLED) {
      var gkeys = Object.keys(C.GENERALS || {});
      for (var g = 0; g < gkeys.length; g++) {
        weights.push([gkeys[g], (C.GENERAL_BASE_WEIGHT || 2) * bias]);
      }
    }
    return this.rng.weighted(weights);
  };

  Game.prototype._applyPassives = function () {
    this.buffs.rangeAdd = 0;
    this.buffs.slowEnemy = 1;
    this.buffs.foeAtkMult = 1;
    this.buffs.bossFail = null;
    this.buffs.meteorNear = 0;
    this.buffs.goldDig = 0;
    this.buffs.autoShovelEvery = 0;
    if (!this._autoShovelT) this._autoShovelT = 0;
    var pass = this.props.passive || [];
    var atkBase = 1;
    for (var i = 0; i < pass.length; i++) {
      var p = C.PROPS[pass[i]];
      if (!p) continue;
      if (p.effect === 'bonusRange') this.buffs.rangeAdd += p.add || 0;
      if (p.effect === 'slowEnemy') this.buffs.slowEnemy = p.mult || 1;
      if (p.effect === 'globalAtk') atkBase *= (p.mult || 1.1);
      if (p.effect === 'bothAtk') {
        atkBase *= (p.self || 1.5);
        this.buffs.foeAtkMult = p.foe || 1.3;
      }
      if (p.effect === 'bossFail') this.buffs.bossFail = { chance: p.chance || 0.5, reflect: p.reflect || 0.15 };
      if (p.effect === 'meteorNearVip') this.buffs.meteorNear = p.near || 2;
      if (p.effect === 'goldDig') this.buffs.goldDig = p.amount || 5;
      if (p.effect === 'autoShovel') this.buffs.autoShovelEvery = p.every || 60;
    }
    // 不覆盖限时攻速符
    if (!(this.buffs.atkT > 0)) this.buffs.atkMult = atkBase;
  };

  Game.prototype._canPlace = function (col, row, piece) {
    var code = this.map.codeAt(col, row);
    if (!piece) {
      return this.map.canBuild(col, row, this.unlockedEmpty[R.idx(col, row)]);
    }
    var check = R.canPlacePiece(piece.side || 'player', piece.type, code);
    if (!check.ok) {
      this.hint = check.reason;
      return false;
    }
    if (this.demolished && this.demolished[R.idx(col, row)]) {
      this.hint = '不是可扩展格子';
      return false;
    }
    // 士兵格直接可放；农民落在 2_* 开荒格也允许（参考）
    if (piece.type === 'farm' && (code === '2_0' || code === '2_1')) return true;
    if (Maps.isBuild(code)) return true;
    if (Maps.isEmpty(code) && this.unlockedEmpty[R.idx(col, row)]) return true;
    return false;
  };

  Game.prototype._ciForWave = function (idx) {
    var ci = C.SPAWN.ci;
    if (idx < ci.length) return ci[idx];
    return ci[ci.length - 1] + 2 * (idx - ci.length + 1);
  };

  Game.prototype._startWave = function (idx) {
    this.waveIndex = idx;
    this.wave = C.WAVES[Math.min(idx, C.WAVES.length - 1)];
    this.wavePhase = 'intro';
    this.introT = 0;
    this.waveT = 0;
    this.spawnAcc = 0;
    this.waveSpawnLeft = this._ciForWave(idx);
    this._emit({
      type: 'waveStart', wave: this.wave.id, title: this.wave.title,
      map: this.map.name, quota: this.waveSpawnLeft, os: this.spawnOs[Math.min(idx, this.spawnOs.length - 1)]
    });
  };

  Game.prototype.recruit = function (side) {
    side = side || 'player';
    var isP = side === 'player';
    // 对齐 reference/03：价 = base + 2*次数
    var cost = R.recruitCostRef(isP ? this.recruitCount : this.enemyRecruitCount);
    var gold = isP ? this.gold : this.enemyGold;
    if (gold < cost) {
      if (isP) this.hint = '馒头不足';
      return false;
    }
    var tray = isP ? this.tray : this.enemyTray;
    var empties = [];
    for (var i = 0; i < tray.length; i++) if (!tray[i]) empties.push(i);
    if (!empties.length) {
      if (isP) this.hint = '征召栏已满';
      return false;
    }
    if (isP) { this.gold -= cost; this.recruitCount++; }
    else { this.enemyGold -= cost; this.enemyRecruitCount++; }

    var gained = [];
    for (var e = 0; e < empties.length; e++) {
      var slot = empties[e];
      var type = this._drawRecruitType(side);
      var lv2 = 0.12;
      var pass = this.props.passive || [];
      for (var pj = 0; pj < pass.length; pj++) {
        var pp = C.PROPS[pass[pj]];
        if (pp && pp.effect === 'recruitLv2') lv2 = pp.chance || 0.3;
      }
      var level = this.rng.chance(lv2) ? 2 : 1;
      tray[slot] = this._piece('unit', type, level);
      tray[slot].side = side;
      gained.push({ slot: slot, type: type, level: level });
    }
    this._emit({ type: 'recruit', side: side, cost: cost, count: gained.length, gained: gained });
    return true;
  };

  Game.prototype.deploy = function (trayIdx, col, row, side) {
    side = side || 'player';
    var tray = side === 'player' ? this.tray : this.enemyTray;
    var piece = tray[trayIdx];
    if (!piece) return false;

    if (piece.type === 'shovel') {
      if (R.digUnlock(this.map, this.unlockedEmpty, col, row)) {
        tray[trayIdx] = null;
        if (side === 'player' && this.buffs.goldDig) {
          this.gold += this.buffs.goldDig;
          this.hint = '金铲出宝箱 +' + this.buffs.goldDig + '馒头';
        }
        this._emit({ type: 'dig', col: col, row: row, side: side });
        return true;
      }
      this.hint = '只能开垦邻接道路/营地的空地';
      return false;
    }

    piece.side = side;
    if (!this._canPlace(col, row, piece)) {
      if (!this.hint) this.hint = '士兵不能放到该格子';
      return false;
    }

    var i = R.idx(col, row);
    var occ = this.board[i];
    if (occ && occ.side !== side) {
      this.hint = '阵营不匹配';
      return false;
    }
    if (occ && R.canMerge(occ, piece)) {
      occ.level += 1;
      tray[trayIdx] = null;
      this._emit({ type: 'merge', col: col, row: row, type: occ.type, level: occ.level, side: side });
      return true;
    }
    if (occ) { this.hint = '格子不为空'; return false; }

    piece.col = col;
    piece.row = row;
    piece.home = this.map.homeOfCell(col, row) || side;
    piece.cd = 0;
    piece.goldT = 0;
    piece.hp = R.unitStats(piece, this.buffs).hp;
    piece.maxHp = piece.hp;
    this.board[i] = piece;
    tray[trayIdx] = null;
    this._emit({
      type: 'deploy', col: col, row: row, type: piece.type, level: piece.level,
      side: side, intoHome: piece.home
    });
    return true;
  };

  Game.prototype.recallToTray = function (col, row, side) {
    side = side || 'player';
    var i = R.idx(col, row);
    var u = this.board[i];
    if (!u || u.side !== side) return false;
    var tray = side === 'player' ? this.tray : this.enemyTray;
    var slot = -1;
    for (var t = 0; t < tray.length; t++) if (!tray[t]) { slot = t; break; }
    if (slot < 0) {
      if (side === 'player') this.hint = '征召栏已满';
      return false;
    }
    this.board[i] = null;
    u.col = undefined; u.row = undefined;
    tray[slot] = u;
    this._emit({ type: 'recall', col: col, row: row, slot: slot, side: side });
    return true;
  };

  Game.prototype.sellUnit = function (col, row, side) {
    side = side || 'player';
    var i = R.idx(col, row);
    var u = this.board[i];
    if (!u || u.side !== side) return false;
    var refund = 2 + (u.level || 1);
    this.board[i] = null;
    if (side === 'player') this.gold += refund;
    else this.enemyGold += refund;
    this._emit({ type: 'sell', col: col, row: row, refund: refund, side: side });
    return true;
  };

  Game.prototype.mergeTray = function (fromSlot, toSlot, side) {
    side = side || 'player';
    var tray = side === 'player' ? this.tray : this.enemyTray;
    var a = tray[fromSlot], b = tray[toSlot];
    if (!a || fromSlot === toSlot) return false;
    if (b && R.canMerge(a, b)) {
      b.level += 1;
      tray[fromSlot] = null;
      this._emit({ type: 'mergeTray', slot: toSlot, type: b.type, level: b.level, side: side });
      return true;
    }
    if (!b) {
      tray[toSlot] = a;
      tray[fromSlot] = null;
      return true;
    }
    tray[fromSlot] = b;
    tray[toSlot] = a;
    return true;
  };

  Game.prototype.moveUnit = function (fromCol, fromRow, toCol, toRow, side) {
    side = side || 'player';
    var fi = R.idx(fromCol, fromRow);
    var ti = R.idx(toCol, toRow);
    var a = this.board[fi];
    if (!a || a.side !== side) return false;
    var canMergeTarget = this.board[ti] && this.board[ti].side === side && R.canMerge(a, this.board[ti]);
    if (!canMergeTarget && !this._canPlace(toCol, toRow, a)) {
      return false;
    }
    var b = this.board[ti];
    if (b && b.side !== side) { this.hint = '阵营不匹配'; return false; }
    if (b && R.canMerge(a, b)) {
      b.level += 1;
      this.board[fi] = null;
      this._emit({ type: 'merge', col: toCol, row: toRow, type: b.type, level: b.level, side: side });
      return true;
    }
    if (b) {
      // 互换也需满足双方落点规则
      if (!this._canPlace(fromCol, fromRow, b) || !this._canPlace(toCol, toRow, a)) return false;
      this.board[fi] = b; b.col = fromCol; b.row = fromRow; b.home = this.map.homeOfCell(fromCol, fromRow) || b.side;
      this.board[ti] = a; a.col = toCol; a.row = toRow; a.home = this.map.homeOfCell(toCol, toRow) || a.side;
      this._emit({ type: 'swap', side: side });
      return true;
    }
    this.board[fi] = null;
    this.board[ti] = a;
    a.col = toCol; a.row = toRow; a.home = this.map.homeOfCell(toCol, toRow) || side;
    this._emit({ type: 'move', side: side, intoHome: a.home });
    return true;
  };

  Game.prototype.useProp = function (key) {
    var p = C.PROPS[key];
    if (!p || p.kind !== 'active') return false;
    if ((this.props.uses[key] || 0) <= 0) { this.hint = '道具已用完'; return false; }
    if ((this.props.cd[key] || 0) > 0) return false;
    if (p.effect === 'trashHint') {
      this.hint = '拖单位到左侧营地可回收（1馒头）';
      this._emit({ type: 'prop', key: key });
      return true;
    }
    this.props.uses[key]--;
    this.props.cd[key] = 12;
    if (p.effect === 'lifeGamble') {
      if (this.rng.chance(p.plusChance == null ? 0.55 : p.plusChance)) {
        this.playerHp = Math.min(this.playerMax, this.playerHp + 1);
        this.hint = '包子：阿斗+1命';
        this._emit({ type: 'prop', key: key, life: 1 });
      } else {
        this.playerHp = Math.max(0, this.playerHp - 1);
        this.hint = '包子：阿斗-1命';
        this._emit({ type: 'prop', key: key, life: -1 });
      }
    } else if (p.effect === 'addLife') {
      this.playerHp = Math.min(this.playerMax, this.playerHp + (p.self || 0));
      if (this.mode !== 'endless' && p.foe) {
        this.enemyHp = Math.min(this.enemyMax, this.enemyHp + p.foe);
      }
      this.hint = p.name + '：我方+' + (p.self || 0);
      this._emit({ type: 'prop', key: key, self: p.self, foe: p.foe });
    } else if (p.effect === 'buffAtk') {
      this.buffs.atkMult = p.mult;
      this.buffs.atkT = p.dur;
      this._emit({ type: 'prop', key: key, buff: p.mult });
    } else if (p.effect === 'slowBurst') {
      this.buffs.slowEnemy = p.mult || 0.7;
      this.buffs._slowBurstT = p.dur || 5;
      this._emit({ type: 'prop', key: key, slow: p.mult });
    } else if (p.effect === 'knockback') {
      Boss.knockbackCreeps(this, p.steps || 3);
      this.hint = '推土车：敌人被击退';
      this._emit({ type: 'prop', key: key });
    } else if (p.effect === 'mineKill') {
      var killed = Boss.mineKillNearest(this);
      this.hint = killed ? '地雷炸死敌人' : '附近没有敌人';
      this._emit({ type: 'prop', key: key, killed: !!killed });
    } else if (p.effect === 'trapSlow') {
      this.buffs.slowEnemy = p.mult || 0.5;
      this.buffs._slowBurstT = p.dur || 4;
      this.hint = '陷阱：敌人减速';
      this._emit({ type: 'prop', key: key });
    } else if (p.effect === 'trainRandom') {
      Boss.levelTouchRandom(this, true);
    } else if (p.effect === 'upRandom') {
      Boss.levelTouchRandom(this, false);
    } else if (p.effect === 'rewriteUnit') {
      this._rewriteRandomUnit();
    } else if (p.effect === 'giveFarm') {
      this._giveTrayPiece('farm', 1);
    } else if (p.effect === 'staminaBonus') {
      this.staminaBonus = (this.staminaBonus || 0) + (p.amount || 10);
      this.hint = '行军丹：结算后体力+' + (p.amount || 10);
      this._emit({ type: 'prop', key: key, stamina: p.amount });
    }
    return true;
  };

  Game.prototype._rewriteRandomUnit = function () {
    var types = ['blade', 'spear', 'bow', 'rider'];
    var units = Boss.playerUnits(this).filter(function (u) {
      return types.indexOf(u.type) >= 0;
    });
    if (!units.length) { this.hint = '没有可改字的士兵'; return false; }
    var u = this.rng.pick(units);
    var next = this.rng.pick(types.filter(function (t) { return t !== u.type; }));
    u.type = next;
    var st = R.unitStats(u, this.buffs);
    if (st) { u.hp = st.hp; u.maxHp = st.hp; }
    this.hint = '毛笔：改字为' + (C.UNITS[next] ? C.UNITS[next].glyph : next);
    this._emit({ type: 'rewrite', typeName: next });
    return true;
  };

  Game.prototype._giveTrayPiece = function (type, level) {
    var slot = -1;
    for (var i = 0; i < this.tray.length; i++) if (!this.tray[i]) { slot = i; break; }
    if (slot < 0) { this.hint = '当前刷新栏无空格'; return false; }
    this.tray[slot] = this._piece('unit', type, level || 1);
    this.tray[slot].side = 'player';
    this.hint = '获得' + (C.UNITS[type] ? C.UNITS[type].glyph : type);
    this._emit({ type: 'giveTray', type: type, slot: slot });
    return true;
  };

  Game.prototype._tickPropPassives = function (dt) {
    if (this.buffs.autoShovelEvery > 0) {
      this._autoShovelT = (this._autoShovelT || 0) + dt;
      if (this._autoShovelT >= this.buffs.autoShovelEvery) {
        this._autoShovelT = 0;
        if (this._giveTrayPiece('shovel', 1)) this.hint = '洛阳铲：生成铲子';
      }
    }
    if (this.buffs.meteorNear > 0) {
      var path = this.map.pathDown;
      if (path && path.length) {
        var near = this.buffs.meteorNear;
        var changed = false;
        for (var i = 0; i < this.enemies.length; i++) {
          var e = this.enemies[i];
          if (e.owner !== 'enemy') continue;
          if (e.pathIndex >= path.length - near) {
            e.hp = 0;
            this.kills++;
            this.gold += e.bounty || 1;
            changed = true;
          }
        }
        if (changed) {
          this.enemies = this.enemies.filter(function (x) { return x.hp > 0; });
          this.hint = '陨石落下！';
          this._emit({ type: 'meteor' });
        }
      }
    }
  };

  Game.prototype.applyRemoteSpawn = function (data) {
    // 对手出怪 → 打我
    this._spawnOnPath((data && data.kind) || 'foot', 'enemy');
  };

  Game.prototype.applyRemoteMirror = function (units) {
    this.pvpMirror = units || [];
    var CELLS = B.cols * B.rows;
    var i;
    for (i = 0; i < CELLS; i++) {
      if (this.board[i] && this.board[i].side === 'enemy') this.board[i] = null;
    }
    for (i = 0; i < this.pvpMirror.length; i++) {
      var u = this.pvpMirror[i];
      if (!this.map.canBuild(u.col, u.row, true) && !Maps.isBuild(this.map.codeAt(u.col, u.row))) continue;
      var pi = R.idx(u.col, u.row);
      if (this.board[pi] && this.board[pi].side === 'player') continue;
      var piece = this._piece('unit', u.type, u.level);
      piece.side = 'enemy';
      piece.col = u.col; piece.row = u.row;
      piece.home = this.map.homeOfCell(u.col, u.row) || 'enemy';
      piece.cd = 0; piece.goldT = 0;
      var st = R.unitStats(piece, {});
      piece.hp = st.hp; piece.maxHp = st.hp;
      this.board[pi] = piece;
    }
  };

  Game.prototype.exportHalfSnapshot = function (side) {
    side = side || 'player';
    var out = [];
    var CELLS = B.cols * B.rows;
    for (var i = 0; i < CELLS; i++) {
      var u = this.board[i];
      if (!u || u.side !== side) continue;
      out.push({ col: R.colOf(i), row: R.rowOf(i), type: u.type, level: u.level });
    }
    return out;
  };

  /**
   * owner: 谁派出的怪
   * player 派出 → 走 pathUp，目标扣 enemyHp
   * enemy  派出 → 走 pathDown，目标扣 playerHp
   */
  Game.prototype._spawnOnPath = function (kind, owner) {
    owner = owner || 'enemy';
    var path = owner === 'player' ? this.map.pathUp : this.map.pathDown;
    if (!path || !path.length) return null;
    var def = C.ENEMIES[kind] || C.ENEMIES.foot;
    var osIdx = Math.min(this.waveIndex, (this.spawnOs && this.spawnOs.length || 1) - 1);
    var osMul = (this.spawnOs && this.spawnOs[osIdx]) || 1;
    var fi = C.SPAWN.fiHp || [];
    var baseHp = fi.length ? fi[Math.min(this.waveIndex, fi.length - 1)] : 48;
    var hp = Math.round(baseHp * (def.hpMult || 1) * osMul);
    var spd = (C.SPAWN.fiSpeed || 50) * (def.speedMul || 0.56);
    var skill = null;
    if (def.boss || def.elite) {
      var xi = C.SPAWN.xi || [];
      if (xi.length) skill = xi[this.rng.int(0, xi.length - 1)];
    }
    var start = path[0];
    var c0 = R.cellCenter(start.col, start.row);
    var e = {
      uid: this.enemySeq++,
      kind: kind,
      glyph: def.glyph,
      owner: owner,
      pathIndex: 0,
      col: start.col,
      row: start.row,
      x: c0.x,
      y: c0.y,
      hp: hp,
      maxHp: hp,
      dmg: def.dmg,
      speed: spd * (owner === 'enemy' ? (this.buffs.slowEnemy || 1) : 1),
      range: def.range,
      rate: def.rate,
      cd: 0.3,
      bounty: def.bounty,
      boss: !!def.boss,
      elite: !!def.elite,
      armor: def.armor || 0,
      skillName: skill && skill.skillName,
      skillIntro: skill && skill.skillIntro,
      skillEffect: skill && skill.effect,
      skillCd: (def.boss || def.elite) ? 2 : 0,
      buffT: 0,
      targetVip: owner === 'player' ? 'enemy' : 'player'
    };
    if (skill) this.hint = (def.boss ? 'Boss·' : '精英·') + skill.skillName;
    this.enemies.push(e);
    this._emit({ type: 'spawn', kind: kind, owner: owner, col: start.col, row: start.row, onPath: true });
    return e;
  };

  Game.prototype._spawnAttacker = function (col, kind) {
    return this._spawnOnPath(kind || 'foot', 'enemy');
  };

  Game.prototype._end = function (won, cause) {
    if (this.phase === 'result') return;
    this.phase = 'result';
    this.won = !!won;
    this.lostCause = cause || null;
    this.score = R.scoreRun(this);
    this.rating = R.ratingOf(this.score);
    this._emit({ type: 'result', won: this.won, score: this.score, rating: this.rating, cause: cause });
  };

  Game.prototype.tick = function (dt) {
    if (this.phase !== 'battle' || this.paused) return;
    this.elapsed += dt;
    if (this.buffs.atkT > 0) {
      this.buffs.atkT -= dt;
      if (this.buffs.atkT <= 0) this.buffs.atkMult = 1;
    }
    if (this.buffs._slowBurstT > 0) {
      this.buffs._slowBurstT -= dt;
      if (this.buffs._slowBurstT <= 0) {
        this.buffs._slowBurstT = 0;
        this._applyPassives();
      }
    }
    var k;
    for (k in this.props.cd) {
      if (this.props.cd[k] > 0) this.props.cd[k] = Math.max(0, this.props.cd[k] - dt);
    }

    if (this.mode === 'solo' || this.mode === 'endless') this._tickWave(dt);
    Boss.tickStatuses(this, dt);
    Boss.tickBossSkills(this, dt);
    this._tickPropPassives(dt);
    this._tickFarms(dt);
    this._tickCombat(dt);
    this._tickEnemies(dt);

    if (this.playerHp <= 0) this._end(false, 'vip');
    else if (this.mode !== 'endless' && this.enemyHp <= 0) this._end(true, 'enemy_vip');
  };

  Game.prototype._tickWave = function (dt) {
    // reference/12：Ci 配额 + b9 间隔；双边出怪
    if (this.wavePhase === 'intro') {
      this.introT += dt;
      if (this.introT >= 1.0) this.wavePhase = 'fight';
      return;
    }
    if (this.wavePhase === 'clear') {
      this.clearT += dt;
      if (this.clearT >= (C.SPAWN.waveGap || 5)) {
        this._startWave(this.waveIndex + 1);
      }
      return;
    }
    this.waveT += dt;
    this.spawnAcc += dt;
    var every = C.SPAWN.interval || 1.5;
    while (this.waveSpawnLeft > 0 && this.spawnAcc >= every) {
      this.spawnAcc -= every;
      var isFirstOfWave = this.waveSpawnLeft === this._ciForWave(this.waveIndex);
      this.waveSpawnLeft--;
      var kinds = (this.wave && this.wave.kinds) || ['foot'];
      var kind = this.rng.pick(kinds);
      // Gi 节点首只：精英/Boss
      if (isFirstOfWave && C.SPAWN.gi && C.SPAWN.gi.indexOf(this.waveIndex + 1) >= 0) {
        kind = this.rng.chance(0.5) ? 'boss' : 'elite';
      }
      this._spawnOnPath(kind, 'enemy');
      // 人机双边；无尽/联机只出打我的怪（联机对端另报）
      if (this.mode === 'solo') this._spawnOnPath(kind, 'player');
    }
    if (this.waveSpawnLeft <= 0 && this.enemies.length === 0) {
      this.wavesCleared++;
      this.gold += C.ECON.waveClearGold;
      this.wavePhase = 'clear';
      this.clearT = 0;
      this._emit({ type: 'waveClear', wave: this.wave.id, index: this.waveIndex });
    }
  };

  Game.prototype._tickFarms = function (dt) {
    var CELLS = B.cols * B.rows;
    for (var i = 0; i < CELLS; i++) {
      var u = this.board[i];
      if (!u || u.type !== 'farm') continue;
      var st = R.unitStats(u, this.buffs);
      u.goldT = (u.goldT || 0) + dt;
      if (u.goldT >= st.goldEvery) {
        u.goldT = 0;
        if (u.side === 'player') this.gold += st.goldAmount;
        else this.enemyGold += st.goldAmount;
      }
    }
  };

  Game.prototype._tickCombat = function (dt) {
    var CELLS = B.cols * B.rows;
    for (var i = 0; i < CELLS; i++) {
      var u = this.board[i];
      if (!u || u.type === 'farm' || u.type === 'shovel') continue;
      if ((u.confusedT || 0) > 0 || (u.stunnedT || 0) > 0 || (u.sealedT || 0) > 0) continue;
      var st = R.unitStats(u, u.side === 'player' ? this.buffs : {});
      if (!st || st.dmg <= 0) continue;
      if (u.side === 'enemy' && this.buffs.foeAtkMult && this.buffs.foeAtkMult !== 1) {
        st = Object.assign({}, st, { dmg: st.dmg * this.buffs.foeAtkMult });
      }
      u.cd = (u.cd || 0) - dt;
      if (u.cd > 0) continue;
      var uc = R.cellCenter(u.col, u.row);
      var target = null, best = 1e9;

      // 打对方路上的出怪
      for (var e = 0; e < this.enemies.length; e++) {
        var en = this.enemies[e];
        if (en.owner === u.side) continue; // 不打己方出怪
        var dx = en.x - uc.x, dy = en.y - uc.y;
        var dist = Math.sqrt(dx * dx + dy * dy) / B.cell;
        if (dist <= st.range && dist < best) { best = dist; target = { kind: 'creep', ref: en }; }
      }
      // 打对方棋盘单位（含布在我家/他家的）
      for (var j = 0; j < CELLS; j++) {
        var o = this.board[j];
        if (!o || o.side === u.side || o.type === 'farm') continue;
        var oc = R.cellCenter(o.col, o.row);
        var dx2 = oc.x - uc.x, dy2 = oc.y - uc.y;
        var dist2 = Math.sqrt(dx2 * dx2 + dy2 * dy2) / B.cell;
        if (dist2 <= st.range && dist2 < best) { best = dist2; target = { kind: 'unit', ref: o }; }
      }
      if (!target) continue;
      u.cd = 1 / st.rate;
      if (target.kind === 'creep') {
        var creep = target.ref;
        var dmg = st.dmg * (1 - (creep.armor || 0));
        creep.hp -= dmg;
        this._emit({ type: 'hit', dmg: dmg, x: creep.x, y: creep.y, world: true });
        if (creep.hp <= 0) {
          if (u.side === 'player') {
            this.kills++;
            this.gold += creep.bounty || C.ECON.killGold;
          } else {
            this.enemyGold += creep.bounty || C.ECON.killGold;
          }
          this._emit({ type: 'kill', kind: creep.kind });
        }
      } else {
        var victim = target.ref;
        var take = st.dmg;
        var vst = R.unitStats(victim, {});
        if (vst && vst.shield) take *= (1 - vst.shield);
        victim.hp -= take;
        this._emit({ type: 'hit', dmg: take, x: victim.col, y: victim.row });
        if (victim.hp <= 0) {
          this.board[R.idx(victim.col, victim.row)] = null;
          if (u.side === 'player') this.kills++;
        }
      }
    }
    this.enemies = this.enemies.filter(function (en) { return en.hp > 0; });
  };

  Game.prototype._tickEnemies = function (dt) {
    var cell = B.cell;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      var path = e.owner === 'player' ? this.map.pathUp : this.map.pathDown;
      if (!path || !path.length) continue;
      var remain = e.speed * dt;
      while (remain > 0 && e.pathIndex < path.length - 1) {
        var b = path[e.pathIndex + 1];
        var cb = R.cellCenter(b.col, b.row);
        var dx = cb.x - e.x, dy = cb.y - e.y;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 0.5) {
          e.pathIndex++;
          e.col = b.col; e.row = b.row;
          e.x = cb.x; e.y = cb.y;
          continue;
        }
        if (remain >= dist) {
          e.x = cb.x; e.y = cb.y;
          e.pathIndex++;
          e.col = b.col; e.row = b.row;
          remain -= dist;
        } else {
          e.x += (dx / dist) * remain;
          e.y += (dy / dist) * remain;
          remain = 0;
        }
      }

      // 打挡路的对方棋盘单位
      e.cd -= dt;
      if (e.cd <= 0 && e.hp > 0) {
        var CELLS = B.cols * B.rows;
        for (var bi = 0; bi < CELLS; bi++) {
          var u = this.board[bi];
          if (!u || u.side === e.owner || u.type === 'farm') continue;
          var uc = R.cellCenter(u.col, u.row);
          var dx2 = uc.x - e.x, dy2 = uc.y - e.y;
          if (Math.sqrt(dx2 * dx2 + dy2 * dy2) / cell <= e.range) {
            e.cd = 1 / e.rate;
            u.hp -= e.dmg;
            if (u.hp <= 0) this.board[bi] = null;
            break;
          }
        }
      }
    }

    var self = this;
    this.enemies = this.enemies.filter(function (en) {
      if (en.hp <= 0) return false;
      var path2 = en.owner === 'player' ? self.map.pathUp : self.map.pathDown;
      if (en.pathIndex >= path2.length - 1) {
        var end = path2[path2.length - 1];
        var c2 = R.cellCenter(end.col, end.row);
        if (Math.abs(en.x - c2.x) < 6 && Math.abs(en.y - c2.y) < 6) {
          if (en.targetVip === 'player') {
            self.playerHp -= en.dmg;
            self._emit({ type: 'breach', side: 'player', dmg: en.dmg });
          } else {
            self.enemyHp -= en.dmg;
            self._emit({ type: 'breach', side: 'enemy', dmg: en.dmg });
          }
          return false;
        }
      }
      return true;
    });
  };

  return { Game: Game };
});
