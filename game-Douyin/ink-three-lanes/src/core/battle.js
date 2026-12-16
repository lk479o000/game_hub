/**
 * 三路塔防射击核心模拟（纯逻辑，不依赖 Canvas / DOM / tt）。
 *
 * 规则：
 *   - 英雄固定在底部一条线（y = LAYOUT.heroY），只能左右滑动；
 *   - 自动向正上方无限射击（无手动冷却）；
 *   - 中路出怪，怪物推进到 defenseY 即失败；
 *   - 左右两路刷带独立血条的增益道具，打碎获得对应增益。
 *
 * 所有随机都走种子 RNG，`update(dt)` 纯粹由状态和 dt 决定；
 * 皮肤只是渲染参数，不进入这个文件（因此切换皮肤不可能改变数值）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./rng.js'), require('./shapes.js'), require('./config.js'), require('./buffs.js')
    );
  } else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Battle = factory(
      root.InkLanes.Rng, root.InkLanes.Shapes, root.InkLanes.Config, root.InkLanes.Buffs
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Rng, Shapes, Config, Buffs) {
  'use strict';

  var L = Shapes.LAYOUT;
  var B = Config.BATTLE;

  function Battle(options) {
    options = options || {};
    this.Config = options.config || Config;
    this.seed = options.seed === undefined ? 20261216 : options.seed;
    this.reset(this.seed);
  }

  Battle.prototype.reset = function (seed) {
    this.seed = seed === undefined ? this.seed : seed;
    this.rng = Rng.create(this.seed);
    this.time = 0;
    this.wave = 1;
    this.waveT = 0;
    this.phase = 'running';
    this.defeatReason = '';
    this.kills = 0;
    this.bossKills = 0;
    this.propsBroken = 0;
    this.shots = 0;
    this.hits = 0;
    this.revived = false;
    this.reviveUsed = false;
    this.shieldUntil = 0;
    this.freeze = false;
    this.idSeq = 1;
    this.hero = { x: L.centerX, targetX: L.centerX, vx: 0, recoil: 0, fireFlash: 0 };
    this.monsters = [];
    this.props = [];
    this.bullets = [];
    this.stacks = { fen: 0, ji: 0, han: 0, bei: 0, bao: 0, po: 0 };
    this.doubleUntil = 0;
    this.buffLog = [];
    this.spawnT = 1.2;
    this.propT = Config.PROP.firstDelay;
    this.propSide = 'right';
    this.propCount = 0;
    this.bossCount = 0;
    this.bossSpawnedWave = 0;
    this.fireT = 0.06;
    this.events = [];
    this.shake = 0;
    this.flash = 0;
    this.waveBannerT = 0;
    this.score = 0;
    this.peakMonsters = 0;
    return this;
  };

  /** 应用增益（道具击碎 / 调试 / 测试） */
  Battle.prototype.applyBuff = function (id) {
    var spec = Buffs.apply(this, id, this.Config);
    if (spec) this.pushEvent({ type: 'buff', id: id, name: spec.name, side: spec.side });
    return spec;
  };

  Battle.prototype.stats = function () {
    return Buffs.stats(this, this.Config);
  };

  Battle.prototype.snapshot = function () {
    var hpSum = 0;
    for (var i = 0; i < this.monsters.length; i++) hpSum += this.monsters[i].hp;
    var st = this.stats();
    return {
      time: +this.time.toFixed(3),
      wave: this.wave,
      phase: this.phase,
      heroX: +this.hero.x.toFixed(2),
      kills: this.kills,
      propsBroken: this.propsBroken,
      monsterCount: this.monsters.length,
      propCount: this.props.length,
      bulletCount: this.bullets.length,
      hpSum: +hpSum.toFixed(2),
      stacks: {
        fen: this.stacks.fen, ji: this.stacks.ji, han: this.stacks.han,
        bei: this.stacks.bei, bao: this.stacks.bao, po: this.stacks.po
      },
      doubleLeft: +Math.max(0, this.doubleUntil - this.time).toFixed(2),
      interval: +st.interval.toFixed(4),
      bullets: st.bullets,
      crit: +st.crit.toFixed(3),
      pierce: st.pierce,
      damage: st.damage,
      damageMul: st.damageMul,
      score: this.score
    };
  };

  Battle.prototype.pushEvent = function (event) {
    event.t = this.time;
    this.events.push(event);
    if (this.events.length > 240) this.events.shift();
  };

  Battle.prototype.drainEvents = function () {
    var list = this.events;
    this.events = [];
    return list;
  };

  Battle.prototype.isTerminal = function () {
    return this.phase !== 'running';
  };

  Battle.prototype.setHeroTarget = function (x) {
    this.hero.targetX = Shapes.clamp(x, L.heroMinX, L.heroMaxX);
  };

  Battle.prototype.moveHeroBy = function (dx) {
    this.setHeroTarget(this.hero.x + dx);
  };

  Battle.prototype.shielded = function () {
    return this.time < this.shieldUntil;
  };

  /** 供模拟器/调试：直接放一只怪（不改 RNG 序列之外的状态） */
  Battle.prototype.spawnMonster = function (typeId, opts) {
    opts = opts || {};
    var type = null;
    var list = this.Config.MONSTER_TYPES;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === typeId) type = list[i];
    }
    if (!type) type = this.pickMonsterType();
    var hp = (opts.hp || Config.waveHp(this.wave)) * type.hpMul;
    var speed = (opts.speed || Config.waveSpeed(this.wave)) * type.speedMul;
    var monster = {
      id: this.idSeq++,
      kind: 'monster',
      type: type.id,
      glyph: type.glyph,
      name: type.name,
      x: opts.x === undefined ? L.centerX + this.rng.range(-L.centerSpread, L.centerSpread) : opts.x,
      y: opts.y === undefined ? L.spawnY : opts.y,
      r: Shapes.hitOf('monster'),
      hp: hp,
      maxHp: hp,
      speed: speed,
      slowT: 0,
      slowPct: 0,
      flash: 0,
      phase: this.rng.range(0, Math.PI * 2),
      boss: false
    };
    this.monsters.push(monster);
    this.peakMonsters = Math.max(this.peakMonsters, this.monsters.length);
    this.pushEvent({ type: 'spawn', monster: monster.id, x: monster.x, y: monster.y });
    return monster;
  };

  Battle.prototype.spawnBoss = function () {
    this.bossCount++;
    var hp = Config.bossHp(this.bossCount);
    var boss = {
      id: this.idSeq++,
      kind: 'monster',
      type: 'boss',
      glyph: '魔',
      name: '魔将',
      x: L.centerX,
      y: L.spawnY - 24,
      r: Shapes.hitOf('boss'),
      hp: hp,
      maxHp: hp,
      speed: Config.WAVE.bossSpeed,
      slowT: 0,
      slowPct: 0,
      flash: 0,
      phase: 0,
      boss: true
    };
    this.monsters.push(boss);
    this.bossSpawnedWave = this.wave;
    this.pushEvent({ type: 'boss', x: boss.x, y: boss.y, hp: hp });
    return boss;
  };

  Battle.prototype.pickMonsterType = function () {
    var list = this.Config.MONSTER_TYPES;
    var total = 0;
    for (var i = 0; i < list.length; i++) total += list[i].weight(this.wave);
    var roll = this.rng() * total;
    for (var j = 0; j < list.length; j++) {
      roll -= list[j].weight(this.wave);
      if (roll <= 0) return list[j];
    }
    return list[0];
  };

  /** 刷一个增益道具（side: 'left' | 'right'，buff 不传则随机） */
  Battle.prototype.spawnProp = function (side, buffId) {
    if (!side) side = this.propSide;
    var pool = [];
    var order = this.Config.BUFF_ORDER;
    for (var i = 0; i < order.length; i++) {
      if (this.Config.BUFFS[order[i]].side === side) pool.push(order[i]);
    }
    var id = buffId || pool[Math.floor(this.rng() * pool.length)];
    var spec = this.Config.BUFFS[id];
    if (!spec || spec.side !== side) {
      id = pool[0];
      spec = this.Config.BUFFS[id];
    }
    var hp = Config.propHp(this.wave);
    var prop = {
      id: this.idSeq++,
      kind: 'prop',
      buff: id,
      glyph: spec.glyph,
      side: side,
      x: L.sideX[side],
      y: this.rng.range(L.propYMin, L.propYMax),
      r: Shapes.hitOf('prop'),
      hp: hp,
      maxHp: hp,
      life: this.Config.PROP.life,
      maxLife: this.Config.PROP.life,
      flash: 0,
      phase: this.rng.range(0, Math.PI * 2),
      bob: 0
    };
    this.props.push(prop);
    this.propCount++;
    this.pushEvent({ type: 'propSpawn', side: side, id: prop.id, buff: id, x: prop.x, y: prop.y });
    return prop;
  };

  Battle.prototype.fire = function () {
    var st = this.stats();
    var n = st.bullets;
    var dmg = st.damage * st.damageMul;
    var crit = this.rng() < st.crit;
    var offsets = [];
    var i;
    if (n === 1) offsets.push(0);
    else {
      for (i = 0; i < n; i++) offsets.push((i - (n - 1) / 2) * this.Config.BATTLE.bulletOffset);
    }
    for (i = 0; i < offsets.length; i++) {
      this.bullets.push({
        id: this.idSeq++,
        x: this.hero.x + offsets[i],
        y: L.muzzleY,
        vy: -this.Config.BATTLE.bulletSpeed,
        r: Shapes.hitOf('bullet'),
        dmg: dmg,
        crit: crit,
        pierce: st.pierce,
        hit: {},
        dead: false,
        phase: this.rng.range(0, Math.PI * 2)
      });
      this.shots++;
    }
    this.hero.recoil = 1;
    this.hero.fireFlash = 1;
    this.pushEvent({ type: 'fire', x: this.hero.x, y: L.muzzleY, crit: crit, bullets: n });
  };

  Battle.prototype.update = function (seconds) {
    var dt = Math.min(0.05, Math.max(0, Number(seconds) || 0));
    if (!dt) return;
    this.flash = Math.max(0, this.flash - dt * 2.6);
    this.shake = Math.max(0, this.shake - dt * 26);
    this.hero.recoil = Math.max(0, this.hero.recoil - dt * 7);
    this.hero.fireFlash = Math.max(0, this.hero.fireFlash - dt * 9);
    this.waveBannerT = Math.max(0, this.waveBannerT - dt);

    if (this.phase !== 'running') return;

    this.time += dt;
    this.waveT += dt;

    this.updateHero(dt);
    this.updateWave(dt);
    this.updateFiring(dt);
    this.updateSpawn(dt);
    this.updateProps(dt);
    this.updateMonsters(dt);
    this.updateBullets(dt);
    this.updateScore();

    for (var i = 0; i < this.monsters.length; i++) {
      if (this.monsters[i].flash > 0) this.monsters[i].flash = Math.max(0, this.monsters[i].flash - dt * 8);
    }
    for (var j = 0; j < this.props.length; j++) {
      if (this.props[j].flash > 0) this.props[j].flash = Math.max(0, this.props[j].flash - dt * 8);
    }
  };

  Battle.prototype.updateHero = function (dt) {
    var h = this.hero;
    var prev = h.x;
    var diff = h.targetX - h.x;
    var step = diff * Math.min(1, dt * this.Config.BATTLE.heroFollow);
    var maxStep = this.Config.BATTLE.heroMaxSpeed * dt;
    if (step > maxStep) step = maxStep;
    if (step < -maxStep) step = -maxStep;
    h.x = Shapes.clamp(h.x + step, L.heroMinX, L.heroMaxX);
    h.vx = (h.x - prev) / dt;
  };

  Battle.prototype.updateWave = function (dt) {
    if (this.waveT < this.Config.BATTLE.waveDuration) return;
    this.waveT -= this.Config.BATTLE.waveDuration;
    this.wave++;
    this.pushEvent({ type: 'wave', wave: this.wave });
    this.waveBannerT = 1.8;
    if (this.wave % this.Config.BATTLE.bossEvery === 0 && this.bossSpawnedWave !== this.wave) {
      this.spawnBoss();
    }
  };

  Battle.prototype.updateFiring = function (dt) {
    var st = this.stats();
    this.fireT -= dt;
    var guard = 0;
    while (this.fireT <= 0 && guard < 6) {
      guard++;
      this.fire();
      this.fireT += st.interval;
    }
    if (this.fireT < 0) this.fireT = 0;
  };

  Battle.prototype.updateSpawn = function (dt) {
    if (this.freeze) return;
    this.spawnT -= dt;
    var guard = 0;
    while (this.spawnT <= 0 && guard < 4) {
      guard++;
      this.spawnMonster();
      this.spawnT += Config.waveInterval(this.wave) * this.rng.range(0.92, 1.08);
    }
  };

  Battle.prototype.updateProps = function (dt) {
    this.propT -= dt;
    if (this.propT <= 0 && this.props.length < this.Config.PROP.maxActive) {
      this.propSide = this.propSide === 'left' ? 'right' : 'left';
      this.spawnProp(this.propSide);
      this.propT = Config.propInterval(this.wave) * this.rng.range(0.94, 1.06);
    }
    for (var i = this.props.length - 1; i >= 0; i--) {
      var p = this.props[i];
      p.life -= dt;
      p.bob += dt;
      if (p.life <= 0) {
        this.props.splice(i, 1);
        this.pushEvent({ type: 'propExpire', side: p.side, x: p.x, y: p.y });
      }
    }
  };

  Battle.prototype.updateMonsters = function (dt) {
    if (this.freeze) return;
    for (var i = this.monsters.length - 1; i >= 0; i--) {
      var m = this.monsters[i];
      if (m.slowT > 0) {
        m.slowT -= dt;
        if (m.slowT <= 0) m.slowPct = 0;
      }
      var speed = m.speed * (1 - (m.slowT > 0 ? m.slowPct : 0));
      m.y += speed * dt;
      if (m.y + m.r >= L.defenseY) {
        if (this.shielded()) {
          m.y = Math.min(m.y, L.defenseY - m.r + 40);
        } else {
          this.defeat('breach', m);
          return;
        }
      }
    }
  };

  Battle.prototype.updateBullets = function (dt) {
    for (var i = this.bullets.length - 1; i >= 0; i--) {
      var b = this.bullets[i];
      b.y += b.vy * dt;
      if (b.y < L.hudH - 20) {
        this.bullets.splice(i, 1);
        continue;
      }
      this.resolveBullet(b);
      if (b.dead) this.bullets.splice(i, 1);
    }
  };

  Battle.prototype.resolveBullet = function (b) {
    var candidates = [];
    var i;
    for (i = 0; i < this.monsters.length; i++) {
      var m = this.monsters[i];
      if (!m.dead && !b.hit['m' + m.id] && Shapes.circleHit(b.x, b.y, b.r, m.x, m.y, m.r)) {
        candidates.push({ kind: 'm', obj: m, key: 'm' + m.id });
      }
    }
    for (i = 0; i < this.props.length; i++) {
      var p = this.props[i];
      if (!b.dead && !b.hit['p' + p.id] && Shapes.circleHit(b.x, b.y, b.r, p.x, p.y, p.r)) {
        candidates.push({ kind: 'p', obj: p, key: 'p' + p.id });
      }
    }
    if (!candidates.length) return;
    // 英雄从下往上射：先命中离英雄最近的（y 最大）
    candidates.sort(function (a, c) { return c.obj.y - a.obj.y; });
    for (var k = 0; k < candidates.length; k++) {
      if (b.dead) break;
      var c = candidates[k];
      b.hit[c.key] = 1;
      if (c.kind === 'm') this.damageMonster(c.obj, b);
      else {
        this.damageProp(c.obj, b);
        b.dead = true;
      }
    }
  };

  Battle.prototype.damageMonster = function (m, b) {
    var st = this.stats();
    if (m.dead) return;
    m.hp -= b.dmg;
    m.flash = 1;
    this.hits++;
    if (st.slowPct > 0) {
      m.slowPct = Math.max(m.slowPct, st.slowPct);
      m.slowT = Math.max(m.slowT, st.slowDur);
    }
    if (m.hp <= 0) {
      m.hp = 0;
      m.dead = true;
      this.kills++;
      if (m.boss) this.bossKills++;
      this.shake = Math.max(this.shake, m.boss ? 9 : 2.2);
      this.pushEvent({ type: 'kill', x: m.x, y: m.y, boss: m.boss, glyph: m.glyph, crit: b.crit });
      var idx = this.monsters.indexOf(m);
      if (idx >= 0) this.monsters.splice(idx, 1);
      if (m.boss) {
        this.flash = 0.9;
        this.shake = 12;
      }
    } else {
      this.pushEvent({ type: 'hit', x: m.x, y: m.y - 4, crit: b.crit, dmg: b.dmg, kind: 'monster' });
      if (b.crit) this.shake = Math.max(this.shake, 1.6);
    }
    if (b.pierce > 0) {
      b.pierce--;
    } else {
      b.dead = true;
    }
  };

  Battle.prototype.damageProp = function (p, b) {
    p.hp -= b.dmg;
    p.flash = 1;
    this.hits++;
    this.pushEvent({ type: 'hit', x: p.x, y: p.y - 6, crit: b.crit, dmg: b.dmg, kind: 'prop' });
    if (p.hp <= 0) {
      p.hp = 0;
      this.breakProp(p);
    }
  };

  Battle.prototype.breakProp = function (p) {
    var idx = this.props.indexOf(p);
    if (idx >= 0) this.props.splice(idx, 1);
    this.propsBroken++;
    this.shake = Math.max(this.shake, 3.4);
    var spec = this.applyBuff(p.buff);
    this.pushEvent({
      type: 'break', x: p.x, y: p.y, side: p.side, id: p.buff,
      glyph: p.glyph, name: spec ? spec.name : '', from: { x: p.x, y: p.y }
    });
  };

  Battle.prototype.updateScore = function () {
    this.score = Math.floor(this.time * 2 + this.kills * 10 + this.propsBroken * 30 + (this.wave - 1) * 150);
  };

  Battle.prototype.defeat = function (reason, monster) {
    if (this.phase !== 'running') return;
    this.phase = 'defeat';
    this.defeatReason = reason || 'breach';
    this.updateScore();
    this.pushEvent({
      type: 'defeat', reason: this.defeatReason,
      x: monster ? monster.x : this.hero.x,
      y: monster ? monster.y : L.defenseY
    });
    this.shake = 14;
  };

  /** 广告复活：清场 + 4 秒护盾（每局一次，由 App 控制） */
  Battle.prototype.revive = function () {
    if (this.phase !== 'defeat') return false;
    if (this.reviveUsed) return false;
    this.reviveUsed = true;
    this.revived = true;
    this.phase = 'running';
    this.defeatReason = '';
    this.monsters.length = 0;
    this.bullets.length = 0;
    this.shieldUntil = this.time + this.Config.BATTLE.reviveShield;
    this.spawnT = 1.4;
    this.propT = 1.0;
    this.pushEvent({ type: 'revive', x: this.hero.x, y: this.hero.y || L.heroY });
    return true;
  };

  /* -------- 调试面板用 -------- */
  Battle.prototype.debugAddWave = function () {
    this.wave++;
    this.waveT = 0;
    this.waveBannerT = 1.8;
    this.pushEvent({ type: 'wave', wave: this.wave });
    if (this.wave % this.Config.BATTLE.bossEvery === 0) this.spawnBoss();
  };

  Battle.prototype.debugSpawnProp = function (side) {
    return this.spawnProp(side || (this.rng() < 0.5 ? 'left' : 'right'));
  };

  Battle.prototype.debugKillAll = function () {
    for (var i = this.monsters.length - 1; i >= 0; i--) {
      var m = this.monsters[i];
      this.kills++;
      this.pushEvent({ type: 'kill', x: m.x, y: m.y, boss: m.boss, glyph: m.glyph, crit: false });
    }
    this.monsters.length = 0;
  };

  return Battle;
}));
