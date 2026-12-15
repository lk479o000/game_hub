import { CFG, COLORS } from '../config/gameConfig';
import {
  BarrierDef,
  BonusType,
  EnemyKind,
  FloatText,
  FloatType,
  GameStatus,
  HudState,
  LevelDef,
  MovingType,
  RunResult,
} from '../types/game';

interface Bullet {
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  ax: number;
  kind: 'center' | 'left' | 'right';
  mask: number;
  pierce: number;
  alive: boolean;
}

interface Enemy {
  kind: EnemyKind;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  size: number;
  alive: boolean;
}

interface StaticItem {
  side: 'left' | 'right';
  idx: number;
  x: number;
  y: number;
  halfW: number;
  halfH: number;
  hp: number;
  maxHp: number;
  bonusType: BonusType;
  bonusValue: number;
  label: string;
  alive: boolean;
}

interface MovingItem {
  x: number;
  y: number;
  speed: number;
  need: number;
  revealed: boolean;
  movingType: MovingType;
  bonusMax: number;
  alive: boolean;
}

interface SpawnEvent {
  t: number;
  what: 'enemy' | 'moving';
  kind: EnemyKind;
}

interface Barrier extends BarrierDef {
  index: number;
  y: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LEFT_ANGLES = [Math.PI * 0.12, Math.PI * 0.15, Math.PI * 0.23];
const RIGHT_ANGLES = LEFT_ANGLES.map((a) => -a);

export class BulletLaneEngine {
  private ctx: any = null;
  private canvasNode: any = null;
  private W = 375;
  private H = 667;

  private level: LevelDef | null = null;
  private rng: () => number = mulberry32(12345);

  private status: GameStatus = 'idle';
  private running = false;
  private frameId = 0;
  private lastTs = 0;
  // 已排队回调的编号：canvas 的 cancelAnimationFrame 打不中 window 里的排队，编号能兜住
  private chain = 0;
  private owner: object | null = null;
  private speed = 1;

  private time = 0;
  private elapsed = 0;

  private lineY = 0;
  private charY = 0;
  private centerHalf = 0;
  private sideCenterX = 0;
  private sideHalfW = 0;

  private barriers: Barrier[] = [];

  private bullets: Bullet[] = [];
  private enemies: Enemy[] = [];
  private staticItems: StaticItem[] = [];
  private movingItems: MovingItem[] = [];
  private floats: FloatText[] = [];

  private spawnQueue: SpawnEvent[] = [];
  private waveIndex = 0;
  private waveFullySpawned = false;

  private chars = 1;
  private bulletsPerChar = 1;
  private attack = 1;
  private fireInterval = CFG.SHOOT_INTERVAL;
  private critChance = 0.05;
  private critMult = 2;
  private pierce = 0;
  private baseHp = CFG.BASE_HP;
  private kills = 0;

  private dragX = 0;

  onEnd: ((r: RunResult) => void) | null = null;

  constructor() {
    this.computeLayout();
  }

  setSeed(seed: number) {
    this.rng = mulberry32(seed);
  }

  private computeLayout() {
    this.lineY = this.H / 2 - CFG.COLLISION_LINE_OFFSET;
    this.charY = this.H / 2 - CFG.CHAR_ROW_OFFSET;
    this.centerHalf = this.W * CFG.CENTER_LANE_RATIO * 0.5;
    this.sideCenterX = this.W * (CFG.LEFT_LANE_RATIO + CFG.CENTER_LANE_RATIO / 2) * 0.5 + this.W * 0.1 / 2;
    this.sideCenterX = this.W * 0.4;
    this.sideHalfW = this.W * CFG.LEFT_LANE_RATIO * 0.5;
  }

  init(source: any) {
    // 小程序给 { node }（能直接 getContext）；H5 给的是 <taro-canvas-core>，真正能画画的
    // 是它内部的 <canvas>，不拆这一层 init 会直接放弃、画面永远全黑
    let node = source?.node ?? source;
    if (node && typeof node.getContext !== 'function' && typeof node.querySelector === 'function') {
      node = node.querySelector('canvas') || node;
    }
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
    const dpr =
      typeof g.wx !== 'undefined' && g.wx.getWindowInfo
        ? g.wx.getWindowInfo().pixelRatio
        : typeof g.window !== 'undefined'
          ? g.window.devicePixelRatio
          : 1;

    this.canvasNode = node;
    this.ctx = ctx;
    this.W = w;
    this.H = h;
    node.width = w * dpr;
    node.height = h * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
    this.computeLayout();
  }

