// ============================================
// 游戏引擎 - M2增强版
// ============================================

import { ObjectPool } from './ObjectPool';
import { SpatialGrid } from './SpatialGrid';
import { ParticleSystem } from './ParticleSystem';
import { ScreenShake } from './ScreenShake';
import { Player, Enemy, Bullet, LootBox, Point, GameStatus, StageConfig, CharacterStats, StatusEffect, PowerUpConfig, BulletEffect, Weapon } from '../types/game';
import { getEnemyConfig, ENEMY_TYPES, BOSS_TYPES } from '../config/enemies';
import { POWERUP_POOL, getRandomPowerUps } from '../config/powerups';
import { getWeaponConfig, getRandomWeapon } from '../config/weapons';
import { getSkillConfig } from '../config/skills';
import { generateEndlessWave } from '../config/stages';
import { ChallengeConfig } from '../config/challenges';
import { DEFAULT_COMBAT_STATS } from '../utils/combatStats';

let idCounter = 0;
const genId = () => `e_${++idCounter}`;

const CFG = {
  MAX_ENEMIES: 80,
  MAX_BULLETS: 300,
  MAX_LOOT_BOXES: 5,
  LOOT_BOX_INTERVAL: 12,
  EXP_BASE: 100,
  EXP_GROWTH: 1.2,
  PADDING: 40,
  ENEMY_HIT_RADIUS: 15,
  PLAYER_HIT_RADIUS: 18,
  LOOT_BOX_SIZE: 28,
  LOOT_PICKUP_RANGE: 50,
  LOOT_HIT_INTERVAL: 0.15,
  WAVE_PREPARE_TIME: 3,
  BOSS_HP_BAR_WIDTH: 200,
  DAMAGE_NUMBER_DURATION: 0.8,
  INVINCIBLE_TIME: 0.5,
};

interface PowerUpModifier {
  stat: keyof CharacterStats;
  value: number;
  isPercentage: boolean;
}

export interface StartGameOptions {
  loadout?: CharacterStats;
  hpRegen?: number;
  skinId?: string;
  challenge?: ChallengeConfig;
}

const DEFAULT_STATS: CharacterStats = { ...DEFAULT_COMBAT_STATS };

export interface DamageNumber {
  x: number;
  y: number;
  text: string;
  color: string;
  timer: number;
  vy: number;
}

export interface EnemyBullet {
  id: string;
  ownerId: string;
  position: Point;
  velocity: Point;
  damage: number;
  radius: number;
  alive: boolean;
}

export class GameEngine {
  private canvasNode: any = null;
  private ctx: any = null;
  private W = 0;
  private H = 0;
  private spatialGrid = new SpatialGrid(64);

  private bulletPool = new ObjectPool<Bullet>(
    () => ({ id: '', ownerId: '', position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, damage: 0, pierce: 0, bounces: 0, effects: [], alive: false, radius: 4, hitEnemyIds: [] }),
    (b) => { b.id = ''; b.alive = false; b.effects = []; b.hitEnemyIds = []; }
  );

  private enemyPool = new ObjectPool<Enemy>(
    () => ({ id: '', configId: '', type: 'normal', position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, health: 0, maxHealth: 0, speed: 0, damage: 0, reward: 0, alive: false, effects: [], aiState: 'chase', aiTimer: 0, targetPos: null }),
    (e) => { e.id = ''; e.alive = false; e.effects = []; }
  );

  private enemyBulletPool = new ObjectPool<EnemyBullet>(
    () => ({ id: '', ownerId: '', position: { x: 0, y: 0 }, velocity: { x: 0, y: 0 }, damage: 0, radius: 4, alive: false }),
    (b) => { b.id = ''; b.alive = false; }
  );

  // M6: Visual effects
  private particles = new ParticleSystem();
  private screenShake = new ScreenShake();
  private hitFlashTimer = 0;
  private bulletTrails: Array<{ x: number; y: number; color: string; alpha: number }> = [];

  private status: GameStatus = 'idle';
  private player: Player | null = null;
  private enemies = new Map<string, Enemy>();
  private bullets = new Map<string, Bullet>();
  private enemyBullets = new Map<string, EnemyBullet>();
  private lootBoxes = new Map<string, LootBox>();
  private lootBoxHitTimers = new Map<string, number>();
  private powerUpModifiers: PowerUpModifier[] = [];
  private damageNumbers: DamageNumber[] = [];

  private stageConfig: StageConfig | null = null;
  private waveIndex = 0;
  private waveSpawnTimers = new Map<number, number>();
  private waveRemaining = new Map<number, number>();
  private waveCountdown = 0;
  private lootTimer = 0;
  private shootTimer = 0;
  private elapsed = 0;
  private frameId = 0;
  private lastTs = 0;
  private running = false;
  private joyDir: Point = { x: 0, y: 0 };
  private invincibleTimer = 0;
  private prePauseStatus: GameStatus | null = null;
  private burstTimeouts: ReturnType<typeof setTimeout>[] = [];
  private pendingLevelUps = 0;
  private topInset = CFG.PADDING;

  // Boss state
  private bossPhaseTimers = new Map<string, number>();
  private bossSkillTimers = new Map<string, number>();

  // Gold state
  private sessionGold = 0;
  private goldFindBonus = 0;
  private expBoostBonus = 0;

  // Meta / challenge state
  private combatBaseStats: CharacterStats = { ...DEFAULT_STATS };
  private hpRegenRate = 0;
  private challengeModifiers: ChallengeConfig['modifiers'] | null = null;
  private endlessMode = false;
  private noSkillUpgrades = false;
  private timedChallengeRemaining = 0;

  // Callbacks
  onStatusChange: ((s: GameStatus) => void) | null = null;
  onLevelUp: (() => void) | null = null;
  onLootChoice: ((choices: PowerUpConfig[]) => void) | null = null;
  onEnemyKilled: ((e: Enemy) => void) | null = null;
  onWaveComplete: ((w: number) => void) | null = null;
  onExpChange: ((exp: number, expToNext: number, level: number) => void) | null = null;
  onHpChange: ((hp: number, maxHp: number) => void) | null = null;
  onBossAppear: ((bossName: string) => void) | null = null;
  onPowerUp: ((powerUp: PowerUpConfig) => void) | null = null;
  onWaveCountdown: ((seconds: number) => void) | null = null;
  onWeaponChange: ((weapons: Weapon[], currentIndex: number) => void) | null = null;
  onGoldEarned: ((amount: number, total: number) => void) | null = null;

  init(source: any) {
    // WeChat: { node, width, height } from createSelectorQuery
    // H5: canvas element directly
    const node = source?.node ?? source;
    if (!node || typeof node.getContext !== 'function') return;

    const ctx = node.getContext('2d');
    if (!ctx) return;

    let w = source?.width ?? 0;
    let h = source?.height ?? 0;
    if (!w || !h) {
      if (typeof node.getBoundingClientRect === 'function') {
        const rect = node.getBoundingClientRect();
        w = rect.width;
        h = rect.height;
      }
    }
    if (!w || !h) {
      w = node.width || node._width || 375;
      h = node.height || node._height || 667;
    }

    const g = globalThis as any;
    const dpr = typeof g.wx !== 'undefined' && g.wx.getWindowInfo
      ? g.wx.getWindowInfo().pixelRatio
      : (typeof g.window !== 'undefined' ? g.window.devicePixelRatio : 1);

    this.canvasNode = node;
    this.ctx = ctx;
    this.W = w;
    this.H = h;
    node.width = w * dpr;
    node.height = h * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);

