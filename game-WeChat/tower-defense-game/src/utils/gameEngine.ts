import {
  Point,
  Tower,
  Enemy,
  GridCell,
  MapConfig,
  Projectile,
  Particle,
  FloatingText,
  GameStatus,
} from '../types';
import { getTowerType } from './config/towers';
import { getEnemyType, getScaledEnemy } from './config/enemies';

interface SpawnTask {
  type: string;
  remaining: number;
  interval: number;
  timer: number;
  delay: number;
  delayTimer: number;
}

let idCounter = 0;
const genId = () => `e_${++idCounter}_${Date.now() % 10000}`;

export class GameEngine {
  private canvasNode: any = null;
  private ctx: any = null;
  private W = 0;
  private H = 0;
  private gridSize = { rows: 8, cols: 8 };
  private cellSize = 0;
  private offsetX = 0;
  private offsetY = 0;

  private levelConfig: MapConfig | null = null;
  private towers = new Map<string, Tower>();
  private enemies = new Map<string, Enemy>();
  private projectiles = new Map<string, Projectile>();
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private path: Point[] = [];
  private grid: GridCell[][] = [];

  private spawnTasks: SpawnTask[] = [];
  private waveActive = false;
  private currentWaveIndex = 0;
  private gameTimeSec = 0;
  private passiveGoldTimer = 0;
  private speedMultiplier = 1;
  private running = false;
  private lastTs = 0;
  private gameTimeAccum = 0;
  private towersPlaced = 0;

  private previewPos: Point | null = null;
  private previewTowerType: string | null = null;
  private selectedTowerId: string | null = null;

  onEnemyKilled: ((enemy: Enemy, gold: number) => void) | null = null;
  onEnemyReachedBase: ((enemy: Enemy) => void) | null = null;
  onWaveComplete: ((wave: number, bonusGold: number) => void) | null = null;
  onWaveStart: ((wave: number) => void) | null = null;
  onStatusChange: ((status: GameStatus) => void) | null = null;
  onPassiveGold: ((amount: number) => void) | null = null;

  init(canvasInfo: { node?: any; width?: number; height?: number } | any) {
    const node = canvasInfo?.node ?? canvasInfo;
    if (!node || typeof node.getContext !== 'function') return false;

    const ctx = node.getContext('2d');
    if (!ctx) return false;

    let w = canvasInfo?.width ?? 0;
    let h = canvasInfo?.height ?? 0;
    if (!w || !h) {
      if (typeof node.getBoundingClientRect === 'function') {
        const rect = node.getBoundingClientRect();
        w = rect.width;
        h = rect.height;
      }
    }
    if (!w || !h) {
      w = node.clientWidth || node.width || 375;
      h = node.clientHeight || node.height || 500;
    }

    const dpr =
      typeof wx !== 'undefined' && wx.getWindowInfo
        ? wx.getWindowInfo().pixelRatio
        : typeof window !== 'undefined'
          ? window.devicePixelRatio
          : 1;

    this.canvasNode = node;
    this.ctx = ctx;
    this.W = w;
    this.H = h;
    node.width = w * dpr;
    node.height = h * dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(dpr, dpr);
    this.recalcLayout();
    return true;
  }

  isReady() {
    return !!(this.ctx && this.W > 0 && this.H > 0 && Number.isFinite(this.W) && Number.isFinite(this.H));
  }

  private recalcLayout() {
    const cellW = this.W / this.gridSize.cols;
    const cellH = this.H / this.gridSize.rows;
    this.cellSize = Math.min(cellW, cellH);
    this.offsetX = (this.W - this.cellSize * this.gridSize.cols) / 2;
    this.offsetY = (this.H - this.cellSize * this.gridSize.rows) / 2;
  }

  loadLevel(config: MapConfig) {
    this.levelConfig = config;
    this.gridSize = config.gridSize;
    this.path = config.path;
    this.grid = this.initGrid(config);
    this.towers.clear();
    this.enemies.clear();
    this.projectiles.clear();
    this.particles = [];
    this.floatingTexts = [];
    this.spawnTasks = [];
    this.waveActive = false;
    this.currentWaveIndex = 0;
    this.gameTimeSec = 0;
    this.passiveGoldTimer = 0;
    this.towersPlaced = 0;
    this.previewPos = null;
    this.previewTowerType = null;
    this.selectedTowerId = null;
    idCounter = 0;
    if (this.W > 0) this.recalcLayout();
  }

