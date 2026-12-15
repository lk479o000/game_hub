import { ObjectPool } from './ObjectPool';
import { ParticleSystem } from './ParticleSystem';
import {
  Bullet, Chest, Enemy, FloatingText, Gate, GameStatus,
  LevelConfig, LootItem, PlayerStats, Point,
} from '../types/game';
import { DEFAULT_STATS, getRandomLoot } from '../config/levels';

let idCounter = 0;
const genId = () => `o_${++idCounter}`;

const CFG = {
  PLAYER_Y_RATIO: 0.88,
  DEFENSE_LINE_RATIO: 0.82,
  LEFT_LANE_RATIO: 0.28,
  RIGHT_LANE_RATIO: 0.72,
  MID_LANE_RATIO: 0.5,
  CHEST_W: 56,
  CHEST_H: 44,
  GATE_W: 72,
  GATE_H: 36,
  BULLET_SPEED: 420,
  MAX_BULLETS: 200,
};

function formatHp(n: number): string {
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M`;
  if (n >= 1000) return `${Math.round(n / 1000)}K`;
  return String(Math.round(n));
}

function applyGateStat(stats: PlayerStats, stat: Gate['stat'], op: Gate['op'], value: number): PlayerStats {
  const s = { ...stats };
  const apply = (current: number) => {
    switch (op) {
      case 'multiply': return current * value;
      case 'divide': return Math.max(0.5, current / value);
      case 'add': return current + value;
      case 'subtract': return Math.max(1, current - value);
      default: return current;
    }
  };
  if (stat === 'attackSpeed') s.attackSpeed = apply(s.attackSpeed);
  else if (stat === 'bulletDamage') s.bulletDamage = Math.max(1, Math.round(apply(s.bulletDamage)));
  else if (stat === 'squadCount') s.squadCount = Math.max(1, Math.min(12, Math.round(apply(s.squadCount))));
  return s;
}

function isGateGood(g: Gate): boolean {
  if (g.op === 'multiply' || g.op === 'add') return true;
  if (g.op === 'divide' || g.op === 'subtract') return false;
  return true;
}

// 攻速封顶：超过这个值只是每帧撞满子弹池，屏幕上的数字就不再说明任何强度
const MAX_ATTACK_SPEED = 60;

function clampStats(s: PlayerStats): PlayerStats {
  return s.attackSpeed > MAX_ATTACK_SPEED ? { ...s, attackSpeed: MAX_ATTACK_SPEED } : s;
}

export class GameEngine {
  private canvasNode: any = null;
  private ctx: any = null;
  private W = 375;
  private H = 667;
  private dpr = 1;

  private bulletPool = new ObjectPool<Bullet>(
    () => ({ id: '', x: 0, y: 0, vx: 0, vy: 0, damage: 0, alive: false, radius: 3 }),
    (b) => { b.alive = false; },
  );

  private particles = new ParticleSystem();
  private status: GameStatus = 'idle';
  private stats: PlayerStats = { ...DEFAULT_STATS };
  private playerX = 0;
  private targetX = 0;
  private scrollY = 0;
  private scrollSpeed = 60;
  private levelConfig: LevelConfig | null = null;
  private spawnedSegments = new Set<number>();

  private chests = new Map<string, Chest>();
  private gates = new Map<string, Gate>();
  private enemies = new Map<string, Enemy>();
  private bullets = new Map<string, Bullet>();
  private floatTexts: FloatingText[] = [];

  private shootTimer = 0;
  private score = 0;
  private chestsDestroyed = 0;
  private combo = 0;
  private comboTimer = 0;
  private frameId = 0;
  private lastTs = 0;
  private running = false;
  private loopSeq = 0;
  private owner: object | null = null;
  private shakeTimer = 0;
  private shakeMag = 0;
  private pendingLoot: LootItem[] = [];

  onStatusChange: ((s: GameStatus) => void) | null = null;
  onStatsChange: ((s: PlayerStats) => void) | null = null;
  onScoreChange: ((score: number, combo: number) => void) | null = null;
  onLootChoice: ((choices: LootItem[]) => void) | null = null;
  onGateHit: ((label: string, good: boolean) => void) | null = null;

  init(source: any) {
    // 小程序给 { node }，H5 给的是 <taro-canvas-core>：真正能 getContext 的画布藏在它的子节点里，
    // 不拆这一层的话 init 直接放弃、startLevel 也不会被调用，整关停在 0%
    let node = source?.node ?? source;
    if (node && !node.getContext && typeof node.querySelector === 'function') {
      node = node.querySelector('canvas') || node;
    }
    if (!node?.getContext) return;
    const ctx = node.getContext('2d');
    if (!ctx) return;
    this.canvasNode = node;
    this.ctx = ctx;
    this.dpr = (typeof window !== 'undefined' ? window.devicePixelRatio : 1) || 1;
    const rect = typeof node.getBoundingClientRect === 'function' ? node.getBoundingClientRect() : null;
    this.W = (source && source.width) || (rect && rect.width) || node.width / this.dpr || 375;
    this.H = (source && source.height) || (rect && rect.height) || node.height / this.dpr || 667;
    node.width = this.W * this.dpr;
    node.height = this.H * this.dpr;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.scale(this.dpr, this.dpr);
    this.playerX = this.W / 2;
    this.targetX = this.playerX;
  }

  startLevel(config: LevelConfig, baseStats?: PlayerStats) {
    this.levelConfig = config;
    this.stats = baseStats ? { ...baseStats } : { ...DEFAULT_STATS };
    this.scrollY = 0;
    this.scrollSpeed = config.scrollSpeed;
    this.spawnedSegments.clear();
    this.chests.clear();
    this.gates.clear();
    this.enemies.clear();
    this.bullets.clear();
    this.floatTexts = [];
    this.particles.clear();
    this.shootTimer = 0;
    this.score = 0;
    this.chestsDestroyed = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.pendingLoot = [];
    this.playerX = this.W / 2;
    this.targetX = this.playerX;
    this.setStatus('playing');
    this.emitStats();
    // 分数也得立刻广播：不清零的话新关卡的 HUD 和结算面板会挂着上一局的分数
    this.onScoreChange?.(0, 0);
    this.startLoop();
  }

  private setStatus(s: GameStatus) {
    this.status = s;
    this.onStatusChange?.(s);
  }

  private emitStats() {
    this.onStatsChange?.({ ...this.stats });
  }

  // 微信小游戏没有全局 requestAnimationFrame，它挂在画布节点上；H5 才有全局的。
  // 全局 rAF 必须以 window 为 this 调用，之前统一 fn.call(node) 会抛 Illegal invocation，
  // H5 下整局直接黑屏（canvas 一帧都没画）
  private raf(cb: (ts: number) => void) {
    const node = this.canvasNode as any;
    if (node && typeof node.requestAnimationFrame === 'function') {
      return node.requestAnimationFrame(cb);
    }
    const g = globalThis as any;
    return typeof g.requestAnimationFrame === 'function' ? g.requestAnimationFrame(cb) : 0;
  }

  private cancelRaf(id: number) {
    if (!id) return;
    const node = this.canvasNode as any;
    if (node && typeof node.cancelAnimationFrame === 'function') {
      node.cancelAnimationFrame(id);
      return;
    }
    const g = globalThis as any;
    if (typeof g.cancelAnimationFrame === 'function') g.cancelAnimationFrame(id);
  }

  private startLoop() {
    // 单例引擎会被多个页面对局页共用，旧链路可能还排在 rAF 队列里：编号对不上就自断，
    // 否则同一局被两条链路推进，画面变成双倍速
    const seq = ++this.loopSeq;
    this.running = true;
    const g = globalThis as any;
    this.lastTs = (typeof g.performance?.now === 'function' ? g.performance.now() : Date.now());
    const loop = (ts: number) => {
      if (!this.running || seq !== this.loopSeq) return;
      // 画布节点先给、页面卸载后的排队可能后到：后者带的是全局时间轴，混用会把 dt 算成天文数字
      const raw = (ts - this.lastTs) / 1000;
      const dt = Math.min(Math.max(raw, 0), 0.05);
      this.lastTs = ts;
      this.update(dt);
      this.render();
      this.frameId = this.raf(loop);
    };
    this.frameId = this.raf(loop);
  }

  setTargetX(clientX: number, canvasLeft: number) {
    this.targetX = Math.max(this.W * 0.12, Math.min(this.W * 0.88, clientX - canvasLeft));
  }

  pause() {
    if (this.status === 'playing') this.setStatus('paused');
  }

  resume() {
    if (this.status === 'paused') this.setStatus('playing');
  }

  resumeFromPickup() {
    if (this.status === 'pickup') this.setStatus('playing');
  }

  applyLootChoice(item: LootItem) {
    // 一次三选一只能生效一次：面板消失前 React 还不会重渲染，连点会把同一份增益叠好几层，
    // 攻速/伤害直接爆到不可读
    if (this.status !== 'pickup') return;
    this.pendingLoot = [];
    this.stats = clampStats(item.apply(this.stats));
    this.emitStats();
    this.resumeFromPickup();
  }

  destroy() {
    this.running = false;
    this.loopSeq++;
    this.cancelRaf(this.frameId);
    this.frameId = 0;
  }

  // 对局页可能被同时挂两次（重进、redirectTo 后旧页仍在树里）：接管者保证只有一份在推进，
  // 旧页卸载时也不会把新页刚开起来的局拆掉
  claim(owner: object) {
    if (this.owner && this.owner !== owner) this.destroy();
    this.owner = owner;
  }

  release(owner: object) {
    if (this.owner !== owner) return;
    this.owner = null;
    this.destroy();
  }

  getStatus() { return this.status; }
  getStats() { return { ...this.stats }; }
  getScore() { return this.score; }
  getProgress() {
    if (!this.levelConfig) return 0;
    return Math.min(1, this.scrollY / this.levelConfig.scrollDistance);
  }

  private update(dt: number) {
    if (this.status !== 'playing') return;

    // scroll
    this.scrollY += this.scrollSpeed * dt;
    this.spawnSegments();

    // player move
    this.playerX += (this.targetX - this.playerX) * Math.min(1, dt * 12);

    // shoot
    this.shootTimer += dt;
    const interval = 1 / this.stats.attackSpeed;
    while (this.shootTimer >= interval) {
      this.shootTimer -= interval;
      this.fireBullets();
    }

    this.updateBullets(dt);
    this.updateEnemies(dt);
    this.updateEntities(dt);
    this.updateFloatTexts(dt);
    this.particles.update(dt);

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    if (this.shakeTimer > 0) this.shakeTimer -= dt;

    // win
    if (this.levelConfig && this.scrollY >= this.levelConfig.scrollDistance) {
      this.setStatus('won');
      return;
    }

    // lose
    if (this.stats.bridgeHp <= 0) {
      this.setStatus('lost');
    }
  }

  private spawnSegments() {
    if (!this.levelConfig) return;
    this.levelConfig.segments.forEach((seg, idx) => {
      if (this.spawnedSegments.has(idx)) return;
      const worldY = seg.at;
      if (this.scrollY + this.H * 0.5 < worldY) return;
      this.spawnedSegments.add(idx);

      seg.chests?.forEach((c) => {
        const id = genId();
        this.chests.set(id, {
          id, x: this.W * CFG.LEFT_LANE_RATIO, y: worldY + c.offsetY,
          hp: c.hp, maxHp: c.hp,
          width: CFG.CHEST_W, height: CFG.CHEST_H,
          lootId: c.lootId || 'speed', alive: true,
        });
      });

      seg.gates?.forEach((g) => {
        const id = genId();
        const gate: Gate = {
          id, x: this.W * CFG.MID_LANE_RATIO, y: worldY + g.offsetY,
          width: CFG.GATE_W, height: CFG.GATE_H,
          stat: g.stat, op: g.op, value: g.value,
          label: g.label, triggered: false, isGood: false,
        };
        gate.isGood = isGateGood(gate);
        this.gates.set(id, gate);
      });

      seg.enemies?.forEach((e) => {
        // 僵尸群必须整体落在门道右侧、且不超过玩家瞄准极限：
        // 否则子弹打怪会顺路撞开惩罚门（"打不打由你选"失效），最外侧的僵尸还永远打不到
        const minX = this.W * CFG.MID_LANE_RATIO + CFG.GATE_W / 2 + 15;
        const maxX = this.W * 0.88;
        const gap = Math.min(18, (maxX - minX) / Math.max(1, e.count - 1));
        const left = (minX + maxX) / 2 - ((e.count - 1) * gap) / 2;
        for (let i = 0; i < e.count; i++) {
          const id = genId();
          this.enemies.set(id, {
            id,
            x: left + i * gap,
            y: this.scrollY - this.H * 0.5 - (e.offsetY || 0) - i * 30,
            hp: e.hp ?? this.levelConfig!.enemyHp,
            maxHp: e.hp ?? this.levelConfig!.enemyHp,
            speed: this.levelConfig!.enemySpeed,
            damage: this.levelConfig!.enemyDamage,
            alive: true,
            wobble: Math.random() * Math.PI * 2,
          });
        }
      });
    });
  }

  private fireBullets() {
    const count = this.stats.squadCount;
    const baseY = this.H * CFG.PLAYER_Y_RATIO;
    const spread = Math.min(80, count * 8);
    for (let i = 0; i < count; i++) {
      if (this.bullets.size >= CFG.MAX_BULLETS) break;
      const t = count === 1 ? 0.5 : i / (count - 1);
      const offsetX = (t - 0.5) * spread;
      const b = this.bulletPool.get();
      b.id = genId();
      b.x = this.playerX + offsetX;
      b.y = baseY - 10;
      b.vx = (Math.random() - 0.5) * 20;
      b.vy = -CFG.BULLET_SPEED;
      b.damage = this.stats.bulletDamage * (1 + this.combo * 0.05);
      b.alive = true;
      b.radius = 3;
      this.bullets.set(b.id, b);
    }
  }

  private updateBullets(dt: number) {
    const toRemove: string[] = [];
    this.bullets.forEach((b) => {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y < -20 || b.x < -10 || b.x > this.W + 10) {
        toRemove.push(b.id);
        return;
      }

      let consumed = false;

      // gate collision
      this.gates.forEach((g) => {
        if (consumed || g.triggered) return;
        const gsy = this.worldToScreenY(g.y);
        if (this.hitRect(b.x, b.y, b.radius, g.x - g.width / 2, gsy - g.height / 2, g.width, g.height)) {
          consumed = true;
          g.triggered = true;
          this.stats = clampStats(applyGateStat(this.stats, g.stat, g.op, g.value));
          this.emitStats();
          this.onGateHit?.(g.label, g.isGood);
          this.addFloatText(g.x, g.y - this.scrollY + this.H * 0.5, g.label, g.isGood ? '#2ecc71' : '#e74c3c');
          this.particles.hitSpark(b.x, b.y, g.isGood ? '#3498db' : '#e74c3c');
          if (g.isGood) this.shake(0.15, 3);
        }
      });
      if (consumed) {
        toRemove.push(b.id);
        return;
      }

      // chest collision
      this.chests.forEach((c) => {
        if (consumed || !c.alive) return;
        const csy = this.worldToScreenY(c.y);
        if (this.hitRect(b.x, b.y, b.radius, c.x - c.width / 2, csy - c.height / 2, c.width, c.height)) {
          consumed = true;
          c.hp -= b.damage;
          this.particles.hitSpark(b.x, b.y);
          if (c.hp <= 0) {
            c.alive = false;
            this.onChestDestroyed(c);
          }
        }
      });
      if (consumed) {
        toRemove.push(b.id);
        return;
      }

      // enemy collision
      this.enemies.forEach((e) => {
        if (consumed || !e.alive) return;
        const screenY = this.worldToScreenY(e.y);
        if (Math.hypot(b.x - e.x, b.y - screenY) < 16) {
          consumed = true;
          e.hp -= b.damage;
          this.particles.hitSpark(b.x, b.y, '#9b59b6');
          if (e.hp <= 0) {
            e.alive = false;
            this.particles.explode(e.x, screenY);
            this.score += 50;
            this.onScoreChange?.(this.score, this.combo);
          }
        }
      });
      if (consumed) toRemove.push(b.id);
    });
    toRemove.forEach((id) => {
      const b = this.bullets.get(id);
      if (b) { this.bulletPool.release(b); this.bullets.delete(id); }
    });
  }

  private onChestDestroyed(c: Chest) {
    this.chestsDestroyed++;
    this.combo++;
    this.comboTimer = 2;
    this.score += 100 * this.combo;
    this.particles.explode(c.x, this.worldToScreenY(c.y), '#d4a017');
    this.particles.pickup(c.x, this.worldToScreenY(c.y));
    this.shake(0.2, 4);
    this.onScoreChange?.(this.score, this.combo);

    const choices = getRandomLoot(3);
    this.pendingLoot = choices;
    this.setStatus('pickup');
    this.onLootChoice?.(choices);
  }

  private updateEnemies(dt: number) {
    const defenseY = this.H * CFG.DEFENSE_LINE_RATIO;
    this.enemies.forEach((e) => {
      if (!e.alive) return;
      e.wobble += dt * 4;
      e.y += (this.scrollSpeed + e.speed) * dt;
      const screenY = this.worldToScreenY(e.y);
      if (screenY > defenseY) {
        e.alive = false;
        this.stats.bridgeHp = Math.max(0, this.stats.bridgeHp - e.damage);
        this.emitStats();
        this.shake(0.3, 6);
        this.addFloatText(e.x, defenseY, `-${e.damage}`, '#e74c3c');
        this.particles.explode(e.x, defenseY, '#c0392b');
      }
    });
  }

  private updateEntities(dt: number) {
    const cleanupY = this.scrollY - 200;
    this.chests.forEach((c, id) => { if (!c.alive || c.y < cleanupY) this.chests.delete(id); });
    this.gates.forEach((g, id) => {
      const screenY = this.worldToScreenY(g.y);
      if (screenY > this.H + 100 || g.y < cleanupY) this.gates.delete(id);
    });
    this.enemies.forEach((e, id) => { if (!e.alive) this.enemies.delete(id); });
  }

  private updateFloatTexts(dt: number) {
    for (let i = this.floatTexts.length - 1; i >= 0; i--) {
      const t = this.floatTexts[i];
      t.life -= dt;
      t.y += t.vy * dt;
      if (t.life <= 0) this.floatTexts.splice(i, 1);
    }
  }

  private worldToScreenY(worldY: number): number {
    return worldY - this.scrollY + this.H * 0.5;
  }

  private hitRect(bx: number, by: number, br: number, rx: number, ry: number, rw: number, rh: number): boolean {
    const cx = Math.max(rx, Math.min(bx, rx + rw));
    const cy = Math.max(ry, Math.min(by, ry + rh));
    return Math.hypot(bx - cx, by - cy) < br + 2;
  }

  private addFloatText(x: number, y: number, text: string, color: string) {
    this.floatTexts.push({ x, y, text, color, life: 0.8, vy: -60 });
  }

  private shake(duration: number, magnitude: number) {
    this.shakeTimer = duration;
    this.shakeMag = magnitude;
  }

  private render() {
    if (!this.ctx) return;
    const ctx = this.ctx as CanvasRenderingContext2D;
    const node = this.canvasNode as any;
    // H5 里 Taro 的 <Canvas> 会在自己的渲染回调里把画布重设成 CSS 尺寸，而给 width/height 赋值
    // 会连带重置 ctx 的变换——不对齐回来，画面就缩在左上角一块且没有高清倍率
    if (node && node.width !== Math.round(this.W * this.dpr)) {
      node.width = Math.round(this.W * this.dpr);
      node.height = Math.round(this.H * this.dpr);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(this.dpr, this.dpr);
    }
    ctx.save();

    let sx = 0; let sy = 0;
    if (this.shakeTimer > 0) {
      sx = (Math.random() - 0.5) * this.shakeMag;
      sy = (Math.random() - 0.5) * this.shakeMag;
    }
    ctx.translate(sx, sy);

    this.drawBackground(ctx);
    this.drawDefenseLine(ctx);

    // entities sorted by screen Y
    const drawList: { y: number; draw: () => void }[] = [];

    this.chests.forEach((c) => {
      if (!c.alive) return;
      const sy2 = this.worldToScreenY(c.y);
      if (sy2 < -60 || sy2 > this.H + 60) return;
      drawList.push({ y: sy2, draw: () => this.drawChest(ctx, c, sy2) });
    });

    this.gates.forEach((g) => {
      const sy2 = this.worldToScreenY(g.y);
      if (sy2 < -60 || sy2 > this.H + 60) return;
      drawList.push({ y: sy2, draw: () => this.drawGate(ctx, g, sy2) });
    });

    this.enemies.forEach((e) => {
      if (!e.alive) return;
      const sy2 = this.worldToScreenY(e.y);
      if (sy2 < -60 || sy2 > this.H + 60) return;
      drawList.push({ y: sy2, draw: () => this.drawEnemy(ctx, e, sy2) });
    });

    drawList.sort((a, b) => a.y - b.y);
    drawList.forEach((d) => d.draw());

    // bullets
    ctx.fillStyle = '#ffd700';
    this.bullets.forEach((b) => {
      ctx.beginPath();
      ctx.ellipse(b.x, b.y, 3, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    this.drawSquad(ctx);
    this.particles.render(ctx);

    this.floatTexts.forEach((t) => {
      ctx.globalAlpha = t.life / 0.8;
      ctx.fillStyle = t.color;
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t.text, t.x, t.y);
    });
    ctx.globalAlpha = 1;

    ctx.restore();
  }

  private drawBackground(ctx: CanvasRenderingContext2D) {
    const grd = ctx.createLinearGradient(0, 0, 0, this.H);
    grd.addColorStop(0, '#0a1628');
    grd.addColorStop(0.5, '#122a3a');
    grd.addColorStop(1, '#0d1f2d');
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, this.W, this.H);

    // bridge
    ctx.fillStyle = '#1a2a35';
    ctx.fillRect(this.W * 0.08, 0, this.W * 0.84, this.H);
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let y = (this.scrollY % 40); y < this.H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(this.W * 0.1, y);
      ctx.lineTo(this.W * 0.9, y);
      ctx.stroke();
    }

    // lane divider
    ctx.strokeStyle = 'rgba(100,180,200,0.15)';
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.moveTo(this.W * 0.5, 0);
    ctx.lineTo(this.W * 0.5, this.H);
    ctx.stroke();
    ctx.setLineDash([]);

    // trees silhouette
    ctx.fillStyle = 'rgba(5,15,25,0.6)';
    for (let i = 0; i < 6; i++) {
      const tx = i % 2 === 0 ? this.W * 0.02 : this.W * 0.92;
      const ty = ((i * 120 + this.scrollY * 0.3) % (this.H + 80)) - 40;
      ctx.beginPath();
      ctx.moveTo(tx, ty + 60);
      ctx.lineTo(tx + 20, ty);
      ctx.lineTo(tx + 40, ty + 60);
      ctx.fill();
    }
  }

  private drawDefenseLine(ctx: CanvasRenderingContext2D) {
    const y = this.H * CFG.DEFENSE_LINE_RATIO;
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(this.W * 0.1, y);
    ctx.lineTo(this.W * 0.9, y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawChest(ctx: CanvasRenderingContext2D, c: Chest, sy: number) {
    const x = c.x - c.width / 2;
    ctx.fillStyle = '#5c3a1e';
    ctx.fillRect(x, sy - c.height / 2, c.width, c.height);
    ctx.strokeStyle = '#8b6914';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, sy - c.height / 2, c.width, c.height);

    // lid
    ctx.fillStyle = '#6b4423';
    ctx.fillRect(x, sy - c.height / 2 - 6, c.width, 8);

    // loot icon
    const icons: Record<string, string> = { speed: '⚡', damage: '💥', squad: '👥', heal: '🛡️', burst: '🔥' };
    ctx.font = '14px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(icons[c.lootId] || '📦', c.x, sy - c.height / 2 - 12);

    // HP number
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText(formatHp(Math.max(0, c.hp)), c.x, sy + 4);
  }

  private drawGate(ctx: CanvasRenderingContext2D, g: Gate, sy: number) {
    const x = g.x - g.width / 2;
    const color = g.isGood ? 'rgba(52,152,219,0.7)' : 'rgba(192,57,43,0.7)';
    ctx.fillStyle = color;
    ctx.fillRect(x, sy - g.height / 2, g.width, g.height);
    ctx.strokeStyle = g.isGood ? '#3498db' : '#e74c3c';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, sy - g.height / 2, g.width, g.height);

    const statLabel = g.stat === 'attackSpeed' ? '攻速' : g.stat === 'bulletDamage' ? '伤害' : '道士';
    ctx.fillStyle = '#fff';
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(statLabel, g.x, sy - 4);
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText(g.label, g.x, sy + 10);

    if (g.triggered) {
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(x, sy - g.height / 2, g.width, g.height);
    }
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, sy: number) {
    const bounce = Math.sin(e.wobble) * 3;
    ctx.font = '22px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🧟', e.x, sy + bounce);

    if (e.hp < e.maxHp) {
      const barW = 30;
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(e.x - barW / 2, sy - 22, barW, 4);
      ctx.fillStyle = '#9b59b6';
      ctx.fillRect(e.x - barW / 2, sy - 22, barW * (e.hp / e.maxHp), 4);
    }
  }

  private drawSquad(ctx: CanvasRenderingContext2D) {
    const baseY = this.H * CFG.PLAYER_Y_RATIO;
    const count = this.stats.squadCount;
    const cols = Math.min(count, 4);
    const rows = Math.ceil(count / cols);

    for (let i = 0; i < count; i++) {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const ox = (col - (cols - 1) / 2) * 16;
      const oy = row * 14;
      ctx.font = '16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🧙', this.playerX + ox, baseY - oy);
    }

    // aura
    ctx.strokeStyle = 'rgba(100,200,255,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(this.playerX, baseY - 8, 20 + count * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export const gameEngine = new GameEngine();
