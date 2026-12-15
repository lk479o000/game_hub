/**
 * 长坂护幼 · 纯规则层
 * 只依赖配置与种子随机数，不触碰 Canvas / tt / DOM，可 headless 测试。
 */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Core = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var hasNode = typeof module === 'object' && module.exports && typeof require === 'function';
  var Config = hasNode ? require('./config.js') : root.CBH.Config;
  var Rng = hasNode ? require('./rng.js') : root.CBH.Rng;

  var TAU = Math.PI * 2;
  // 首领出招名：读招时直接写在红圈/直线上，玩家不用猜这一下是什么
  var BossMoveName = { sweep: '横扫', volley: '箭雨', charge: '冲锋' };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist2(ax, ay, bx, by) {
    var dx = ax - bx, dy = ay - by;
    return dx * dx + dy * dy;
  }
  function dist(ax, ay, bx, by) { return Math.sqrt(dist2(ax, ay, bx, by)); }
  function normAngle(a) {
    while (a > Math.PI) a -= TAU;
    while (a < -Math.PI) a += TAU;
    return a;
  }
  function angleDiff(a, b) { return Math.abs(normAngle(a - b)); }

  function GameCore(options) {
    options = options || {};
    this.seed = options.seed || 20260307;
    this.rng = Rng.create(this.seed);
    // 稀有度用独立随机流：不让「掉落品阶」的变化扰动战斗随机（出怪列、暴击）
    this.rarityRng = Rng.create((this.seed ^ 0x5bd1e995) >>> 0);
    this.events = [];
    this.state = 'menu';
    this.time = 0;
    this.difficultyId = options.difficulty || 'normal';
    this.difficulty = Config.getDifficulty(this.difficultyId);
    // 首局新手护航：只影响前两波的出怪密度与「猎幼」行为，不改任何战斗数值
    this.novice = !!options.novice;
    this.buildTags = { attack: 0, defense: 0, escort: 0 };

    this.player = null;
    this.adou = null;
    this.enemies = [];
    this.projectiles = [];
    this.drops = [];
    this.enemySeq = 0;

    this.wave = 0;
    this.waveName = '';
    this.waveTime = 0;
    this.spawnPlan = [];
    this.spawnIndex = 0;
    this.waveBanner = 0;
    this.waveTip = '';
    this.score = 0;
    this.stats = Config.baseStats();
    this.upgradeChoices = [];
    this.reviveUsed = false;
    this.bossDown = false;
    this.winTimer = 0;
    this.bonusPending = false;
    this.lastMoveX = 0;
    this.lastMoveY = 1;
    this.killCount = 0;
    this.hitStop = 0;
    this.tauntTimer = 0;
    this.adouDanger = false;
    this.lastAdouSource = '';

    this.resetRunState();
  }

  GameCore.prototype.setDifficulty = function (id) {
    this.difficultyId = id;
    this.difficulty = Config.getDifficulty(id);
    if (this.state === 'menu' || this.state === 'win' || this.state === 'lose') {
      this.resetRunState();
    }
  };

  GameCore.prototype.resetRunState = function () {
    this.time = 0;
    this.score = 0;
    this.stats = Config.baseStats();
    this.upgradeChoices = [];
    this.reviveUsed = false;
    this.bossDown = false;
    this.winTimer = 0;
    this.wave = 0;
    this.waveName = '';
    this.waveTime = 0;
    this.spawnPlan = [];
    this.spawnIndex = 0;
    this.waveBanner = 0;
    this.waveTip = '';
    this.enemies = [];
    this.projectiles = [];
    this.drops = [];
    this.banners = [];
    this.killCount = 0;
    this.bonusPending = false;
    this.hitStop = 0;
    this.winInfo = null;
    this.lastLoseReason = '';
    this.lastAdouSource = '';
    this.lastPlayerSource = '';
    this.reinforceT = 0;
    this.tauntTimer = 0;
    this.adouDanger = false;
    this.buildTags = { attack: 0, defense: 0, escort: 0 };
    this.evolutions = { attack: false, defense: false, escort: false };
    this.bossBanner = 0;
    this.bossBannerText = '';
    this.enemySeq = 0;
    this.companionSeq = 0;
    this.interceptCount = 0;
    this.companionDeaths = 0;
    this.companionMoveCd = 0;
    this.campCd = 0.8;
    this.lastMoveX = 0;
    this.lastMoveY = 1;
    var adouMax = this.difficulty.adouMax || Config.ADOU.maxHearts;
    this.coins = Config.MERGE.startCoins;
    this.tray = [null, null, null, null];
    this.trayTimer = Config.MERGE.refill;
    this.companions = [];
    this.shopUsed = {};
    this.player = {
      x: 360, y: 742, radius: Config.PLAYER.radius,
      hp: Config.PLAYER.maxHp, maxHp: Config.PLAYER.maxHp,
      face: -Math.PI / 2,
      attackCd: 0.15,
      invuln: 0,
      shieldHp: 0,
      shieldTimer: 0,
      dashTimer: 0,
      dashDirX: 0, dashDirY: -1,
      dashHits: null,
      dashCd: 0,
      shieldCd: 0,
      tauntCd: 0,
      moveX: 0, moveY: 0,
      walkPhase: 0,
      // 移动状态机（idle / walk / run / sprint / turn / attack / heavy）
      motion: 'idle', prevMotion: 'idle', motionT: 0,
      stepPhase: 0, stepIndex: 0,
      attackPose: 0,
      heavyStrikeT: 0,
      heavy: null,
      attackSeq: 0
    };
    this.adou = {
      x: Config.ADOU.camp.x, y: Config.ADOU.camp.y, radius: Config.ADOU.radius,
      hearts: adouMax, max: adouMax,
      invuln: 0, regenCd: Config.ADOU.regenInterval || 35
    };
    // 开局给两张兵符，玩家第一眼就能看懂合成
    this.tray[0] = { kind: this.rngTileKind(), level: 1, rarity: this.rollRarity() };
    this.tray[1] = { kind: this.tray[0].kind, level: 1, rarity: this.tray[0].rarity };
    this.tray[2] = { kind: this.rngTileKind(), level: 1, rarity: this.rollRarity() };
  };

  GameCore.prototype.emit = function (type, data) {
    var ev = { type: type };
    if (data) {
      for (var k in data) {
        if (k !== 'type' && Object.prototype.hasOwnProperty.call(data, k)) ev[k] = data[k];
      }
    }
    this.events.push(ev);
  };

  GameCore.prototype.drainEvents = function () {
    var out = this.events;
    this.events = [];
    return out;
  };

  /* --------------------------- 兵营 / 合成 / 征兵 --------------------------- */
  GameCore.prototype.rngTileKind = function () {
    var kinds = Object.keys(Config.TILE_KINDS);
    var total = 0;
    var i;
    for (i = 0; i < kinds.length; i++) total += Config.TILE_KINDS[kinds[i]].weight;
    var r = this.rng.next() * total;
    for (i = 0; i < kinds.length; i++) {
      r -= Config.TILE_KINDS[kinds[i]].weight;
      if (r <= 0) return kinds[i];
    }
    return kinds[0];
  };

  GameCore.prototype.addTile = function (kind) {
    for (var i = 0; i < this.tray.length; i++) {
      if (!this.tray[i]) {
        var rarity = this.rollRarity();
        this.tray[i] = { kind: kind || this.rngTileKind(), level: 1, rarity: rarity };
        this.emit('tileAdd', { slot: i, kind: this.tray[i].kind, rarity: rarity });
        return i;
      }
    }
    return -1;
  };

  /** 稀有度抽取：权重随波次上移，第 6 波才可能见到传说/无双 */
  GameCore.prototype.rollRarity = function () {
    var table = Config.RARITY.weights;
    var w = table[clamp(this.wave || 1, 1, 6)] || table[1];
    var total = 0;
    var i;
    for (i = 0; i < w.length; i++) total += w[i];
    var r = (this.rarityRng || this.rng).next() * total;
    for (i = 0; i < w.length; i++) {
      r -= w[i];
      if (r <= 0) return i;
    }
    return 0;
  };

  GameCore.prototype.rarityTier = function (idx) {
    var tiers = Config.RARITY.tiers;
    return tiers[clamp(idx || 0, 0, tiers.length - 1)];
  };

  GameCore.prototype.updateTray = function (dt) {
    if (this.state !== 'battle') return;
    this.trayTimer -= dt;
    if (this.trayTimer <= 0) {
      this.trayTimer = Config.MERGE.refill;
      if (this.addTile() >= 0) this.emit('tileRefill', {});
    }
  };

  /** 合成：两个同兵种同等级的兵符 → 高一级 */
  GameCore.prototype.mergeTray = function (i, j) {
    if (i === j) return false;
    var a = this.tray[i], b = this.tray[j];
    if (!a || !b || a.kind !== b.kind) return false;
    if (a.level !== b.level || a.level >= Config.MERGE.maxLevel) return false;
    // 合成只升等级、稀有度取两者较高者：Brotato 把「同阶合成」和「升阶」绑在一起，
    // 我们已经有等级这条线，再把稀有度也往上推会变成双重收益。
    var rarity = Math.max(a.rarity || 0, b.rarity || 0);
    this.tray[j] = { kind: a.kind, level: a.level + 1, rarity: rarity };
    this.tray[i] = null;
    this.emit('tileMerge', { slot: j, kind: a.kind, level: a.level + 1, rarity: rarity });
    return true;
  };

  /* --------------------------- 出阵：由玩家指定格子 --------------------------- */

  /** 棋盘格中心（逻辑坐标） */
  GameCore.prototype.cellCenter = function (col, row) {
    var a = Config.ARENA;
    var b = Config.BOARD;
    var cw = (a.right - a.left) / b.cols;
    var chh = (a.bottom - a.top) / b.rows;
    return { x: a.left + cw * (col + 0.5), y: a.top + chh * (row + 0.5) };
  };

  /** 逻辑坐标落在哪一格；棋盘外返回 null */
  GameCore.prototype.cellAt = function (x, y) {
    var a = Config.ARENA;
    var b = Config.BOARD;
    if (x < a.left || x > a.right || y < a.top || y > a.bottom) return null;
    var cw = (a.right - a.left) / b.cols;
    var chh = (a.bottom - a.top) / b.rows;
    var col = Math.floor((x - a.left) / cw);
    var row = Math.floor((y - a.top) / chh);
    if (col < 0 || col >= b.cols || row < 0 || row >= b.rows) return null;
    return { col: col, row: row };
  };

  /** 行号 → 职责：前两行陷阵、中间游骑、后两行守营 */
  GameCore.prototype.roleOfRow = function (row) {
    var rows = Config.COMPANION.roleRows;
    if (rows.van.indexOf(row) >= 0) return 'van';
    if (rows.guard.indexOf(row) >= 0) return 'guard';
    return 'mid';
  };

  GameCore.prototype.campCell = function () {
    return this.cellAt(Config.ADOU.camp.x, Config.ADOU.camp.y) || { col: 2, row: Config.BOARD.rows - 1 };
  };

  /** 这一格能不能放：ok=false 时 reason 用于 UI 明说原因 */
  GameCore.prototype.placeCheck = function (slotIndex, col, row) {
    var t = this.tray[slotIndex];
    if (!t) return { ok: false, reason: 'empty' };
    if (t.level < Config.MERGE.deployMinLevel) return { ok: false, reason: 'level' };
    if (this.companions.length >= Config.COMPANION.max) return { ok: false, reason: 'max' };
    var b = Config.BOARD;
    if (col == null || row == null || col < 0 || col >= b.cols || row < 0 || row >= b.rows) {
      return { ok: false, reason: 'bounds' };
    }
    var camp = this.campCell();
    if (camp.col === col && camp.row === row) return { ok: false, reason: 'camp' };
    for (var i = 0; i < this.companions.length; i++) {
      var c = this.companions[i];
      if (c.col === col && c.row === row) return { ok: false, reason: 'occupied' };
    }
    return { ok: true, reason: 'ok', role: this.roleOfRow(row) };
  };

  /** 出阵到指定格：成功返回 {ok, role, companion}，失败返回 {ok:false, reason} */
  GameCore.prototype.placeCompanion = function (slotIndex, col, row) {
    var check = this.placeCheck(slotIndex, col, row);
    if (!check.ok) return check;
    var t = this.tray[slotIndex];
    var def = Config.TILE_KINDS[t.kind];
    var pos = this.cellCenter(col, row);
    var tier = this.rarityTier(t.rarity || 0);
    var baseHp = Config.COMPANION.hp + (t.level - 1) * Config.COMPANION.hpPerLevel;
    var maxHp = Math.round(baseHp * (1 + (tier.stat - 1) * Config.RARITY.hpStatFactor));
    var companion = {
      id: ++this.companionSeq,
      kind: t.kind,
      glyph: def.glyph,
      level: t.level,
      rarity: t.rarity || 0,
      statMul: tier.stat,
      col: col, row: row,
      role: check.role,
      x: pos.x, y: pos.y,
      homeX: pos.x, homeY: pos.y,
      radius: 22,
      cd: 0.35,
      face: -Math.PI / 2,
      flash: 0,
      stagger: 0,
      interceptCd: 0,
      maxHp: maxHp,
      hp: maxHp,
      hitFlash: 0,
      lastHurt: 99,
      down: 0,
      // 友军移动状态机：idle / advance / run / turn / attack / hurt / stagger
      motion: 'idle', prevMotion: 'idle', motionT: 0,
      stepPhase: 0, stepIndex: 0
    };
    this.companions.push(companion);
    this.tray[slotIndex] = null;
    // 稀有度接入军功：高阶兵符出阵当场加军功，让「颜色变好」不只体现在伤害上
    if (tier.score > 0) this.score += tier.score;
    this.emit('tileDeploy', {
      kind: t.kind, level: t.level, x: pos.x, y: pos.y,
      col: col, row: row, role: check.role,
      rarity: companion.rarity, rarityName: tier.name, rarityScore: tier.score,
      roleName: Config.COMPANION.roleMeta[check.role].name
    });
    return { ok: true, reason: 'ok', role: check.role, companion: companion };
  };

  /** 兼容旧接口：没有指定格时按营前两翼自动落位 */
  GameCore.prototype.deployTray = function (i) {
    var t = this.tray[i];
    if (!t || t.level < Config.MERGE.deployMinLevel) return false;
    if (this.companions.length >= Config.COMPANION.max) return false;
    var cells = Config.COMPANION.autoCells;
    for (var k = 0; k < cells.length; k++) {
      if (this.placeCheck(i, cells[k].col, cells[k].row).ok) {
        return this.placeCompanion(i, cells[k].col, cells[k].row).ok;
      }
    }
    return false;
  };

  GameCore.prototype.findCompanion = function (cid) {
    for (var i = 0; i < this.companions.length; i++) {
      if (this.companions[i].id === cid) return this.companions[i];
    }
    return null;
  };

  /** 换位是否可行：带冷却与兵符钱的代价，防止无限 reposition */
  GameCore.prototype.moveCheck = function (cid, col, row) {
    var c = this.findCompanion(cid);
    if (!c) return { ok: false, reason: 'none' };
    if (c.down) return { ok: false, reason: 'down' };
    if ((this.companionMoveCd || 0) > 0) {
      return { ok: false, reason: 'cooldown', cd: this.companionMoveCd };
    }
    if (this.coins < Config.COMPANION.move.cost) return { ok: false, reason: 'coins' };
    var b = Config.BOARD;
    if (col == null || row == null || col < 0 || col >= b.cols || row < 0 || row >= b.rows) {
      return { ok: false, reason: 'bounds' };
    }
    if (c.col === col && c.row === row) return { ok: false, reason: 'same' };
    var camp = this.campCell();
    if (camp.col === col && camp.row === row) return { ok: false, reason: 'camp' };
    for (var i = 0; i < this.companions.length; i++) {
      var o = this.companions[i];
      if (o.id !== cid && o.col === col && o.row === row) return { ok: false, reason: 'occupied' };
    }
    return { ok: true, reason: 'ok', role: this.roleOfRow(row), cost: Config.COMPANION.move.cost };
  };

  /** 换位：扣兵符钱 + 进入全局冷却；职责按新行号重算 */
  GameCore.prototype.moveCompanion = function (cid, col, row) {
    var check = this.moveCheck(cid, col, row);
    if (!check.ok) return check;
    var c = this.findCompanion(cid);
    var pos = this.cellCenter(col, row);
    var from = { col: c.col, row: c.row };
    c.col = col;
    c.row = row;
    c.role = check.role;
    c.homeX = pos.x;
    c.homeY = pos.y;
    c.x = pos.x;
    c.y = pos.y;
    c.stagger = 0;
    this.coins -= Config.COMPANION.move.cost;
    this.companionMoveCd = Config.COMPANION.move.cooldown;
    this.emit('companionMove', {
      cid: c.id, from: from, col: col, row: row,
      role: check.role, roleName: Config.COMPANION.roleMeta[check.role].name,
      coins: this.coins, cd: this.companionMoveCd, cost: Config.COMPANION.move.cost
    });
    return { ok: true, role: check.role, companion: c };
  };

  /** 征兵：花金币补一张兵符 */
  GameCore.prototype.recruit = function () {
    if (this.state !== 'battle') return false;
    if (this.coins < Config.MERGE.recruitCost) return false;
    // 征兵偏向「盘里已有的兵种」：合成靠规划而不是纯抽卡
    var kind = null;
    var bias = Config.MERGE.recruitSameBias || 0;
    if (bias > 0 && this.rng.next() < bias) {
      var pool = [];
      for (var i = 0; i < this.tray.length; i++) {
        if (this.tray[i]) pool.push(this.tray[i].kind);
      }
      if (pool.length) kind = pool[Math.floor(this.rng.next() * pool.length)];
    }
    var slot = this.addTile(kind);
    if (slot < 0) return false;
    this.coins -= Config.MERGE.recruitCost;
    this.emit('recruit', { slot: slot, kind: this.tray[slot].kind, coins: this.coins });
    return true;
  };

  /** 神秘商人：金币购买或模拟广告领取，每局每件一次 */
  GameCore.prototype.buyShop = function (id, freeByAd) {
    var item = null;
    for (var i = 0; i < Config.SHOP.length; i++) {
      if (Config.SHOP[i].id === id) { item = Config.SHOP[i]; break; }
    }
    if (!item) return false;
    if (this.shopUsed[id]) return false;
    if (!freeByAd && this.coins < item.price) return false;
    if (id === 'jinang') {
      this.score += 4;
      this.adou.hearts = Math.min(this.adou.max, this.adou.hearts + 1);
      this.emit('adouHeal', { x: this.adou.x, y: this.adou.y, hearts: this.adou.hearts });
    } else if (id === 'shangyao') {
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + 55);
      this.emit('heal', { x: this.player.x, y: this.player.y, amount: 55 });
    } else if (id === 'zhangu') {
      this.stats.damageMul *= 1.12;
    }
    if (!freeByAd) this.coins -= item.price;
    this.shopUsed[id] = true;
    this.emit('shopBuy', { id: id, coins: this.coins, free: !!freeByAd });
    return true;
  };

  /** 营地守军：营门定时向最近的敌人射箭，让「守营」这件事本身有存在感 */
  GameCore.prototype.updateCamp = function (dt) {
    if (this.campCd == null) this.campCd = 0.8;
    this.campCd -= dt;
    if (this.campCd > 0) return;
    var camp = Config.ADOU.camp;
    var target = null;
    var best = Infinity;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.dead || e.spawning > 0) continue;
      var d = dist(camp.x, camp.y, e.x, e.y);
      // 扑向阿斗的猎幼兵优先，射程也给得更远
      var limit = this.targetIsAdou(e) ? 240 : 190;
      var score = this.targetIsAdou(e) ? d - 120 : d;
      if (d <= limit && score < best) { best = score; target = e; }
    }
    if (!target) { this.campCd = 0.2; return; }
    this.campCd = 1.6 * (this.stats.campFireMul || 1);
    var arrows = Math.max(1, this.stats.campArrows || 1);
    for (var n = 0; n < arrows; n++) {
      var spread = arrows > 1 ? (n - (arrows - 1) / 2) * 0.09 : 0;
      var ang = Math.atan2(target.y - (camp.y - 10), target.x - camp.x) + spread;
      this.projectiles.push({
        x: camp.x, y: camp.y - 10,
        vx: Math.cos(ang) * 430, vy: Math.sin(ang) * 430,
        damage: 8, life: 1.2, ally: true, kind: 'camp'
      });
    }
    this.emit('campShot', { x: camp.x, y: camp.y - 10, arrows: arrows });
  };

  /** 列阵：不同兵种上下左右相邻即互相成阵，成阵越多伤害/射速越高（可读：连线 + 阵字） */
  GameCore.prototype.updateFormations = function () {
    var list = this.companions;
    for (var i = 0; i < list.length; i++) list[i].formation = 0;
    for (var a = 0; a < list.length; a++) {
      for (var b = a + 1; b < list.length; b++) {
        var A = list[a], B = list[b];
        if (A.kind === B.kind) continue;
        var dc = Math.abs(A.col - B.col), dr = Math.abs(A.row - B.row);
        if (dc + dr === 1) { A.formation++; B.formation++; }
      }
    }
  };

  GameCore.prototype.updateCompanions = function (dt) {
    if (!this.companions.length) return;
    var a = this.adou;
    for (var i = this.companions.length - 1; i >= 0; i--) {
      var c = this.companions[i];
      var prevX = c.x, prevY = c.y, prevFace = c.face;
      // 溃散：短暂停留后离场，格子空出来
      if (c.down) {
        c.down -= dt;
        if (c.down <= 0) {
          this.companions.splice(i, 1);
          this.emit('companionGone', { cid: c.id, col: c.col, row: c.row });
        }
        continue;
      }
      c.flash = Math.max(0, (c.flash || 0) - dt);
      c.hitFlash = Math.max(0, (c.hitFlash || 0) - dt);
      c.interceptCd = Math.max(0, (c.interceptCd || 0) - dt);
      c.lastHurt = (c.lastHurt == null ? 99 : c.lastHurt) + dt;
      // 脱战回血：没有敌人在旁边时慢慢恢复
      if (c.lastHurt > Config.COMPANION.regenDelay && c.hp < c.maxHp) {
        var near = false;
        for (var n = 0; n < this.enemies.length; n++) {
          var en = this.enemies[n];
          if (en.dead || en.spawning > 0) continue;
          if (dist(en.x, en.y, c.x, c.y) < 200) { near = true; break; }
        }
        if (!near) c.hp = Math.min(c.maxHp, c.hp + Config.COMPANION.regen * dt);
      }
      // 挡刀之后会踉跄一小段，这段时间不能射击，也不能再挡
      if (c.stagger > 0) {
        c.stagger = Math.max(0, c.stagger - dt);
        this.setMotion(c, 'stagger');
        this.advanceMotion(c, dt);
        continue;
      }
      c.cd -= dt;
      var def = Config.TILE_KINDS[c.kind];
      var reach = def.range + (c.role === 'van' ? 80 : 60);
      var target = null;
      var bestDist = Infinity;
      var bestScore = Infinity;
      for (var k = 0; k < this.enemies.length; k++) {
        var e = this.enemies[k];
        if (e.dead || e.spawning > 0) continue;
        var d = dist(c.x, c.y, e.x, e.y);
        if (d > reach) continue;
        // 守营优先打扑向阿斗的目标，陷阵/游骑按距离挑最近的
        var score = d;
        if (c.role === 'guard' && (this.targetIsAdou(e) || dist(e.x, e.y, a.x, a.y) < 170)) score -= 220;
        if (score < bestScore) { bestScore = score; bestDist = d; target = e; }
      }
      var lunge = Config.COMPANION.lunge[c.role] || 26;
      if (target) {
        c.face = Math.atan2(target.y - c.y, target.x - c.x);
        // 用「营位到目标」的距离算前压量，避免用当前位置反馈导致只走一半
        var homeDist = dist(c.homeX, c.homeY, target.x, target.y);
        var adv = Math.min(lunge, Math.max(0, homeDist - def.range * 0.85));
        var tx = c.homeX + Math.cos(c.face) * adv;
        var ty = c.homeY + Math.sin(c.face) * adv;
        c.x += (tx - c.x) * Math.min(1, dt * 3);
        c.y += (ty - c.y) * Math.min(1, dt * 3);
      } else {
        c.x += (c.homeX - c.x) * Math.min(1, dt * 3);
        c.y += (c.homeY - c.y) * Math.min(1, dt * 3);
      }
      this.clampEntity(c);
      if (target && c.cd <= 0 && bestDist <= def.range) {
        c.cd = def.interval * (this.stats.companionFireMul || 1) / (1 + 0.06 * (c.formation || 0));
        c.flash = 0.14;
        var dmg = def.damage * (1 + (c.level - 1) * Config.COMPANION.damagePerLevel) * (c.statMul || 1)
          * (1 + 0.10 * (c.formation || 0));
        if (def.speed > 0) {
          var ang = Math.atan2(target.y - c.y, target.x - c.x);
          this.projectiles.push({
            x: c.x, y: c.y - 10,
            vx: Math.cos(ang) * def.speed,
            vy: Math.sin(ang) * def.speed,
            damage: dmg, life: 1.6, ally: true, kind: 'ally'
          });
          this.emit('companionShot', {
            cid: c.id, x: c.x, y: c.y, kind: c.kind,
            targetId: target.id, tx: target.x, ty: target.y
          });
        } else {
          this.damageEnemy(target, dmg, { crit: false, knockback: 50, angle: c.face, source: 'ally' });
          this.emit('companionShot', {
            cid: c.id, x: c.x, y: c.y, kind: c.kind, melee: true,
            targetId: target.id, tx: target.x, ty: target.y
          });
        }
      }
      // 友军状态机：受击 > 开火 > 转身 > 推进 > 待机（顺序即优先级）
      var moved = Math.abs(c.x - prevX) + Math.abs(c.y - prevY);
      var M = Config.MOTION;
      if (c.hitFlash > 0) this.setMotion(c, 'hurt');
      else if (c.flash > 0) this.setMotion(c, 'attack');
      else if (angleDiff(c.face, prevFace) > M.turnAngle) this.setMotion(c, 'turn');
      else if (moved > M.advanceEps) this.setMotion(c, moved / Math.max(0.0001, dt) >= Config.PLAYER.speed * M.runSpeedMul ? 'run' : 'advance');
      else if (c.motion !== 'turn') this.setMotion(c, 'idle');
      if (c.motion === 'turn' && c.motionT >= M.turnTime) {
        c.motion = 'idle';
        c.motionT = 0;
      }
      this.advanceMotion(c, dt);
    }
  };

  /** 友军受伤：有 0.25s 受击硬直，掉到 0 血进入溃散 */
  GameCore.prototype.damageCompanion = function (c, dmg, enemy) {
    if (!c || c.down) return false;
    if (c.hitFlash > 0) return false;
    c.hp = Math.max(0, c.hp - dmg);
    c.hitFlash = 0.25;
    c.lastHurt = 0;
    this.emit('companionHurt', {
      cid: c.id, x: c.x, y: c.y, damage: Math.round(dmg),
      hp: Math.round(c.hp), maxHp: c.maxHp, by: enemy ? enemy.type : ''
    });
    if (c.hp <= 0) {
      c.down = 0.6;
      this.companionDeaths = (this.companionDeaths || 0) + 1;
      this.companionsDown = (this.companionsDown || 0) + 1;
      this.emit('companionDown', { cid: c.id, x: c.x, y: c.y, col: c.col, row: c.row });
    }
    return true;
  };

  /** 近战敌人贴身会咬友军：这是血条真正会掉的主要来源 */
  GameCore.prototype.hitCompanions = function (e) {
    if (!this.companions.length) return;
    if (e.def.arrow) return;
    if (e.contactCd > 0) return;
    for (var i = 0; i < this.companions.length; i++) {
      var c = this.companions[i];
      if (c.down) continue;
      if (dist(e.x, e.y, c.x, c.y) > e.radius + c.radius + 2) continue;
      var dmg = Math.round((e.def.contactPlayer || 6) * (e.dmgMul || 1) * Config.COMPANION.contactMul);
      if (this.damageCompanion(c, dmg, e)) {
        e.contactCd = e.def.contactCd;
        // 稍微被挡住一下，给友军一点「顶住」的手感
        e.pushX -= (e.x - c.x) * 2;
        e.pushY -= (e.y - c.y) * 2;
      }
      return;
    }
  };

  /**
   * 守营挡刀：阿斗即将掉命时，身边最近的守营友军代受一次，自己踉跄。
   * 这是「护幼牌 + 威喝 + 守营站位」联动里最关键的一环，不加阿斗数值也能量化成少掉命。
   */
  GameCore.prototype.guardIntercept = function (source) {
    if (!this.companions || !this.companions.length) return null;
    // 挡刀是「护幼牌」解锁的守营战术：没有护幼牌，守营友军只能输出不能代受
    if (!this.stats.guardEnabled) return null;
    var cfg = Config.COMPANION.guard;
    var a = this.adou;
    var best = null;
    var bestDist = cfg.radius;
    for (var i = 0; i < this.companions.length; i++) {
      var c = this.companions[i];
      if (c.role !== 'guard') continue;
      if ((c.interceptCd || 0) > 0 || (c.stagger || 0) > 0) continue;
      var d = dist(c.x, c.y, a.x, a.y);
      if (d <= bestDist) { bestDist = d; best = c; }
    }
    if (!best) return null;
    best.interceptCd = cfg.interceptCd;
    best.stagger = cfg.stagger * (this.stats.guardStaggerMul || 1);
    best.flash = 0.3;
    // 拿血换命：挡刀会消耗守营友军的血量
    best.hitFlash = 0;
    this.damageCompanion(best, cfg.hpCost || 0, null);
    // 挡住的一瞬间给阿斗一点缓冲，避免同一波敌人连续触发把守军全部耗光
    a.invuln = Math.max(a.invuln, 0.5);
    this.interceptCount = (this.interceptCount || 0) + 1;
    // 护主回流：挡刀本身就是护幼流的续航来源，赵云在营前越能顶住
    var back = this.stats.interceptHeal || 0;
    if (back > 0 && this.player && this.player.hp > 0) {
      var before = this.player.hp;
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + back);
      if (this.player.hp > before) {
        this.emit('playerHeal', { x: this.player.x, y: this.player.y, amount: this.player.hp - before });
      }
    }
    this.emit('adouGuard', {
      cid: best.id, x: a.x, y: a.y, cx: best.x, cy: best.y,
      source: source || '', stagger: best.stagger, total: this.interceptCount
    });
    return best;
  };

  /** 营地守军齐射：威喝时按护幼牌数量追加箭矢，优先打正在扑阿斗的人 */
  GameCore.prototype.campVolley = function (range, arrows) {
    var camp = Config.ADOU.camp;
    var total = Math.max(1, arrows || 1);
    var candidates = [];
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.dead || e.spawning > 0) continue;
      if (dist(camp.x, camp.y, e.x, e.y) > range) continue;
      candidates.push(e);
    }
    candidates.sort(function (a, b) {
      var ha = a.preferAdou ? 0 : 1;
      var hb = b.preferAdou ? 0 : 1;
      if (ha !== hb) return ha - hb;
      return dist(camp.x, camp.y, a.x, a.y) - dist(camp.x, camp.y, b.x, b.y);
    });
    var fired = 0;
    for (var n = 0; n < total && candidates.length; n++) {
      var target = candidates[n % candidates.length];
      var ang = Math.atan2(target.y - (camp.y - 10), target.x - camp.x);
      this.projectiles.push({
        x: camp.x, y: camp.y - 10,
        vx: Math.cos(ang) * 470, vy: Math.sin(ang) * 470,
        damage: 9, life: 1.2, ally: true, kind: 'camp'
      });
      fired++;
    }
    this.campCd = Math.max(this.campCd || 0, 1.0);
    this.emit('campVolley', { x: camp.x, y: camp.y - 10, arrows: fired });
    return fired;
  };

  GameCore.prototype.startRun = function (seed) {
    if (seed != null) {
      this.seed = seed;
      this.rng = Rng.create(seed);
      this.rarityRng = Rng.create((seed ^ 0x5bd1e995) >>> 0);
    }
    this.resetRunState();
    this.state = 'battle';
    this.emit('runStart', { seed: this.seed });
    this.startWave(1);
  };

  GameCore.prototype.startWave = function (index) {
    var wave = Config.WAVES[index - 1];
    if (!wave) {
      this.win();
      return;
    }
    this.wave = index;
    this.waveName = wave.name;
    this.waveTime = 0;
    this.spawnPlan = Config.expandWave(wave, this.difficulty);
    // 首局新手护航：前两波每 4 个兵少 1 个，把「还没来得及合成/出阵」的窗口让出来
    if (this.novice && Config.NOVICE.waves.indexOf(index) >= 0) {
      var keep = Config.NOVICE.keepRatio || 0.75;
      var stride = Math.max(2, Math.round(1 / (1 - keep)));   // 0.75 → 每 4 个丢 1 个
      this.spawnPlan = this.spawnPlan.filter(function (s, i) { return i % stride !== stride - 1; });
    }
    this.spawnIndex = 0;
    this.waveBanner = 2.4;
    this.waveTip = wave.tip || '';
    this.bonusPending = !!wave.bonusDrop;
    this.enemies = [];
    this.projectiles = [];
    this.drops = [];
    this.banners = [];
    this.adou.invuln = Math.max(this.adou.invuln, 1.2);
    // 波次间喘息：恢复量按难度走，正常/困难回复更少，让中段的伤真的会累积
    if (index > 1) {
      var heal = this.difficulty.waveHeal != null ? this.difficulty.waveHeal : 12;
      var compHeal = this.difficulty.companionHeal != null ? this.difficulty.companionHeal : 55;
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + heal);
      // 友军在新一波开始前整补一部分，上一波的血量会带进下一波
      for (var ci = 0; ci < this.companions.length; ci++) {
        var cc = this.companions[ci];
        cc.hp = Math.min(cc.maxHp, cc.hp + compHeal);
        cc.stagger = 0;
      }
      if (this.adou.hearts < this.adou.max) {
        this.adou.hearts += 1;
        this.emit('adouHeal', { x: this.adou.x, y: this.adou.y, hearts: this.adou.hearts, waveBless: true });
      }
    }
    this.emit('waveStart', { wave: index, name: wave.name, tip: this.waveTip, boss: !!wave.boss });
    this.spawnBanners(index);
  };

  /* --------------------------- 督战旗（可读压力源） --------------------------- */

  /** 每波按配置立旗：旗在时全军加速，破旗解除并把首领按停一拍 */
  GameCore.prototype.spawnBanners = function (waveIndex) {
    this.banners = [];
    var B = Config.BANNER;
    var count = (B.waves && B.waves[waveIndex]) || 0;
    for (var i = 0; i < count; i++) {
      var spot = B.spots[(waveIndex + i) % B.spots.length];
      var banner = {
        id: ++this.enemySeq,
        type: 'banner',
        x: spot.x, y: spot.y,
        radius: B.radius,
        hp: B.hp, maxHp: B.hp,
        dead: false,
        flash: 0,
        sway: 0,
        hitFlash: 0,
        volleyCd: B.volleyCd * 0.6,
        aim: 0,
        aimAngle: 0
      };
      this.banners.push(banner);
      this.emit('bannerSpawn', { x: spot.x, y: spot.y, wave: waveIndex, hp: B.hp });
    }
  };

  GameCore.prototype.updateBanners = function (dt) {
    if (!this.banners || !this.banners.length) return;
    var B = Config.BANNER;
    for (var i = this.banners.length - 1; i >= 0; i--) {
      var b = this.banners[i];
      b.sway = (b.sway || 0) + dt;
      if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
      if (b.dead) { this.banners.splice(i, 1); continue; }
      if (this.state !== 'battle') continue;
      if (b.aim > 0) {
        b.aim -= dt;
        if (b.aim <= 0) this.bannerVolley(b);
      } else {
        b.volleyCd -= dt;
        if (b.volleyCd <= 0) {
          b.aim = B.volleyAim;
          b.aimAngle = Math.atan2(this.player.y - b.y, this.player.x - b.x);
          this.emit('bannerAim', {
            x: b.x, y: b.y, angle: b.aimAngle,
            time: B.volleyAim, spread: B.volleySpread, range: 660
          });
        }
      }
    }
  };

  GameCore.prototype.bannerAlive = function () {
    if (!this.banners) return false;
    for (var i = 0; i < this.banners.length; i++) {
      if (!this.banners[i].dead) return true;
    }
    return false;
  };

  /** 是否落在活旗的「督战圈」内：圈内敌军伤害更高（走出圈或破旗即恢复） */
  GameCore.prototype.bannerNear = function (e) {
    if (!this.banners || !this.banners.length) return false;
    var r2 = Config.BANNER.aura * Config.BANNER.aura;
    for (var i = 0; i < this.banners.length; i++) {
      var b = this.banners[i];
      if (b.dead) continue;
      if (dist2(e.x, e.y, b.x, b.y) <= r2) return true;
    }
    return false;
  };

  /**
  /**
   * 旗的杀招：亮 1.0s 红色扇面（读招）→ 沿锁定角度齐射 5 箭。
   * 角度在抬旗瞬间锁定，所以「看到扇面就侧移」一定躲得掉；破旗立刻停火。
   */
  GameCore.prototype.bannerVolley = function (b) {
    var B = Config.BANNER;
    var base = b.aimAngle || 0;
    var step = B.volleyCount > 1 ? B.volleySpread / (B.volleyCount - 1) : 0;
    for (var n = 0; n < B.volleyCount; n++) {
      var ang = base + (n - (B.volleyCount - 1) / 2) * step;
      this.projectiles.push({
        x: b.x, y: b.y - 14,
        vx: Math.cos(ang) * B.volleySpeed,
        vy: Math.sin(ang) * B.volleySpeed,
        damage: B.volleyDamage,
        life: 2.6,
        angle: ang,
        kind: 'banner'
      });
    }
    b.volleyCd = B.volleyCd;
    b.aim = 0;
    this.emit('bannerVolley', {
      x: b.x, y: b.y, angle: base,
      count: B.volleyCount, spread: B.volleySpread
    });
  };

  GameCore.prototype.damageBanner = function (b, dmg, opts) {
    if (!b || b.dead) return;
    opts = opts || {};
    var dealt = Math.max(1, dmg);
    b.hp -= dealt;
    b.hitFlash = 0.2;    this.emit('damage', {
      x: b.x, y: b.y - b.radius,
      eid: b.id,
      amount: Math.round(dealt),
      crit: !!opts.crit,
      heavy: !!opts.heavy,
      enemyType: 'banner',
      dead: b.hp <= 0,
      banner: true
    });
    if (b.hp <= 0) {
      b.hp = 0;
      b.dead = true;
      var B = Config.BANNER;
      this.score += B.score;
      this.killCount++;
      var boss = null;
      for (var i = 0; i < this.enemies.length; i++) {
        if (this.enemies[i].type === 'boss' && !this.enemies[i].dead) { boss = this.enemies[i]; break; }
      }
      // 破旗 = 军心大乱：首领的下一次出招被顶后，玩家能读出「这一下是我换来的」
      if (boss) boss.patternCd = Math.max(boss.patternCd || 0, Config.BANNER.bossCd);
      this.emit('bannerBreak', {
        x: b.x, y: b.y, score: B.score, boss: !!boss,
        remain: this.banners.filter(function (x) { return !x.dead; }).length
      });
    }
  };

  /** 旗面的受击检测：和横扫/重击/突刺同一套扇形判定 */
  GameCore.prototype.hitBanners = function (x, y, angle, range, arc, dmg, opts) {
    if (!this.banners || !this.banners.length) return 0;
    var hits = 0;
    for (var i = 0; i < this.banners.length; i++) {
      var b = this.banners[i];
      if (b.dead) continue;
      var d = dist(x, y, b.x, b.y);
      if (d > range + b.radius) continue;
      var ba = Math.atan2(b.y - y, b.x - x);
      if (d > 46 && angleDiff(ba, angle) > arc / 2) continue;
      this.damageBanner(b, dmg, opts || {});
      hits++;
    }
    return hits;
  };

  GameCore.prototype.win = function () {
    if (this.state === 'win') return;
    this.state = 'win';
    this.score += Math.round(150 * (this.difficulty.scoreMul || 1));
    var hearts = this.adou ? this.adou.hearts : 0;
    var max = this.adou ? this.adou.max : 0;
    // 护幼成功：突围时阿斗还剩六成以上命数
    var escortSuccess = max > 0 && hearts >= Math.ceil(max * 0.6);
    this.winInfo = {
      hearts: hearts, max: max,
      intercepts: this.interceptCount || 0,
      companions: this.companions ? this.companions.length : 0,
      escortSuccess: escortSuccess
    };
    this.emit('win', {
      score: this.score, time: this.time, kills: this.killCount,
      rating: this.ratingInfo(),
      adouHearts: hearts, adouMax: max,
      intercepts: this.interceptCount || 0,
      companions: this.companions ? this.companions.length : 0,
      escortSuccess: escortSuccess
    });
  };

  GameCore.prototype.lose = function (reason) {
    if (this.state === 'lose' || this.state === 'win') return;
    this.state = 'lose';
    this.lastLoseReason = reason || 'hp';
    this.emit('lose', {
      reason: this.lastLoseReason,
      source: this.lastAdouSource,
      score: this.score, time: this.time, kills: this.killCount,
      rating: this.ratingInfo(),
      advice: this.loseAdvice()
    });
  };

  /** 结算评级：时间、阿斗命数（比例）、是否复活、难度共同决定 */
  GameCore.prototype.ratingInfo = function () {
    var win = this.state === 'win';
    var bonus = this.difficulty.ratingBonus || 0;
    var heartRatio = this.adou && this.adou.max ? this.adou.hearts / this.adou.max : 0;
    var pts;
    if (win) {
      pts = 55 + heartRatio * 35 + (this.reviveUsed ? 0 : 8) + bonus;
      if (this.time <= 150) pts += 22;
      else if (this.time <= 200) pts += 12;
      else pts += 4;
    } else {
      pts = this.wave * 8 + heartRatio * 20 + (this.player && this.player.hp > 0 ? 6 : 0) + bonus;
    }
    var letter = pts >= 105 ? 'S' : pts >= 88 ? 'A' : pts >= 72 ? 'B' : pts >= 56 ? 'C' : 'D';
    return { letter: letter, points: Math.round(pts), win: win };
  };

  /**
   * 失败结算的归因与建议：标题（谁先倒） + 差距（差几命/几血） + 「下次这么打」。
   * 纯数据、可 headless 断言，渲染层只负责排版。
   */
  GameCore.prototype.loseAdvice = function () {
    var reason = this.lastLoseReason || '';
    var out = { reason: reason, source: '', title: '', gap: '', tips: [] };
    if (!reason) return out;
    var source = reason === 'adou' ? (this.lastAdouSource || '') : (this.lastPlayerSource || '');
    var base = Config.loseTips(reason, source);
    out.source = source;
    out.title = base.title;

    // 差距：告诉玩家「离下一波/通关还差多少」，而不是只报一个 D
    var hearts = this.adou ? this.adou.hearts : 0;
    var max = this.adou ? this.adou.max : 0;
    if (reason === 'adou') {
      out.gap = '第 ' + this.wave + ' 波倒下 · 赵云还剩 ' +
        Math.ceil(this.player ? this.player.hp : 0) + '/' + (this.stats ? this.stats.maxHp : 0) + ' 血';
    } else {
      out.gap = '第 ' + this.wave + ' 波倒下 · 阿斗还剩 ' + hearts + '/' + max + ' 命';
    }
    if (this.wave >= 6) out.gap += ' · 只差都督一口气';

    var tips = base.tips.slice();
    // 动态建议：按本局真实短板压一条最相关的在最上面
    if (!this.companions || !this.companions.length) {
      tips.unshift('整局没出阵：先放 Lv.1 兵符，友军能替你守一路');
    } else if (reason === 'adou' && (this.interceptCount || 0) === 0) {
      tips.unshift('把守营友军放在阿斗 225px 内，才能替他挨刀');
    } else if (reason === 'hp' && !this.buildTags.defense) {
      tips.unshift('一张生存牌都没拿：铁甲/回春能让血线撑到首领');
    } else if (reason === 'hp' && this.wave >= 5) {
      tips.unshift('第 5–6 波先破督战旗，圈内敌军伤害 +28%');
    }
    out.tips = tips.slice(0, 3);
    return out;
  };

  /** 当前 build 路线（按已选强化数量） */
  GameCore.prototype.buildRoute = function () {
    var tags = this.buildTags;
    var best = 'attack';
    Config.UPGRADE_CATS.forEach(function (cat) {
      if (tags[cat] > tags[best]) best = cat;
    });
    var meta = Config.CAT_META[best] || Config.CAT_META.attack;
    return {
      key: best,
      name: meta.route,
      counts: { attack: tags.attack, defense: tags.defense, escort: tags.escort }
    };
  };

  GameCore.prototype.toMenu = function () {
    this.resetRunState();
    this.state = 'menu';
    this.lastLoseReason = '';
    this.events = [];
  };

  GameCore.prototype.pause = function () {
    if (this.state !== 'battle') return false;
    this.state = 'paused';
    return true;
  };

  GameCore.prototype.resume = function () {
    if (this.state !== 'paused') return false;
    this.state = 'battle';
    return true;
  };

  GameCore.prototype.revive = function () {
    if (this.state !== 'lose' || this.reviveUsed) return false;
    this.reviveUsed = true;
    this.player.hp = Math.max(40, Math.floor(this.stats.maxHp * 0.55));
    this.player.invuln = 2;
    this.player.shieldHp = 0;
    this.adou.hearts = Math.max(2, this.adou.hearts);
    this.adou.invuln = 2;
    this.enemies = [];
    this.projectiles = [];
    this.drops = [];
    this.state = 'battle';
    this.emit('revive', {});
    this.startWave(this.wave || 1);
    return true;
  };

  GameCore.prototype.buildUpgradeChoices = function () {
    var self = this;
    var cats = this.rng.shuffle(Config.UPGRADE_CATS);
    var chosen = [];
    cats.forEach(function (cat) {
      var pool = Config.UPGRADES.filter(function (u) {
        return u.cat === cat && chosen.indexOf(u.id) === -1;
      });
      if (pool.length) chosen.push(self.rng.pick(pool).id);
    });
    // 若某类为空，用剩余池补齐到 3 张
    if (chosen.length < 3) {
      var rest = this.rng.shuffle(Config.UPGRADES.filter(function (u) {
        return chosen.indexOf(u.id) === -1;
      }));
      while (chosen.length < 3 && rest.length) chosen.push(rest.pop().id);
    }
    return chosen;
  };

  GameCore.prototype.chooseUpgrade = function (id) {
    if (this.state !== 'upgrade') return false;
    if (this.upgradeChoices.indexOf(id) === -1) return false;
    var upgrade = null;
    for (var i = 0; i < Config.UPGRADES.length; i++) {
      if (Config.UPGRADES[i].id === id) { upgrade = Config.UPGRADES[i]; break; }
    }
    if (!upgrade) return false;
    upgrade.apply(this.stats, this);
    if (this.buildTags[upgrade.cat] != null) this.buildTags[upgrade.cat] += 1;
    var evolved = this.checkEvolution(upgrade.cat);
    this.player.maxHp = this.stats.maxHp;
    this.player.hp = Math.min(this.stats.maxHp, this.player.hp);
    this.upgradeChoices = [];
    this.state = 'battle';
    this.emit('upgradeChosen', { id: id, name: upgrade.name, cat: upgrade.cat, route: this.buildRoute().name });
    if (evolved) {
      this.emit('evolution', {
        cat: upgrade.cat, id: evolved.id, name: evolved.name, title: evolved.title,
        glyph: evolved.glyph, up: evolved.up, count: this.buildTags[upgrade.cat]
      });
    }
    this.startWave(this.wave + 1);
    return true;
  };

  /** 同一条路线选满 3 张 → 收尾质变（每局每条线只触发一次） */
  GameCore.prototype.checkEvolution = function (cat) {
    var evo = Config.EVOLUTIONS && Config.EVOLUTIONS[cat];
    if (!evo) return null;
    if (this.evolutions[cat]) return null;
    if ((this.buildTags[cat] || 0) < evo.need) return null;
    this.evolutions[cat] = true;
    evo.apply(this.stats, this);
    return evo;
  };

  /** 质变进度：给 UI 显示「2/3」 */
  GameCore.prototype.evolutionProgress = function (cat) {
    var evo = Config.EVOLUTIONS && Config.EVOLUTIONS[cat];
    if (!evo) return null;
    return {
      need: evo.need,
      count: this.buildTags[cat] || 0,
      done: !!this.evolutions[cat],
      name: evo.name,
      title: evo.title
    };
  };

  GameCore.prototype.update = function (dt, input) {
    if (this.state !== 'battle') return;
    if (!(dt > 0)) return;
    if (dt > 0.05) dt = 0.05;
    input = input || {};
    // 顿帧：重击命中时整场停 3~4 帧，把「这一下比平时重」写进时间轴
    // （Guilty Gear Xrd 轻攻击停 7 帧、重攻击停 10 帧，这里按 60fps 折算成 0.07s）
    if (this.hitStop > 0) {
      this.hitStop = Math.max(0, this.hitStop - dt);
      return;
    }
    this.time += dt;
    this.waveTime += dt;
    if (this.waveBanner > 0) this.waveBanner = Math.max(0, this.waveBanner - dt);
    if (this.bossBanner > 0) this.bossBanner = Math.max(0, this.bossBanner - dt);

    this.updatePlayer(dt, input);
    this.updateAdou(dt);
    this.updateSpawns(dt);
    this.updateBanners(dt);
    this.updateEnemies(dt);
    this.updateCompanions(dt);
    this.updateCamp(dt);
    this.updateTray(dt);
    this.updateProjectiles(dt);
    this.updateDrops(dt);
    this.separateEnemies();
    this.updateRegen(dt);
    this.checkProgress(dt);
  };

  /**
   * 切换动作状态：不做过渡插值，切过去就是新姿势（切换零卡顿）。
   * 返回 true 表示真的换了态，调用方据此播一次性反馈。
   */
  GameCore.prototype.setMotion = function (unit, next) {
    if (!unit || unit.motion === next) return false;
    unit.prevMotion = unit.motion || 'idle';
    unit.motion = next;
    unit.motionT = 0;
    if (next === 'walk' || next === 'run' || next === 'advance') {
      unit.stepPhase = 0;
      unit.stepIndex = 0;
    }
    return true;
  };

  /** 步伐推进：走到第 N 步时发一次 footstep（尘土/脚印由表现层消费） */
  GameCore.prototype.advanceMotion = function (unit, dt) {
    if (!unit) return;
    unit.motionT = (unit.motionT || 0) + dt;
    var m = unit.motion;
    if (m !== 'walk' && m !== 'run' && m !== 'advance') return;
    var M = Config.MOTION;
    var run = m === 'run';
    var iv = run ? M.stepIntervalRun : M.stepIntervalWalk;
    var total = run ? M.runSteps : M.walkSteps;
    unit.stepPhase = (unit.stepPhase || 0) + dt;
    if (unit.stepPhase >= iv) {
      unit.stepPhase -= iv;
      unit.stepIndex = ((unit.stepIndex || 0) + 1) % total;
      this.emit('footstep', {
        x: unit.x, y: unit.y, step: unit.stepIndex, run: run,
        unit: unit.kind || 'player'
      });
    }
  };

  GameCore.prototype.updatePlayer = function (dt, input) {
    var p = this.player;
    var st = this.stats;

    p.attackCd -= dt;
    p.attackPose = Math.max(0, (p.attackPose || 0) - dt);
    p.heavyStrikeT = Math.max(0, (p.heavyStrikeT || 0) - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.shieldCd = Math.max(0, p.shieldCd - dt);
    p.tauntCd = Math.max(0, p.tauntCd - dt);
    p.invuln = Math.max(0, p.invuln - dt);
    this.companionMoveCd = Math.max(0, (this.companionMoveCd || 0) - dt);
    if (this.tauntTimer > 0) this.tauntTimer = Math.max(0, this.tauntTimer - dt);
    if (this.reinforceT > 0) this.reinforceT = Math.max(0, this.reinforceT - dt);
    if (p.shieldTimer > 0) {
      p.shieldTimer -= dt;
      if (p.shieldTimer <= 0) {
        p.shieldTimer = 0;
        if (p.shieldHp > 0) this.emit('shieldEnd', {});
        p.shieldHp = 0;
      }
    }

    if (input.dash) this.useSkill('dash');
    if (input.shield) this.useSkill('shield');
    if (input.taunt) this.useSkill('taunt');

    var ax = Number(input.moveX) || 0;
    var ay = Number(input.moveY) || 0;
    var len = Math.sqrt(ax * ax + ay * ay);
    if (len > 1) { ax /= len; ay /= len; len = 1; }

    // 重击抬枪：读招期间不能出手，但可以走位——所以「重击」是有代价的强招
    if (p.heavy) {
      p.heavy.t -= dt;
      this.setMotion(p, 'heavy');
      this.advanceMotion(p, dt);
      if (p.heavy.t <= 0) {
        var heavyAngle = p.heavy.angle;
        p.heavy = null;
        this.executeHeavy(heavyAngle);
      }
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      var step = Config.PLAYER.dash.speed * dt;
      p.x += p.dashDirX * step;
      p.y += p.dashDirY * step;
      this.dashDamage();
      this.emit('dashTrail', { x: p.x, y: p.y, angle: Math.atan2(p.dashDirY, p.dashDirX) });
      this.clampEntity(p);
      this.setMotion(p, 'sprint');
      if (p.dashTimer <= 0) {
        p.dashTimer = 0;
        p.dashHits = null;
      }
    } else if (len > 0.08) {
      this.lastMoveX = ax;
      this.lastMoveY = ay;
      var speed = Config.PLAYER.speed * st.moveMul;
      // 回防号令只快在「往回赶」：朝阿斗方向走时 +30%，围着营地绕不受影响
      if (this.reinforceT > 0 && Config.ADOU.reinforce) {
        var rdx = this.adou.x - p.x, rdy = this.adou.y - p.y;
        var rd = Math.sqrt(rdx * rdx + rdy * rdy) || 1;
        var toward = (ax * rdx + ay * rdy) / rd;
        if (toward > 0.5 && rd > Config.ADOU.safeRadius) speed *= Config.ADOU.reinforce.speedMul;
      }
      p.x += ax * speed * dt;
      p.y += ay * speed * dt;
      p.moveX = ax;
      p.moveY = ay;
      p.walkPhase += dt * 9;
      var wantFace = Math.atan2(ay, ax);
      if (p.attackPose <= 0 && !p.heavy) {
        // 转身：朝向差超过 109° 才播，且姿势立即切过去（不做插值）
        if (angleDiff(wantFace, p.face) > Config.MOTION.turnAngle) {
          p.face = wantFace;
          if (this.setMotion(p, 'turn')) this.emit('turn', { x: p.x, y: p.y, from: p.prevMotion });
        } else {
          p.face = wantFace;
        }
      }
      if (!p.heavy && p.attackPose <= 0 && p.motion !== 'turn') {
        var ratio = speed / Config.PLAYER.speed;
        this.setMotion(p, ratio >= Config.MOTION.runSpeedMul ? 'run' : 'walk');
      }
      this.clampEntity(p);
    } else {
      p.moveX = 0;
      p.moveY = 0;
      if (!p.heavy && p.attackPose <= 0 && p.motion !== 'turn') this.setMotion(p, 'idle');
    }
    // 转身两步走完自动回到走/跑/待机，避免卡在转身姿势
    if (p.motion === 'turn' && p.motionT >= Config.MOTION.turnTime) {
      p.motion = 'idle';
      p.motionT = 0;
      if (len > 0.08) this.setMotion(p, Config.PLAYER.speed * st.moveMul / Config.PLAYER.speed >= Config.MOTION.runSpeedMul ? 'run' : 'walk');
    }
    if (p.motion !== 'heavy' && p.motion !== 'attack' && p.motion !== 'sprint') this.advanceMotion(p, dt);

    if (!p.heavy && p.attackCd <= 0) this.autoAttack();
  };

  GameCore.prototype.clampEntity = function (e) {
    var a = Config.ARENA;
    var r = e.radius || 0;
    e.x = clamp(e.x, a.left + r, a.right - r);
    e.y = clamp(e.y, a.top + r, a.bottom - r);
  };

  GameCore.prototype.autoAttack = function () {
    var p = this.player;
    var st = this.stats;
    var range = Config.PLAYER.attack.range * st.rangeMul;
    var arc = Config.PLAYER.attack.arc + st.arcBonus;
    var a = this.adou;
    var target = null;
    var best = Infinity;
    var i, e, d;
    // 优先攻击正在威胁阿斗的目标（护幼手感）
    for (i = 0; i < this.enemies.length; i++) {
      e = this.enemies[i];
      if (e.spawning > 0 || e.dead) continue;
      if (dist2(e.x, e.y, a.x, a.y) > 120 * 120) continue;
      d = dist2(p.x, p.y, e.x, e.y);
      if (d < best && Math.sqrt(d) <= range + e.radius) { best = d; target = e; }
    }
    if (!target) {
      best = Infinity;
      for (i = 0; i < this.enemies.length; i++) {
        e = this.enemies[i];
        if (e.spawning > 0 || e.dead) continue;
        d = dist2(p.x, p.y, e.x, e.y);
        if (d < best) { best = d; target = e; }
      }
    }
    if (!target) return;
    if (Math.sqrt(best) > range + target.radius) return;

    var angle = Math.atan2(target.y - p.y, target.x - p.x);
    p.face = angle;
    p.attackCd = Config.PLAYER.attack.interval / st.attackSpeedMul;
    p.attackSeq = (p.attackSeq || 0) + 1;

    // 重击：每 4 次横扫抬一次枪。先亮读招弧，再打出「大数字 + 长顿帧 + 眩晕」。
    var hcfg = Config.PLAYER.attack.heavy;
    if (hcfg && p.attackSeq % hcfg.every === 0) {
      p.heavy = { t: hcfg.windup, angle: angle, targetId: target.id };
      this.setMotion(p, 'heavy');
      this.emit('heavyWindup', {
        x: p.x, y: p.y, angle: angle,
        range: range * hcfg.rangeMul, arc: arc + hcfg.arcBonus, time: hcfg.windup
      });
      return;
    }

    this.setMotion(p, 'attack');
    p.attackPose = Config.MOTION.attackPose;

    var hits = 0;
    for (var j = 0; j < this.enemies.length; j++) {
      var enemy = this.enemies[j];
      if (enemy.spawning > 0 || enemy.dead) continue;
      var d2 = dist(p.x, p.y, enemy.x, enemy.y);
      if (d2 > range + enemy.radius) continue;
      var ea = Math.atan2(enemy.y - p.y, enemy.x - p.x);
      if (d2 > 46 && angleDiff(ea, angle) > arc / 2) continue;
      var crit = this.rng.next() < this.stats.critChance;
      var dmg = Config.PLAYER.attack.damage * st.damageMul * (crit ? st.critMul : 1);
      this.damageEnemy(enemy, dmg, {
        crit: crit,
        knockback: Config.PLAYER.attack.knockback,
        angle: angle,
        source: 'spear'
      });
      // 破阵·青釭：横扫把一部分伤害溅到命中目标周围
      if (st.splashMul > 0 && st.splashRadius > 0) {
        this.splashDamage(enemy, dmg * st.splashMul, st.splashRadius);
      }
      hits++;
    }
    // 破旗也在横扫范围内：站在旗边打小兵，顺手就能削旗
    hits += this.hitBanners(p.x, p.y, angle, range, arc,
      Config.PLAYER.attack.damage * st.damageMul, {});
    this.emit('slash', { x: p.x, y: p.y, angle: angle, range: range, arc: arc, hits: hits });
  };

  /** 溅射：只打「被命中目标周围」的其他敌人，不回溅、不再触发溅射 */
  GameCore.prototype.splashDamage = function (center, amount, radius) {
    var r2 = radius * radius;
    var idx = this.enemies.indexOf(center);
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e === center || e.dead || e.spawning > 0) continue;
      if (dist2(e.x, e.y, center.x, center.y) > r2) continue;
      this.damageEnemy(e, amount, { crit: false, knockback: 0, source: 'splash' });
    }
    if (idx >= 0) this.emit('splash', { x: center.x, y: center.y, radius: radius, source: center.id });
  };

  /**
   * 重击落点：更宽的扇面 + 更高伤害 + 强制击退 + 对小兵附加眩晕。
   * 表现上必须比普通横扫更「重」：专属事件、更长顿帧、更大的伤害数字。
   */
  GameCore.prototype.executeHeavy = function (angle) {
    var p = this.player;
    var st = this.stats;
    var h = Config.PLAYER.attack.heavy;
    var range = Config.PLAYER.attack.range * st.rangeMul * h.rangeMul;
    var arc = Config.PLAYER.attack.arc + st.arcBonus + h.arcBonus;
    var hits = 0;
    var stunned = 0;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.spawning > 0 || e.dead) continue;
      var d = dist(p.x, p.y, e.x, e.y);
      if (d > range + e.radius) continue;
      var ea = Math.atan2(e.y - p.y, e.x - p.x);
      if (d > 46 && angleDiff(ea, angle) > arc / 2) continue;
      var crit = this.rng.next() < st.critChance;
      var dmg = Config.PLAYER.attack.damage * st.damageMul * h.mul * (crit ? st.critMul : 1);
      this.damageEnemy(e, dmg, {
        crit: crit, heavy: true,
        knockback: h.knockback, angle: angle, source: 'heavy'
      });
      if (this.applyStun(e, h.stun)) stunned++;
      if (st.splashMul > 0 && st.splashRadius > 0) {
        this.splashDamage(e, dmg * st.splashMul, st.splashRadius);
      }
      hits++;
    }
    p.attackPose = Config.MOTION.heavyPose;
    p.heavyStrikeT = Config.MOTION.heavyPose;
    this.setMotion(p, 'attack');
    hits += this.hitBanners(p.x, p.y, angle, range, arc,
      Config.PLAYER.attack.damage * st.damageMul * h.mul, { heavy: true });
    // 顿帧只在真的打到人时给，避免空挥也卡一下
    if (hits > 0) this.hitStop = Math.max(this.hitStop, h.hitStop);
    this.emit('heavySlash', {
      x: p.x, y: p.y, angle: angle, range: range, arc: arc,
      hits: hits, stunned: stunned, crit: false
    });
    return { hits: hits, stunned: stunned };
  };

  /**
   * 眩晕：小兵完全停手，盾卫因重甲只吃 60%，首领只吃短硬直且不吃打断。
   * 打断是这一招最可读的收益——盾卫盾击/轻骑冲锋的读招会被当场取消。
   */
  GameCore.prototype.applyStun = function (e, seconds) {
    if (!e || e.dead || !(seconds > 0)) return false;
    if (e.type === 'boss' && (e.phaseStop || 0) > 0) return false;
    var h = Config.PLAYER.attack.heavy;
    var dur = e.type === 'boss' ? Math.min(seconds, h.bossStun) : seconds;
    if (e.def.armor) dur *= h.armorStunMul;
    var interrupted = false;
    if (e.type !== 'boss') {
      if (e.windup > 0) { e.windup = 0; interrupted = true; }
      if (e.chargeState === 'windup') {
        e.chargeState = '';
        e.chargeWindup = 0;
        e.chargeCd = Math.max(e.chargeCd || 0, 1.2);
        interrupted = true;
      }
    }
    if (!(e.stun > 0)) {
      e.stun = dur;
      e.stunMax = dur;
    } else {
      e.stun = Math.max(e.stun, dur);
      e.stunMax = Math.max(e.stunMax || 0, e.stun);
    }
    this.emit('stun', {
      x: e.x, y: e.y, eid: e.id, enemyType: e.type,
      duration: +dur.toFixed(2), interrupted: interrupted
    });
    return true;
  };

  GameCore.prototype.useSkill = function (name) {
    if (this.state !== 'battle') return false;
    var p = this.player;
    var st = this.stats;
    if (name === 'dash') {
      if (p.dashCd > 0 || p.dashTimer > 0) return false;
      var dx = this.lastMoveX, dy = this.lastMoveY;
      if (dx * dx + dy * dy < 0.01) {
        dx = Math.cos(p.face); dy = Math.sin(p.face);
      }
      var l = Math.sqrt(dx * dx + dy * dy) || 1;
      p.dashDirX = dx / l;
      p.dashDirY = dy / l;
      p.dashTimer = Config.PLAYER.dash.duration;
      p.dashHits = {};
      p.dashCd = Config.PLAYER.dash.cooldown * st.dashCdMul;
      p.invuln = Math.max(p.invuln, Config.PLAYER.dash.invuln);
      p.face = Math.atan2(p.dashDirY, p.dashDirX);
      this.emit('dash', { x: p.x, y: p.y, angle: p.face });
      return true;
    }
    if (name === 'shield') {
      if (p.shieldCd > 0) return false;
      p.shieldHp = Config.PLAYER.shield.amount + st.shieldAmount;
      p.shieldTimer = Config.PLAYER.shield.duration;
      p.shieldCd = Config.PLAYER.shield.cooldown * st.shieldCdMul;
      this.emit('shield', { x: p.x, y: p.y, amount: p.shieldHp });
      return true;
    }
    if (name === 'taunt') {
      var taunt = Config.PLAYER.taunt;
      if (p.tauntCd > 0) return false;
      p.tauntCd = taunt.cooldown;
      this.tauntTimer = taunt.duration;
      this.adou.invuln = Math.max(this.adou.invuln, taunt.adouInvuln);
      p.invuln = Math.max(p.invuln, 0.3);
      var pulled = 0;
      for (var i = 0; i < this.enemies.length; i++) {
        var e = this.enemies[i];
        if (e.dead || e.spawning > 0) continue;
        if (dist(e.x, e.y, p.x, p.y) <= taunt.radius) pulled++;
      }
      // 联动：威喝 = 向守营下令，营地守军齐射，守营友军立刻跟着开火
      var volley = this.campVolley(taunt.radius + 80, this.stats.campVolley || 1);
      var guards = 0;
      for (var ci = 0; ci < this.companions.length; ci++) {
        var comp = this.companions[ci];
        if (comp.role !== 'guard') continue;
        if (comp.stagger > 0) continue;
        comp.cd = 0;
        guards++;
      }
      this.emit('taunt', {
        x: p.x, y: p.y, radius: taunt.radius, duration: taunt.duration,
        pulled: pulled, volley: volley, guards: guards
      });
      return true;
    }
    return false;
  };

  GameCore.prototype.dashDamage = function () {
    var p = this.player;
    var hits = p.dashHits;
    if (!hits) return;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.spawning > 0 || e.dead || hits[e.id]) continue;
      if (dist(p.x, p.y, e.x, e.y) < Config.PLAYER.dash.hitRadius + e.radius) {
        hits[e.id] = true;
        this.damageEnemy(e, Config.PLAYER.dash.damage * this.stats.damageMul, {
          crit: false, knockback: 40, angle: p.face, source: 'dash'
        });
      }
    }
  };

  GameCore.prototype.updateAdou = function (dt) {
    var a = this.adou;
    a.invuln = Math.max(0, a.invuln - dt);

    // 阿斗守在棋盘底部的「营」里；敌人贴脸时略微缩回，威胁解除后归位
    var threat = null;
    var td = Infinity;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.dead || e.spawning > 0) continue;
      var d = dist(e.x, e.y, a.x, a.y);
      if (d < td) { td = d; threat = e; }
    }
    var home = Config.ADOU.camp;
    var tx = home.x;
    var ty = home.y;
    if (threat && td < Config.ADOU.safeRadius) {
      var ax = a.x - threat.x;
      var ay = a.y - threat.y;
      var al = Math.sqrt(ax * ax + ay * ay) || 1;
      tx = home.x + (ax / al) * 26;
      ty = home.y + (ay / al) * 26;
      ty = clamp(ty, home.y - 42, home.y + 8);
      tx = clamp(tx, home.x - 30, home.x + 30);
    }
    var k = Math.min(1, dt * 5);
    a.x += (tx - a.x) * k;
    a.y += (ty - a.y) * k;
    this.clampEntity(a);

    // 危险状态：残血或敌人压到营地附近，用于战场提示与 HUD 警示
    this.adouDanger = a.hearts <= 2 || td < 150;

    var st = this.stats;
    if (a.hearts < a.max && st.adouMax > 0) {
      a.regenCd -= dt;
      if (a.regenCd <= 0) {
        a.hearts = Math.min(a.max, a.hearts + 1);
        a.regenCd = Config.ADOU.regenInterval || 35;
        this.emit('adouHeal', { x: a.x, y: a.y, hearts: a.hearts });
      }
    } else {
      a.regenCd = Config.ADOU.regenInterval || 35;
    }
  };

  GameCore.prototype.updateSpawns = function (dt) {
    var plan = this.spawnPlan;
    while (this.spawnIndex < plan.length && plan[this.spawnIndex].t <= this.waveTime) {
      var item = plan[this.spawnIndex];
      this.spawnEnemy(item.type, null, null, null, item.hunter);
      this.spawnIndex++;
    }
    if (this.bonusPending && this.waveTime > 1.8) {
      this.bonusPending = false;
      this.drops.push({ type: 'heal', x: 360, y: 780, t: 0, bob: 0 });
      this.emit('dropSpawn', { x: 360, y: 780, drop: 'heal' });
    }
  };

  /**
   * 首局前两波不出「猎幼」行为：教练还没教到回防。
   * 只影响这几波兵选目标的倾向，不改伤害/血量。
   */
  GameCore.prototype.noviceHunterOff = function () {
    return this.novice && !Config.NOVICE.hunter && Config.NOVICE.waves.indexOf(this.wave) >= 0;
  };

  GameCore.prototype.spawnEnemy = function (type, side, atX, atY, hunter) {
    var def = Config.ENEMIES[type];
    if (!def) return null;
    var a = Config.ARENA;
    var diff = this.difficulty || Config.getDifficulty('normal');
    var x = atX, y = atY;
    if (x == null || y == null) {
      // 敌军从棋盘上沿按列压下来，玩家需要回防底部营地
      var b = Config.BOARD;
      var colW = (a.right - a.left) / b.cols;
      var col = Math.floor(this.rng.next() * b.cols);
      x = a.left + colW * (col + 0.5) + this.rng.range(-16, 16);
      y = a.top + 24;
      if (side === 'left') { x = a.left + 24; y = this.rng.range(a.top + 60, a.top + 220); }
      if (side === 'right') { x = a.right - 24; y = this.rng.range(a.top + 60, a.top + 220); }
    }
    if (type === 'boss') { x = 360; y = a.top + 90; }
    // 精英词缀：从第 2 波起按难度概率出现，只改行为与抗性，不直接堆血
    var eliteDef = null;
    var chance = diff.eliteChance || 0;
    if (type !== 'boss' && this.wave >= 2 && chance > 0 && this.rng.next() < chance) {
      var keys = Object.keys(Config.ELITES || {});
      if (keys.length) eliteDef = Config.ELITES[keys[Math.floor(this.rng.next() * keys.length)]];
    }
    var maxHp = Math.round(def.hp * (diff.enemyHp || 1) * (eliteDef ? eliteDef.hpMul : 1));
    var e = {
      id: ++this.enemySeq,
      type: type,
      def: def,
      x: x, y: y,
      hp: maxHp,
      maxHp: maxHp,
      radius: def.radius,
      dmgMul: diff.enemyDamage || 1,
      speedMul: diff.enemySpeed || 1,
      elite: null,
      spawning: type === 'boss' ? 1.4 : Config.SPAWN_WARN,
      flash: 0,
      contactCd: 0,
      shootCd: def.shootCd ? this.rng.range(0.6, def.shootCd) : 0,
      aim: 0,
      windup: 0,
      patternCd: def.patternCd ? 1.6 : 0,
      patternIndex: 0,
      patternType: '',
      chargeTimer: 0,
      chargeX: 0, chargeY: 0,
      chargeState: '',
      chargeWindup: 0,
      chargeCd: 0,
      chargeDirX: 0, chargeDirY: 0,
      pushX: 0, pushY: 0,
      strafe: this.rng.next() < 0.5 ? 1 : -1,
      // 首局前两波关掉「猎幼」倾向：阿斗被围是新手的第一个劝退点
      preferAdou: !!hunter || (this.noviceHunterOff()
        ? false
        : this.rng.next() < (diff.hunterChance != null ? diff.hunterChance : 0.25)),
      phase: 1,
      dead: false,
      stun: 0,
      stunMax: 0,
      banner: type === 'boss' ? 1 : 0
    };
    if (eliteDef) {
      e.elite = eliteDef.key;
      e.eliteName = eliteDef.name;
      e.eliteGlyph = eliteDef.glyph;
      e.speedMul *= eliteDef.speedMul;
      e.scoreBonus = Math.round((e.def.score || 0) * (eliteDef.score - 1));
    }
    this.enemies.push(e);
    this.emit('enemySpawn', {
      x: x, y: y, enemyType: type, radius: def.radius,
      warn: e.spawning, boss: type === 'boss'
    });
    if (type === 'boss') {
      this.emit('bossSpawn', { x: x, y: y });
      this.waveBanner = 2.2;
    }
    return e;
  };

  GameCore.prototype.pickSide = function () {
    var sides = ['top', 'bottom', 'left', 'right'];
    return this.rng.pick(sides);
  };

  GameCore.prototype.updateEnemies = function (dt) {
    var p = this.player;
    var a = this.adou;
    var st = this.stats;
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (e.dead) continue;
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt);
      if (e.spawning > 0) { e.spawning = Math.max(0, e.spawning - dt); continue; }
      e.contactCd = Math.max(0, e.contactCd - dt);
      if (e.pushX || e.pushY) {
        e.x += e.pushX * dt;
        e.y += e.pushY * dt;
        var damp = Math.exp(-8 * dt);
        e.pushX *= damp;
        e.pushY *= damp;
        if (Math.abs(e.pushX) < 1) e.pushX = 0;
        if (Math.abs(e.pushY) < 1) e.pushY = 0;
      }

      if (e.banner > 0) e.banner = Math.max(0, e.banner - dt);

      // 眩晕：不动、不出招；击退余速仍会把人推出去，读起来就是「被砸停了」
      if (e.stun > 0) {
        e.stun = Math.max(0, e.stun - dt);
        e.stunMax = Math.max(0, (e.stunMax || 0) - dt);
        this.clampEntity(e);
        continue;
      }

      var speed = e.def.speed * (e.speedMul || 1) * this.hornAuraMul(e);
      // 督战圈：圈内的敌军伤害更高——压力来自「圈」，不是血量
      if (this.banners && this.banners.length) {
        e.dmgMul = this.bannerNear(e) ? Config.BANNER.dmgMul : 1;
      }
      if (st.slowAura > 0 && dist2(e.x, e.y, a.x, a.y) < 170 * 170) {
        speed *= 1 - st.slowAura;
      }

      if (e.type === 'spear') this.updateSpear(e, dt, speed);
      else if (e.type === 'archer') this.updateArcher(e, dt, speed);
      else if (e.type === 'shield') this.updateShield(e, dt, speed);
      else if (e.type === 'charge') this.updateCharge(e, dt, speed);
      else if (e.type === 'boss') this.updateBoss(e, dt, speed);
      this.clampEntity(e);
      // 贴到友军身上就咬，让血条真的会掉
      this.hitCompanions(e);
    }
    this.enemies = this.enemies.filter(function (x) { return !x.dead; });
  };

  /** 号角兵光环：半径内的敌军移速加成（打掉号角=解除催促） */
  GameCore.prototype.hornAuraMul = function (e) {
    if (!e || e.type === 'horn') return 1;
    var aura = Config.ENEMIES.horn && Config.ENEMIES.horn.aura;
    if (!aura) return 1;
    var r2 = aura.radius * aura.radius;
    for (var i = 0; i < this.enemies.length; i++) {
      var h = this.enemies[i];
      if (h.type !== 'horn' || h.dead || h.spawning > 0) continue;
      if (dist2(h.x, h.y, e.x, e.y) < r2) return aura.speedMul;
    }
    return 1;
  };

  GameCore.prototype.targetIsAdou = function (e) {
    if (this.tauntTimer > 0) return false;
    // 威震光环：阿斗身边的敌人被镇住，改追赵云（护幼牌与站位的联动）
    if (this.stats.adouAuraBreak && dist2(e.x, e.y, this.adou.x, this.adou.y) < 170 * 170) return false;
    // 督战旗：旗只做「齐射」压力，不改变敌军的目标选择（避免把护幼压力变成无解）
    // 猎幼兵：出生时就锁定阿斗，玩家必须主动清理或威喝拉走
    if (e.preferAdou) return true;
    var dp = dist(e.x, e.y, this.player.x, this.player.y);
    var da = dist(e.x, e.y, this.adou.x, this.adou.y);
    return da + 20 < dp;
  };

  GameCore.prototype.moveToward = function (e, tx, ty, speed, dt) {
    var dx = tx - e.x, dy = ty - e.y;
    var d = Math.sqrt(dx * dx + dy * dy) || 1;
    e.x += (dx / d) * speed * dt;
    e.y += (dy / d) * speed * dt;
  };

  GameCore.prototype.updateSpear = function (e, dt, speed) {
    var p = this.player;
    var a = this.adou;
    var huntingAdou = this.targetIsAdou(e);
    var target = huntingAdou ? a : p;
    if (dist(e.x, e.y, target.x, target.y) > e.radius + 16) {
      this.moveToward(e, target.x, target.y, speed, dt);
    }
    var dp = dist(e.x, e.y, p.x, p.y);
    var da = dist(e.x, e.y, a.x, a.y);
    if (dp < e.radius + p.radius + 2) {
      if (e.contactCd <= 0) {
        this.damagePlayer(e.def.contactPlayer * (e.dmgMul || 1), e);
        e.contactCd = e.def.contactCd;
      }
    } else if (huntingAdou && da < e.radius + a.radius + 4) {
      if (e.contactCd <= 0) {
        this.damageAdou(e.def.contactAdou || 1, 'spear');
        e.contactCd = e.def.contactCd;
      }
    }
  };

  GameCore.prototype.updateArcher = function (e, dt, speed) {
    var p = this.player;
    var a = this.adou;
    var dp = dist(e.x, e.y, p.x, p.y);
    var keep = e.def.keepRange;
    var huntsAdou = e.preferAdou && this.tauntTimer <= 0;

    if (e.aim > 0) {
      e.aim -= dt;
      if (e.aim <= 0) {
        var target = huntsAdou ? a : p;
        var ang = Math.atan2(target.y - e.y, target.x - e.x);
        this.spawnArrow(e.x, e.y, ang, e.def.arrow, e.dmgMul, e);
        e.shootCd = e.def.shootCd;
      }
      return;
    }

    if (dp > keep + 40) this.moveToward(e, p.x, p.y, speed, dt);
    else if (dp < keep - 70) this.moveToward(e, p.x, p.y, -speed * 0.8, dt);
    else {
      var ang2 = Math.atan2(p.y - e.y, p.x - e.x) + Math.PI / 2;
      e.x += Math.cos(ang2) * speed * 0.45 * e.strafe * dt;
      e.y += Math.sin(ang2) * speed * 0.45 * e.strafe * dt;
    }

    e.shootCd -= dt;
    if (e.shootCd <= 0 && dp < 560) {
      e.aim = e.def.aimTime;
      var aimTarget = huntsAdou ? a : p;
      this.emit('aim', {
        x: e.x, y: e.y, tx: aimTarget.x, ty: aimTarget.y, time: e.def.aimTime,
        adou: aimTarget === a
      });
    }
  };

  GameCore.prototype.updateShield = function (e, dt, speed) {
    var p = this.player;
    var a = this.adou;
    if (e.windup > 0) {
      e.windup -= dt;
      if (e.windup <= 0) {
        var slam = e.def.slam;
        if (dist(e.x, e.y, p.x, p.y) < slam.radius + p.radius) {
          this.damagePlayer(slam.damage * (e.dmgMul || 1), e);
        }
        // 盾击主要针对赵云，只有阿斗贴得极近时才会被波及
        if (dist(e.x, e.y, a.x, a.y) < 52 + a.radius) {
          this.damageAdou(1, 'slam');
        }
        this.emit('bossSlam', { x: e.x, y: e.y, radius: slam.radius, elite: true });
        e.windup = 0;
        e.contactCd = slam.cooldown;
      }
      return;
    }
    var dp = dist(e.x, e.y, p.x, p.y);
    if (dp > e.radius + p.radius + 4) this.moveToward(e, p.x, p.y, speed, dt);
    if (dp < e.def.slam.range && e.contactCd <= 0) {
      e.windup = e.def.slam.windup;
      this.emit('telegraph', {
        x: e.x, y: e.y, radius: e.def.slam.radius, time: e.def.slam.windup, kind: 'slam'
      });
    }
    var da = dist(e.x, e.y, a.x, a.y);
    if (this.targetIsAdou(e) && da < e.radius + a.radius + 4 && e.contactCd <= 0) {
      this.damageAdou(1, 'shield');
      e.contactCd = e.def.contactCd;
    }
  };

  // 轻骑：锁定方向 → 直线冲锋道预警 → 高速穿过
  GameCore.prototype.updateCharge = function (e, dt, speed) {
    var p = this.player;
    var a = this.adou;
    var cfg = e.def.charge;
    e.chargeCd = Math.max(0, (e.chargeCd || 0) - dt);

    if (e.chargeState === 'windup') {
      e.chargeWindup -= dt;
      if (e.chargeWindup <= 0) {
        e.chargeState = 'charge';
        e.chargeTimer = cfg.duration;
        e.contactCd = 0;
        this.emit('chargeStart', {
          x: e.x, y: e.y, angle: Math.atan2(e.chargeDirY, e.chargeDirX)
        });
      }
      return;
    }

    if (e.chargeState === 'charge') {
      e.chargeTimer -= dt;
      e.x += e.chargeDirX * cfg.speed * dt;
      e.y += e.chargeDirY * cfg.speed * dt;
      if (e.contactCd <= 0) {
        if (dist(e.x, e.y, p.x, p.y) < e.radius + p.radius + 2) {
          this.damagePlayer(cfg.damage * (e.dmgMul || 1), e);
          e.contactCd = 0.6;
          this.emit('chargeHit', { x: p.x, y: p.y });
        } else if (dist(e.x, e.y, a.x, a.y) < e.radius + a.radius + 4) {
          this.damageAdou(1, 'charge');
          e.contactCd = 0.6;
        }
      }
      if (e.chargeTimer <= 0) {
        e.chargeState = '';
        e.chargeCd = cfg.cooldown;
      }
      return;
    }

    var huntingAdou = this.targetIsAdou(e);
    var target = huntingAdou ? a : p;
    var d = dist(e.x, e.y, target.x, target.y);
    if (d > cfg.range) {
      this.moveToward(e, target.x, target.y, speed, dt);
      return;
    }
    if (e.chargeCd > 0) {
      if (d > e.radius + target.radius + 6) this.moveToward(e, target.x, target.y, speed * 0.7, dt);
      return;
    }
    var ang = Math.atan2(target.y - e.y, target.x - e.x);
    e.chargeDirX = Math.cos(ang);
    e.chargeDirY = Math.sin(ang);
    e.chargeState = 'windup';
    e.chargeWindup = cfg.windup;
    this.emit('telegraph', {
      x: e.x, y: e.y,
      radius: cfg.laneWidth,
      time: cfg.windup,
      kind: 'charge',
      angle: ang,
      x2: e.x + Math.cos(ang) * cfg.speed * cfg.duration,
      y2: e.y + Math.sin(ang) * cfg.speed * cfg.duration,
      lane: cfg.laneWidth
    });
  };

  /**
   * 战鼓调兵：首领换阶段时，若督战旗还在，就擂鼓追加一队猎幼兵。
   * 屏幕上先亮一排红色入场圈（读招），再落兵；破旗之后这条链路直接断掉。
   */
  GameCore.prototype.bossDrum = function (boss) {
    var B = Config.BANNER;
    if (!B.drum) return 0;
    var count = B.drum.count || 3;
    var spawned = [];
    for (var i = 0; i < count; i++) {
      var x = 360 + (i - (count - 1) / 2) * 86;
      var e2 = this.spawnEnemy('spear', null, x, 196, true);
      if (e2) {
        e2.spawning = 0.9;
        spawned.push(e2.id);
      }
    }
    this.emit('bossDrum', {
      x: boss.x, y: boss.y, count: spawned.length,
      ids: spawned, wave: this.wave
    });
    return spawned.length;
  };

  GameCore.prototype.updateBoss = function (e, dt, speed) {    var p = this.player;
    var a = this.adou;
    var ratio = e.hp / e.maxHp;
    var newPhase = ratio < 0.3 ? 3 : ratio < 0.6 ? 2 : 1;
    if (newPhase > e.phase) {
      e.phase = newPhase;
      var stop = e.def.phaseStop || 0;
      e.patternCd = Math.max(0.8, stop);
      e.phaseStop = stop;
      e.windup = 0;
      e.patternType = '';
      e.chargeTimer = 0;
      var info = (e.def.phases && e.def.phases[e.phase - 1]) || { name: '', hint: '' };
      this.bossBanner = 1.8;
      this.bossBannerText = '第 ' + e.phase + ' 阶段 · ' + (info.name || '');
      this.emit('bossPhase', {
        x: e.x, y: e.y, phase: e.phase, name: info.name, hint: info.hint,
        stop: stop, patterns: (e.def.phasePatterns && e.def.phasePatterns[e.phase]) || []
      });
      if (e.phase === 2) {
        for (var s2 = 0; s2 < 2; s2++) this.spawnEnemy('spear');
      }
      // 战鼓调兵：旗还在 → 擂鼓追加一队猎幼兵（旗破 = 断号令，不再调兵）
      if (this.bannerAlive() && Config.BANNER.drum) {
        this.bossDrum(e);
      }
    }

    // 阶段亮相：这段时间首领取招收手、站着念白，给玩家看清阶段名与提示
    if (e.phaseStop > 0) {
      e.phaseStop -= dt;
      return;
    }

    if (e.chargeTimer > 0) {
      e.chargeTimer -= dt;
      e.x += e.chargeX * e.def.charge.speed * dt;
      e.y += e.chargeY * e.def.charge.speed * dt;
      if (dist(e.x, e.y, p.x, p.y) < e.def.charge.radius + p.radius) {
        this.damagePlayer(e.def.charge.damage * (e.dmgMul || 1), e);
      }
      if (dist(e.x, e.y, a.x, a.y) < e.def.charge.radius + a.radius + 10) {
        this.damageAdou(1, 'charge');
      }
      if (e.chargeTimer <= 0) e.patternCd = 2.4;
      return;
    }

    if (e.windup > 0) {
      e.windup -= dt;
      if (e.windup <= 0) this.executeBossPattern(e);
      return;
    }

    e.patternCd -= dt;
    if (e.patternCd <= 0) {
      // 每个阶段解锁的出招表：1 阶段只有横扫/箭雨，2 阶段解锁冲锋，3 阶段连环冲锋
      var list = (e.def.phasePatterns && e.def.phasePatterns[e.phase]) || ['sweep', 'volley', 'charge'];
      var kind = list[e.patternIndex % list.length];
      e.patternIndex++;
      if (kind === 'sweep') e.windup = e.def.sweep.windup;
      else if (kind === 'volley') e.windup = 0.55;
      else e.windup = 0.62;
      e.windupTotal = e.windup;
      e.patternType = kind;
      e.telegraphRadius = kind === 'sweep' ? e.def.sweep.radius : kind === 'volley' ? 90 : 80;
      e.telegraphName = BossMoveName[kind] || '';
      var tel = {
        x: e.x, y: e.y,
        radius: e.telegraphRadius,
        time: e.windup,
        kind: kind,
        name: e.telegraphName
      };
      if (kind === 'charge') {
        // 冲锋方向在蓄力开始时锁定并画成直线，给玩家侧闪窗口
        var ang = Math.atan2(p.y - e.y, p.x - e.x);
        e.chargeDirX = Math.cos(ang);
        e.chargeDirY = Math.sin(ang);
        tel.angle = ang;
        tel.x2 = e.x + Math.cos(ang) * e.def.charge.speed * e.def.charge.duration;
        tel.y2 = e.y + Math.sin(ang) * e.def.charge.speed * e.def.charge.duration;
        tel.lane = e.def.charge.radius * 2;
      }
      this.emit('telegraph', tel);
      return;
    }

    var dp = dist(e.x, e.y, p.x, p.y);
    if (dp > e.radius + p.radius + 8) this.moveToward(e, p.x, p.y, speed * (e.phase === 3 ? 1.25 : 1), dt);
    var da = dist(e.x, e.y, a.x, a.y);
    if (da < e.radius + a.radius + 6 && e.contactCd <= 0) {
      this.damageAdou(1, 'boss');
      e.contactCd = e.def.contactCd;
    } else if (dp < e.radius + p.radius + 2 && e.contactCd <= 0) {
      this.damagePlayer(e.def.contactPlayer * (e.dmgMul || 1), e);
      e.contactCd = e.def.contactCd;
    }
  };

  GameCore.prototype.executeBossPattern = function (e) {
    var p = this.player;
    var a = this.adou;
    var kind = e.patternType;
    e.patternType = '';
    if (kind === 'sweep') {
      if (dist(e.x, e.y, p.x, p.y) < e.def.sweep.radius + p.radius) {
        this.damagePlayer(e.def.sweep.damage * (e.dmgMul || 1), e);
      }
      if (dist(e.x, e.y, a.x, a.y) < e.def.sweep.adouRadius + a.radius) {
        this.damageAdou(1, 'sweep');
      }
      this.emit('bossSlam', { x: e.x, y: e.y, radius: e.def.sweep.radius });
      e.patternCd = 3.6 * this.bossCdMul(e);
    } else if (kind === 'volley') {
      var n = e.def.volley.count;
      for (var i = 0; i < n; i++) {
        var ang = (i / n) * TAU + this.rng.range(-0.08, 0.08);
        this.spawnArrow(e.x, e.y, ang, e.def.volley, e.dmgMul, e);
      }
      this.emit('bossVolley', { x: e.x, y: e.y, count: n });
      e.patternCd = 3.4 * this.bossCdMul(e);
    } else if (kind === 'charge') {
      var dx = e.chargeDirX || 0;
      var dy = e.chargeDirY || 0;
      if (!dx && !dy) {
        dx = p.x - e.x;
        dy = p.y - e.y;
      }
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      e.chargeX = dx / d;
      e.chargeY = dy / d;
      e.chargeTimer = e.def.charge.duration;
      this.emit('bossCharge', { x: e.x, y: e.y, angle: Math.atan2(dy, dx) });
      e.patternCd = 3.2 * this.bossCdMul(e);
    }
  };

  /** 阶段越高，出招间隔越短（读招窗口本身不变，逼玩家更快判断）；旗在时更急 */
  GameCore.prototype.bossCdMul = function (e) {
    var m = e.def.phaseCdMul || {};
    var mul = m[e.phase] || 1;
    if (this.bannerAlive()) mul *= Config.BANNER.bossCdMul || 1;
    return mul;
  };

  GameCore.prototype.spawnArrow = function (x, y, angle, cfg, dmgMul, shooter) {
    this.projectiles.push({
      x: x, y: y,
      vx: Math.cos(angle) * cfg.speed,
      vy: Math.sin(angle) * cfg.speed,
      damage: cfg.damage * (dmgMul || 1),
      life: cfg.life || 2.6,
      angle: angle,
      kind: 'arrow'
    });
    this.emit('arrow', {
      x: x, y: y, angle: angle,
      eid: shooter ? shooter.id : null,
      enemyType: shooter ? shooter.type : null
    });
  };

  GameCore.prototype.updateProjectiles = function (dt) {
    var p = this.player;
    var a = this.adou;
    var i;
    for (i = this.projectiles.length - 1; i >= 0; i--) {
      var pr = this.projectiles[i];
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      pr.life -= dt;
      if (pr.life <= 0) { this.projectiles.splice(i, 1); continue; }
      if (pr.ally) {
        var hit = null;
        var hd = Infinity;
        for (var h = 0; h < this.enemies.length; h++) {
          var en = this.enemies[h];
          if (en.dead || en.spawning > 0) continue;
          var dd2 = dist(pr.x, pr.y, en.x, en.y);
          if (dd2 < en.radius + 10 && dd2 < hd) { hd = dd2; hit = en; }
        }
        if (hit) {
          this.damageEnemy(hit, pr.damage, { crit: false, knockback: 26, angle: Math.atan2(pr.vy, pr.vx), source: 'ally' });
          this.emit('allyHit', { x: pr.x, y: pr.y });
          this.projectiles.splice(i, 1);
          continue;
        }
        if (pr.x < -40 || pr.x > Config.LOGICAL.width + 40 || pr.y < -40 || pr.y > Config.LOGICAL.height + 40) {
          this.projectiles.splice(i, 1);
        }
        continue;
      }
      if (dist(pr.x, pr.y, p.x, p.y) < p.radius + 8) {
        // 赵云优先挡箭，替阿斗吃伤害（即使处于无敌帧也会消耗箭矢）
        if (p.invuln <= 0 && p.dashTimer <= 0) {
          this.damagePlayer(pr.damage * (this.stats.blockMul || 1), null);
        }
        this.projectiles.splice(i, 1);
        this.emit('arrowBlock', { x: pr.x, y: pr.y });
        continue;
      }
      if (dist(pr.x, pr.y, a.x, a.y) < a.radius + 10) {
        this.damageAdou(1, 'arrow');
        this.projectiles.splice(i, 1);
        this.emit('arrowHitAdou', { x: pr.x, y: pr.y });
        continue;
      }
      if (pr.x < -40 || pr.x > Config.LOGICAL.width + 40 || pr.y < -40 || pr.y > Config.LOGICAL.height + 40) {
        this.projectiles.splice(i, 1);
      }
    }
  };

  GameCore.prototype.damagePlayer = function (amount, source) {
    if (this.state !== 'battle') return false;
    var p = this.player;
    if (p.invuln > 0 || p.dashTimer > 0) return false;
    // 退守营地：护幼流站在阿斗身边时要扛得住（只对护幼牌生效，其它路线倍率为 1）
    var near = this.stats.nearAdouArmor;
    if (near && near !== 1 && this.adou) {
      var adx = p.x - this.adou.x, ady = p.y - this.adou.y;
      if (Math.sqrt(adx * adx + ady * ady) <= Config.ADOU.safeRadius) amount = amount * near;
    }
    var left = amount;
    if (p.shieldHp > 0) {
      var absorbed = Math.min(p.shieldHp, left);
      p.shieldHp -= absorbed;
      left -= absorbed;
      this.emit('shieldAbsorb', { x: p.x, y: p.y, amount: absorbed });
      if (p.shieldHp <= 0) {
        p.shieldHp = 0;
        p.shieldTimer = 0;
        this.emit('shieldBreak', { x: p.x, y: p.y });
        // 铁壁·长坂壁：护盾碎裂时掀一圈冲击波
        var burst = this.stats.shieldBurst;
        if (burst) {
          for (var i = 0; i < this.enemies.length; i++) {
            var e = this.enemies[i];
            if (e.dead || e.spawning > 0) continue;
            if (dist(e.x, e.y, p.x, p.y) > burst.radius) continue;
            this.damageEnemy(e, burst.damage, {
              crit: false, knockback: 180,
              angle: Math.atan2(e.y - p.y, e.x - p.x), source: 'shield'
            });
          }
          this.emit('shieldBurst', { x: p.x, y: p.y, radius: burst.radius });
        }
      }
    }
    if (left > 0) {
      p.hp -= left;
      p.invuln = Config.PLAYER.hitInvuln;
      // 记下「真正打穿赵云」的来源：结算建议要按来源给，不能只写「力竭」
      this.lastPlayerSource = source ? (source.type || 'unknown') : 'arrow';
      this.emit('playerHurt', { x: p.x, y: p.y, amount: left, hp: p.hp });
      if (p.hp <= 0) {
        p.hp = 0;
        this.lose('hp');
      }
    }
    if (source) {
      var dx = p.x - source.x, dy = p.y - source.y;
      var d = Math.sqrt(dx * dx + dy * dy) || 1;
      p.x += (dx / d) * 6;
      p.y += (dy / d) * 6;
      this.clampEntity(p);
    }
    return true;
  };

  GameCore.prototype.damageAdou = function (hearts, source) {
    if (this.state !== 'battle') return false;
    var a = this.adou;
    if (a.invuln > 0) return false;
    // 守营友军代受：站位换命，护幼流的核心收益
    if (this.guardIntercept(source)) return false;
    a.hearts -= (hearts || 1);
    a.invuln = Config.ADOU.hitInvuln + (this.stats.adouInvulnBonus || 0);
    this.lastAdouSource = source || 'unknown';
    this.adouDanger = a.hearts <= 2;
    this.emit('adouHurt', {
      x: a.x, y: a.y, hearts: a.hearts, max: a.max,
      source: this.lastAdouSource, danger: this.adouDanger
    });
    // 回防号令：掉命之后立刻给一个「还追得回来」的窗口（移速 +30% / 威喝早 1.5s 好）
    var rf = Config.ADOU.reinforce;
    if (rf && a.hearts > 0) {
      this.reinforceT = rf.time;
      if (this.player) this.player.tauntCd = Math.max(0, this.player.tauntCd - rf.tauntCut);
      this.emit('reinforce', { x: a.x, y: a.y, time: rf.time, hearts: a.hearts });
    }
    if (a.hearts <= 0) {
      a.hearts = 0;
      this.lose('adou');
    }
    return true;
  };

  GameCore.prototype.damageEnemy = function (e, amount, opts) {
    if (!e || e.dead) return;
    opts = opts || {};
    var eliteArmor = (e.elite && Config.ELITES && Config.ELITES[e.elite]) ? Config.ELITES[e.elite].armor : 0;
    var armor = Math.max(e.def.armor || 0, eliteArmor);
    var dealt = amount * (1 - armor);
    e.hp -= dealt;
    e.flash = 0.14;
    if (opts.knockback) {
      var ang = opts.angle != null ? opts.angle : Math.atan2(e.y - this.player.y, e.x - this.player.x);
      e.pushX = Math.cos(ang) * opts.knockback;
      e.pushY = Math.sin(ang) * opts.knockback;
    }
    this.emit('damage', {
      x: e.x, y: e.y - e.radius,
      eid: e.id,
      amount: Math.max(1, Math.round(dealt)),
      crit: !!opts.crit,
      heavy: !!opts.heavy,
      enemyType: e.type,
      dead: e.hp <= 0
    });
    if (e.hp <= 0) this.killEnemy(e);
  };

  GameCore.prototype.killEnemy = function (e, silentDrops) {
    if (e.dead) return;
    e.dead = true;
    this.killCount++;
    var gain = Math.round((e.def.score || 1) * (1 + this.wave * 0.04) * (this.difficulty.scoreMul || 1));
    this.score += gain;
    // 击杀掉落兵符钱：用于征兵，形成「打→招→合」的循环
    var coinGain = (e.def.score || 1) >= 8 ? 3 : 1;
    this.coins += coinGain;
    this.emit('coinGain', { x: e.x, y: e.y - e.radius, amount: coinGain, coins: this.coins });
    this.emit('enemyDeath', {
      x: e.x, y: e.y, eid: e.id, enemyType: e.type, score: gain, boss: e.type === 'boss'
    });
    if (e.type === 'boss') {
      this.bossDown = true;
      this.winTimer = 1.5;
      this.emit('bossDown', { x: e.x, y: e.y });
      // 都督倒下，余兵溃散
      for (var i = 0; i < this.enemies.length; i++) {
        var other = this.enemies[i];
        if (other !== e && !other.dead) {
          other.dead = true;
          this.emit('enemyDeath', { x: other.x, y: other.y, eid: other.id, enemyType: other.type, score: 0, fled: true });
        }
      }
      this.enemies = [];
      return;
    }
    if (!silentDrops) this.rollDrop(e);
  };

  GameCore.prototype.rollDrop = function (e) {
    var r = this.rng.next();
    var drop = null;
    if (e.type === 'shield') {
      drop = r < 0.45 ? 'heal' : r < 0.7 ? 'coin' : r < 0.82 ? 'heart' : null;
    } else if (e.type === 'archer') {
      drop = r < 0.1 ? 'heal' : r < 0.22 ? 'coin' : null;
    } else {
      drop = r < 0.08 ? 'heal' : r < 0.16 ? 'coin' : null;
    }
    if (drop) {
      this.drops.push({ type: drop, x: e.x, y: e.y, t: 0, bob: this.rng.range(0, TAU) });
      this.emit('dropSpawn', { x: e.x, y: e.y, drop: drop });
    }
  };

  GameCore.prototype.updateDrops = function (dt) {
    var p = this.player;
    for (var i = this.drops.length - 1; i >= 0; i--) {
      var d = this.drops[i];
      d.t += dt;
      d.bob += dt * 3;
      var dd = dist(d.x, d.y, p.x, p.y);
      if (dd < 120) {
        var k = Math.min(1, dt * 6);
        d.x += (p.x - d.x) * k;
        d.y += (p.y - d.y) * k;
      }
      if (dd < p.radius + 16) {
        this.collectDrop(d);
        this.drops.splice(i, 1);
      }
    }
  };

  GameCore.prototype.collectDrop = function (d) {
    var label = '';
    if (d.type === 'heal') {
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + 14);
      label = '+14';
      this.emit('dropCollect', { x: d.x, y: d.y, drop: 'heal', label: label });
    } else if (d.type === 'coin') {
      this.coins += 3;
      this.score += 2;
      label = '+3 兵符钱';
      this.emit('dropCollect', { x: d.x, y: d.y, drop: 'coin', label: label, coins: this.coins });
    } else if (d.type === 'heart') {
      this.adou.hearts = Math.min(this.adou.max, this.adou.hearts + 1);
      label = '阿斗 +1 命';
      this.emit('dropCollect', { x: d.x, y: d.y, drop: 'heart', label: label });
    }
  };

  GameCore.prototype.separateEnemies = function () {
    var list = this.enemies;
    for (var i = 0; i < list.length; i++) {
      var a = list[i];
      if (a.dead || a.spawning > 0) continue;
      for (var j = i + 1; j < list.length; j++) {
        var b = list[j];
        if (b.dead || b.spawning > 0) continue;
        var dx = b.x - a.x, dy = b.y - a.y;
        var min = a.radius + b.radius;
        var d2 = dx * dx + dy * dy;
        if (d2 > 0 && d2 < min * min) {
          var d = Math.sqrt(d2);
          var push = (min - d) * 0.5;
          var nx = dx / d, ny = dy / d;
          if (a.type !== 'boss') { a.x -= nx * push; a.y -= ny * push; }
          if (b.type !== 'boss') { b.x += nx * push; b.y += ny * push; }
        }
      }
    }
  };

  GameCore.prototype.updateRegen = function (dt) {
    if (this.stats.regen > 0 && this.player.hp > 0) {
      this.player.hp = Math.min(this.stats.maxHp, this.player.hp + this.stats.regen * dt);
    }
  };

  GameCore.prototype.checkProgress = function (dt) {
    if (this.state !== 'battle') return;

    if (this.bossDown) {
      this.winTimer -= dt;
      if (this.winTimer <= 0) this.win();
      return;
    }

    if (this.spawnIndex >= this.spawnPlan.length && this.enemies.length === 0) {
      if (this.wave >= Config.WAVES.length) {
        this.win();
        return;
      }
      this.state = 'upgrade';
      this.upgradeChoices = this.buildUpgradeChoices();
      this.coins += Config.MERGE.waveBonus;
      this.emit('waveClear', { wave: this.wave, name: this.waveName, coins: this.coins, bonus: Config.MERGE.waveBonus });
      this.emit('upgradeReady', { choices: this.upgradeChoices.slice() });
    }
  };

  GameCore.prototype.getSnapshot = function () {
    var rating = null;
    if (this.state === 'win' || this.state === 'lose') rating = this.ratingInfo();
    return {
      state: this.state,
      wave: this.wave,
      waveName: this.waveName,
      waveTip: this.waveTip,
      waveComposition: Config.waveComposition(this.wave, this.difficulty),
      time: this.time,
      score: this.score,
      playerHp: this.player ? this.player.hp : 0,
      playerMaxHp: this.stats.maxHp,
      adouHearts: this.adou ? this.adou.hearts : 0,
      adouMax: this.adou ? this.adou.max : 0,
      adouDanger: !!this.adouDanger,
      enemyCount: this.enemies.length,
      projectileCount: this.projectiles.length,
      upgradeChoices: this.upgradeChoices.slice(),
      reviveUsed: this.reviveUsed,
      bossDown: this.bossDown,
      kills: this.killCount,
      seed: this.seed,
      difficulty: this.difficultyId,
      tauntCd: this.player ? this.player.tauntCd : 0,
      tauntActive: this.tauntTimer > 0,
      coins: this.coins,
      tray: this.tray.map(function (t) {
        if (!t) return null;
        var tier = Config.RARITY.tiers[clamp(t.rarity || 0, 0, Config.RARITY.tiers.length - 1)];
        return { kind: t.kind, level: t.level, rarity: t.rarity || 0, rarityName: tier.name, rarityColor: tier.border };
      }),
      trayTimer: this.trayTimer,
      playerMotion: this.player ? this.player.motion : 'idle',
      playerHeavy: this.player && this.player.heavy ? +this.player.heavy.t.toFixed(2) : 0,
      heavySeq: this.player ? (this.player.attackSeq || 0) % Config.PLAYER.attack.heavy.every : 0,
      stunnedEnemies: this.enemies.filter(function (e) { return !e.dead && e.stun > 0; }).length,
      banners: (this.banners || []).map(function (b) {
        return { id: b.id, x: b.x, y: b.y, hp: b.hp, maxHp: b.maxHp, alive: !b.dead };
      }),
      bannerAlive: this.bannerAlive(),
      companions: this.companions.map(function (c) {
        var tier = Config.RARITY.tiers[clamp(c.rarity || 0, 0, Config.RARITY.tiers.length - 1)];
        return {
          id: c.id, kind: c.kind, level: c.level,
          col: c.col, row: c.row, role: c.role,
          roleName: (Config.COMPANION.roleMeta[c.role] || {}).name || '',
          rarity: c.rarity || 0, rarityName: tier.name, rarityColor: tier.border,
          motion: c.motion || 'idle',
          stagger: +(c.stagger || 0).toFixed(2),
          hp: Math.round(c.hp), maxHp: c.maxHp,
          hpPct: +(c.hp / c.maxHp).toFixed(3),
          down: +(c.down || 0).toFixed(2)
        };
      }),
      companionCells: this.companions.map(function (c) { return { col: c.col, row: c.row }; }),
      campCell: this.campCell(),
      interceptCount: this.interceptCount || 0,
      companionDeaths: this.companionDeaths || 0,
      companionMoveCd: +(this.companionMoveCd || 0).toFixed(2),
      companionMoveCost: Config.COMPANION.move.cost,
      companionMoveCooldown: Config.COMPANION.move.cooldown,
      shopUsed: this.shopUsed,
      buildTags: { attack: this.buildTags.attack, defense: this.buildTags.defense, escort: this.buildTags.escort },
      buildRoute: this.buildRoute(),
      evolutions: {
        attack: !!this.evolutions.attack,
        defense: !!this.evolutions.defense,
        escort: !!this.evolutions.escort
      },
      evolutionProgress: {
        attack: this.evolutionProgress('attack'),
        defense: this.evolutionProgress('defense'),
        escort: this.evolutionProgress('escort')
      },
      bossBanner: +(this.bossBanner || 0).toFixed(2),
      bossBannerText: this.bossBannerText || '',
      rating: rating,
      loseSource: this.lastAdouSource,
      winInfo: this.winInfo || null
    };
  };

  /* ---------- 测试 / 调试辅助（不参与正常流程） ---------- */

  GameCore.prototype.debugSpawnAt = function (type, x, y) {
    var e = this.spawnEnemy(type, null, x, y);
    if (e) e.spawning = 0;
    return e;
  };

  GameCore.prototype.debugClearEnemies = function () {
    for (var i = 0; i < this.enemies.length; i++) {
      var e = this.enemies[i];
      if (!e.dead) {
        e.dead = true;
        this.killCount++;
        this.score += (e.def.score || 0) + (e.scoreBonus || 0);
      }
    }
    this.enemies = [];
    this.projectiles = [];
  };

  GameCore.prototype.debugSkipToWave = function (index) {
    this.startWave(index);
  };

  GameCore.prototype.debugFinishWave = function () {
    this.spawnIndex = this.spawnPlan.length;
    this.debugClearEnemies();
    this.update(0.016, {});
  };

  return { GameCore: GameCore };
});