  private initGrid(config: MapConfig): GridCell[][] {
    const gateMap = new Map<string, number>();
    config.gateTiles?.forEach((g) => {
      gateMap.set(`${g.position.x},${g.position.y}`, g.multiplier);
    });

    const grid: GridCell[][] = [];
    for (let row = 0; row < config.gridSize.rows; row++) {
      grid[row] = [];
      for (let col = 0; col < config.gridSize.cols; col++) {
        const isPath = config.path.some((pt) => pt.x === col && pt.y === row);
        const isBuildable = config.buildableTiles.some((pt) => pt.x === col && pt.y === row);
        const isBase = config.basePosition.x === col && config.basePosition.y === row;
        const gateKey = `${col},${row}`;
        const gateMul = gateMap.get(gateKey);

        grid[row][col] = {
          type: isBase ? 'base' : gateMul ? 'gate' : isPath ? 'path' : isBuildable ? 'grass' : 'water',
          position: { x: col, y: row },
          buildable: isBuildable,
          gateMultiplier: gateMul,
        };
      }
    }
    return grid;
  }

  setSpeed(multiplier: number) {
    this.speedMultiplier = multiplier;
  }

  setPreview(position: Point | null, towerType: string | null) {
    this.previewPos = position;
    this.previewTowerType = towerType;
  }

  setSelectedTower(towerId: string | null) {
    this.selectedTowerId = towerId;
  }

  startWave(waveIndex: number) {
    if (!this.levelConfig || waveIndex >= this.levelConfig.waves.length) return;
    this.currentWaveIndex = waveIndex;
    const wave = this.levelConfig.waves[waveIndex];
    this.spawnTasks = wave.enemies.map((g) => ({
      type: g.type,
      remaining: g.count,
      interval: g.spawnInterval,
      timer: 0,
      delay: g.spawnDelay,
      delayTimer: 0,
    }));
    this.waveActive = true;
    this.onWaveStart?.(waveIndex + 1);
  }

  placeTower(position: Point, towerType: string): Tower | null {
    const type = getTowerType(towerType);
    if (!type || !this.canBuild(position)) return null;

    const cell = this.grid[position.y]?.[position.x];
    const gateBonus = cell?.gateMultiplier || 1;

    const tower: Tower = {
      id: genId(),
      type: towerType,
      position: { ...position },
      level: 1,
      damage: Math.floor(type.damage * gateBonus),
      range: type.range,
      attackSpeed: type.attackSpeed,
      lastAttackTime: 0,
      target: null,
      gateBonus,
    };

    this.towers.set(tower.id, tower);
    this.towersPlaced++;
    this.spawnParticles(this.gridToPixel(position), gateBonus > 1 ? '#ffd700' : '#4ecdc4', 8);
    return tower;
  }

  upgradeTower(towerId: string): boolean {
    const tower = this.towers.get(towerId);
    if (!tower || tower.level >= 3) return false;
    const type = getTowerType(tower.type);
    const upgrade = type?.upgrades.find((u) => u.level === tower.level + 1);
    if (!type || !upgrade) return false;

    tower.level++;
    tower.damage += Math.floor(upgrade.damageBonus * tower.gateBonus);
    tower.range += upgrade.rangeBonus;
    tower.attackSpeed += upgrade.speedBonus;
    this.spawnParticles(this.gridToPixel(tower.position), '#ffd700', 12);
    return true;
  }

  sellTower(towerId: string): Tower | null {
    const tower = this.towers.get(towerId);
    if (!tower) return null;
    this.towers.delete(towerId);
    if (this.selectedTowerId === towerId) this.selectedTowerId = null;
    return tower;
  }

