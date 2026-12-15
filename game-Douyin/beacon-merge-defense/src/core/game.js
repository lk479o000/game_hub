/*
 * 局内状态机 —— 纯逻辑，不碰 canvas / DOM / tt。
 * 输入：tick(dt) + 玩家操作（recruit / deploy / move / dig / skill / upgrade）
 * 输出：this.events 事件队列（渲染、音效、粒子都从这里消费）
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'), require('./rng.js'), require('./rules.js'));
  } else {
    root.BMD = root.BMD || {};
    root.BMD.Game = factory(root.BMD.Config, root.BMD.Rng, root.BMD.Rules);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, Rng, R) {
  'use strict';

  var B = C.LAYOUT.board;

  function cx(col) { return B.x + col * B.cell + B.cell / 2; }
  function cy(lane) { return B.y + lane * B.cell + B.cell / 2; }

  function Game(opts) {
    opts = opts || {};
    this.seed = (opts.seed === undefined ? (Date.now() % 2147483647) : opts.seed) >>> 0;
    this.uid = 1;
    this.events = [];
    this.reset();
  }

  Game.prototype.reset = function () {
    this.rng = Rng.create(this.seed);
    // 稀有度用独立随机流：不挤占主随机流，A/B 审计里「抽到的兵种/阶数」完全一致，
    // 只有稀有度不同——否则每抽一次多消耗一个随机数，整局的抽卡序列都会漂移。
    this.rarityRng = Rng.create((this.seed ^ 0x9e3779b9) >>> 0);
    this.events = [];
    this.phase = 'battle';
    this.elapsed = 0;
    this.waveIndex = 0;
    this.wave = C.WAVES[0];
    this.wavePhase = 'intro';
    this.waveT = 0;
    this.introT = 0;
    this.clearT = 0;
    this.queue = [];
    this.spawned = 0;
    this.wavesCleared = 0;
    this.baseHp = C.BASE.hp;
    this.baseMax = C.BASE.hp;
    this.gold = C.ECON.startGold;
    this.merit = 0;
    this.kills = 0;
    this.recruitCount = 0;
    this.passive = { blade: 0, drill: 0, wall: 0, archery: 0 };
    this.skillCd = C.SKILL.startReady ? 0 : C.SKILL.cd;
    this.skillUses = 0;
    this.pendingFrags = [];
    this.enemies = [];
    this.enemySeq = 1;
    this.unlocked = [];
    this.board = [];
    this.tray = [];
    this.adSupplyUsed = false;
    this.revives = 0;
    this.boss = null;
    this.bossResolved = false;
    this.bossAddT = 0;
    this.heroPair = null;
    this.lostCause = null;
    this.breaches = 0;
    this.totalDamage = 0;
    this.score = 0;
    this.rating = null;
    this.won = false;
    this.deaths = 0;
    this.hint = null;

    var i;
    for (i = 0; i < B.lanes * B.cols; i++) {
      var col = i % B.cols;
      this.unlocked.push(col < C.UNLOCK.startCols);
      this.board.push(null);
    }
    for (i = 0; i < C.LAYOUT.tray.count; i++) this.tray.push(null);

    // 起手两枚兵牌（刀 / 弓）：第一波能立刻布阵。
    // 试过三张（刀/刀/弓，想让人 10 秒内看到升阶），审计 64 局反而把贪心胜率从 56.3% 打到 43.8%
    // ——多占一格手牌 + 早合出的 2 阶刀只在一条路上，前期覆盖更差。所以起手仍是两张。
    this.tray[0] = this._piece('unit', 'blade', 1);
    this.tray[1] = this._piece('unit', 'bow', 1);
    this._startWave(0);
    return this;
  };

  Game.prototype.restart = function (seed) {
    if (seed !== undefined) this.seed = seed >>> 0;
    this.uid = 1;
    this.events = [];
    return this.reset();
  };

  Game.prototype._emit = function (ev) {
    ev.t = this.elapsed;
    this.events.push(ev);
    return ev;
  };

  Game.prototype._piece = function (kind, type, level, frag, rarity) {
    return { uid: this.uid++, kind: kind, type: type, level: level || 1, frag: frag, rarity: rarity || 0 };
  };

  // ---------- 波次 ----------
  Game.prototype._startWave = function (idx) {
    this.waveIndex = idx;
    this.wave = C.WAVES[idx];
    this.wavePhase = 'intro';
    this.introT = 0;
    this.waveT = 0;
    this.queue = R.buildWaveQueue(this.wave, this.rng);
    this.spawned = 0;
    this.bossAddT = 0;
    this.bossResolved = false;
    this._emit({ type: 'waveStart', wave: this.wave.id, title: this.wave.title, boss: !!this.wave.boss });
  };

  Game.prototype._spawnEnemy = function (lane, kind) {
    var base = C.ENEMIES[kind];
    var maxHp = Math.round(base.hp * (this.wave.scale || 1));
    var e = {
      uid: this.enemySeq++,
      kind: kind,
      glyph: base.glyph,
      lane: lane,
      x: B.x + B.cols * B.cell + 34,
      hp: maxHp,
      maxHp: maxHp,
      // speedMult：按波次给「教学波」提速（第 1 波），不改兵种基准速度
      speed: base.speed * (this.wave.speedMult || 1),
      dmg: base.dmg,
      interval: 1 / base.rate,
      cd: 0.35,
      range: base.range,
      blocks: true,
      bounty: base.bounty,
      boss: !!base.boss,
      elite: !!base.elite,
      // 重甲：按攻击者兵种缩放受到的伤害（弓 ×0.5、枪 ×1.6），是精英波的核心取舍
      armor: base.armor || null,
      // 撞墙后不消失、持续砸墙（精英专用；蛮王在自己的分支里固定 2.5s）
      wall: base.wall || null,
      // 精英/首领免疫击退：否则轻骑一次冲锋把督军顶一格，慢速单位永远走不到城墙
      knockImmune: !!(base.boss || base.elite),
      ranged: !!base.ranged,
      healer: base.healer || null,
      hurt: 0,
      step: this.rng.range(0, 6.28),
      target: 0,
      stun: 0
    };
    if (e.boss) {
      e.stompCd = base.stomp.cd;
      e.summonCd = base.summon.cd;
      e.stompWarn = false;
      this.boss = e;
      this._emit({ type: 'bossSpawn', lane: lane });
    }
    this.enemies.push(e);
    if (e.elite) this._emit({ type: 'eliteSpawn', lane: lane, x: e.x, y: cy(lane) });
    return e;
  };

  Game.prototype._advanceWave = function () {
    if (this.waveIndex + 1 >= C.WAVES.length) {
      this._finish(true);
      return;
    }
    this._emit({ type: 'waveEnd', wave: this.wave.id });
    this._startWave(this.waveIndex + 1);
  };

  Game.prototype._finish = function (won) {
    if (this.phase !== 'battle') return;
    this.phase = won ? 'won' : 'lost';
    this.won = won;
    if (!won && !this.lostCause) this.lostCause = this.breaches > 0 ? 'leak' : 'wipe';
    if (!won && this.baseHp < 0) this.baseHp = 0;
    this.score = R.computeScore({
      elapsed: this.elapsed,
      wavesCleared: this.wavesCleared,
      baseHp: this.baseHp,
      kills: this.kills,
      gold: this.gold,
      won: won
    });
    if (!won) this.score = Math.round(this.score);
    this.rating = R.ratingFor(this.score);
    this._emit({ type: won ? 'win' : 'lose', score: this.score, rating: this.rating.key });
  };

  // ---------- 主循环 ----------
  Game.prototype.tick = function (dt) {
    if (this.phase !== 'battle') return;
    if (dt > 0.05) dt = 0.05;
    this.elapsed += dt;

    if (this.skillCd > 0) this.skillCd = Math.max(0, this.skillCd - dt);
    this._flushPendingFrags();

    if (this.wavePhase === 'intro') {
      this.introT += dt;
      if (this.introT >= C.PACING.intro) {
        this.wavePhase = 'fight';
        this.introT = 0;
      }
    } else if (this.wavePhase === 'clear') {
      this.clearT += dt;
      if (this.clearT >= C.PACING.clear) this._advanceWave();
    } else {
      this.waveT += dt;
      this._spawnTick(dt);
    }

    this._updateEnemies(dt);
    this._updateUnits(dt);
    this._checkWaveClear();
    if (this.baseHp <= 0 && this.phase === 'battle') this._finish(false);
  };

  Game.prototype._spawnTick = function (dt) {
    while (this.spawned < this.queue.length && this.queue[this.spawned].t <= this.waveT) {
      var q = this.queue[this.spawned++];
      this._spawnEnemy(q.lane, q.kind);
    }
    // 首领波：持续增援，直到首领被击杀
    if (this.wave.bossAdds && this.boss && this.boss.hp > 0) {
      this.bossAddT += dt;
      if (this.bossAddT >= this.wave.bossAdds.interval) {
        this.bossAddT = 0;
        for (var i = 0; i < this.wave.bossAdds.count; i++) {
          this._spawnEnemy(this.rng.pick([1, 2, 3, 4, 5]), this.wave.bossAdds.kind);
        }
        this._emit({ type: 'reinforce' });
      }
    }
    if (this.wave.boss && !this.boss && this.spawned === 0 && this.waveT > 1.2) {
      // 首领波开场即出王
      this._spawnEnemy(3, 'boss');
      this.spawned = 1;
    }
  };

  // ---------- 敌人 ----------
  Game.prototype._findBlocker = function (e) {
    var best = null, bestX = -1;
    for (var i = 0; i < this.board.length; i++) {
      var u = this.board[i];
      if (!u || !u.blocks) continue;
      if (Math.floor(i / B.cols) !== e.lane) continue;
      var ux = cx(i % B.cols);
      if (ux > e.x) continue;
      if (e.x - ux > B.cell * 1.02) continue;
      if (ux > bestX) { bestX = ux; best = u; }
    }
    return best;
  };

  Game.prototype._findTargetUnit = function (e) {
    var best = null, bestX = -1;
    var reach = e.range * B.cell;
    for (var i = 0; i < this.board.length; i++) {
      var u = this.board[i];
      if (!u || u.isFrag) continue;
      if (Math.floor(i / B.cols) !== e.lane) continue;
      var ux = cx(i % B.cols);
      if (ux > e.x) continue;
      if (e.x - ux > reach) continue;
      if (ux > bestX) { bestX = ux; best = u; }
    }
    return best;
  };

  Game.prototype._updateEnemies = function (dt) {
    for (var i = this.enemies.length - 1; i >= 0; i--) {
      var e = this.enemies[i];
      if (e.hp <= 0) continue;
      if (e.hurt > 0) e.hurt -= dt;
      if (e.burn) {
        e.burn.t -= dt;
        e.hp -= e.burn.dps * dt;
        if (e.burn.t <= 0) e.burn = null;
        if (e.hp <= 0) { this._killEnemy(e, i); continue; }
      }
      if (e.stun > 0) { e.stun -= dt; continue; }

      // 巫医：每秒治疗半径内其他敌人（不含自己）。它是「优先点掉」的目标，
      // 也让弓的 3.0 格有了不可替代的用途（其他兵够不到站在后排的它）。
      if (e.healer) {
        e.healT = (e.healT === undefined ? 0.6 : e.healT) - dt;
        if (e.healT <= 0) {
          e.healT = e.healer.interval || 1;
          var hr = e.healer.radius * B.cell;
          var healed = 0;
          for (var hi = 0; hi < this.enemies.length; hi++) {
            var ht = this.enemies[hi];
            if (ht === e || ht.hp <= 0 || ht.hp >= ht.maxHp) continue;
            var hdx = ht.x - e.x, hdy = cy(ht.lane) - cy(e.lane);
            if (hdx * hdx + hdy * hdy > hr * hr) continue;
            ht.hp = Math.min(ht.maxHp, ht.hp + e.healer.heal);
            healed += 1;
          }
          if (healed) {
            this._emit({ type: 'heal', x: e.x, y: cy(e.lane), count: healed, amount: e.healer.heal });
          }
        }
      }

      // 首领：践踏（0.9s 定身预警）+ 召唤 + 半血暴怒
      if (e.boss) {
        var stompDef = C.ENEMIES.boss.stomp;
        var enr = C.ENEMIES.boss.enrage;
        if (!e.enraged && enr && e.hp <= e.maxHp * enr.at) {
          e.enraged = true;
          e.stompCd = Math.min(e.stompCd, 1.4);
          this._emit({ type: 'bossEnrage', lane: e.lane, x: e.x, y: cy(e.lane), taken: enr.takenMult });
        }
        e.stompCd -= dt;
        e.summonCd -= dt;
        if (!e.stompWarn && e.stompCd <= stompDef.windup) {
          e.stompWarn = true;
          this._emit({
            type: 'bossWindup', lane: e.lane, x: e.x, y: cy(e.lane),
            radius: stompDef.radius, windup: stompDef.windup
          });
        }
        if (e.stompCd <= 0) {
          e.stompCd = stompDef.cd * (e.enraged && enr ? enr.stompMult : 1);
          e.stompWarn = false;
          this._bossStomp(e);
        }
        if (e.summonCd <= 0) {
          e.summonCd = C.ENEMIES.boss.summon.cd;
          this._spawnEnemy(Math.max(0, e.lane - 1), C.ENEMIES.boss.summon.kind);
          if (C.ENEMIES.boss.summon.count > 1) {
            this._spawnEnemy(Math.min(B.lanes - 1, e.lane + 1), C.ENEMIES.boss.summon.kind);
          }
          this._emit({ type: 'summon', x: e.x, y: cy(e.lane) });
        }
      }

      var blocker = this._findBlocker(e);
      var target = null;
      if (blocker) target = blocker;
      else if (e.ranged) target = this._findTargetUnit(e);

      if (target) {
        e.cd -= dt;
        if (e.cd <= 0) {
          e.cd = e.interval;
          this._damageUnit(target, e.dmg, e);
          this._emit({
            type: 'enemyAttack', kind: e.kind, lane: e.lane,
            x: target._x, y: target._y, boss: e.boss, ranged: e.ranged
          });
        }
      } else if (!e.stompWarn) {
        // 弓手没有目标时会快步推进：否则清掉本路守军后要花十几秒才走到城墙，波次被拖长
        var adv = e.ranged ? (C.ENEMIES[e.kind].advance || 1) : 1;
        e.x -= e.speed * adv * dt;
      }

      // 同列排队：后面的敌人停在前面同伴身后 1.05 格，不再与同伴重叠。
      // 这样「一列推进」是可读的一条线——前排单挑守军，后排排队等着，
      // 轻骑的贯穿（一次打穿队列）才有意义；否则三名敌人会在同一格叠成一坨同时输出。
      if (!e.boss) {
        var ahead = null;
        for (var k = 0; k < this.enemies.length; k++) {
          var e2 = this.enemies[k];
          if (e2 === e || e2.hp <= 0 || e2.boss || e2.lane !== e.lane) continue;
          // 同 x 时用 uid 定先后（同一帧刷出的整队敌人 x 完全一样）
          if (e2.x > e.x || (e2.x === e.x && e2.uid > e.uid)) continue;
          if (!ahead || e2.x > ahead.x || (e2.x === ahead.x && e2.uid < ahead.uid)) ahead = e2;
        }
        if (ahead) {
          var limit = ahead.x + B.cell * 1.05;
          if (e.x < limit) e.x = limit;
        }
      }

      if (e.x <= C.LAYOUT.wall.x + C.LAYOUT.wall.w - 6) {
        if (e.boss || (e.elite && e.wall)) {
          // 蛮王撞城：停在城墙前持续砸墙（每 2.5s 掉 1 命），逼玩家在掉光前集火；
          // 精英督军同理，只是慢一些（每 3s 掉 1 命）——放它过去就得回防，而不是掉 2 命了事。
          var wallInt = e.boss ? 2.5 : e.wall.interval;
          e.x = C.LAYOUT.wall.x + C.LAYOUT.wall.w - 6;
          if (!e.atWall) {
            e.atWall = true;
            this._emit({ type: e.boss ? 'bossWall' : 'eliteWall', lane: e.lane });
          }
          e.wallT = (e.wallT || 0) + dt;
          if (e.wallT >= wallInt) {
            e.wallT -= wallInt;
            this.baseHp -= 1;
            this.breaches += 1;
            this._emit({ type: 'baseHit', hearts: 1, lane: e.lane, boss: !!e.boss, elite: !!e.elite });
            if (this.baseHp <= 0) this.lostCause = e.boss ? 'boss' : 'leak';
          }
          continue;
        }
        // 普通兵：破城掉 1 命并消失
        var hearts = 1;
        this.baseHp -= hearts;
        this.breaches += hearts;
        this._emit({ type: 'baseHit', hearts: hearts, lane: e.lane });
        this._removeEnemyAt(i);
      }
    }
  };

  Game.prototype._bossStomp = function (boss) {
    var radius = C.ENEMIES.boss.stomp.radius * B.cell;
    var i;
    for (i = 0; i < this.board.length; i++) {
      var u = this.board[i];
      if (!u || u.isFrag) continue;
      var lane = Math.floor(i / B.cols);
      if (Math.abs(lane - boss.lane) > 1) continue;
      if (Math.abs(cx(i % B.cols) - boss.x) > radius) continue;
      this._damageUnit(u, C.ENEMIES.boss.stomp.dmg, boss);
    }
    this._emit({ type: 'stomp', x: boss.x, y: cy(boss.lane) });
  };

  Game.prototype._damageUnit = function (u, dmg, from) {
    if (!u || u.isFrag) return;
    // 刀盾兵带盾：唯一减伤的前排（职责分工，不靠堆数值）
    if (u.type === 'blade' && !u.hero && C.UNITS.blade.shield > 0) {
      dmg = dmg * (1 - C.UNITS.blade.shield);
    }
    u.hp -= dmg;
    u.hurt = 0.16;
    // 刀盾反击：把一部分挨到的伤害弹回攻击者（越被围攻输出越高）
    if (u.type === 'blade' && !u.hero && C.UNITS.blade.thorns > 0 && from && from.hp > 0 && !from.boss) {
      this._hitEnemy(from, dmg * C.UNITS.blade.thorns, u, 'thorns');
    }
    this._emit({ type: 'hurt', x: u._x, y: u._y, value: Math.round(dmg) });
    if (u.hp <= 0) {
      var idx = this.board.indexOf(u);
      if (idx >= 0) {
        this.board[idx] = null;
        this.deaths++;
        this._emit({ type: 'unitDead', lane: Math.floor(idx / B.cols), col: idx % B.cols, x: u._x, y: u._y, level: u.level, hero: u.hero });
      }
    }
  };

  Game.prototype._killEnemy = function (e, idx) {
    var wasBoss = !!e.boss;
    var wasElite = !!e.elite;
    this._removeEnemyAt(idx);
    this.kills += 1;
    this.gold += e.bounty;
    // 精英赏格：军功 + 铲子。这笔收益固定在蛮王之前到账，
    // 让「集火掉督军」直接换成首领战的资源，而不是又一层数值墙。
    if (wasElite) {
      this.merit += 3;
      var slot = this._grantPiece('shovel');
      this._emit({ type: 'eliteDown', x: e.x, y: cy(e.lane), merit: 3, shovel: slot >= 0 });
    }
    if (wasBoss) this._emit({ type: 'bossDown', x: e.x, y: cy(e.lane) });
    this._emit({ type: 'enemyDead', x: e.x, y: cy(e.lane), kind: e.kind, bounty: e.bounty, boss: e.boss });
  };

  Game.prototype._removeEnemyAt = function (i) {
    var e = this.enemies[i];
    if (!e) return;
    this.enemies.splice(i, 1);
    if (this.boss === e) { this.boss = null; this.bossResolved = true; }
  };

  // ---------- 我方 ----------
  // 选目标：欧氏距离（格），只打「身前」的目标，最多跨一路。
  // 不再要求同一行——邻路贴脸的敌人也能打（《保卫萝卜》式的空间覆盖），
  // 但射程是圆 + 跨路上限，弓 3.0 / 骑 2.6 / 枪 2.1 / 刀 1.3 都覆盖不到半块棋盘。
  Game.prototype._unitAttackTarget = function (u, idx) {
    // 远程职责：优先点「远程 / 治疗」目标（敌弓手、巫医），没有才回到最近目标。
    // 这条优先级让弓的 3.0 格真正值钱：它是唯一能在敌弓手 2.4 格站位外先手的兵。
    if (u.role === 'ranged') {
      var support = this._pickTarget(u, idx, true);
      if (support) return support;
    }
    return this._pickTarget(u, idx, false);
  };

  // 有效射程：弓/黄忠吃「箭术」升级（每级 +0.3 格）。
  // 单独抽一个函数，保证「打得到谁」与画面上画的射程圈、文字完全一致。
  Game.prototype.effRange = function (u) {
    var r = u.range || 0;
    if (u.type === 'bow') r += 0.3 * (this.passive.archery || 0);
    return r;
  };

  Game.prototype._pickTarget = function (u, idx, supportOnly, exclude) {
    var ux = u._x, uy = u._y;
    var uLane = u.lane === undefined ? Math.floor(idx / B.cols) : u.lane;
    var spread = C.COMBAT.maxLaneSpread;
    var rangePx = this.effRange(u) * B.cell;
    var best = null, bestD = Infinity, bestX = Infinity;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.hp <= 0 || e === exclude) continue;
      if (supportOnly && !(e.ranged || e.healer)) continue;
      if (Math.abs(e.lane - uLane) > spread) continue;
      var dx = e.x - ux;
      if (dx < -B.cell * 0.5) continue;          // 不向后打
      var dy = cy(e.lane) - uy;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d > rangePx) continue;
      // 最近优先；同样近时先打更靠近城墙的那一个
      if (d < bestD - 1e-6 || (Math.abs(d - bestD) <= 1e-6 && e.x < bestX)) {
        best = e; bestD = d; bestX = e.x;
      }
    }
    return best;
  };

  Game.prototype._updateUnits = function (dt) {
    for (var i = 0; i < this.board.length; i++) {
      var u = this.board[i];
      if (!u || u.isFrag) continue;
      if (u.hurt > 0) u.hurt -= dt;
      if (u.flash > 0) u.flash -= dt;
      // 召唤物寿命：到期安静离场并释放格子（不是阵亡，不播阵亡音）
      if (u.life !== undefined) {
        u.life -= dt;
        if (u.life <= 0) {
          this.board[i] = null;
          this._emit({
            type: 'unitGone', lane: Math.floor(i / B.cols), col: i % B.cols,
            x: u._x, y: u._y
          });
          continue;
        }
      }
      u.cd -= dt;
      if (u.hero) this._heroTick(u, i, dt);
      if (u.cd > 0) continue;
      var target = this._unitAttackTarget(u, i);
      if (!target) { u.cd = 0; continue; }
      var stats = this._liveStats(u);
      var def = u.hero ? C.HEROES[u.hero] : null;
      u.cd = 1 / stats.rate;

      var dmg = stats.dmg;
      // 兵种克制：长枪对游骑（快马）伤害加成——「枪克骑」，也是枪在高机动波次里的位置
      if (u.type === 'spear' && !u.hero && C.UNITS.spear.vsKind) {
        var bonus = C.UNITS.spear.vsKind[target.kind];
        if (bonus) dmg *= bonus;
      }
      if (u.type === 'rider' && !u.hero) {
        u.chargeT = (u.chargeT || 0) + 1 / stats.rate;
        if (u.chargeT >= C.UNITS.rider.chargeCd) {
          u.chargeT = 0;
          dmg *= 2.4;
          var pierced = this._chargePierce(u, target, dmg);
          this._chargeKnockback(target);
          for (var pi = 0; pi < pierced.length; pi++) this._chargeKnockback(pierced[pi]);
          this._emit({ type: 'charge', x: u._x, y: u._y });
        }
      }
      // 隔路支援打折：斜射只补位，不能替代「把兵摆到那一路」
      if (target.lane !== u.lane) dmg *= C.COMBAT.crossLaneMult;
      // 弓的职责伤害：对敌弓手/巫医 +50%
      if (u.role === 'ranged' && (target.ranged || target.healer)) {
        dmg *= C.COMBAT.rangedHunterMult;
      }
      // 弓的第三箭会带一支「副箭」：对第二个目标造成 60% 伤害。
      // 这不是通用倍率，而是把「远程覆盖」做成看得见的第二支箭（anim 会画两支）。
      var second = null;
      if (u.type === 'bow' && !u.hero) {
        u.volleyT = (u.volleyT || 0) + 1;
        if (u.volleyT % 3 === 0) second = this._pickTarget(u, i, false, target);
      }
      this._hitEnemy(target, dmg, u);
      if (second) {
        var d2 = dmg * 0.6;
        if (second.lane !== u.lane) d2 *= C.COMBAT.crossLaneMult;
        if (second.ranged || second.healer) d2 *= C.COMBAT.rangedHunterMult;
        this._hitEnemy(second, d2, u);
      }
      // 张飞：命中即击退（和轻骑同源，但不贯穿、不加速）
      if (def && def.knock) this._chargeKnockback(target);
      // 刀盾兵横斩：顺带扫到相邻两路上贴脸的敌人（前排群体，像《保卫萝卜》的太阳塔）
      if (u.type === 'blade' && !u.hero) this._bladeCleave(u, target, dmg);
      // 长枪突刺穿透：同排、目标身后 reach 格内最多 count 名敌人吃 mult 伤害
      if (u.type === 'spear' && !u.hero) {
        this._spearPierce(u, target, dmg);
        // 突刺定身：把主目标按在原地（首领免疫），枪因此成为「守住一列」的控场位
        if (C.UNITS.spear.stun > 0 && target.hp > 0 && !target.boss) {
          target.stun = Math.max(target.stun || 0, C.UNITS.spear.stun);
        }
      }
      u.flash = 0.22;
      this._emit({
        type: 'unitAttack', uid: u.uid, anim: u.anim, lane: Math.floor(i / B.cols), col: i % B.cols,
        from: { x: u._x, y: u._y }, to: { x: target.x, y: cy(target.lane) },
        to2: second ? { x: second.x, y: cy(second.lane) } : null,
        dmg: Math.round(dmg), hero: u.hero || null, kind: target.kind
      });
    }
  };

  // 刀盾兵横斩：目标左右各一路、与目标同高度（±1.1 格）的敌人吃 50%。
  // 职责分工：刀 = 前排群体，枪 = 单列穿透，弓 = 全排，骑 = 冲锋贯穿。
  Game.prototype._bladeCleave = function (u, target, dmg) {
    var p = C.UNITS.blade.cleave;
    if (!p) return [];
    var hits = [];
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e === target || e.hp <= 0) continue;
      if (Math.abs(e.lane - target.lane) > 1) continue;
      if (Math.abs(e.x - target.x) > B.cell * 1.1) continue;
      hits.push(e);
    }
    hits = hits.slice(0, p.count);
    for (var k = 0; k < hits.length; k++) {
      this._hitEnemy(hits[k], dmg * p.mult, u);
      hits[k].stun = Math.max(hits[k].stun || 0, p.stun || 0);
    }
    if (hits.length) this._emit({ type: 'cleaveHit', count: hits.length + 1, lane: target.lane, x: target.x, y: cy(target.lane) });
    return hits;
  };

  // 长枪突刺穿透：一枪打穿排在后面的那个敌人（配合敌人 1.05 格排队）。
  // 和轻骑的贯穿同源，但更廉价、单体倍率更低——枪的职责是「清理一列」，不是爆发。
  Game.prototype._spearPierce = function (u, target, dmg) {
    var p = C.UNITS.spear.pierce;
    if (!p) return [];
    var reach = target.x + B.cell * p.reach;
    var hits = [];
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e === target || e.hp <= 0) continue;
      if (e.lane !== target.lane) continue;
      if (e.x < target.x || e.x > reach) continue;
      hits.push(e);
    }
    hits.sort(function (a, b) { return a.x - b.x; });
    hits = hits.slice(0, p.count);
    for (var k = 0; k < hits.length; k++) {
      this._hitEnemy(hits[k], dmg * p.mult, u);
      // 定身随穿透一起走：枪要按住的不是一个人，而是「这一列」
      if (C.UNITS.spear.stun > 0 && hits[k].hp > 0 && !hits[k].boss) {
        hits[k].stun = Math.max(hits[k].stun || 0, C.UNITS.spear.stun);
      }
    }
    if (hits.length) this._emit({ type: 'pierceHit', count: hits.length + 1, lane: target.lane, x: target.x, y: cy(target.lane) });
    return hits;
  };

  // 轻骑冲锋贯穿：目标身后 reach 格内、同排最多 count 名敌人吃 mult 伤害。
  // 这是骑兵不可替代的职责——只有它能一击打穿扎堆成列的敌人。
  Game.prototype._chargePierce = function (u, target, dmg) {
    var p = C.UNITS.rider.pierce;
    var reach = target.x + B.cell * p.reach;
    var hits = [];
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e === target || e.hp <= 0) continue;
      if (e.lane !== target.lane) continue;
      if (e.x < target.x || e.x > reach) continue;
      hits.push(e);
    }
    hits.sort(function (a, b) { return a.x - b.x; });
    hits = hits.slice(0, p.count);
    for (var k = 0; k < hits.length; k++) this._hitEnemy(hits[k], dmg * p.mult, u);
    if (hits.length) this._emit({ type: 'chargeHit', count: hits.length + 1, x: target.x, y: cy(target.lane) });
    return hits;
  };

  // 冲锋撞击：把目标往后顶 knock 格（首领免疫）。这是骑兵独有的「控场」职责——
  // 弓手负责输出，只有骑兵能把压到脸上的敌人重新顶回去，换来重新集火的时间。
  Game.prototype._chargeKnockback = function (target) {
    if (!target || target.knockImmune) return;
    var maxX = B.x + B.cols * B.cell + 34;
    var nx = Math.min(maxX, target.x + B.cell * C.UNITS.rider.knock);
    if (nx > target.x) {
      target.x = nx;
      target.knock = 0.18;
      this._emit({ type: 'knockback', x: target.x, y: cy(target.lane), lane: target.lane });
    }
  };

  Game.prototype._liveStats = function (u) {
    if (u.hero) return R.heroStats(u.hero, this.passive);
    return R.unitStats(u.type, u.level, this.passive, u.rarity);
  };

  Game.prototype._hitEnemy = function (e, dmg, from, tag) {
    // 重甲只改「受到某兵种的伤害」，不改敌方输出，也不改全局倍率：
    // 弓的抛射减半、长枪破甲加成、刀/骑/技能按原样。
    if (e.armor && from && from.type && e.armor[from.type] !== undefined) {
      dmg *= e.armor[from.type];
    }
    // 蛮王暴怒破绽：半血后受到的所有伤害 ×1.25（与重甲是相乘关系，互不覆盖）
    if (e.boss && e.enraged && C.ENEMIES.boss.enrage) dmg *= C.ENEMIES.boss.enrage.takenMult;
    e.hp -= dmg;
    e.hurt = 0.14;
    this.totalDamage += dmg;
    this._emit({
      type: 'dmg', x: e.x, y: cy(e.lane) - 8, value: Math.round(dmg), kind: e.kind,
      by: from && from.type ? from.type : null, tag: tag || 'unit'
    });
    if (e.hp <= 0) {
      var idx = this.enemies.indexOf(e);
      if (idx >= 0) this._killEnemy(e, idx);
    }
  };

  // 武将的持续职责：光环（刘备）、召唤（曹操）、技能冷却。
  Game.prototype._heroTick = function (u, idx, dt) {
    var def = C.HEROES[u.hero];
    u.skillCd -= dt;
    if (u.skillCd <= 0) {
      var alive = this.enemies.some(function (e) { return e.hp > 0; });
      if (alive) this._heroSkill(u, idx);
      else if (def.skill.kind !== 'support' && def.skill.kind !== 'summon') u.skillCd = 0;
    }
    if (def.aura) {
      u.auraT = (u.auraT === undefined ? def.aura.interval : u.auraT) - dt;
      if (u.auraT <= 0) {
        u.auraT = def.aura.interval;
        this._heroAura(u, def.aura);
      }
    }
    if (def.summon) {
      u.summonT = (u.summonT === undefined ? def.summon.cd : u.summonT) - dt;
      if (u.summonT <= 0) {
        u.summonT = def.summon.cd;
        this._heroSummon(u, idx, def.summon);
      }
    }
  };

  // 刘备·仁德：给半径内至多 max 名残血友军回血（不含自己，避免变成单兵不死）
  Game.prototype._heroAura = function (u, aura) {
    var r = aura.radius * B.cell;
    var healed = 0, total = 0;
    for (var i = 0; i < this.board.length; i++) {
      var t = this.board[i];
      if (!t || t.isFrag || t === u) continue;
      if (t.hp >= t.maxHp) continue;
      var dx = t._x - u._x, dy = t._y - u._y;
      if (dx * dx + dy * dy > r * r) continue;
      if (healed >= aura.max) break;
      var h = Math.min(aura.heal, t.maxHp - t.hp);
      t.hp += h;
      healed += 1;
      total += h;
    }
    if (healed) {
      this._emit({
        type: 'support', x: u._x, y: u._y, count: healed,
        heal: Math.round(total), radius: aura.radius
      });
    }
  };

  // 曹操·虎豹骑：在半径内最近的空格召出一名临时友军，到期自行离场
  Game.prototype._heroSummon = function (u, idx, cfg) {
    var lane0 = Math.floor(idx / B.cols), col0 = idx % B.cols;
    var best = -1, bestD = Infinity;
    for (var i = 0; i < this.board.length; i++) {
      if (!this.unlocked[i] || this.board[i]) continue;
      var d = Math.abs(Math.floor(i / B.cols) - lane0) + Math.abs(i % B.cols - col0);
      if (d > cfg.radius) continue;
      if (d < bestD) { bestD = d; best = i; }
    }
    if (best < 0) return false;
    var s = this._makeUnit(cfg.kind, cfg.level, undefined, null, 1);
    s.summoned = true;
    s.life = cfg.life;
    this._place(s, Math.floor(best / B.cols), best % B.cols);
    this._emit({
      type: 'summonAlly', lane: Math.floor(best / B.cols), col: best % B.cols,
      x: s._x, y: s._y, kind: cfg.kind
    });
    return true;
  };

  Game.prototype._heroSkill = function (u, idx) {
    var st = this._liveStats(u);
    var sk = st.skill;
    var lane = Math.floor(idx / B.cols);
    var self = this;
    if (sk.kind === 'lane') {
      u.skillCd = sk.cd;
      for (var h = 0; h < sk.hits; h++) {
        var list = this.enemies.filter(function (e) { return e.hp > 0 && e.lane === lane; });
        list.forEach(function (e) { self._hitEnemy(e, sk.dmg, u); });
      }
      this._emit({ type: 'heroSkill', hero: u.hero, kind: 'lane', lane: lane, x: u._x, y: u._y });
    } else if (sk.kind === 'cleave') {
      u.skillCd = sk.cd;
      var near = this.enemies
        .filter(function (e) { return e.hp > 0 && Math.abs(e.lane - lane) <= 1 && e.x > u._x - B.cell; })
        .sort(function (a, b) { return a.x - b.x; })
        .slice(0, 4);
      near.forEach(function (e) {
        self._hitEnemy(e, sk.dmg, u);
        e.stun = Math.max(e.stun || 0, sk.stun || 0.5);
      });
      this._emit({ type: 'heroSkill', hero: u.hero, kind: 'cleave', lane: lane, x: u._x, y: u._y });
    } else if (sk.kind === 'support') {
      // 仁德：只治疗，不抢输出；没人可治就把冷却压到 1 秒，不浪费一次技能
      var r = (sk.radius || 2.6) * B.cell;
      var healed = 0;
      for (var bi = 0; bi < this.board.length; bi++) {
        var t = this.board[bi];
        if (!t || t.isFrag || t === u || t.hp >= t.maxHp) continue;
        var dx = t._x - u._x, dy = t._y - u._y;
        if (dx * dx + dy * dy > r * r) continue;
        t.hp = Math.min(t.maxHp, t.hp + sk.heal);
        healed += 1;
      }
      if (!healed) { u.skillCd = 1; return; }
      u.skillCd = sk.cd;
      this._emit({ type: 'heroSkill', hero: u.hero, kind: 'support', lane: lane, x: u._x, y: u._y, count: healed });
    } else if (sk.kind === 'summon') {
      var made = 0;
      for (var c = 0; c < (sk.count || 1); c++) {
        if (this._heroSummon(u, idx, { kind: 'rider', level: 1, life: 14, radius: 2 + c })) made += 1;
      }
      if (!made) { u.skillCd = 1; return; }
      u.skillCd = sk.cd;
      this._emit({ type: 'heroSkill', hero: u.hero, kind: 'summon', lane: lane, x: u._x, y: u._y, count: made });
    } else {
      u.skillCd = sk.cd;
      var all = this.enemies.filter(function (e) { return e.hp > 0; });
      for (var k = 0; k < 8; k++) {
        if (!all.length) break;
        var t2 = all[this.rng.int(0, all.length - 1)];
        this._hitEnemy(t2, sk.dmg, u);
      }
      this._emit({ type: 'heroSkill', hero: u.hero, kind: 'volley', lane: lane, x: u._x, y: u._y });
    }
  };

  Game.prototype._checkWaveClear = function () {
    if (this.phase !== 'battle') return;
    if (this.wavePhase !== 'fight') return;
    if (this.baseHp <= 0) return;
    var pending = this.spawned < this.queue.length;
    if (pending) return;
    if (this.enemies.length > 0) return;
    // 首领波必须先把蛮王打退（击杀或突破城墙），否则开场空窗会被误判为清波
    if (this.wave.boss && !this.bossResolved) return;

    this.wavesCleared += 1;
    var reward = this.wave.reward || {};
    if (reward.gold) this.gold += reward.gold;
    if (reward.merit) this.merit += reward.merit;
    if (reward.shovel) this._grantPiece('shovel');
    var fragGot = null;
    if (reward.fragLeft) {
      // 固定一位武将，第 3 波给左字、第 6 波给右字：保证一局至少能合出 1 名将
      this.heroPair = this.rng.pick(Object.keys(C.HEROES));
      this._grantFrag(this.heroPair, 0);
      fragGot = C.HEROES[this.heroPair].chars[0];
    }
    if (reward.fragRight && this.heroPair) {
      this._grantFrag(this.heroPair, 1);
      fragGot = C.HEROES[this.heroPair].chars[1];
    }
    this._emit({ type: 'waveClear', wave: this.wave.id, gold: reward.gold || 0, merit: reward.merit || 0, frag: fragGot });
    if (this.waveIndex + 1 >= C.WAVES.length) {
      this._finish(true);
      return;
    }
    this.wavePhase = 'clear';
    this.clearT = 0;
  };

  // ---------- 玩家操作 ----------
  Game.prototype.recruitCost = function () {
    var c = C.ECON.recruitBase + C.ECON.recruitStep * this.recruitCount - C.ECON.recruitDecayPerWave * this.wavesCleared;
    return Math.max(C.ECON.recruitMin, Math.round(c));
  };

  Game.prototype.freeSlot = function () {
    for (var i = 0; i < this.tray.length; i++) if (!this.tray[i]) return i;
    return -1;
  };

  Game.prototype.recruit = function () {
    if (this.phase !== 'battle') return { ok: false, reason: 'phase' };
    var slot = this.freeSlot();
    if (slot < 0) return { ok: false, reason: 'full' };
    var cost = this.recruitCost();
    if (this.gold < cost) return { ok: false, reason: 'gold' };
    this.gold -= cost;
    this.recruitCount += 1;
    var piece = this._rollPiece();
    this.tray[slot] = piece;
    this._emit({ type: 'recruit', piece: piece, cost: cost, slot: slot });
    return { ok: true, piece: piece, cost: cost, slot: slot };
  };

  Game.prototype._typeWeights = function () {
    var bias = C.DRAW.typeBias || 0;
    var counts = {};
    C.UNIT_ORDER.forEach(function (t) { counts[t] = 0; });
    var i, u, p;
    for (i = 0; i < this.board.length; i++) {
      u = this.board[i];
      if (u && u.type && counts[u.type] !== undefined) counts[u.type] += Math.pow(2, u.level - 1);
    }
    for (i = 0; i < this.tray.length; i++) {
      p = this.tray[i];
      if (p && p.kind === 'unit' && counts[p.type] !== undefined) counts[p.type] += Math.pow(2, p.level - 1);
    }
    return C.UNIT_ORDER.map(function (t) { return [t, 1 + bias * counts[t]]; });
  };

  Game.prototype._rollPiece = function () {
    var pick = this.rng.weighted([
      ['unit', C.DRAW.base],
      ['shovel', C.DRAW.shovel],
      ['frag', this.wavesCleared >= C.DRAW.fragmentFromWave ? C.DRAW.fragment : 0]
    ]);
    if (pick === 'shovel') return this._piece('shovel');
    if (pick === 'frag') {
      var lefts = [], rights = [];
      Object.keys(C.FRAGMENTS).forEach(function (k) {
        if (C.FRAGMENTS[k].index === 0) lefts.push(k); else rights.push(k);
      });
      var pool = this.rng.chance(0.68) ? lefts : rights;
      return this._piece('frag', null, 1, this.rng.pick(pool));
    }
    var type = C.DRAW.typeBias > 0 ? this.rng.weighted(this._typeWeights()) : this.rng.pick(C.UNIT_ORDER);
    var lvl = 1;
    if (this.rng.chance(C.DRAW.level3Chance)) lvl = 3;
    else if (this.rng.chance(C.DRAW.level2Chance)) lvl = 2;
    if (this.wavesCleared >= 5 && lvl === 1 && this.rng.chance(C.DRAW.lateLevelUp)) lvl = 2;
    // 稀有度：白 60 / 绿 27 / 蓝 10 / 橙 3，高阶牌另有下限（2 阶至少绿、3 阶至少蓝）
    var pairs = C.RARITY.map(function (r, i) { return [i, r.weight]; });
    var rarity = this.rarityRng.weighted(pairs);
    var floor = C.DRAW.rarityLevelFloor[lvl - 1] || 0;
    if (rarity < floor) rarity = floor;
    return this._piece('unit', type, lvl, undefined, rarity);
  };

  Game.prototype._grantPiece = function (kind) {
    var slot = this.freeSlot();
    if (slot < 0) { this.gold += 12; return -1; }
    this.tray[slot] = this._piece(kind);
    return slot;
  };

  Game.prototype._grantFrag = function (hero, index) {
    var slot = this.freeSlot();
    if (slot < 0) {
      // 「一局至少能合出一名将」是保底承诺：手牌满时不丢字牌，
      // 先挂在 pendingFrags，等玩家腾出一格再自动落回手牌。
      this.pendingFrags = this.pendingFrags || [];
      this.pendingFrags.push('f_' + hero + '_' + index);
      return -1;
    }
    this.tray[slot] = this._piece('frag', null, 1, 'f_' + hero + '_' + index);
    return slot;
  };

  Game.prototype._flushPendingFrags = function () {
    if (!this.pendingFrags || !this.pendingFrags.length) return;
    while (this.pendingFrags.length) {
      var slot = this.freeSlot();
      if (slot < 0) return;
      this.tray[slot] = this._piece('frag', null, 1, this.pendingFrags.shift());
    }
  };

  Game.prototype._makeUnit = function (type, level, frag, hero, rarity) {
    if (frag) {
      // 字牌：不是作战单位，不可被攻击、不拦截敌人
      return {
        uid: this.uid++, isFrag: true, frag: frag, type: null, level: 1,
        hp: 0, maxHp: 0, blocks: false, cd: 0, flash: 0, hurt: 0,
        born: this.elapsed
      };
    }
    var stats = hero ? R.heroStats(hero, this.passive) : null;
    if (!stats) stats = R.unitStats(type, level, this.passive, rarity);
    var u = {
      uid: this.uid++,
      type: type,
      level: level,
      rarity: rarity || 0,
      frag: frag,
      hero: hero || null,
      hp: stats.maxHp,
      maxHp: stats.maxHp,
      cd: 0.2,
      flash: 0,
      hurt: 0,
      blocks: stats.blocks,
      anim: stats.anim,
      range: stats.range,
      role: stats.role,
      // 职责计时器：只有刘备/曹操会用到，其他单位是 undefined（不参与 tick）
      auraT: stats.aura ? stats.aura.interval : undefined,
      summonT: stats.summon ? stats.summon.cd : undefined,
      skillCd: hero ? C.HEROES[hero].skill.cd * 0.5 : 0,
      // 轻骑「落地首击冲锋」：新上阵/刚合成的骑兵第一下就冲锋贯穿。
      // 否则要打满 3.5 秒攻击时间才第一次冲锋，等它冲出来，成列的敌人已经把前排打穿。
      chargeT: type === 'rider' && !hero ? C.UNITS.rider.chargeCd : 0,
      born: this.elapsed
    };
    return u;
  };

  Game.prototype._place = function (u, lane, col) {
    var idx = R.cellIndex(lane, col, B.cols);
    this.board[idx] = u;
    u._x = cx(col);
    u._y = cy(lane);
    u.lane = lane;
    u.col = col;
    return idx;
  };

  Game.prototype.deploy = function (slotIndex, lane, col) {
    if (this.phase !== 'battle') return { ok: false, reason: 'phase' };
    var piece = this.tray[slotIndex];
    if (!piece) return { ok: false, reason: 'empty' };
    if (lane < 0 || lane >= B.lanes || col < 0 || col >= B.cols) return { ok: false, reason: 'bounds' };
    var idx = R.cellIndex(lane, col, B.cols);

    if (piece.kind === 'shovel') {
      if (this.unlocked[idx]) return this._reject('铲子只能挖开未解锁的格子');
      if (!R.canDig(this.unlocked, lane, col, B.lanes, B.cols)) return this._reject('只能从已解锁的格子向外挖');
      this.unlocked[idx] = true;
      this.tray[slotIndex] = null;
      this._emit({ type: 'dig', lane: lane, col: col, x: cx(col), y: cy(lane) });
      return { ok: true, kind: 'dig' };
    }

    if (!this.unlocked[idx]) return this._reject('该格尚未解锁，先用铲子挖开');

    var cell = this.board[idx];
    if (piece.kind === 'frag') {
      if (!cell) {
        var fu = this._makeUnit(null, 1, piece.frag, null);
        this._place(fu, lane, col);
        this.tray[slotIndex] = null;
        this._emit({ type: 'place', lane: lane, col: col, frag: piece.frag });
        return { ok: true, kind: 'frag' };
      }
      var fm = R.fragmentMerge(cell, { frag: piece.frag });
      if (!fm || fm.error) return this._reject('字牌需与同一位武将的另一半合体');
      var hero = fm.hero;
      var hu = this._makeUnit(C.HEROES[hero].type, C.LEVELS.max, undefined, hero);
      this._place(hu, lane, col);
      this.tray[slotIndex] = null;
      this._emit({ type: 'heroForm', hero: hero, lane: lane, col: col, x: cx(col), y: cy(lane) });
      return { ok: true, kind: 'hero', hero: hero };
    }

    // 兵牌
    if (!cell) {
      var u = this._makeUnit(piece.type, piece.level, undefined, null, piece.rarity);
      this._place(u, lane, col);
      this.tray[slotIndex] = null;
      this._emit({ type: 'place', lane: lane, col: col, unit: piece.type, level: piece.level, rarity: piece.rarity });
      return { ok: true, kind: 'place' };
    }
    if (cell.frag !== undefined) return this._reject('字牌格不能放兵');
    if (!R.canMergeUnit(cell, { type: piece.type, level: piece.level })) {
      if (cell.level >= C.LEVELS.max) return this._reject('已是最高阶，不能再合成');
      return this._reject('需同兵种同阶才能合成');
    }
    var prevRarity = cell.rarity || 0;
    cell.level += 1;
    cell.rarity = R.mergeRarity(cell.rarity, piece.rarity);
    var st = R.unitStats(cell.type, cell.level, this.passive, cell.rarity);
    cell.maxHp = st.maxHp;
    cell.hp = st.maxHp;
    cell.flash = 0.4;
    this.tray[slotIndex] = null;
    this._emit({
      type: 'merge', lane: lane, col: col, level: cell.level, unitType: cell.type,
      rarity: cell.rarity, prevRarity: prevRarity
    });
    return { ok: true, kind: 'merge', level: cell.level };
  };

  // 棋盘内拖动：移动或合成
  Game.prototype.moveUnit = function (fromLane, fromCol, toLane, toCol) {
    if (this.phase !== 'battle') return { ok: false, reason: 'phase' };
    var fi = R.cellIndex(fromLane, fromCol, B.cols);
    var ti = R.cellIndex(toLane, toCol, B.cols);
    if (fi === ti) return { ok: false, reason: 'same' };
    var src = this.board[fi];
    if (!src) return { ok: false, reason: 'empty' };
    if (!this.unlocked[ti]) return this._reject('该格尚未解锁');
    var dst = this.board[ti];
    if (!dst) {
      this.board[fi] = null;
      this._place(src, toLane, toCol);
      this._emit({ type: 'moveUnit', lane: toLane, col: toCol });
      return { ok: true, kind: 'move' };
    }
    if (dst === src) return { ok: false, reason: 'same' };
    var merged = false;
    if (src.frag !== undefined && dst.frag !== undefined) {
      var fm = R.fragmentMerge(dst, src);
      if (fm && !fm.error) {
        var hu = this._makeUnit(C.HEROES[fm.hero].type, C.LEVELS.max, undefined, fm.hero);
        this.board[fi] = null;
        this._place(hu, toLane, toCol);
        merged = true;
        this._emit({ type: 'heroForm', hero: fm.hero, lane: toLane, col: toCol, x: cx(toCol), y: cy(toLane) });
        return { ok: true, kind: 'hero', hero: fm.hero };
      }
    }
    if (R.canMergeUnit(dst, src)) {
      var prevRarity2 = dst.rarity || 0;
      dst.level += 1;
      dst.rarity = R.mergeRarity(dst.rarity, src.rarity);
      var st = R.unitStats(dst.type, dst.level, this.passive, dst.rarity);
      dst.maxHp = st.maxHp;
      dst.hp = st.maxHp;
      dst.flash = 0.4;
      this.board[fi] = null;
      this._emit({
        type: 'merge', lane: toLane, col: toCol, level: dst.level, unitType: dst.type,
        rarity: dst.rarity, prevRarity: prevRarity2
      });
      return { ok: true, kind: 'merge', level: dst.level };
    }
    // 不能合成时不再一律拒绝：两枚棋子直接换位（见 swapUnits）。
    // 玩家把前排兵和后排兵对调、把残血兵换到刘备身边，走的都是这条路。
    return this.swapUnits(fromLane, fromCol, toLane, toCol);
  };

  /*
   * 棋盘换位：两枚棋子互换位置，**免费**。
   * 经济里只有「抽卡 / 合成 / 铲子」三条出口，换位是操作而不是资源：
   * 摆错一格已经被少打一轮惩罚，再收一次馒头会让新手直接放弃调整。
   * 约束：两格都必须已解锁且都有棋子；字牌也能换（只是挪位置，不触发合体）。
   */
  Game.prototype.swapUnits = function (aLane, aCol, bLane, bCol) {
    if (this.phase !== 'battle') return { ok: false, reason: 'phase' };
    if (aLane === bLane && aCol === bCol) return { ok: false, reason: 'same' };
    var ai = R.cellIndex(aLane, aCol, B.cols);
    var bi = R.cellIndex(bLane, bCol, B.cols);
    if (!this.unlocked[ai] || !this.unlocked[bi]) return this._reject('换位只能在已解锁的格子之间');
    var a = this.board[ai], b = this.board[bi];
    if (!a || !b) return this._reject('换位需要两个格子里都有棋子');
    this.board[ai] = null;
    this.board[bi] = null;
    this._place(b, aLane, aCol);
    this._place(a, bLane, bCol);
    this._emit({
      type: 'swap',
      a: { lane: aLane, col: aCol }, b: { lane: bLane, col: bCol },
      aType: a.type || 'frag', bType: b.type || 'frag',
      aHero: a.hero || null, bHero: b.hero || null
    });
    return { ok: true, kind: 'swap' };
  };

  Game.prototype._reject = function (msg) {
    this.hint = { text: msg, t: 1.4 };
    this._emit({ type: 'reject', text: msg });
    return { ok: false, reason: 'rule', text: msg };
  };

  Game.prototype.castSkill = function () {
    if (this.phase !== 'battle') return { ok: false, reason: 'phase' };
    if (this.skillCd > 0) return { ok: false, reason: 'cd' };
    if (!this.enemies.length) return { ok: false, reason: 'noEnemy' };
    this.skillCd = C.SKILL.cd;
    this.skillUses += 1;
    var self = this;
    this.enemies.slice().forEach(function (e) {
      if (e.hp <= 0) return;
      self._hitEnemy(e, C.SKILL.dmg, null);
      if (e.hp > 0) e.burn = { dps: C.SKILL.burn.dps, t: C.SKILL.burn.dur };
    });
    this._emit({ type: 'skill' });
    return { ok: true };
  };

  Game.prototype.upgradeInfo = function (key) {
    var def = null;
    for (var i = 0; i < C.UPGRADES.length; i++) if (C.UPGRADES[i].key === key) def = C.UPGRADES[i];
    if (!def) return null;
    var lv = this.passive[key] || 0;
    return {
      def: def, level: lv, max: def.max,
      cost: lv < def.max ? def.cost[lv] : 0,
      ready: lv < def.max && this.merit >= def.cost[lv]
    };
  };

  Game.prototype.buyUpgrade = function (key) {
    var info = this.upgradeInfo(key);
    if (!info) return { ok: false, reason: 'unknown' };
    if (info.level >= info.max) return { ok: false, reason: 'max' };
    if (this.merit < info.cost) return this._reject('军功不足');
    this.merit -= info.cost;
    this.passive[key] += 1;
    if (key === 'wall') {
      this.baseMax = Math.min(C.BASE.maxHp, this.baseMax + 1);
      this.baseHp = Math.min(this.baseMax, this.baseHp + 1);
    }
    this._emit({ type: 'upgrade', key: key, level: this.passive[key] });
    return { ok: true, level: this.passive[key] };
  };

  Game.prototype.claimAdSupply = function () {
    if (this.adSupplyUsed) return { ok: false, reason: 'used' };
    if (this.phase !== 'battle') return { ok: false, reason: 'phase' };
    this.adSupplyUsed = true;
    this.gold += C.ECON.adSupplyGold;
    this._emit({ type: 'adSupply', gold: C.ECON.adSupplyGold });
    return { ok: true, gold: C.ECON.adSupplyGold };
  };

  Game.prototype.revive = function () {
    if (this.phase !== 'lost') return { ok: false, reason: 'phase' };
    if (this.revives >= 1) return { ok: false, reason: 'used' };
    this.revives += 1;
    this.phase = 'battle';
    this.baseHp = Math.min(this.baseMax, C.ECON.reviveHp);
    this.enemies.length = 0;
    this.boss = null;
    this.skillCd = 0;
    this.wavePhase = 'fight';
    this.waveT = Math.max(this.waveT, 1);
    this._emit({ type: 'revive' });
    return { ok: true };
  };

  Game.prototype.waveProgress = function () {
    return {
      spawned: this.spawned,
      total: this.queue.length,
      alive: this.enemies.length
    };
  };

  Game.prototype.snapshot = function () {
    return {
      phase: this.phase,
      wave: this.wave.id,
      waveTitle: this.wave.title,
      wavePhase: this.wavePhase,
      baseHp: this.baseHp,
      baseMax: this.baseMax,
      gold: this.gold,
      merit: this.merit,
      kills: this.kills,
      wavesCleared: this.wavesCleared,
      recruitCost: this.recruitCost(),
      skillCd: this.skillCd,
      skillReady: this.skillCd <= 0,
      passive: { blade: this.passive.blade, drill: this.passive.drill, wall: this.passive.wall },
      elapsed: this.elapsed,
      score: this.score,
      rating: this.rating ? this.rating.key : null,
      tray: this.tray.map(function (p) { return p ? { kind: p.kind, type: p.type, level: p.level, frag: p.frag } : null; }),
      progress: this.waveProgress(),
      revives: this.revives,
      adSupplyUsed: this.adSupplyUsed,
      lostCause: this.lostCause,
      breaches: this.breaches,
      bossHp: this.boss ? Math.round(this.boss.hp) : 0,
      bossMaxHp: this.boss ? this.boss.maxHp : 0
    };
  };

  return { Game: Game, cx: cx, cy: cy, BOARD: B };
});