  startLevel(level: LevelDef) {
    this.level = level;
    this.status = 'playing';
    this.time = 0;
    this.elapsed = 0;
    this.bullets = [];
    this.enemies = [];
    this.staticItems = [];
    this.movingItems = [];
    this.floats = [];
    this.spawnQueue = [];
    this.waveIndex = 0;
    this.waveFullySpawned = false;
    this.speed = 1;

    this.chars = 1;
    this.bulletsPerChar = 1;
    this.attack = 1;
    this.fireInterval = CFG.SHOOT_INTERVAL;
    this.critChance = 0.05;
    this.critMult = 2;
    this.pierce = 0;
    this.baseHp = CFG.BASE_HP;
    this.kills = 0;
    this.dragX = 0;
    this.shootTimer = CFG.SHOOT_INTERVAL * 0.5;

    this.buildBarriers();
    this.buildStaticLanes();
    this.beginWave(0, CFG.FIRST_WAVE_DELAY);
  }

  private buildBarriers() {
    const lv = this.level!;
    this.barriers = lv.barriers
      .map((b, i) => ({ ...b, index: i, y: -this.H / 2 + b.yRatio * this.H }))
      .sort((a, b) => b.y - a.y);
  }

  private buildStaticLanes() {
    const lv = this.level!;
    const topLimit = -this.H / 2 + CFG.ITEM_TOP_MARGIN;
    const makeLane = (side: 'left' | 'right', def: { count: number; hpMin: number; hpMax: number }) => {
      const frontY = this.lineY - 55;
      const span = Math.max(60, frontY - topLimit);
      const pitch = span / def.count;
      const halfH = Math.max(9, Math.min(CFG.ITEM_BOX_H / 2, (pitch - (side === 'left' ? 14 : 4)) / 2));
      const x = side === 'left' ? -this.sideCenterX : this.sideCenterX;
      for (let i = 0; i < def.count; i++) {
        const t = def.count > 1 ? i / (def.count - 1) : 0;
        const hp = Math.round(def.hpMin + (def.hpMax - def.hpMin) * t);
        const bonus = this.rollBonus(side, i);
        this.staticItems.push({
          side,
          idx: i,
          x,
          y: frontY - i * pitch,
          halfW: this.sideHalfW - 6,
          halfH,
          hp,
          maxHp: hp,
          bonusType: bonus.type,
          bonusValue: bonus.value,
          label: bonus.label,
          alive: true,
        });
      }
    };
    makeLane('left', lv.left);
    makeLane('right', lv.right);
  }

  private rollBonus(side: 'left' | 'right', idx: number): { type: BonusType; value: number; label: string } {
    const r = this.rng();
    if (side === 'right') {
      if (r < 0.68) {
        const v = 2 + Math.floor(idx * 0.5);
        return { type: 'attack', value: v, label: `攻+${v}` };
      }
      if (r < 0.84) return { type: 'critChance', value: 0.05, label: '暴+5%' };
      if (r < 0.94) return { type: 'fireRate', value: 0.9, label: '速+10%' };
      return { type: 'critDamage', value: 0.25, label: '暴伤+25%' };
    }
    if (r < 0.55) {
      const v = 5 + Math.round(idx * 1.4);
      return { type: 'attack', value: v, label: `攻+${v}` };
    }
    if (r < 0.72) return { type: 'fireRate', value: 0.88, label: '速+12%' };
    if (r < 0.87) return { type: 'critChance', value: 0.1, label: '暴+10%' };
    return { type: 'pierce', value: 1, label: '穿+1' };
  }

  // ---- wave scheduling ----