  useSkill(skillId: string): boolean {
    if (skillId === 'thunder_strike') {
      this.enemies.forEach((enemy) => {
        this.damageEnemy(enemy, 80 + this.currentWaveIndex * 10, '#b388ff');
      });
      this.spawnScreenFlash('#b388ff');
      return true;
    }
    if (skillId === 'ice_field') {
      this.enemies.forEach((enemy) => {
        enemy.effects.push({ type: 'slow', value: 0.85, duration: 5 });
      });
      this.spawnScreenFlash('#7fdbff');
      return true;
    }
    if (skillId === 'soul_harvest') {
      const toKill: string[] = [];
      this.enemies.forEach((enemy) => {
        if (enemy.health / enemy.maxHealth < 0.3) toKill.push(enemy.id);
      });
      toKill.forEach((id) => {
        const enemy = this.enemies.get(id);
        if (enemy) {
          this.onEnemyKilled?.(enemy, enemy.reward);
          this.removeEnemy(id);
        }
      });
      return true;
    }
    return false;
  }

  private spawnEnemy(type: string) {
    const base = getEnemyType(type);
    if (!base || !this.levelConfig || this.path.length === 0) return;
    const config = getScaledEnemy(base, this.levelConfig.id, this.currentWaveIndex);

    const enemy: Enemy = {
      id: genId(),
      type,
      health: config.health,
      maxHealth: config.health,
      speed: config.speed,
      position: { ...this.path[0] },
      pathIndex: 0,
      pathProgress: 0,
      reward: config.reward,
      damage: config.damage,
      effects: [],
      alive: true,
    };
    this.enemies.set(enemy.id, enemy);
  }

  update(deltaTime: number) {
    const dt = deltaTime * this.speedMultiplier;
    this.gameTimeAccum += dt;
    this.gameTimeSec = this.gameTimeAccum;

    if (this.waveActive) {
      this.updateSpawning(dt);
      this.updatePassiveGold(dt);
    }

    this.updateEnemies(dt);
    this.updateTowers(this.gameTimeSec);
    this.updateProjectiles(dt);
    this.updateParticles(dt);
    this.updateFloatingTexts(dt);
    this.checkWaveComplete();
  }

  private updateSpawning(dt: number) {
    for (const task of this.spawnTasks) {
      if (task.remaining <= 0) continue;
      if (task.delayTimer < task.delay) {
        task.delayTimer += dt;
        continue;
      }
      task.timer += dt;
      while (task.timer >= task.interval && task.remaining > 0) {
        task.timer -= task.interval;
        this.spawnEnemy(task.type);
        task.remaining--;
      }
    }
  }

  private updatePassiveGold(dt: number) {
    this.passiveGoldTimer += dt;
    const rate = 2 + this.currentWaveIndex * 1.5;
    if (this.passiveGoldTimer >= 1) {
      const ticks = Math.floor(this.passiveGoldTimer);
      this.passiveGoldTimer -= ticks;
      const amount = Math.floor(rate * ticks);
      if (amount > 0) this.onPassiveGold?.(amount);
    }
  }

  private checkWaveComplete() {
    if (!this.waveActive) return;
    const spawning = this.spawnTasks.some((t) => t.remaining > 0);
    if (!spawning && this.enemies.size === 0) {
      this.waveActive = false;
      const bonus = this.levelConfig?.waves[this.currentWaveIndex]?.bonusGold || 30;
      this.onWaveComplete?.(this.currentWaveIndex + 1, bonus);
    }
  }

  private updateEnemies(dt: number) {
    this.enemies.forEach((enemy) => {
      this.updateStatusEffects(enemy, dt);
      if (enemy.effects.some((e) => e.type === 'stun' || e.type === 'freeze')) return;

      let speed = enemy.speed;
      enemy.effects.forEach((e) => {
        if (e.type === 'slow') speed *= 1 - e.value;
      });

      this.moveEnemyAlongPath(enemy, speed * dt);
    });
  }

  private moveEnemyAlongPath(enemy: Enemy, moveAmount: number) {
    if (enemy.pathIndex >= this.path.length - 1) {
      this.onEnemyReachedBase?.(enemy);
      this.removeEnemy(enemy.id);
      return;
    }

    const currentPos = this.path[enemy.pathIndex];
    const nextPos = this.path[enemy.pathIndex + 1];
    const dx = nextPos.x - currentPos.x;
    const dy = nextPos.y - currentPos.y;
    const distance = Math.sqrt(dx * dx + dy * dy) || 1;

    enemy.pathProgress += moveAmount;
    if (enemy.pathProgress >= distance) {
      enemy.pathIndex++;
      enemy.pathProgress -= distance;
      enemy.position = { ...this.path[Math.min(enemy.pathIndex, this.path.length - 1)] };
    } else {
      enemy.position = {
        x: currentPos.x + (dx / distance) * enemy.pathProgress,
        y: currentPos.y + (dy / distance) * enemy.pathProgress,
      };
    }
  }