    // startGame may run before canvas is ready (W/H were 0)
    if (this.player) {
      this.player.position = { x: this.W / 2, y: this.H / 2 };
    }
  }

  startGame(cfg: StageConfig, options: StartGameOptions = {}) {
    this.clearBurstTimers();
    this.pendingLevelUps = 0;
    this.stageConfig = { ...cfg, waves: [...cfg.waves] };
    this.waveIndex = 0;
    this.lootTimer = 0;
    this.shootTimer = 0;
    this.elapsed = 0;
    this.invincibleTimer = 0;
    this.waveCountdown = 0;
    this.prePauseStatus = null;
    this.sessionGold = 0;
    idCounter = 0;

    const challenge = options.challenge;
    this.challengeModifiers = challenge?.modifiers || null;
    this.endlessMode = challenge?.type === 'endless' || cfg.stageId === 'endless';
    this.noSkillUpgrades = !!this.challengeModifiers?.noSkillUpgrades;
    this.timedChallengeRemaining = this.challengeModifiers?.timedWaves
      ? this.challengeModifiers.timedWaves * 60
      : 0;

    const s = { ...DEFAULT_STATS, ...(options.loadout || {}) };
    if (this.challengeModifiers?.playerDamageMulti) {
      s.attackDamage = Math.floor(s.attackDamage * this.challengeModifiers.playerDamageMulti);
    }
    if (this.challengeModifiers?.playerSpeedMulti) {
      s.moveSpeed *= this.challengeModifiers.playerSpeedMulti;
    }
    if (this.challengeModifiers?.oneHitKill) {
      s.maxHp = 1;
    }

    this.combatBaseStats = { ...s };
    this.hpRegenRate = options.hpRegen || 0;
    this.powerUpModifiers = [];

    this.player = {
      id: genId(), position: { x: this.W / 2, y: this.H / 2 },
      velocity: { x: 0, y: 0 }, health: s.maxHp, maxHealth: s.maxHp,
      stats: { ...s }, exp: 0, level: 1, expToNext: CFG.EXP_BASE,
      skills: [], shield: 0, skinId: options.skinId || 'skin_001', effects: [],
      weapons: [this.createWeapon('w_pistol')],
      currentWeaponIndex: 0,
    };
    this.enemies.forEach((e) => this.enemyPool.release(e));
    this.enemies.clear();
    this.bullets.clear();
    this.enemyBullets.clear();
    this.lootBoxes.clear();
    this.lootBoxHitTimers.clear();
    this.damageNumbers = [];
    this.bossPhaseTimers.clear();
    this.bossSkillTimers.clear();
    this.spatialGrid.clear();
    this.setStatus('preparing');
  }

  startWave() {
    if (!this.stageConfig || this.waveIndex >= this.stageConfig.waves.length) return;
    this.waveCountdown = CFG.WAVE_PREPARE_TIME;
    this.setStatus('countdown');
    this.resume();
  }

  private beginWave() {
    if (!this.stageConfig || this.waveIndex >= this.stageConfig.waves.length) return;
    this.setStatus('playing');
    this.waveSpawnTimers.clear();
    this.waveRemaining.clear();
    const wave = this.stageConfig.waves[this.waveIndex];
    wave.spawns.forEach((sp, i) => {
      this.waveSpawnTimers.set(i, sp.spawnDelay);
      this.waveRemaining.set(i, sp.count);
    });

    // Boss wave notification + spawn
    if (wave.isBossWave && wave.bossId) {
      const bossCfg = getEnemyConfig(wave.bossId);
      if (bossCfg) this.onBossAppear?.(bossCfg.name);
      this.spawnBoss(wave.bossId);
    }
  }

  private spawnBoss(bossId: string) {
    const cfg = getEnemyConfig(bossId);
    if (!cfg || this.enemies.size >= CFG.MAX_ENEMIES) return;

    const ch = 1 + (this.stageConfig?.chapterId || 1) * 0.15;
    const wv = 1 + this.waveIndex * 0.08;
    let hp = Math.floor(cfg.health * ch * wv);
    if (this.challengeModifiers?.enemyHealthMulti) {
      hp = Math.floor(hp * this.challengeModifiers.enemyHealthMulti);
    }

    const e = this.enemyPool.get();
    e.id = genId();
    e.configId = cfg.id;
    e.type = 'boss';
    // same reason as spawnEnemy: a fixed drop point can be the player's current spot,
    // and 25 contact damage every 0.5s from a 3000hp enemy is not a fight you can start blind
    const nearPlayer = this.player
      && Math.hypot(this.W / 2 - this.player.position.x, 80 - this.player.position.y) < 140;
    e.position = { x: this.W / 2, y: nearPlayer ? this.H - 80 : 80 };
    e.health = hp;
    e.maxHealth = hp;
    e.speed = cfg.speed * (this.challengeModifiers?.enemySpeedMulti || 1);
    e.damage = Math.floor(cfg.damage * (this.challengeModifiers?.enemyDamageMulti || 1));
    e.reward = cfg.reward;
    e.alive = true;
    e.aiState = 'chase';
    e.aiTimer = 0;
    e.effects = [];
    this.enemies.set(e.id, e);
  }

  setJoystick(dir: Point) { this.joyDir = dir; }
  setTopInset(px: number) {
    if (!Number.isFinite(px)) return;
    // Must stay below the bottom clamp or Math.max/Math.min invert and pin the player.
    this.topInset = Math.min(Math.max(CFG.PADDING, px), this.H - CFG.PADDING);
    if (this.player) {
      this.player.position.y = Math.max(this.topInset, Math.min(this.H - CFG.PADDING, this.player.position.y));
    }
  }
  pause() {
    this.running = false;
    // Remember which in-progress state we paused from so resume restores it. Pausing
    // during the pre-wave countdown / preparing must NOT collapse into 'playing',
    // otherwise beginWave() is skipped and the wave is never initialised (degenerate wave).
    if (this.status === 'playing' || this.status === 'countdown' || this.status === 'preparing') {
      this.prePauseStatus = this.status;
    }
    this.setStatus('paused');
  }
  resume() {
    if (!this.running) {
      this.running = true;
      this.lastTs = Date.now();
      if (this.status === 'paused') {
        this.setStatus(this.prePauseStatus || 'playing');
        this.prePauseStatus = null;
      }
      this.loop();
    }
  }
  resumeFromSelection() {
    if (this.status === 'levelup') {
      this.pendingLevelUps = Math.max(0, this.pendingLevelUps - 1);
    } else if (this.status !== 'pickup') {
      this.resume();
      return;
    }
    // Honour any level-ups still owed before handing control back to combat. This covers
    // multi-level-up chains and level-ups granted while a pickup panel was open
    // (e.g. the 流星雨 damage_all power-up killing enough enemies to level up).
    if (this.pendingLevelUps > 0) {
      if (this.status !== 'levelup') this.setStatus('levelup');
      this.onLevelUp?.();
      return;
    }
    this.setStatus('playing');
    if (!this.running) {
      this.running = true;
      this.lastTs = Date.now();
      this.loop();
    }
  }
  applyLootChoice(powerUp: PowerUpConfig) {
    if (this.status !== 'pickup') return;
    this.applyPowerUp(powerUp);
    this.onPowerUp?.(powerUp);
    this.resumeFromSelection();
  }
  stop() {
    this.running = false;
    this.clearBurstTimers();
    const g = globalThis as any;
    const cancelRaf = this.canvasNode?.cancelAnimationFrame?.bind(this.canvasNode) ?? g.cancelAnimationFrame;
    cancelRaf(this.frameId);
  }

  getStatus(): GameStatus { return this.status; }
  getPlayer() { return this.player; }
  getWaveIndex() { return this.waveIndex; }

  applySkill(skillId: string, value: number, type: string, level: number = 1) {
    if (!this.player) return;
    const p = this.player;

    switch (skillId) {
      // Instant effects
      case 'sk_heal':
        p.health = Math.min(p.maxHealth, p.health + p.maxHealth * value);
        this.onHpChange?.(p.health, p.maxHealth);
        break;
      case 'sk_shield':
        p.shield += value;
        break;
      case 'sk_regen':
        // regen handled in update loop via effects
        p.effects.push({ type: 'burn' as any, value: -value, duration: 9999, startTime: Date.now() });
        break;
      default:
        break;
    }

    // Store skill in player's active skills
    const existing = p.skills.find(s => s.skillId === skillId);
    if (existing) {
      existing.level = level;
    } else {
      p.skills.push({ skillId, level });
    }

    this.recalculatePlayerStats();
  }

  private recalculatePlayerStats() {
    const p = this.player;
    if (!p) return;

    const prevMaxHp = p.maxHealth;
    const prevRatio = prevMaxHp > 0 ? p.health / prevMaxHp : 1;
    const nextStats: CharacterStats = { ...this.combatBaseStats };
    const nextStatsRecord = nextStats as unknown as Record<string, number>;

    p.skills.forEach((active) => {
      const cfg = getSkillConfig(active.skillId);
      if (!cfg?.stat) return;
      const levelValue = cfg.levelDescs?.[active.level - 1]?.value ?? cfg.value * active.level;
      const stat = cfg.stat as keyof CharacterStats;
      if (!(stat in nextStats)) return;

      if (cfg.type === 'stat_add') {
        nextStatsRecord[stat] += levelValue;
      } else if (cfg.type === 'stat_pct') {
        nextStatsRecord[stat] *= 1 + levelValue;
      }
    });

    this.powerUpModifiers.forEach((mod) => {
      const stat = mod.stat;
      if (!(stat in nextStats)) return;
      if (mod.isPercentage) {
        nextStatsRecord[stat] *= 1 + mod.value;
      } else {
        nextStatsRecord[stat] += mod.value;
      }
    });

    nextStats.maxHp = Math.max(1, Math.floor(nextStats.maxHp));
    nextStats.attackDamage = Math.max(1, Math.floor(nextStats.attackDamage));
    nextStats.bulletCount = Math.max(1, Math.floor(nextStats.bulletCount));

    p.stats = nextStats;
    p.maxHealth = nextStats.maxHp;
    p.health = Math.min(p.maxHealth, Math.max(1, Math.floor(p.maxHealth * prevRatio)));
    this.onHpChange?.(p.health, p.maxHealth);
  }

  private getSkillLevel(skillId: string): number {
    return this.player?.skills.find(s => s.skillId === skillId)?.level || 0;
  }

  private getSkillValue(skillId: string): number {
    const level = this.getSkillLevel(skillId);
    if (level === 0) return 0;
    const skill = this.player?.skills.find(s => s.skillId === skillId);
    // Return base value scaled by level
    return level; // Simple scaling
  }

  destroy() {
    this.stop();
    this.enemies.clear();
    this.bullets.clear();
    this.enemyBullets.clear();
    this.lootBoxes.clear();
    this.lootBoxHitTimers.clear();
    this.damageNumbers = [];
    this.bulletTrails = [];
    this.particles.clear();
    this.screenShake.reset();
    this.spatialGrid.clear();
    this.enemyPool.cleanup();
    this.bulletPool.cleanup();
    this.enemyBulletPool.cleanup();
  }

  // ---- game loop ----

  private loop() {
    if (!this.running) return;
    const now = Date.now();
    const dt = Math.min((now - this.lastTs) / 1000, 0.1);
    this.lastTs = now;
    this.update(dt);
    this.render();
    const g = globalThis as any;
    const raf = this.canvasNode?.requestAnimationFrame?.bind(this.canvasNode) ?? g.requestAnimationFrame;
    this.frameId = raf(() => this.loop());
  }

  private update(dt: number) {
    if (this.status === 'countdown') {
      this.elapsed += dt;
      this.waveCountdown -= dt;
      this.onWaveCountdown?.(Math.max(0, Math.ceil(this.waveCountdown)));
      if (this.waveCountdown <= 0) {
        this.beginWave();
      }
      this.tickVisuals(dt);
      return;
    }

    if (this.status !== 'playing' || !this.player) {
      this.tickVisuals(dt);
      return;
    }

    this.elapsed += dt;
    this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    this.hitFlashTimer = Math.max(0, this.hitFlashTimer - dt);

    if (this.hpRegenRate > 0 && this.player.health < this.player.maxHealth) {
      this.player.health = Math.min(this.player.maxHealth, this.player.health + this.hpRegenRate * dt);
      this.onHpChange?.(this.player.health, this.player.maxHealth);
    }

    if (this.timedChallengeRemaining > 0) {
      this.timedChallengeRemaining -= dt;
      if (this.timedChallengeRemaining <= 0) {
        this.setStatus('won');
        this.tickVisuals(dt);
        return;
      }
    }

    this.movePlayer(dt);
    this.autoShoot(dt);
    this.tickSpawns(dt);
    this.tickEnemies(dt);
    this.tickBullets(dt);
    this.tickEnemyBullets(dt);
    this.tickStatusEffects(dt);
    this.collide();
    this.tickLootBoxes(dt);
    this.tickVisuals(dt);
    this.tickBulletTrails(dt);
    this.reapDeadEnemies();
    this.checkWaveDone();
  }

  private tickVisuals(dt: number) {
    this.tickDamageNumbers(dt);
    this.particles.update(dt);
    this.screenShake.update(dt);
  }

  private clearWaveProjectiles() {
    this.bullets.forEach((b) => { b.alive = false; });
    this.enemyBullets.forEach((b) => { b.alive = false; });
    this.bulletTrails = [];
  }

  private clearBurstTimers() {
    this.burstTimeouts.forEach((t) => clearTimeout(t));
    this.burstTimeouts = [];
  }

  private reapDeadEnemies() {
    this.enemies.forEach((e, id) => {
      if (e.alive) return;
      this.enemies.delete(id);
      this.bossPhaseTimers.delete(id);
      this.bossSkillTimers.delete(id);
      this.enemyPool.release(e);
    });
  }

  private movePlayer(dt: number) {
    const p = this.player!;
    const mx = this.joyDir.x * p.stats.moveSpeed * dt;
    const my = this.joyDir.y * p.stats.moveSpeed * dt;
    p.position.x = Math.max(CFG.PADDING, Math.min(this.W - CFG.PADDING, p.position.x + mx));
    p.position.y = Math.max(this.topInset, Math.min(this.H - CFG.PADDING, p.position.y + my));
  }

  private getStatMultipliers() {
    const base = this.combatBaseStats;
    const stats = this.player!.stats;
    return {
      attack: stats.attackDamage / Math.max(1, base.attackDamage),
      attackSpeed: stats.attackSpeed / Math.max(1, base.attackSpeed),
      bulletSpeed: stats.bulletSpeed / Math.max(1, base.bulletSpeed),
      bulletBonus: Math.max(0, Math.floor(stats.bulletCount - base.bulletCount)),
    };
  }

  private autoShoot(dt: number) {
    const p = this.player!;
    const weapon = p.weapons[p.currentWeaponIndex];
    if (!weapon) return;

    const weaponCfg = getWeaponConfig(weapon.configId);
    if (!weaponCfg) return;

    const mult = this.getStatMultipliers();
    const interval = 1 / (weapon.attackSpeed * mult.attackSpeed);
    this.shootTimer += dt;
    if (this.shootTimer < interval) return;
    this.shootTimer = 0;

    let nearest: Enemy | null = null;
    let minD = Infinity;
    for (const e of this.enemies.values()) {
      if (!e.alive) continue;
      const d = (e.position.x - p.position.x) ** 2 + (e.position.y - p.position.y) ** 2;
      if (d < minD) { minD = d; nearest = e; }
    }
    if (!nearest) return;

    const dx = nearest.position.x - p.position.x;
    const dy = nearest.position.y - p.position.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const ux = dx / dist, uy = dy / dist;

    // Determine bullet effects from skills
    const effects: BulletEffect[] = [];
    const pierceLevel = this.getSkillLevel('sk_pierce');
    const bounceLevel = this.getSkillLevel('sk_bounce');
    const frozenLevel = this.getSkillLevel('sk_frozen');
    const poisonLevel = this.getSkillLevel('sk_poison');
    const chainLevel = this.getSkillLevel('sk_chain');
    const burnLevel = this.getSkillLevel('sk_burn');

    if (frozenLevel > 0) {
      effects.push({ type: 'freeze', value: frozenLevel * 0.5, duration: 0.5 + frozenLevel * 0.3 });
    }
    if (poisonLevel > 0) {
      effects.push({ type: 'poison', value: poisonLevel * 2, duration: 2 + poisonLevel });
    }
    if (chainLevel > 0) {
      effects.push({ type: 'chain', value: 0.15 + chainLevel * 0.1, duration: 0 });
    }
    if (burnLevel > 0) {
      effects.push({ type: 'burn', value: burnLevel * 3, duration: 1.5 + burnLevel * 0.5 });
    }

    // Weapon-specific shooting pattern
    const totalBullets = weapon.bulletCount + mult.bulletBonus;
    const totalPierce = weapon.pierce + pierceLevel;
    const totalBounces = bounceLevel;
    const bulletSpeed = weapon.bulletSpeed * mult.bulletSpeed;

    switch (weaponCfg.pattern) {
      case 'single':
      case 'spread': {
        for (let i = 0; i < totalBullets; i++) {
          const angle = totalBullets === 1 ? 0 : (i - (totalBullets - 1) / 2) * weapon.spread;
          const c = Math.cos(angle), s = Math.sin(angle);
          const vx = (ux * c - uy * s) * bulletSpeed;
          const vy = (ux * s + uy * c) * bulletSpeed;
          const crit = Math.random() < p.stats.critRate;
          const dmg = Math.floor(weapon.damage * mult.attack * (crit ? p.stats.critDamage : 1));
          this.addPlayerBullet(p.id, { ...p.position }, { x: vx, y: vy }, dmg, totalPierce, totalBounces, effects, weaponCfg.bulletRadius, weaponCfg.bulletColor);
        }
        break;
      }
      case 'burst': {
        const burstCount = weaponCfg.burstCount || 3;
        const burstInterval = weaponCfg.burstInterval || 0.08;
        for (let b = 0; b < burstCount; b++) {
          const timer = setTimeout(() => {
            this.burstTimeouts = this.burstTimeouts.filter((t) => t !== timer);
            if (!this.running || this.status !== 'playing' || !this.player) return;
            for (let i = 0; i < totalBullets; i++) {
              const angle = totalBullets === 1 ? 0 : (i - (totalBullets - 1) / 2) * weapon.spread;
              const c = Math.cos(angle), s = Math.sin(angle);
              const vx = (ux * c - uy * s) * bulletSpeed;
              const vy = (ux * s + uy * c) * bulletSpeed;
              const crit = Math.random() < p.stats.critRate;
              const dmg = Math.floor(weapon.damage * mult.attack * (crit ? p.stats.critDamage : 1));
              this.addPlayerBullet(p.id, { ...p.position }, { x: vx, y: vy }, dmg, totalPierce, totalBounces, effects, weaponCfg.bulletRadius, weaponCfg.bulletColor);
            }
          }, b * burstInterval * 1000);
          this.burstTimeouts.push(timer);
        }
        break;
      }
      case 'chain': {
        const chainCount = weaponCfg.chainCount || 3;
        const chainRange = weaponCfg.chainRange || 150;
        for (let i = 0; i < totalBullets; i++) {
          const angle = totalBullets === 1 ? 0 : (i - (totalBullets - 1) / 2) * weapon.spread;
          const c = Math.cos(angle), s = Math.sin(angle);
          const vx = (ux * c - uy * s) * bulletSpeed;
          const vy = (ux * s + uy * c) * bulletSpeed;
          const crit = Math.random() < p.stats.critRate;
          const dmg = Math.floor(weapon.damage * mult.attack * (crit ? p.stats.critDamage : 1));
          // Add chain effect from weapon
          const chainEffect: BulletEffect = { type: 'chain', value: chainCount, duration: chainRange };
          this.addPlayerBullet(p.id, { ...p.position }, { x: vx, y: vy }, dmg, totalPierce, totalBounces, [...effects, chainEffect], weaponCfg.bulletRadius, weaponCfg.bulletColor);
        }
        break;
      }
      case 'homing': {
        // Missile: slow, high damage, slight homing
        for (let i = 0; i < totalBullets; i++) {
          const crit = Math.random() < p.stats.critRate;
          const dmg = Math.floor(weapon.damage * mult.attack * (crit ? p.stats.critDamage : 1));
          this.addPlayerBullet(p.id, { ...p.position }, { x: ux * bulletSpeed, y: uy * bulletSpeed }, dmg, totalPierce, totalBounces, effects, weaponCfg.bulletRadius, weaponCfg.bulletColor);
        }
        break;
      }
      default: {
        for (let i = 0; i < totalBullets; i++) {
          const angle = totalBullets === 1 ? 0 : (i - (totalBullets - 1) / 2) * weapon.spread;
          const c = Math.cos(angle), s = Math.sin(angle);
          const vx = (ux * c - uy * s) * bulletSpeed;
          const vy = (ux * s + uy * c) * bulletSpeed;
          const crit = Math.random() < p.stats.critRate;
          const dmg = Math.floor(weapon.damage * mult.attack * (crit ? p.stats.critDamage : 1));
          this.addPlayerBullet(p.id, { ...p.position }, { x: vx, y: vy }, dmg, totalPierce, totalBounces, effects, weaponCfg.bulletRadius, weaponCfg.bulletColor);
        }
      }
    }
  }

  private createWeapon(configId: string, level: number = 1): Weapon {
    const cfg = getWeaponConfig(configId);
    if (!cfg) {
      return { configId: 'w_pistol', level: 1, damage: 10, attackSpeed: 2.5, bulletSpeed: 300, bulletCount: 1, pierce: 0, spread: 0 };
    }
    return {
      configId,
      level,
      damage: cfg.damage,
      attackSpeed: cfg.attackSpeed,
      bulletSpeed: cfg.bulletSpeed,
      bulletCount: cfg.bulletCount,
      pierce: cfg.pierce,
      spread: cfg.spread,
    };
  }

  switchWeapon(index: number) {
    if (!this.player) return;
    if (index >= 0 && index < this.player.weapons.length) {
      this.player.currentWeaponIndex = index;
      this.onWeaponChange?.(this.player.weapons, this.player.currentWeaponIndex);
    }
  }

  acquireWeapon(configId: string): boolean {
    if (!this.player) return false;
    // Check if already have this weapon
    const existing = this.player.weapons.find(w => w.configId === configId);
    if (existing) {
      // Level up existing weapon
      existing.level++;
      const cfg = getWeaponConfig(configId);
      if (cfg) {
        existing.damage = Math.floor(cfg.damage * (1 + (existing.level - 1) * 0.2));
        existing.attackSpeed = cfg.attackSpeed * (1 + (existing.level - 1) * 0.1);
      }
      this.onWeaponChange?.(this.player.weapons, this.player.currentWeaponIndex);
      return true;
    }
    // Max 3 weapons
    if (this.player.weapons.length >= 3) return false;
    this.player.weapons.push(this.createWeapon(configId));
    this.onWeaponChange?.(this.player.weapons, this.player.currentWeaponIndex);
    return true;
  }

  private addPlayerBullet(owner: string, pos: Point, vel: Point, dmg: number, pierce: number, bounces: number = 0, effects: BulletEffect[] = [], radius: number = 4, color: string = '#f1c40f') {
    if (this.bullets.size >= CFG.MAX_BULLETS) return;
    const b = this.bulletPool.get();
    b.id = genId(); b.ownerId = owner; b.position = { ...pos }; b.velocity = vel;
    b.damage = dmg; b.pierce = pierce; b.bounces = bounces; b.effects = [...effects]; b.alive = true; b.radius = radius;
    b.hitEnemyIds = [];
    (b as any).color = color; // Store color for rendering
    this.bullets.set(b.id, b);
  }

  private addEnemyBullet(ownerId: string, pos: Point, vel: Point, dmg: number, radius: number = 5) {
    if (this.enemyBullets.size >= CFG.MAX_BULLETS) return;
    const b = this.enemyBulletPool.get();
    b.id = genId(); b.ownerId = ownerId; b.position = { ...pos }; b.velocity = vel;
    b.damage = dmg; b.radius = radius; b.alive = true;
    this.enemyBullets.set(b.id, b);
  }

  private tickSpawns(dt: number) {
    const wave = this.stageConfig?.waves[this.waveIndex];
    if (!wave) return;
    wave.spawns.forEach((sp, i) => {
      const rem = this.waveRemaining.get(i) || 0;
      if (rem <= 0) return;
      const t = (this.waveSpawnTimers.get(i) || 0) - dt;
      if (t > 0) { this.waveSpawnTimers.set(i, t); return; }
      this.spawnEnemy(sp.enemyType, sp.spawnArea);
      this.waveRemaining.set(i, rem - 1);
      this.waveSpawnTimers.set(i, sp.spawnInterval);
    });
  }

  private spawnEnemy(enemyType: string, spawnArea: string) {
    if (this.enemies.size >= CFG.MAX_ENEMIES) return;

    const cfg = getEnemyConfig(enemyType) || ENEMY_TYPES[0];
    const pad = 30;
    const sides = ['left', 'right', 'top', 'bottom'];
    // The along-edge coordinate is uniform, so a player hugging a wall (the engine
    // clamps them to PADDING=40) can get an enemy dropped inside the 33px touch radius:
    // one free hit of 10-25 damage with no reaction window. Re-roll until it lands clear.
    const minDrop = 140;
    let pos: Point = { x: pad, y: pad };
    for (let attempt = 0; attempt < 8; attempt++) {
      const side = spawnArea === 'all' ? sides[Math.floor(Math.random() * 4)] : spawnArea;
      if (side === 'left') pos = { x: pad, y: Math.random() * this.H };
      else if (side === 'right') pos = { x: this.W - pad, y: Math.random() * this.H };
      else if (side === 'top') pos = { x: Math.random() * this.W, y: pad };
      else pos = { x: Math.random() * this.W, y: this.H - pad };
      if (!this.player) break;
      if (Math.hypot(pos.x - this.player.position.x, pos.y - this.player.position.y) >= minDrop) break;
    }

    const ch = 1 + (this.stageConfig?.chapterId || 1) * 0.15;
    const wv = 1 + this.waveIndex * 0.08;
    let hp = Math.floor(cfg.health * ch * wv);
    let speed = cfg.speed;
    let damage = cfg.damage;

    if (this.challengeModifiers?.enemyHealthMulti) {
      hp = Math.floor(hp * this.challengeModifiers.enemyHealthMulti);
    }
    if (this.challengeModifiers?.enemySpeedMulti) {
      speed *= this.challengeModifiers.enemySpeedMulti;
    }
    if (this.challengeModifiers?.enemyDamageMulti) {
      damage = Math.floor(damage * this.challengeModifiers.enemyDamageMulti);
    }

    const e = this.enemyPool.get();
    e.id = genId();
    e.configId = cfg.id;
    e.type = cfg.type;
    e.position = pos;
    e.health = hp;
    e.maxHealth = hp;
    e.speed = speed;
    e.damage = damage;
    e.reward = cfg.reward;
    e.alive = true;
    e.aiState = 'chase';
    e.aiTimer = 0;
    e.effects = [];
    this.enemies.set(e.id, e);
  }

  private tickEnemies(dt: number) {
    if (!this.player) return;
    const now = Date.now();
    this.enemies.forEach((e) => {
      if (!e.alive) return;

      // Process status effects (expiry is elapsed-time based; see tickStatusEffects)
      e.effects = e.effects.filter((ef) => (now - ef.startTime) / 1000 < ef.duration);

      const frozen = e.effects.find((ef) => ef.type === 'freeze');
      if (frozen) return;

      let spd = e.speed;
      const slow = e.effects.find((ef) => ef.type === 'slow');
      if (slow) spd *= 1 - slow.value;

      // Boss behavior
      if (e.type === 'boss') {
        this.tickBossBehavior(e, dt);
        return;
      }

      // Summoner behavior
      if (e.type === 'summoner') {
        const enemyCfg = getEnemyConfig(e.configId);
        e.aiTimer -= dt;
        const dx = this.player!.position.x - e.position.x;
        const dy = this.player!.position.y - e.position.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        if (d > 180) {
          e.position.x += (dx / d) * spd * dt * 0.4;
          e.position.y += (dy / d) * spd * dt * 0.4;
        } else if (d < 140) {
          e.position.x -= (dx / d) * spd * dt * 0.4;
          e.position.y -= (dy / d) * spd * dt * 0.4;
        }
        if (e.aiTimer <= 0 && enemyCfg?.summonType) {
          e.aiTimer = enemyCfg.summonInterval || 5;
          this.spawnEnemy(enemyCfg.summonType, 'all');
        }
        return;
      }

      // Ranged enemy - keep distance
      if (e.type === 'ranged') {
        const dx = this.player!.position.x - e.position.x;
        const dy = this.player!.position.y - e.position.y;
        const d = Math.sqrt(dx * dx + dy * dy) || 1;
        const attackRange = 200;

        e.aiTimer -= dt;
        if (d < attackRange) {
          // Move away
          e.position.x -= (dx / d) * spd * dt * 0.5;
          e.position.y -= (dy / d) * spd * dt * 0.5;
          // Shoot
          if (e.aiTimer <= 0) {
            e.aiTimer = 1.5;
            const vx = (dx / d) * 150;
            const vy = (dy / d) * 150;
            this.addEnemyBullet(e.id, { ...e.position }, { x: vx, y: vy }, e.damage);
          }
        } else {
          // Move closer slowly
          e.position.x += (dx / d) * spd * dt * 0.3;
          e.position.y += (dy / d) * spd * dt * 0.3;
        }
        return;
      }

      // Default chase behavior
      const dx = this.player!.position.x - e.position.x;
      const dy = this.player!.position.y - e.position.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      e.position.x += (dx / d) * spd * dt;
      e.position.y += (dy / d) * spd * dt;
    });
  }

  private tickBossBehavior(boss: Enemy, dt: number) {
    if (!this.player || !this.stageConfig) return;
    const bossCfg = getEnemyConfig(boss.configId);
    if (!bossCfg || !bossCfg.phases) return;

    // Determine current phase
    const hpRatio = boss.health / boss.maxHealth;
    let currentPhaseIdx = 0;
    for (let i = bossCfg.phases.length - 1; i >= 0; i--) {
      if (hpRatio <= bossCfg.phases[i].hpThreshold) {
        currentPhaseIdx = i;
        break;
      }
    }
    const phase = bossCfg.phases[currentPhaseIdx];

    // Phase timer
    const phaseTimer = (this.bossPhaseTimers.get(boss.id) || 0) + dt;
    this.bossPhaseTimers.set(boss.id, phaseTimer);

    // Skill timer
    const skillTimer = (this.bossSkillTimers.get(boss.id) || 0) + dt;
    this.bossSkillTimers.set(boss.id, skillTimer);

    const dx = this.player.position.x - boss.position.x;
    const dy = this.player.position.y - boss.position.y;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;

    // Phase behaviors
    switch (phase.pattern) {
      case 'circle_burst': {
        // Move slowly toward player
        boss.position.x += (dx / d) * boss.speed * dt * 0.5;
        boss.position.y += (dy / d) * boss.speed * dt * 0.5;
        // Shoot in circle every 3s
        if (skillTimer >= 3) {
          this.bossSkillTimers.set(boss.id, 0);
          for (let i = 0; i < 12; i++) {
            const angle = (Math.PI * 2 / 12) * i;
            const vx = Math.cos(angle) * 120;
            const vy = Math.sin(angle) * 120;
            this.addEnemyBullet(boss.id, { ...boss.position }, { x: vx, y: vy }, 15, 6);
          }
        }
        break;
      }
      case 'berserk': {
        // Fast chase
        boss.position.x += (dx / d) * boss.speed * dt * 2;
        boss.position.y += (dy / d) * boss.speed * dt * 2;
        // Rapid shots
        if (skillTimer >= 0.5) {
          this.bossSkillTimers.set(boss.id, 0);
          const vx = (dx / d) * 200;
          const vy = (dy / d) * 200;
          this.addEnemyBullet(boss.id, { ...boss.position }, { x: vx, y: vy }, 20, 8);
        }
        break;
      }
      case 'laser_sweep': {
        // Strafe around player
        const perpX = -dy / d;
        const perpY = dx / d;
        boss.position.x += perpX * boss.speed * dt;
        boss.position.y += perpY * boss.speed * dt;
        // Sweep bullets
        if (skillTimer >= 1.5) {
          this.bossSkillTimers.set(boss.id, 0);
          const baseAngle = Math.atan2(dy, dx);
          for (let i = -2; i <= 2; i++) {
            const angle = baseAngle + i * 0.3;
            const vx = Math.cos(angle) * 180;
            const vy = Math.sin(angle) * 180;
            this.addEnemyBullet(boss.id, { ...boss.position }, { x: vx, y: vy }, 18, 7);
          }
        }
        break;
      }
      case 'flame_wave': {
        // Move toward player
        boss.position.x += (dx / d) * boss.speed * dt * 0.8;
        boss.position.y += (dy / d) * boss.speed * dt * 0.8;
        // Wave of bullets
        if (skillTimer >= 2) {
          this.bossSkillTimers.set(boss.id, 0);
          const baseAngle = Math.atan2(dy, dx);
          for (let i = 0; i < 8; i++) {
            const angle = baseAngle + (i - 3.5) * 0.25;
            const vx = Math.cos(angle) * 160;
            const vy = Math.sin(angle) * 160;
            this.addEnemyBullet(boss.id, { ...boss.position }, { x: vx, y: vy }, 16, 6);
          }
        }
        break;
      }
      default: {
        // Default chase + occasional shot
        boss.position.x += (dx / d) * boss.speed * dt;
        boss.position.y += (dy / d) * boss.speed * dt;
        if (skillTimer >= 2) {
          this.bossSkillTimers.set(boss.id, 0);
          const vx = (dx / d) * 150;
          const vy = (dy / d) * 150;
          this.addEnemyBullet(boss.id, { ...boss.position }, { x: vx, y: vy }, boss.damage, 6);
        }
        break;
      }
    }
  }

  private tickBullets(dt: number) {
    this.bullets.forEach((b) => {
      if (!b.alive) return;
      b.position.x += b.velocity.x * dt;
      b.position.y += b.velocity.y * dt;
      if (b.position.x < -50 || b.position.x > this.W + 50 || b.position.y < -50 || b.position.y > this.H + 50) {
        b.alive = false;
      }
    });
    this.bullets.forEach((b, id) => {
      if (!b.alive) { this.bulletPool.release(b); this.bullets.delete(id); }
    });
  }

  private tickEnemyBullets(dt: number) {
    this.enemyBullets.forEach((b) => {
      if (!b.alive) return;
      b.position.x += b.velocity.x * dt;
      b.position.y += b.velocity.y * dt;
      if (b.position.x < -50 || b.position.x > this.W + 50 || b.position.y < -50 || b.position.y > this.H + 50) {
        b.alive = false;
      }
    });
    this.enemyBullets.forEach((b, id) => {
      if (!b.alive) { this.enemyBulletPool.release(b); this.enemyBullets.delete(id); }
    });
  }

  private collide() {
    const p = this.player;
    if (!p) return;

    // player bullets vs enemies
    this.bullets.forEach((b) => {
      if (!b.alive || b.ownerId !== p.id) return;
      this.enemies.forEach((e) => {
        if (!e.alive) return;
        const dx = b.position.x - e.position.x;
        const dy = b.position.y - e.position.y;
        if (Math.sqrt(dx * dx + dy * dy) < b.radius + CFG.ENEMY_HIT_RADIUS) {
          if (b.hitEnemyIds.includes(e.id)) return;

          e.health -= b.damage;
          b.hitEnemyIds.push(e.id);
          this.addDamageNumber(e.position.x, e.position.y - 15, `-${b.damage}`, b.damage > p.stats.attackDamage * 1.2 ? '#f1c40f' : '#fff');

          // M6: Hit spark effect
          this.particles.hitSpark(e.position.x, e.position.y, (b as any).color || '#fff');

          // M6: Screen shake on crit
          if (b.damage > p.stats.attackDamage * 1.2) {
            this.screenShake.shake(3, 0.1);
          }

          // Apply bullet effects
          b.effects.forEach(effect => {
            if (effect.type === 'freeze') {
              // Freeze: stop enemy movement
              if (Math.random() < 0.3) { // 30% chance per bullet
                this.applyStatusEffect(e, { type: 'freeze', value: 1, duration: effect.duration, startTime: Date.now() });
                this.addDamageNumber(e.position.x, e.position.y - 25, '冻结', '#00d4ff');
                this.particles.freezeEffect(e.position.x, e.position.y);
              }
            } else if (effect.type === 'poison') {
              // Poison: DOT
              this.applyStatusEffect(e, { type: 'poison', value: effect.value, duration: effect.duration, startTime: Date.now() });
              this.addDamageNumber(e.position.x, e.position.y - 25, '中毒', '#9b59b6');
              this.particles.poisonEffect(e.position.x, e.position.y);
            } else if (effect.type === 'burn') {
              // Burn: faster DOT
              this.applyStatusEffect(e, { type: 'burn', value: effect.value, duration: effect.duration, startTime: Date.now() });
              this.addDamageNumber(e.position.x, e.position.y - 25, '燃烧', '#e74c3c');
              this.particles.burnEffect(e.position.x, e.position.y);
            } else if (effect.type === 'chain') {
              // Chain lightning: hit nearby enemies
              if (Math.random() < effect.value) {
                this.chainLightning(e, b.damage * 0.5, 2);
              }
            }
          });

          // Bullet bounce / pierce
          let bulletStopped = false;
          if (b.bounces > 0) {
            b.bounces--;
            let nearestOther: Enemy | null = null;
            let nearestDist = Infinity;
            for (const other of this.enemies.values()) {
              if (!other.alive || other.id === e.id || b.hitEnemyIds.includes(other.id)) continue;
              const d = (other.position.x - b.position.x) ** 2 + (other.position.y - b.position.y) ** 2;
              if (d < nearestDist) { nearestDist = d; nearestOther = other; }
            }
            if (nearestOther && nearestDist < 200 * 200) {
              const ndx = nearestOther.position.x - b.position.x;
              const ndy = nearestOther.position.y - b.position.y;
              const nd = Math.sqrt(ndx * ndx + ndy * ndy) || 1;
              const speed = Math.sqrt(b.velocity.x ** 2 + b.velocity.y ** 2);
              b.velocity = { x: (ndx / nd) * speed, y: (ndy / nd) * speed };
            } else if (b.pierce > 0) {
              b.pierce--;
            } else {
              bulletStopped = true;
            }
          } else if (b.pierce > 0) {
            b.pierce--;
          } else {
            bulletStopped = true;
          }

          if (bulletStopped) {
            b.alive = false;
          } else {
            const pushLen = Math.sqrt(dx * dx + dy * dy) || 1;
            b.position.x += (dx / pushLen) * 4;
            b.position.y += (dy / pushLen) * 4;
          }

          if (e.health <= 0) {
            e.alive = false;
            this.onEnemyKilled?.(e);
            this.grantExp(e.reward);
            this.grantGold(e.reward);
            this.particles.deathBurst(e.position.x, e.position.y);
            this.screenShake.shake(2, 0.08);
            if (e.type === 'exploder') {
              this.explodeEnemy(e);
            } else if (e.type === 'splitter') {
              this.splitEnemy(e);
            }
          }
        }
      });
    });

    // enemy bullets vs player
    if (this.invincibleTimer <= 0) {
      this.enemyBullets.forEach((b) => {
        if (!b.alive) return;
        // The guard above is sampled once per frame. Without re-checking here, every
        // bullet that happens to overlap in the same frame lands full damage and
        // INVINCIBLE_TIME caps nothing — measured at 100 damage in a single 1/60s step.
        if (this.invincibleTimer > 0) return;
        const dx = b.position.x - p.position.x;
        const dy = b.position.y - p.position.y;
        if (Math.sqrt(dx * dx + dy * dy) < b.radius + CFG.PLAYER_HIT_RADIUS) {
          b.alive = false;
          this.damagePlayer(b.damage);
        }
      });
    }

    // enemies vs player
    if (this.invincibleTimer <= 0) {
      this.enemies.forEach((e) => {
        if (!e.alive) return;
        if (this.invincibleTimer > 0) return;
        const dx = e.position.x - p.position.x;
        const dy = e.position.y - p.position.y;
        if (Math.sqrt(dx * dx + dy * dy) < CFG.PLAYER_HIT_RADIUS + CFG.ENEMY_HIT_RADIUS) {
          this.damagePlayer(e.damage);
        }
      });
    }
  }

  private damagePlayer(amount: number) {
    const p = this.player!;
    if (this.challengeModifiers?.oneHitKill) {
      p.health = 0;
      this.onHpChange?.(0, p.maxHealth);
      this.setStatus('lost');
      return;
    }
    const dmg = Math.max(1, amount - p.stats.armor);
    let remaining = dmg;
    if (p.shield > 0) {
      const shieldDmg = Math.min(p.shield, remaining);
      p.shield -= shieldDmg;
      remaining -= shieldDmg;
      this.addDamageNumber(p.position.x, p.position.y - 25, `-${shieldDmg}`, '#3498db');
    }
    if (remaining > 0) {
      p.health -= remaining;
      this.addDamageNumber(p.position.x, p.position.y - 25, `-${remaining}`, '#e74c3c');
    }
    // M6: Hit effects
    this.hitFlashTimer = 0.15;
    this.screenShake.shake(5, 0.15);
    this.particles.hitSpark(p.position.x, p.position.y, '#e74c3c');
    this.invincibleTimer = CFG.INVINCIBLE_TIME;
    this.onHpChange?.(p.health, p.maxHealth);
    if (p.health <= 0) {
      p.health = 0;
      this.particles.deathBurst(p.position.x, p.position.y);
      this.setStatus('lost');
    }
  }

  private splitEnemy(e: Enemy) {
    const cfg = getEnemyConfig(e.configId);
    const splitType = cfg?.splitType || 'bat';
    const splitCount = cfg?.splitCount || 2;
    for (let i = 0; i < splitCount; i++) {
      if (this.enemies.size >= CFG.MAX_ENEMIES) break;
      const angle = (Math.PI * 2 / splitCount) * i;
      const childCfg = getEnemyConfig(splitType) || ENEMY_TYPES[0];
      const child = this.enemyPool.get();
      child.id = genId();
      child.configId = childCfg.id;
      child.type = childCfg.type;
      child.position = {
        x: e.position.x + Math.cos(angle) * 20,
        y: e.position.y + Math.sin(angle) * 20,
      };
      child.health = Math.floor(childCfg.health * 0.5);
      child.maxHealth = child.health;
      child.speed = childCfg.speed;
      child.damage = childCfg.damage;
      child.reward = Math.floor(childCfg.reward * 0.5);
      child.alive = true;
      child.aiState = 'chase';
      child.aiTimer = 0;
      child.effects = [];
      this.enemies.set(child.id, child);
    }
  }

  private explodeEnemy(e: Enemy) {
    const explosionRadius = 60;
    const explosionDamage = 40;
    // Damage nearby enemies
    this.enemies.forEach((other) => {
      if (!other.alive || other.id === e.id) return;
      const dx = other.position.x - e.position.x;
      const dy = other.position.y - e.position.y;
      if (Math.sqrt(dx * dx + dy * dy) < explosionRadius) {
        other.health -= explosionDamage;
        this.addDamageNumber(other.position.x, other.position.y - 15, `-${explosionDamage}`, '#e67e22');
        if (other.health <= 0) {
          other.alive = false;
          this.onEnemyKilled?.(other);
          this.grantExp(other.reward);
          this.grantGold(other.reward);
        }
      }
    });
    // Damage player
    if (this.player) {
      const dx = this.player.position.x - e.position.x;
      const dy = this.player.position.y - e.position.y;
      if (Math.sqrt(dx * dx + dy * dy) < explosionRadius) {
        this.damagePlayer(explosionDamage);
      }
    }
  }

  private grantExp(amount: number) {
    const p = this.player!;
    const boosted = Math.floor(amount * (1 + this.expBoostBonus) * (this.challengeModifiers?.expMulti || 1));
    p.exp += boosted;
    let levelUps = 0;
    while (p.exp >= p.expToNext) {
      p.exp -= p.expToNext;
      p.level++;
      p.expToNext = Math.floor(CFG.EXP_BASE * Math.pow(CFG.EXP_GROWTH, p.level - 1));
      if (this.noSkillUpgrades) {
        p.health = Math.min(p.maxHealth, p.health + p.maxHealth * 0.15);
        this.onHpChange?.(p.health, p.maxHealth);
      } else {
        levelUps++;
      }
    }
    if (levelUps > 0) {
      this.pendingLevelUps += levelUps;
      // Only open the panel from active combat. If a selection (pickup) is already
      // showing, keep it and let resumeFromSelection surface the queued level-up
      // afterwards, so the level-up is neither lost nor clobbered mid-frame.
      if (this.status === 'playing') {
        this.setStatus('levelup');
        this.onLevelUp?.();
      }
    }
    this.onExpChange?.(p.exp, p.expToNext, p.level);
  }

  private grantGold(baseAmount: number) {
    const amount = Math.floor(baseAmount * (1 + this.goldFindBonus) * (this.challengeModifiers?.goldMulti || 1));
    this.sessionGold += amount;
    this.onGoldEarned?.(amount, this.sessionGold);
  }

  getSessionGold(): number {
    return this.sessionGold;
  }

  // 只累计真正在打的时间：页面墙钟在后台会被限流，dt 又被钳在 0.1s，两者会分叉
  getElapsed(): number {
    return this.elapsed;
  }

  setGoldFindBonus(bonus: number) {
    this.goldFindBonus = bonus;
  }

  setExpBoostBonus(bonus: number) {
    this.expBoostBonus = bonus;
  }

  getTimedChallengeRemaining(): number {
    return this.timedChallengeRemaining;
  }

  isEndlessMode(): boolean {
    return this.endlessMode;
  }

  private tickLootBoxes(dt: number) {
    this.lootTimer += dt;
    if (this.lootTimer >= CFG.LOOT_BOX_INTERVAL && this.lootBoxes.size < CFG.MAX_LOOT_BOXES) {
      this.lootTimer = 0;
      this.addLootBox();
    }

    if (!this.player) return;
    this.lootBoxes.forEach((lb) => {
      if (!lb.alive) return;
      const dx = lb.position.x - this.player!.position.x;
      const dy = lb.position.y - this.player!.position.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist >= CFG.LOOT_PICKUP_RANGE) return;

      if (lb.currentLayer > 0) {
        const hitTimer = (this.lootBoxHitTimers.get(lb.id) || 0) + dt;
        if (hitTimer < CFG.LOOT_HIT_INTERVAL) {
          this.lootBoxHitTimers.set(lb.id, hitTimer);
          return;
        }
        this.lootBoxHitTimers.set(lb.id, 0);
        lb.currentShieldHp -= this.player!.stats.attackDamage;
        if (lb.currentShieldHp <= 0) {
          lb.currentLayer--;
          if (lb.currentLayer > 0) {
            lb.currentShieldHp = lb.shieldHp;
          }
        }
      } else {
        // If a level-up/loot selection is already open (e.g. this same frame's killing
        // blow levelled the player), leave the box intact and collect it after that
        // selection resolves, instead of overwriting the pending panel.
        if (this.status !== 'playing') return;
        lb.alive = false;
        const pickupColor = lb.type === 'weapon' ? '#ff6600' : lb.type === 'epic' ? '#aa44ff' : lb.type === 'rare' ? '#4488ff' : '#f1c40f';
        this.particles.pickupEffect(lb.position.x, lb.position.y, pickupColor);
        if (lb.weaponDrop) {
          this.acquireWeapon(lb.weaponDrop);
          this.onPowerUp?.({ ...lb.item, name: `获得 ${lb.item.name}!` });
        } else {
          const choices = getRandomPowerUps(3);
          this.setStatus('pickup');
          this.onLootChoice?.(choices);
        }
      }
    });
    this.lootBoxes.forEach((lb, id) => {
      if (!lb.alive) {
        this.lootBoxes.delete(id);
        this.lootBoxHitTimers.delete(id);
      }
    });
  }

  private addLootBox() {
    // 15% chance for weapon drop
    if (Math.random() < 0.15) {
      const weapon = getRandomWeapon(this.player?.weapons.map(w => w.configId) || []);
      const dummyItem: PowerUpConfig = {
        id: weapon.id, name: weapon.name, description: weapon.description,
        type: 'stat_buff', rarity: weapon.rarity, icon: weapon.icon,
      };
      const boxId = genId();
      this.lootBoxes.set(boxId, {
        id: boxId,
        position: { x: 60 + Math.random() * (this.W - 120), y: 80 + Math.random() * (this.H - 160) },
        type: 'weapon',
        shieldLayers: 2,
        shieldHp: 400,
        currentShieldHp: 400,
        currentLayer: 2,
        item: dummyItem,
        weaponDrop: weapon.id,
        alive: true,
      });
      return;
    }

    const pool = POWERUP_POOL.filter(p => p.rarity !== 'L');
    const type = Math.random() < 0.1 ? 'epic' : Math.random() < 0.3 ? 'rare' : 'normal';
    const rarityPool = pool.filter(p => {
      if (type === 'epic') return p.rarity === 'E' || p.rarity === 'R';
      if (type === 'rare') return p.rarity === 'R';
      return p.rarity === 'N';
    });
    const item = rarityPool.length > 0 ? rarityPool[Math.floor(Math.random() * rarityPool.length)] : pool[0];

    const shieldLayers = type === 'epic' ? 3 : type === 'rare' ? 2 : 1;
    const shieldHp = type === 'epic' ? 500 : type === 'rare' ? 350 : 200;

    const boxId = genId();
    this.lootBoxes.set(boxId, {
      id: boxId,
      position: { x: 60 + Math.random() * (this.W - 120), y: 80 + Math.random() * (this.H - 160) },
      type,
      shieldLayers,
      shieldHp,
      currentShieldHp: shieldHp,
      currentLayer: shieldLayers,
      item,
      alive: true,
    });
  }

  private applyPowerUp(powerUp: PowerUpConfig) {
    const p = this.player;
    if (!p) return;

    if (powerUp.statEffect) {
      const { stat, value, isPercentage } = powerUp.statEffect;
      this.powerUpModifiers.push({ stat: stat as keyof CharacterStats, value, isPercentage });
    }
    if (powerUp.instantEffect) {
      switch (powerUp.instantEffect.type) {
        case 'heal':
          p.health = Math.min(p.maxHealth, p.health + p.maxHealth * powerUp.instantEffect.value);
          break;
        case 'shield':
          p.shield += powerUp.instantEffect.value;
          break;
        case 'damage_all':
          this.enemies.forEach((e) => {
            if (!e.alive) return;
            const dmg = Math.floor(p.stats.attackDamage * powerUp.instantEffect!.value);
            e.health -= dmg;
            this.addDamageNumber(e.position.x, e.position.y - 15, `-${dmg}`, '#aa44ff');
            if (e.health <= 0) {
              e.alive = false;
              this.onEnemyKilled?.(e);
              this.grantExp(e.reward);
              this.grantGold(e.reward);
            }
          });
          break;
      }
    }
    this.recalculatePlayerStats();
  }

  private applyStatusEffect(enemy: Enemy, effect: StatusEffect) {
    // Check if already has this effect type, refresh duration
    const existing = enemy.effects.find(e => e.type === effect.type);
    if (existing) {
      existing.duration = Math.max(existing.duration, effect.duration);
      existing.value = Math.max(existing.value, effect.value);
      existing.startTime = Date.now();
    } else {
      enemy.effects.push(effect);
    }
  }

  private tickStatusEffects(dt: number) {
    const now = Date.now();
    this.enemies.forEach((e) => {
      if (!e.alive) return;
      e.effects = e.effects.filter(effect => {
        const elapsed = (now - effect.startTime) / 1000;
        if (elapsed >= effect.duration) return false;
        // Apply DOT
        if (effect.type === 'poison' || effect.type === 'burn') {
          const tickDmg = effect.value * dt;
          e.health -= tickDmg;
          if (e.health <= 0) {
            e.alive = false;
            this.onEnemyKilled?.(e);
            this.grantExp(e.reward);
            this.grantGold(e.reward);
            if (e.type === 'exploder') this.explodeEnemy(e);
          }
        }
        return true;
      });
    });
  }

  private chainLightning(origin: Enemy, damage: number, jumps: number) {
    if (jumps <= 0) return;
    let nearest: Enemy | null = null;
    let nearestDist = Infinity;
    for (const e of this.enemies.values()) {
      if (!e.alive || e.id === origin.id) continue;
      const d = (e.position.x - origin.position.x) ** 2 + (e.position.y - origin.position.y) ** 2;
      if (d < nearestDist) { nearestDist = d; nearest = e; }
    }
    if (nearest && nearestDist < 150 * 150) {
      nearest.health -= damage;
      this.addDamageNumber(nearest.position.x, nearest.position.y - 15, `⚡${Math.floor(damage)}`, '#3498db');
      if (nearest.health <= 0) {
        nearest.alive = false;
        this.onEnemyKilled?.(nearest);
        this.grantExp(nearest.reward);
        this.grantGold(nearest.reward);
        if (nearest.type === 'exploder') this.explodeEnemy(nearest);
      }
      this.chainLightning(nearest, damage * 0.7, jumps - 1);
    }
  }

  private tickBulletTrails(dt: number) {
    // Add current bullet positions to trails
    this.bullets.forEach(b => {
      if (!b.alive) return;
      const color = (b as any).color || '#f1c40f';
      this.bulletTrails.push({ x: b.position.x, y: b.position.y, color, alpha: 0.6 });
    });
    // Fade and remove old trails
    this.bulletTrails = this.bulletTrails.filter(t => {
      t.alpha -= dt * 3;
      return t.alpha > 0;
    });
    // Limit trail count
    if (this.bulletTrails.length > 100) {
      this.bulletTrails = this.bulletTrails.slice(-100);
    }
  }

  private tickDamageNumbers(dt: number) {
    this.damageNumbers = this.damageNumbers.filter((dn) => {
      dn.timer += dt;
      dn.vy -= 30 * dt;
      return dn.timer < CFG.DAMAGE_NUMBER_DURATION;
    });
  }

  private addDamageNumber(x: number, y: number, text: string, color: string) {
    this.damageNumbers.push({ x, y, text, color, timer: 0, vy: -20 });
    if (this.damageNumbers.length > 50) {
      this.damageNumbers.shift();
    }
  }

  private checkWaveDone() {
    if (!this.stageConfig) return;
    // A level-up / loot selection may have opened earlier in this same update pass
    // (the killing blow also triggered a level-up). Don't clobber it with the wave
    // transition — the deferred completion is detected on the next 'playing' frame.
    if (this.status !== 'playing') return;
    let allSpawned = true;
    this.waveRemaining.forEach((r) => { if (r > 0) allSpawned = false; });
    const alive = Array.from(this.enemies.values()).filter((e) => e.alive).length;
    if (allSpawned && alive === 0) {
      this.onWaveComplete?.(this.waveIndex);
      this.waveIndex++;
      this.clearWaveProjectiles();
      this.screenShake.reset();

      if (this.endlessMode) {
        if (this.waveIndex >= this.stageConfig.waves.length) {
          this.stageConfig.waves.push(generateEndlessWave(this.waveIndex));
        }
        this.setStatus('preparing');
        return;
      }

      if (this.waveIndex >= this.stageConfig.waves.length) {
        this.setStatus('won');
      } else {
        this.setStatus('preparing');
      }
    }
  }

  private setStatus(s: GameStatus) {
    if (s !== 'playing') this.clearBurstTimers();
    this.status = s;
    this.onStatusChange?.(s);
  }

  // ---- render ----

  private render() {
    if (!this.ctx) return;
    const ctx = this.ctx;

    // M6: Apply screen shake
    const shake = this.screenShake.getOffset();
    ctx.save();
    ctx.translate(shake.x, shake.y);

    ctx.clearRect(-10, -10, this.W + 20, this.H + 20);

    // background
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(-10, -10, this.W + 20, this.H + 20);

    // grid lines
    ctx.strokeStyle = 'rgba(255,255,255,0.03)';
    ctx.lineWidth = 1;
    for (let x = 0; x < this.W; x += 50) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, this.H); ctx.stroke();
    }
    for (let y = 0; y < this.H; y += 50) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(this.W, y); ctx.stroke();
    }

    // loot boxes
    this.lootBoxes.forEach((lb) => {
      if (!lb.alive) return;
      const colors = { normal: '#c0a040', rare: '#4488ff', epic: '#aa44ff', weapon: '#ff6600' };
      const glowColors = { normal: 'rgba(192,160,64,0.3)', rare: 'rgba(68,136,255,0.3)', epic: 'rgba(170,68,255,0.4)', weapon: 'rgba(255,102,0,0.4)' };

      ctx.fillStyle = glowColors[lb.type] || glowColors.normal;
      ctx.beginPath();
      ctx.arc(lb.position.x, lb.position.y, 20, 0, Math.PI * 2);
      ctx.fill();

      const layerRatio = lb.currentLayer / lb.shieldLayers;
      ctx.globalAlpha = layerRatio * 0.5 + 0.3;
      ctx.fillStyle = colors[lb.type] || colors.normal;

      if (lb.type === 'weapon') {
        // Diamond shape for weapon drops
        ctx.save();
        ctx.translate(lb.position.x, lb.position.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-8, -8, 16, 16);
        ctx.restore();
      } else {
        ctx.fillRect(lb.position.x - CFG.LOOT_BOX_SIZE / 2, lb.position.y - CFG.LOOT_BOX_SIZE / 2, CFG.LOOT_BOX_SIZE, CFG.LOOT_BOX_SIZE);
      }
      ctx.globalAlpha = 1;

      if (lb.currentLayer > 0 && lb.currentLayer < lb.shieldLayers) {
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1;
        const cx = lb.position.x, cy = lb.position.y;
        ctx.beginPath();
        ctx.moveTo(cx - 5, cy - 8); ctx.lineTo(cx + 2, cy - 3); ctx.lineTo(cx - 1, cy + 5);
        ctx.stroke();
      }

      if (lb.currentLayer <= 0) {
        ctx.font = '16px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(lb.item.icon, lb.position.x, lb.position.y);
      }

      if (lb.currentLayer > 0) {
        const shieldRatio = lb.currentShieldHp / lb.shieldHp;
        const barW = 36;
        const barY = lb.position.y - 24;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(lb.position.x - barW / 2, barY, barW, 4);
        ctx.fillStyle = colors[lb.type] || colors.normal;
        ctx.fillRect(lb.position.x - barW / 2, barY, barW * shieldRatio, 4);

        if (this.player) {
          const pdx = lb.position.x - this.player.position.x;
          const pdy = lb.position.y - this.player.position.y;
          if (Math.sqrt(pdx * pdx + pdy * pdy) < CFG.LOOT_PICKUP_RANGE + 20) {
            ctx.font = '10px sans-serif';
            ctx.fillStyle = '#fff';
            ctx.fillText('靠近打开', lb.position.x, lb.position.y + 24);
          }
        }
      }
    });

    // enemies
    this.enemies.forEach((e) => {
      if (!e.alive) return;
      const enemyCfg = getEnemyConfig(e.configId);
      const bodyRadius = e.type === 'tank' ? 18 : e.type === 'boss' ? 28 : 12;
      const bodyColor = e.type === 'fast' ? '#e67e22' : e.type === 'tank' ? '#8e44ad'
        : e.type === 'boss' ? '#c0392b' : e.type === 'ranged' ? '#9b59b6'
        : e.type === 'exploder' ? '#e74c3c' : e.type === 'summoner' ? '#3498db' : '#e74c3c';

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.ellipse(e.position.x, e.position.y + bodyRadius + 2, bodyRadius * 0.8, 4, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = bodyColor;
      ctx.beginPath();
      ctx.arc(e.position.x, e.position.y, bodyRadius, 0, Math.PI * 2);
      ctx.fill();

      if (enemyCfg?.sprite) {
        ctx.font = `${bodyRadius}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(enemyCfg.sprite, e.position.x, e.position.y);
      }

      // Status effect indicators
      if (e.effects.length > 0) {
        const iconY = e.position.y - bodyRadius - 14;
        ctx.font = '8px sans-serif';
        ctx.textAlign = 'center';
        e.effects.forEach((effect, i) => {
          const iconX = e.position.x + (i - e.effects.length / 2) * 10;
          switch (effect.type) {
            case 'freeze': ctx.fillStyle = '#00d4ff'; ctx.fillText('❄', iconX, iconY); break;
            case 'poison': ctx.fillStyle = '#9b59b6'; ctx.fillText('☠', iconX, iconY); break;
            case 'burn': ctx.fillStyle = '#e74c3c'; ctx.fillText('🔥', iconX, iconY); break;
            case 'slow': ctx.fillStyle = '#95a5a6'; ctx.fillText('💤', iconX, iconY); break;
          }
        });
      }

      // hp bar
      const bw = bodyRadius * 2, bh = 3;
      const ratio = e.health / e.maxHealth;
      ctx.fillStyle = '#333';
      ctx.fillRect(e.position.x - bw / 2, e.position.y - bodyRadius - 8, bw, bh);
      ctx.fillStyle = ratio > 0.5 ? '#2ecc71' : ratio > 0.25 ? '#f39c12' : '#e74c3c';
      ctx.fillRect(e.position.x - bw / 2, e.position.y - bodyRadius - 8, bw * ratio, bh);
    });

    // Boss HP bar (top of screen)
    const boss = Array.from(this.enemies.values()).find(e => e.alive && e.type === 'boss');
    if (boss) {
      const barX = (this.W - CFG.BOSS_HP_BAR_WIDTH) / 2;
      const barY = 90;
      const ratio = boss.health / boss.maxHealth;

      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(barX - 2, barY - 2, CFG.BOSS_HP_BAR_WIDTH + 4, 14);
      ctx.fillStyle = '#333';
      ctx.fillRect(barX, barY, CFG.BOSS_HP_BAR_WIDTH, 10);
      ctx.fillStyle = ratio > 0.5 ? '#c0392b' : ratio > 0.25 ? '#e74c3c' : '#ff6b6b';
      ctx.fillRect(barX, barY, CFG.BOSS_HP_BAR_WIDTH * ratio, 10);

      ctx.font = '10px sans-serif';
      ctx.fillStyle = '#fff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const bossCfg = getEnemyConfig(boss.configId);
      ctx.fillText(bossCfg?.name || 'BOSS', this.W / 2, barY + 5);
    }

    // M6: Bullet trails
    this.bulletTrails.forEach(t => {
      ctx.globalAlpha = t.alpha * 0.5;
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.arc(t.x, t.y, 2, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // player bullets with effects
    this.bullets.forEach((b) => {
      if (!b.alive) return;
      // Use stored color from weapon, or fallback to effect-based color
      let color = (b as any).color || '#f1c40f';
      const primaryEffect = b.effects[0];
      if (primaryEffect && !(b as any).color) {
        switch (primaryEffect.type) {
          case 'freeze': color = '#00d4ff'; break;
          case 'poison': color = '#9b59b6'; break;
          case 'burn': color = '#e74c3c'; break;
          case 'chain': color = '#3498db'; break;
          case 'slow': color = '#95a5a6'; break;
        }
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(b.position.x, b.position.y, b.radius, 0, Math.PI * 2);
      ctx.fill();

      // Glow effect for elemental bullets
      if (primaryEffect) {
        ctx.fillStyle = color.replace(')', ',0.3)').replace('rgb', 'rgba');
        ctx.beginPath();
        ctx.arc(b.position.x, b.position.y, b.radius + 3, 0, Math.PI * 2);
        ctx.fill();
      }
    });

    // enemy bullets
    ctx.fillStyle = '#e74c3c';
    this.enemyBullets.forEach((b) => {
      if (!b.alive) return;
      ctx.beginPath();
      ctx.arc(b.position.x, b.position.y, b.radius, 0, Math.PI * 2);
      ctx.fill();
    });

    // player
    if (this.player) {
      const p = this.player;

      // Invincibility flash
      if (this.invincibleTimer > 0 && Math.floor(this.invincibleTimer * 10) % 2 === 0) {
        ctx.globalAlpha = 0.5;
      }

      // M6: Hit flash
      if (this.hitFlashTimer > 0) {
        ctx.fillStyle = 'rgba(231,76,60,0.4)';
        ctx.beginPath();
        ctx.arc(p.position.x, p.position.y, CFG.PLAYER_HIT_RADIUS + 5, 0, Math.PI * 2);
        ctx.fill();
      }

      // player glow
      ctx.fillStyle = 'rgba(52,152,219,0.15)';
      ctx.beginPath();
      ctx.arc(p.position.x, p.position.y, 22, 0, Math.PI * 2);
      ctx.fill();

      // player body
      ctx.fillStyle = this.hitFlashTimer > 0 ? '#e74c3c' : '#3498db';
      ctx.beginPath();
      ctx.arc(p.position.x, p.position.y, CFG.PLAYER_HIT_RADIUS, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1;

      // hp bar
      const bw = 30, bh = 4;
      const ratio = p.health / p.maxHealth;
      ctx.fillStyle = '#333';
      ctx.fillRect(p.position.x - bw / 2, p.position.y - CFG.PLAYER_HIT_RADIUS - 8, bw, bh);
      ctx.fillStyle = ratio > 0.5 ? '#2ecc71' : ratio > 0.25 ? '#f39c12' : '#e74c3c';
      ctx.fillRect(p.position.x - bw / 2, p.position.y - CFG.PLAYER_HIT_RADIUS - 8, bw * ratio, bh);

      // shield indicator
      if (p.shield > 0) {
        ctx.strokeStyle = 'rgba(52,152,219,0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(p.position.x, p.position.y, CFG.PLAYER_HIT_RADIUS + 4, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // damage numbers
    this.damageNumbers.forEach((dn) => {
      const alpha = 1 - dn.timer / CFG.DAMAGE_NUMBER_DURATION;
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 14px sans-serif';
      ctx.fillStyle = dn.color;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(dn.text, dn.x, dn.y + dn.vy * dn.timer);
      ctx.globalAlpha = 1;
    });

    // M6: Particles
    this.particles.render(ctx);

    // Restore context after screen shake
    ctx.restore();
  }
}

export const gameEngine = new GameEngine();