  private beginWave(index: number, leadIn: number) {
    const lv = this.level!;
    const wave = index + 1;
    this.waveIndex = index;
    this.spawnQueue = [];
    this.waveFullySpawned = false;

    const isFinal = wave === lv.waves;
    const isElite = !isFinal && lv.waves >= 5 && wave % 5 === 0;
    const isMini = !isFinal && lv.waves >= 6 && wave === Math.floor(lv.waves / 2);

    const hasMoving = wave % lv.moving.every === 0 || isElite || isMini;
    const movingCount = hasMoving ? ((isElite || isMini) && lv.id >= 5 ? 2 : 1) : 0;
    for (let i = 0; i < movingCount; i++) {
      this.spawnQueue.push({ t: 0.2 + i * 0.6, what: 'moving', kind: 'normal' });
    }

    const enemyDelay = leadIn + (movingCount > 0 ? CFG.ENEMY_GAP_BEHIND_MOVING : 0.3);

    const normalCount = Math.max(2, 3 + Math.floor(wave * 1.2) - (isFinal ? Math.floor(wave * 0.4) : 0));
    for (let i = 0; i < normalCount; i++) {
      this.spawnQueue.push({ t: enemyDelay + i * 0.75, what: 'enemy', kind: 'normal' });
    }
    if (isElite) {
      const eliteCount = 1 + Math.floor(wave / 5);
      for (let i = 0; i < eliteCount; i++) {
        this.spawnQueue.push({ t: enemyDelay + 0.4 + i * 1.3, what: 'enemy', kind: 'elite' });
      }
    }
    if (isMini) {
      this.spawnQueue.push({ t: enemyDelay + 0.5, what: 'enemy', kind: 'miniBoss' });
    }
    if (isFinal) {
      this.spawnQueue.push({ t: enemyDelay + 0.8, what: 'enemy', kind: 'bigBoss' });
      if (wave % 5 === 0) {
        this.spawnQueue.push({ t: enemyDelay + 1.6, what: 'enemy', kind: 'elite' });
      }
    }
    this.spawnQueue.sort((a, b) => a.t - b.t);
  }

  private spawnEnemy(kind: EnemyKind) {
    const lv = this.level!;
    const wave = this.waveIndex + 1;
    const unitHp = Math.max(1, Math.round(lv.hpBase + wave * lv.hpGrowth));
    const hp = Math.max(1, Math.round(unitHp * CFG.ENEMY_HP_MULT[kind]));
    const size = CFG.ENEMY_SIZE[kind];
    const range = Math.max(10, this.centerHalf - size / 2 - 8);
    const speedMult = kind === 'normal' ? 1 : kind === 'elite' ? 0.8 : kind === 'miniBoss' ? 0.65 : 0.5;
    this.enemies.push({
      kind,
      x: (this.rng() * 2 - 1) * range,
      y: -this.H / 2 - 20,
      hp,
      maxHp: hp,
      speed: lv.enemySpeed * speedMult,
      size,
      alive: true,
    });
  }

  private spawnMovingItem() {
    const lv = this.level!;
    const demand = lv.moving;
    const wave = this.waveIndex + 1;
    const frac = Math.min(1, wave / lv.waves);
    const lo = Math.max(2, Math.round(demand.min * (0.35 + 0.65 * frac)));
    const spread = 1 + (demand.max - demand.min) * frac;
    const need = lo + Math.floor(this.rng() * spread);
    const movingType: MovingType = this.rng() < 0.5 ? 'character' : 'bullet';
    const rare = demand.rareDouble && this.rng() < CFG.MOVING_RARE_CHANCE;
    const range = Math.max(10, this.centerHalf - 40);
    this.movingItems.push({
      x: (this.rng() * 2 - 1) * range,
      y: -this.H / 2 - 24,
      speed: lv.enemySpeed * 0.5,
      need,
      revealed: false,
      movingType,
      bonusMax: rare ? 2 : 1,
      alive: true,
    });
  }

  // ---- control ----

  setDrag(cssX: number) {
    const x = cssX - this.W / 2;
    const limit = this.centerHalf - CFG.DRAG_MARGIN;
    this.dragX = Math.max(-limit, Math.min(limit, x));
  }

  setSpeed(s: number) {
    this.speed = s;
  }

  pause() {
    if (this.status !== 'playing') return;
    // 只停链路不够：状态得真的变成 paused，否则任何残留回调都能继续推进"暂停"中的对局
    this.status = 'paused';
    this.stop();
  }

  resume() {
    // idle 是 destroy 后的尸体，won/lost 已结算，都不该被唤醒
    if (this.status !== 'playing' && this.status !== 'paused') return;
    this.status = 'playing';
    this.stop();
    this.running = true;
    this.lastTs = Date.now();
    this.loop(++this.chain);
  }