  private updateStatusEffects(enemy: Enemy, dt: number) {
    enemy.effects = enemy.effects.filter((effect) => {
      if (effect.type === 'burn') {
        enemy.health -= effect.value * dt;
        if (enemy.health <= 0) this.killEnemy(enemy);
      }
      effect.duration -= dt;
      return effect.duration > 0;
    });
  }

  private updateTowers(currentTime: number) {
    this.towers.forEach((tower) => {
      const interval = 1 / Math.max(0.1, tower.attackSpeed);
      if (currentTime - tower.lastAttackTime < interval) return;

      const target = this.findTarget(tower);
      if (!target) {
        tower.target = null;
        return;
      }

      tower.target = target.id;
      tower.lastAttackTime = currentTime;
      this.fireProjectile(tower, target);
    });
  }

  private findTarget(tower: Tower): Enemy | null {
    let best: Enemy | null = null;
    let bestProgress = -1;

    this.enemies.forEach((enemy) => {
      const dx = enemy.position.x - tower.position.x;
      const dy = enemy.position.y - tower.position.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > tower.range) return;

      const progress = enemy.pathIndex + enemy.pathProgress;
      if (progress > bestProgress) {
        bestProgress = progress;
        best = enemy;
      }
    });
    return best;
  }

  private fireProjectile(tower: Tower, target: Enemy) {
    const type = getTowerType(tower.type);
    if (!type) return;

    const from = this.gridToPixel(tower.position);
    const to = this.gridToPixel(target.position);

    const proj: Projectile = {
      id: genId(),
      x: from.x,
      y: from.y,
      tx: to.x,
      ty: to.y,
      speed: 8,
      damage: tower.damage,
      color: type.projectileColor,
      towerId: tower.id,
      targetId: target.id,
      alive: true,
    };

    if (tower.type === 'ghostfire') proj.splash = tower.level >= 2 ? 0.9 : 0.6;
    if (tower.type === 'thunder') proj.chain = tower.level >= 3 ? 5 : tower.level >= 2 ? 4 : 3;

    this.projectiles.set(proj.id, proj);
  }

  private updateProjectiles(dt: number) {
    this.projectiles.forEach((proj) => {
      // 敌人一直在动，落点必须每帧跟着刷新；只按发射瞬间的坐标飞，慢弹道永远打不中
      const target = this.enemies.get(proj.targetId);
      if (target) {
        const pos = this.gridToPixel(target.position);
        proj.tx = pos.x;
        proj.ty = pos.y;
      }
      const dx = proj.tx - proj.x;
      const dy = proj.ty - proj.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const move = proj.speed * this.cellSize * dt;
      // 单帧步长会跨过落点并来回振荡，dist 再也小于 4，这颗弹就永久不结算伤害
      if (dist <= Math.max(4, move)) {
        this.onProjectileHit(proj);
        proj.alive = false;
        return;
      }
      proj.x += (dx / dist) * move;
      proj.y += (dy / dist) * move;
    });

    this.projectiles.forEach((proj, id) => {
      if (!proj.alive) this.projectiles.delete(id);
    });
  }

  private onProjectileHit(proj: Projectile) {
    const tower = this.towers.get(proj.towerId);
    const primary = this.enemies.get(proj.targetId);

    if (proj.splash) {
      const hitPos = primary?.position || this.pixelToGrid({ x: proj.tx, y: proj.ty });
      this.enemies.forEach((enemy) => {
        const dx = enemy.position.x - hitPos.x;
        const dy = enemy.position.y - hitPos.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= proj.splash!) {
          const falloff = 1 - dist / (proj.splash! + 0.01) * 0.4;
          this.damageEnemy(enemy, Math.floor(proj.damage * falloff), proj.color);
        }
      });
      if (tower && tower.level >= 3) {
        primary?.effects.push({ type: 'burn', value: 8, duration: 3 });
      }
    } else if (proj.chain) {
      const hit = new Set<string>();
      let current = primary;
      let chainLeft = proj.chain;
      let dmg = proj.damage;

      while (current && chainLeft > 0) {
        hit.add(current.id);
        this.damageEnemy(current, dmg, proj.color);
        dmg = Math.floor(dmg * 0.7);
        chainLeft--;

        let next: Enemy | undefined;
        let nextDist = Infinity;
        this.enemies.forEach((e) => {
          if (hit.has(e.id)) return;
          const dx = e.position.x - current!.position.x;
          const dy = e.position.y - current!.position.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < 2.5 && d < nextDist) {
            nextDist = d;
            next = e;
          }
        });
        current = next;
      }

      if (tower && tower.level >= 3 && primary) {
        primary.effects.push({ type: 'stun', value: 1, duration: 0.8 });
      }
    } else if (primary) {
      this.damageEnemy(primary, proj.damage, proj.color);
      if (tower?.type === 'ice') {
        const slowVal = tower.level >= 3 ? 1 : tower.level >= 2 ? 0.55 : 0.35;
        const effectType = tower.level >= 3 ? 'freeze' : 'slow';
        primary.effects.push({ type: effectType, value: slowVal, duration: tower.level >= 3 ? 2 : 3 });
      }
      if (tower?.type === 'talisman' && tower.level >= 3) {
        this.enemies.forEach((e) => {
          if (e.id === primary.id) return;
          const dx = e.position.x - primary.position.x;
          const dy = e.position.y - primary.position.y;
          if (Math.sqrt(dx * dx + dy * dy) < 0.8) {
            this.damageEnemy(e, Math.floor(proj.damage * 0.5), proj.color);
          }
        });
      }
    }

    this.spawnParticles({ x: proj.tx, y: proj.ty }, proj.color, 6);
  }

  private damageEnemy(enemy: Enemy, damage: number, color: string) {
    enemy.health -= damage;
    this.addFloatingText(this.gridToPixel(enemy.position), `-${damage}`, color);
    if (enemy.health <= 0) this.killEnemy(enemy);
  }

  private killEnemy(enemy: Enemy) {
    this.onEnemyKilled?.(enemy, enemy.reward);
    this.spawnParticles(this.gridToPixel(enemy.position), '#ffd700', 10);
    this.removeEnemy(enemy.id);
  }

  private removeEnemy(enemyId: string) {
    this.enemies.delete(enemyId);
  }

  render() {
    if (!this.isReady()) return;
    const ctx = this.ctx;
    const cs = this.cellSize;
    const ox = this.offsetX;
    const oy = this.offsetY;

    ctx.clearRect(0, 0, this.W, this.H);

    // 背景渐变
    const bg = ctx.createLinearGradient(0, 0, 0, this.H);
    bg.addColorStop(0, '#141c2b');
    bg.addColorStop(1, '#1e2740');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, this.W, this.H);

    this.renderGrid(ctx, cs, ox, oy);
    this.renderPath(ctx, cs, ox, oy);
    this.renderRangePreviews(ctx, cs, ox, oy);
    this.renderTowers(ctx, cs, ox, oy);
    this.renderEnemies(ctx, cs, ox, oy);
    this.renderProjectiles(ctx);
    this.renderParticles(ctx);
    this.renderFloatingTexts(ctx);
  }

  private renderGrid(ctx: any, cs: number, ox: number, oy: number) {
    for (let row = 0; row < this.gridSize.rows; row++) {
      for (let col = 0; col < this.gridSize.cols; col++) {
        const cell = this.grid[row]?.[col];
        if (!cell) continue;
        const x = ox + col * cs;
        const y = oy + row * cs;

        switch (cell.type) {
          case 'grass':
            ctx.fillStyle = '#2a5a3f';
            break;
          case 'path':
            ctx.fillStyle = '#6b5538';
            break;
          case 'water':
            ctx.fillStyle = '#1a3555';
            break;
          case 'base':
            ctx.fillStyle = '#5a2030';
            break;
          case 'gate':
            ctx.fillStyle = '#3a2855';
            break;
          default:
            ctx.fillStyle = '#1a1a2a';
        }
        ctx.fillRect(x, y, cs, cs);

        ctx.strokeStyle = 'rgba(255,255,255,0.15)';
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, cs - 1, cs - 1);

        if (cell.buildable) {
          ctx.fillStyle = 'rgba(78, 205, 196, 0.18)';
          ctx.fillRect(x, y, cs, cs);
          ctx.strokeStyle = 'rgba(78, 205, 196, 0.35)';
          ctx.lineWidth = 1;
          ctx.strokeRect(x + 1, y + 1, cs - 2, cs - 2);
        }

        if (cell.type === 'gate' && cell.gateMultiplier) {
          ctx.fillStyle = 'rgba(179, 136, 255, 0.35)';
          ctx.fillRect(x + 2, y + 2, cs - 4, cs - 4);
          ctx.fillStyle = '#d4a8ff';
          ctx.font = `bold ${cs * 0.25}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`×${cell.gateMultiplier}`, x + cs / 2, y + cs / 2);
        }

        if (cell.type === 'base') {
          ctx.font = `${cs * 0.55}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('🛏️', x + cs / 2, y + cs / 2);
        }
      }
    }
  }

  private renderPath(ctx: any, cs: number, ox: number, oy: number) {
    if (this.path.length < 2) return;
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(212, 165, 116, 0.6)';
    ctx.lineWidth = cs * 0.3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    this.path.forEach((pt, i) => {
      const x = ox + pt.x * cs + cs / 2;
      const y = oy + pt.y * cs + cs / 2;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    const start = this.path[0];
    ctx.font = `${cs * 0.5}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('⛩️', ox + start.x * cs + cs / 2, oy + start.y * cs + cs / 2 - cs * 0.1);
  }

  private renderRangePreviews(ctx: any, cs: number, ox: number, oy: number) {
    const drawRange = (pos: Point, range: number, color: string) => {
      const cx = ox + pos.x * cs + cs / 2;
      const cy = oy + pos.y * cs + cs / 2;
      ctx.beginPath();
      ctx.arc(cx, cy, range * cs, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = color.replace('0.15', '0.5').replace('0.18', '0.5').replace('0.2', '0.5');
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    };

    if (this.previewPos && this.previewTowerType) {
      const type = getTowerType(this.previewTowerType);
      if (type && this.canBuild(this.previewPos)) {
        drawRange(this.previewPos, type.range, 'rgba(78, 205, 196, 0.2)');
      }
    }

    if (this.selectedTowerId) {
      const tower = this.towers.get(this.selectedTowerId);
      if (tower) drawRange(tower.position, tower.range, 'rgba(255, 215, 0, 0.18)');
    }
  }

  private renderTowers(ctx: any, cs: number, ox: number, oy: number) {
    this.towers.forEach((tower) => {
      const type = getTowerType(tower.type);
      if (!type) return;
      const x = ox + tower.position.x * cs;
      const y = oy + tower.position.y * cs;
      const cx = x + cs / 2;
      const cy = y + cs / 2;

      ctx.fillStyle = tower.gateBonus > 1 ? '#5a3880' : '#3a5070';
      ctx.beginPath();
      ctx.arc(cx, cy, cs * 0.38, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = tower.id === this.selectedTowerId ? '#ffd700' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = tower.id === this.selectedTowerId ? 3 : 1.5;
      ctx.stroke();

      ctx.font = `${cs * 0.42}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(type.emoji, cx, cy - 2);

      ctx.fillStyle = '#fff';
      ctx.font = `bold ${cs * 0.18}px sans-serif`;
      ctx.fillText(`Lv${tower.level}`, cx, y + cs * 0.82);
    });
  }

  private renderEnemies(ctx: any, cs: number, ox: number, oy: number) {
    this.enemies.forEach((enemy) => {
      const config = getEnemyType(enemy.type);
      if (!config) return;
      const px = ox + enemy.position.x * cs + cs / 2;
      const py = oy + enemy.position.y * cs + cs / 2;

      if (enemy.effects.some((e) => e.type === 'freeze')) {
        ctx.fillStyle = 'rgba(127, 219, 255, 0.3)';
        ctx.beginPath();
        ctx.arc(px, py, cs * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.font = `${cs * 0.42}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(config.emoji, px, py);

      const barW = cs * 0.7;
      const barH = cs * 0.1;
      const barX = px - barW / 2;
      const barY = py - cs * 0.38;
      ctx.fillStyle = 'rgba(0,0,0,0.7)';
      ctx.fillRect(barX, barY, barW, barH);
      const pct = enemy.health / enemy.maxHealth;
      ctx.fillStyle = pct > 0.5 ? '#2ecc71' : pct > 0.25 ? '#f39c12' : '#e74c3c';
      ctx.fillRect(barX, barY, barW * pct, barH);
    });
  }

  private renderProjectiles(ctx: any) {
    this.projectiles.forEach((proj) => {
      ctx.beginPath();
      ctx.fillStyle = proj.color;
      ctx.arc(proj.x, proj.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowColor = proj.color;
      ctx.shadowBlur = 8;
      ctx.fill();
      ctx.shadowBlur = 0;
    });
  }

  private spawnParticles(pos: { x: number; y: number }, color: string, count: number) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 20 + Math.random() * 60;
      this.particles.push({
        x: pos.x,
        y: pos.y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 0.4 + Math.random() * 0.3,
        maxLife: 0.7,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  private spawnScreenFlash(color: string) {
    for (let i = 0; i < 20; i++) {
      this.particles.push({
        x: Math.random() * this.W,
        y: Math.random() * this.H,
        vx: 0,
        vy: -30 - Math.random() * 50,
        life: 0.5,
        maxLife: 0.5,
        color,
        size: 3,
      });
    }
  }

  private updateParticles(dt: number) {
    this.particles = this.particles.filter((p) => {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      return p.life > 0;
    });
  }

  private addFloatingText(pos: { x: number; y: number }, text: string, color: string) {
    this.floatingTexts.push({ x: pos.x, y: pos.y, text, life: 0.8, color });
  }

  private updateFloatingTexts(dt: number) {
    this.floatingTexts = this.floatingTexts.filter((t) => {
      t.life -= dt;
      t.y -= 30 * dt;
      return t.life > 0;
    });
  }

  private renderParticles(ctx: any) {
    this.particles.forEach((p) => {
      ctx.globalAlpha = p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  private renderFloatingTexts(ctx: any) {
    this.floatingTexts.forEach((t) => {
      ctx.globalAlpha = t.life / 0.8;
      ctx.fillStyle = t.color;
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t.text, t.x, t.y);
    });
    ctx.globalAlpha = 1;
  }

  gridToPixel(pos: Point) {
    return {
      x: this.offsetX + pos.x * this.cellSize + this.cellSize / 2,
      y: this.offsetY + pos.y * this.cellSize + this.cellSize / 2,
    };
  }

  pixelToGrid(pos: { x: number; y: number }): Point {
    return {
      x: (pos.x - this.offsetX) / this.cellSize,
      y: (pos.y - this.offsetY) / this.cellSize,
    };
  }

  getGridPosition(x: number, y: number): Point | null {
    const col = Math.floor((x - this.offsetX) / this.cellSize);
    const row = Math.floor((y - this.offsetY) / this.cellSize);
    if (row < 0 || row >= this.gridSize.rows || col < 0 || col >= this.gridSize.cols) return null;
    return { x: col, y: row };
  }

  canBuild(position: Point): boolean {
    const cell = this.grid[position.y]?.[position.x];
    if (!cell?.buildable) return false;
    return !Array.from(this.towers.values()).some(
      (t) => t.position.x === position.x && t.position.y === position.y
    );
  }

  getTowerAt(position: Point): Tower | undefined {
    return Array.from(this.towers.values()).find(
      (t) => t.position.x === position.x && t.position.y === position.y
    );
  }

  getTowerById(id: string) {
    return this.towers.get(id);
  }

  isWaveActive() {
    return this.waveActive;
  }

  getTowersPlaced() {
    return this.towersPlaced;
  }

  getGameTime() {
    return this.gameTimeSec;
  }

  start() {
    if (!this.isReady()) return false;
    this.running = true;
    this.lastTs = performance.now();
    this.loop();
    return true;
  }

  private loop() {
    if (!this.running) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastTs) / 1000, 0.05);
    this.lastTs = now;
    this.update(dt);
    this.render();
    const raf =
      this.canvasNode?.requestAnimationFrame?.bind(this.canvasNode) ??
      (typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame : null);
    if (raf) raf(() => this.loop());
  }

  pause() {
    this.running = false;
  }

  resume() {
    if (!this.running) {
      this.running = true;
      this.lastTs = performance.now();
      this.loop();
    }
  }

  destroy() {
    this.running = false;
    this.towers.clear();
    this.enemies.clear();
    this.projectiles.clear();
  }
}

export const gameEngine = new GameEngine();