  private loop(seq: number) {
    // 页面实例共用这一个引擎单例：切页/重进会留下已排队的旧回调，编号对不上就直接断掉，
    // 否则两条链路同帧各推进一次，对局变成双倍速
    if (!this.running || seq !== this.chain) return;
    const now = Date.now();
    const raw = Math.min((now - this.lastTs) / 1000, 0.05);
    this.lastTs = now;
    this.update(raw * this.speed);
    this.render();
    const g = globalThis as any;
    const raf = this.canvasNode?.requestAnimationFrame?.bind(this.canvasNode) ?? g.requestAnimationFrame;
    this.frameId = raf(() => this.loop(seq));
  }

  private stop() {
    this.running = false;
    this.chain++;
    const g = globalThis as any;
    const cancelRaf = this.canvasNode?.cancelAnimationFrame?.bind(this.canvasNode) ?? g.cancelAnimationFrame;
    if (this.frameId && typeof cancelRaf === 'function') cancelRaf(this.frameId);
    this.frameId = 0;
  }

  // 对局页可能被同时挂两次（重进、redirectTo 后旧页仍在树里），用接管者保证只有一份在推进
  claim(owner: object) {
    if (this.owner && this.owner !== owner) this.stop();
    this.owner = owner;
  }

  release(owner: object) {
    if (this.owner !== owner) return;
    this.owner = null;
    this.destroy();
  }

  destroy() {
    this.stop();
    this.bullets = [];
    this.enemies = [];
    this.movingItems = [];
    this.floats = [];
    this.spawnQueue = [];
    this.status = 'idle';
    this.ctx = null;
    this.canvasNode = null;
    this.onEnd = null;
  }

  getStatus(): GameStatus {
    return this.status;
  }

  frontTargetX(): number {
    let best: { x: number; y: number } | null = null;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      if (!best || e.y > best.y) best = e;
    }
    for (const m of this.movingItems) {
      if (!m.alive || m.revealed) continue;
      if (!best || m.y > best.y) best = m;
    }
    return best ? best.x : 0;
  }

  hasUrgentTarget(): boolean {
    const lineish = -this.H * 0.1;
    return this.enemies.some((e) => e.alive && e.y > lineish);
  }

  movingTargetX(): number | null {
    let best: MovingItem | null = null;
    for (const m of this.movingItems) {
      if (!m.alive || m.revealed) continue;
      if (!best || m.y > best.y) best = m;
    }
    return best ? best.x : null;
  }

  getHud(): HudState {
    const lv = this.level;
    return {
      status: this.status,
      wave: this.waveIndex + 1,
      totalWaves: lv ? lv.waves : 0,
      baseHp: Math.max(0, this.baseHp),
      maxBaseHp: CFG.BASE_HP,
      kills: this.kills,
      chars: this.chars,
      bullets: this.bulletsPerChar,
      attack: this.attack,
      critChance: this.critChance,
      pierce: this.pierce,
      fireInterval: this.fireInterval,
      timeSec: Math.floor(this.elapsed),
      gold: this.goldForCurrentRun(false),
      speed: this.speed,
    };
  }

  private goldForCurrentRun(won: boolean): number {
    const lvId = this.level ? this.level.id : 1;
    const base = this.kills * CFG.GOLD_PER_KILL;
    return won ? base + CFG.WIN_BASE_GOLD * lvId + Math.max(0, this.baseHp) * CFG.WIN_HP_GOLD : base;
  }

  // ---- update ----

  update(dt: number) {
    if (this.status !== 'playing' || !this.level) return;
    this.time += dt;
    this.elapsed += dt;

    this.tickWaves(dt);
    this.tickShooting(dt);
    this.tickBullets(dt);
    this.tickEnemies(dt);
    this.tickMovingItems(dt);
    this.tickFloats(dt);
  }

  private tickWaves(dt: number) {
    const lv = this.level!;

    for (let i = this.spawnQueue.length - 1; i >= 0; i--) {
      const ev = this.spawnQueue[i];
      ev.t -= dt;
      if (ev.t <= 0) {
        if (ev.what === 'enemy') {
          this.spawnEnemy(ev.kind);
        } else {
          this.spawnMovingItem();
        }
        this.spawnQueue.splice(i, 1);
      }
    }
    if (this.spawnQueue.length === 0) this.waveFullySpawned = true;

    const enemiesLeft = this.enemies.some((e) => e.alive);
    const itemsLeft = this.movingItems.some((m) => m.alive);
    if (this.waveFullySpawned && !enemiesLeft && !itemsLeft) {
      if (this.waveIndex + 1 >= lv.waves) {
        this.finish(true);
        return;
      }
      this.beginWave(this.waveIndex + 1, CFG.WAVE_CLEAR_DELAY);
    }
  }

  private tickShooting(dt: number) {
    this.shootTimer -= dt;
    if (this.shootTimer > 0) return;
    this.shootTimer = this.fireInterval;
    const offsetTotal = (this.chars - 1) * CFG.CHAR_SPACING;
    for (let c = 0; c < this.chars; c++) {
      const cx = this.dragX - offsetTotal / 2 + c * CFG.CHAR_SPACING;
      for (let j = 0; j < this.bulletsPerChar; j++) {
        const spread = (j - (this.bulletsPerChar - 1) / 2) * 10;
        this.bullets.push({
          x: cx + spread * 0.3,
          y: this.charY - 10,
          prevX: cx + spread * 0.3,
          prevY: this.charY - 10,
          // 中心道子弹保持所在列：早先的 -cx*0.35 + cx*0.09 会把弹道往屏幕中心拉，
          // 实测偏离 16~74px，而普通怪命中判定只有 ±14px —— 照着敌人打也必定打空
          vx: spread * 0.4,
          vy: -CFG.BULLET_SPEED,
          ax: 0,
          kind: 'center',
          mask: 0,
          pierce: this.pierce,
          alive: true,
        });
      }
    }
  }
  private shootTimer = CFG.SHOOT_INTERVAL * 0.5;

  private tickBullets(dt: number) {
    for (const b of this.bullets) {
      if (!b.alive) continue;
      b.prevX = b.x;
      b.prevY = b.y;
      b.vx += b.ax * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;

      if (b.y < -this.H / 2 - 30 || Math.abs(b.x) > this.W / 2 + 10) {
        b.alive = false;
        continue;
      }

      this.tryBarrierSplit(b);
      if (!b.alive) continue;

      if (b.kind === 'center') {
        this.hitCenterTargets(b);
      } else {
        this.hitLaneTarget(b);
      }
    }

    if (this.bullets.length > 120) {
      this.bullets = this.bullets.filter((b) => b.alive);
    }
  }

  private tryBarrierSplit(b: Bullet) {
    if (Math.abs(b.x) > this.centerHalf) return;
    for (const barrier of this.barriers) {
      if (b.mask & (1 << barrier.index)) continue;
      if (b.prevY > barrier.y && b.y <= barrier.y) {
        b.mask |= 1 << barrier.index;
        this.splitAt(b, barrier);
        return;
      }
    }
  }

  private splitAt(b: Bullet, barrier: Barrier) {
    for (let k = 0; k < barrier.left; k++) {
      this.spawnSplit(b, LEFT_ANGLES[Math.min(k, LEFT_ANGLES.length - 1)], 'left');
    }
    for (let k = 0; k < barrier.right; k++) {
      this.spawnSplit(b, RIGHT_ANGLES[Math.min(k, RIGHT_ANGLES.length - 1)], 'right');
    }
  }

  private spawnSplit(parent: Bullet, angle: number, side: 'left' | 'right') {
    const s = CFG.BULLET_SPEED;
    this.bullets.push({
      x: parent.x,
      y: barrierSafeY(parent.y),
      prevX: parent.x,
      prevY: parent.y,
      vx: -Math.sin(angle) * s,
      vy: -Math.cos(angle) * s,
      ax: 0,
      kind: side,
      mask: parent.mask,
      pierce: 0,
      alive: true,
    });
  }

  // 一帧里子弹能走 78px（x3 倍速，dt 上限 0.05s），而普通怪只有 22px 高：
  // 只比对当前落点会整发穿过去，所以按 prevY→y 这段轨迹和目标竖直范围的重叠区来判
  private overlapX(b: Bullet, top: number, bottom: number): number | null {
    const lo = Math.max(Math.min(b.prevY, b.y), top);
    const hi = Math.min(Math.max(b.prevY, b.y), bottom);
    if (hi < lo) return null;
    const span = b.y - b.prevY;
    if (span === 0) return b.x;
    const t = Math.max(0, Math.min(1, ((lo + hi) / 2 - b.prevY) / span));
    return b.prevX + (b.x - b.prevX) * t;
  }

  private hitCenterTargets(b: Bullet) {
    const movingHalf = CFG.MOVING_ITEM_SIZE / 2 + 3;
    let hitMoving: MovingItem | null = null;
    for (const m of this.movingItems) {
      if (!m.alive || m.revealed) continue;
      const x = this.overlapX(b, m.y - movingHalf, m.y + movingHalf);
      if (x === null || Math.abs(x - m.x) >= movingHalf) continue;
      if (!hitMoving || m.y > hitMoving.y) hitMoving = m;
    }

    let best: Enemy | null = null;
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const half = e.size / 2 + 3;
      const x = this.overlapX(b, e.y - half, e.y + half);
      if (x === null || Math.abs(x - e.x) >= half) continue;
      if (!best || e.y > best.y) best = e;
    }

    if (hitMoving && (!best || hitMoving.y >= best.y)) {
      this.damageMovingItem(hitMoving, b);
      return;
    }
    if (!best) return;

    const isCrit = this.rng() < this.critChance;
    const dmg = Math.max(1, Math.round(this.attack * (isCrit ? this.critMult : 1)));
    best.hp -= dmg;
    this.addFloat(b.x, b.y, `-${dmg}`, isCrit ? COLORS.textYellow : COLORS.textWhite, 'hit');
    if (best.hp <= 0) {
      best.alive = false;
      this.kills += 1;
      this.addFloat(best.x, best.y, '击杀!', COLORS.textGreen, 'kill');
    }
    if (b.pierce > 0 && !best.alive) {
      b.pierce -= 1;
    } else {
      b.alive = false;
    }
  }

  private damageMovingItem(m: MovingItem, b: Bullet) {
    if (m.revealed) return;
    m.need -= 1;
    this.addFloat(b.x, b.y, '-1', COLORS.textWhite, 'item');
    b.alive = false;
    if (m.need <= 0) {
      m.revealed = true;
      const word = m.movingType === 'character' ? '角色' : '弹道';
      this.addFloat(m.x, m.y - 14, `+${m.bonusMax} ${word} MAX`, COLORS.textYellow, 'reveal');
    }
  }

  private hitLaneTarget(b: Bullet) {
    let best: StaticItem | null = null;
    for (const it of this.staticItems) {
      if (!it.alive || it.side !== b.kind) continue;
      const x = this.overlapX(b, it.y - it.halfH - 2, it.y + it.halfH + 2);
      if (x === null || Math.abs(x - it.x) >= it.halfW + 2) continue;
      if (!best || it.y > best.y) best = it;
    }
    if (!best) return;
    best.hp -= CFG.BULLET_ITEM_DAMAGE;
    this.addFloat(b.x, b.y, '-1', COLORS.textWhite, 'item');
    b.alive = false;
    if (best.hp <= 0) {
      best.alive = false;
      this.applyStaticBonus(best);
    }
  }

  private applyStaticBonus(it: StaticItem) {
    switch (it.bonusType) {
      case 'attack':
        this.attack += it.bonusValue;
        break;
      case 'fireRate':
        this.fireInterval = Math.max(CFG.MIN_SHOOT_INTERVAL, this.fireInterval * it.bonusValue);
        break;
      case 'critChance':
        this.critChance = Math.min(CFG.MAX_CRIT_CHANCE, this.critChance + it.bonusValue);
        break;
      case 'critDamage':
        this.critMult += it.bonusValue;
        break;
      case 'pierce':
        this.pierce = Math.min(CFG.MAX_PIERCE, this.pierce + it.bonusValue);
        break;
    }
    this.addFloat(it.x, it.y, it.label, COLORS.textYellow, 'bonus');
  }

  private tickEnemies(dt: number) {
    for (const e of this.enemies) {
      if (!e.alive) continue;
      const blockedBy = this.enemyBlocked(e);
      if (!blockedBy) {
        e.y += e.speed * dt;
      }
      if (e.y + e.size / 2 >= this.lineY) {
        e.alive = false;
        this.baseHp -= CFG.ENEMY_DAMAGE[e.kind];
        this.addFloat(e.x, this.lineY - 8, `基地-${CFG.ENEMY_DAMAGE[e.kind]}`, COLORS.textRed, 'base');
        if (this.baseHp <= 0) {
          this.finish(false);
          return;
        }
      }
    }
    this.enemies = this.enemies.filter((e) => e.alive);
  }

  private enemyBlocked(e: Enemy): boolean {
    for (const m of this.movingItems) {
      if (!m.alive) continue;
      if (Math.abs(e.x - m.x) < (e.size + CFG.MOVING_ITEM_SIZE) / 2 && e.y + e.size / 2 >= m.y - CFG.MOVING_ITEM_SIZE / 2) {
        return true;
      }
    }
    return false;
  }

  private tickMovingItems(dt: number) {
    for (const m of this.movingItems) {
      if (!m.alive) continue;
      m.y += m.speed * dt;
      if (m.y >= this.lineY) {
        m.alive = false;
        if (m.revealed) {
          if (m.movingType === 'character') {
            this.chars = Math.min(CFG.MAX_CHARS, this.chars + m.bonusMax);
          } else {
            this.bulletsPerChar = Math.min(CFG.MAX_BULLETS_PER_CHAR, this.bulletsPerChar + m.bonusMax);
          }
          const word = m.movingType === 'character' ? '角色' : '弹道';
          this.addFloat(m.x, this.lineY - 10, `+${m.bonusMax} ${word}`, COLORS.textGreen, 'bonus');
        } else {
          const loss = Math.abs(m.need);
          if (m.movingType === 'character') {
            this.chars = Math.max(0, this.chars - loss);
          } else {
            this.bulletsPerChar = Math.max(0, this.bulletsPerChar - loss);
          }
          const word = m.movingType === 'character' ? '角色' : '弹道';
          this.addFloat(m.x, this.lineY - 10, `${word}-${loss}`, COLORS.textRed, 'penalty');
          if (this.chars <= 0 || this.bulletsPerChar <= 0) {
            this.finish(false);
            return;
          }
        }
      }
    }
    this.movingItems = this.movingItems.filter((m) => m.alive);
  }

  private addFloat(x: number, y: number, text: string, color: string, type: FloatType) {
    if (this.floats.length > 80) this.floats.shift();
    const life = type === 'kill' || type === 'reveal' || type === 'penalty' ? 1.2 : CFG.FLOAT_LIFE;
    this.floats.push({ x, y, vy: -34, text, color, life, maxLife: life, size: type === 'reveal' || type === 'bonus' ? 13 : 11, type });
  }

  private tickFloats(dt: number) {
    for (const f of this.floats) {
      f.life -= dt;
      f.y += f.vy * dt;
    }
    this.floats = this.floats.filter((f) => f.life > 0);
  }

  private finish(won: boolean) {
    this.status = won ? 'won' : 'lost';
    this.stop();
    const result: RunResult = {
      won,
      levelId: this.level ? this.level.id : 1,
      kills: this.kills,
      gold: this.goldForCurrentRun(won),
      timeSec: Math.floor(this.elapsed),
      baseHp: Math.max(0, this.baseHp),
      wave: this.waveIndex + 1,
      totalWaves: this.level ? this.level.waves : 0,
    };
    this.onEnd?.(result);
  }

  // ---- render ----

  private render() {
    const ctx = this.ctx;
    if (!ctx) return;
    const W = this.W;
    const H = this.H;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const g = globalThis as any;
    const dpr =
      typeof g.wx !== 'undefined' && g.wx.getWindowInfo
        ? g.wx.getWindowInfo().pixelRatio
        : typeof g.window !== 'undefined'
          ? g.window.devicePixelRatio
          : 1;
    ctx.scale(dpr, dpr);
    // H5 里 Taro 的 <Canvas> 会在自己的渲染回调里把画布重设成 CSS 尺寸，而给 width/height
    // 赋值会连带重置 ctx 的变换——不对齐回来，画面就只剩左上角一块且没有高清倍率
    const node = this.canvasNode as any;
    if (node && node.width !== Math.round(W * dpr)) {
      node.width = Math.round(W * dpr);
      node.height = Math.round(H * dpr);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
    }
    ctx.fillStyle = COLORS.bg;
    ctx.fillRect(0, 0, W, H);

    ctx.translate(W / 2, H / 2);

    ctx.fillStyle = COLORS.centerLane;
    ctx.fillRect(-this.centerHalf, -H / 2, this.centerHalf * 2, H);
    ctx.strokeStyle = COLORS.laneDivider;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-this.centerHalf, -H / 2);
    ctx.lineTo(-this.centerHalf, H / 2);
    ctx.moveTo(this.centerHalf, -H / 2);
    ctx.lineTo(this.centerHalf, H / 2);
    ctx.stroke();

    const flash = 0.3 + 0.25 * Math.sin(this.time * 6);
    ctx.strokeStyle = `rgba(255,255,255,${flash.toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.moveTo(-W / 2, this.lineY);
    ctx.lineTo(W / 2, this.lineY);
    ctx.stroke();
    ctx.setLineDash([]);

    for (const b of this.barriers) {
      ctx.strokeStyle = COLORS.barrier;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.moveTo(-this.centerHalf, b.y);
      ctx.lineTo(this.centerHalf, b.y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = COLORS.barrier;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`×${Math.max(b.left, b.right)}`, 0, b.y - 8);
    }

    for (const it of this.staticItems) {
      if (!it.alive) continue;
      const frame = it.side === 'left' ? COLORS.leftFrame : COLORS.rightFrame;
      this.roundRect(it.x - it.halfW, it.y - it.halfH, it.halfW * 2, it.halfH * 2, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fill();
      ctx.strokeStyle = frame;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = frame;
      ctx.font = 'bold 9px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.label, it.x, it.y - (it.halfH > 12 ? 5 : 0));
      if (it.halfH > 12) {
        ctx.fillStyle = COLORS.textWhite;
        ctx.font = '8px sans-serif';
        ctx.fillText(`${it.hp}`, it.x, it.y + 6);
      }
    }

    for (const m of this.movingItems) {
      if (!m.alive) continue;
      const half = CFG.MOVING_ITEM_SIZE / 2;
      this.roundRect(m.x - half, m.y - half, half * 2, half * 2, 6);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fill();
      ctx.strokeStyle = m.revealed ? COLORS.movingRevealed : COLORS.movingFrame;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (m.revealed) {
        ctx.fillStyle = COLORS.textYellow;
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText(`+${m.bonusMax}`, m.x, m.y - 4);
        ctx.fillText('MAX', m.x, m.y + 7);
      } else {
        ctx.fillStyle = COLORS.textRed;
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`${-Math.max(1, m.need)}`, m.x, m.y);
      }
    }

    for (const e of this.enemies) {
      if (!e.alive) continue;
      const half = e.size / 2;
      this.roundRect(e.x - half, e.y - half, e.size, e.size, 6);
      ctx.fillStyle = CFG.ENEMY_COLOR[e.kind];
      ctx.fill();
      if (e.maxHp > 1) {
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(e.x - half, e.y - half - 6, e.size, 3);
        ctx.fillStyle = '#2ecc71';
        ctx.fillRect(e.x - half, e.y - half - 6, e.size * Math.max(0, e.hp / e.maxHp), 3);
      }
    }

    const offsetTotal = (this.chars - 1) * CFG.CHAR_SPACING;
    for (let c = 0; c < this.chars; c++) {
      const cx = this.dragX - offsetTotal / 2 + c * CFG.CHAR_SPACING;
      ctx.fillStyle = COLORS.character;
      ctx.beginPath();
      ctx.arc(cx, this.charY, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = COLORS.character;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, this.charY - 8);
      ctx.lineTo(cx, this.charY - 15);
      ctx.stroke();
    }

    for (const b of this.bullets) {
      if (!b.alive) continue;
      ctx.fillStyle = b.kind === 'center' ? COLORS.bullet : COLORS.splitBullet;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const f of this.floats) {
      const t = Math.max(0, f.life / f.maxLife);
      ctx.globalAlpha = t;
      ctx.fillStyle = f.color;
      const pop = 1 + (1 - t) * 0.35;
      ctx.font = `bold ${Math.round(f.size * pop)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(f.text, f.x, f.y);
      ctx.globalAlpha = 1;
    }
  }

  private roundRect(x: number, y: number, w: number, h: number, r: number) {
    const ctx = this.ctx;
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    ctx.lineTo(x + rad, y + h);
    ctx.arcTo(x, y + h, x, y + h - rad, rad);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
    ctx.closePath();
  }
}

function barrierSafeY(y: number): number {
  return y + 1;
}
