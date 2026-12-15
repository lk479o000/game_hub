import type { GameBase, GameState } from './types';

// 地鼠类型
type MoleType = 'normal' | 'golden' | 'bomb';

// 地鼠状态
type MoleState = 'hidden' | 'rising' | 'up' | 'falling' | 'hit' | 'miss';

// 单个地鼠
interface Mole {
  row: number;
  col: number;
  type: MoleType;
  state: MoleState;
  progress: number; // 0~1 动画进度
  upDuration: number; // 地鼠停留时间(ms)
  upTimer: number; // 已停留时间(ms)
}

// 粒子效果
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  type: 'star' | 'sparkle' | 'laugh';
}

// 打地鼠游戏
export class WhackGame implements GameBase {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  // 游戏状态
  private score = 0;
  private highScore = 0;
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private timeLeft = 60; // 秒
  private combo = 0;
  private level = 1;

  // 地鼠
  private moles: Mole[] = [];
  private lastSpawnTime = 0;
  private spawnInterval = 1500; // 初始生成间隔(ms)

  // 粒子
  private particles: Particle[] = [];

  // 动画
  private animFrameId: number | null = null;
  private lastTime = 0;
  private gameOverCallback: ((score: number) => void) | null = null;

  // 画布尺寸
  private canvasWidth = 0;
  private canvasHeight = 0;
  private dpr = 1;

  // 事件绑定引用
  private boundHandleClick: ((e: MouseEvent) => void) | null = null;
  private boundHandleTouch: ((e: TouchEvent) => void) | null = null;
  private boundResize = () => this.resizeCanvas();

  // 计时器
  private timerInterval: ReturnType<typeof setInterval> | null = null;

  // 开局 3-2-1 引导倒计时
  private countdown = 0;
  private countdownInterval: ReturnType<typeof setInterval> | null = null;

  init(container: HTMLElement): void {
    this.container = container;
    this.dpr = window.devicePixelRatio || 1;

    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    canvas.style.cursor = 'url("data:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\' width=\'32\' height=\'32\' viewBox=\'0 0 32 32\'><text y=\'24\' font-size=\'24\'>🔨</text></svg>") 8 8, pointer';
    container.appendChild(canvas);
    this.canvas = canvas;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    this.ctx = ctx;

    this.resizeCanvas();
    window.addEventListener('resize', this.boundResize);
    this.bindInput();

    // 读取最高分
    try {
      this.highScore = parseInt(localStorage.getItem('whack_best') || '0', 10);
    } catch {
      this.highScore = 0;
    }
  }

  start(): void {
    this.score = 0;
    this.combo = 0;
    this.timeLeft = 60;
    this.level = 1;
    this.moles = [];
    this.particles = [];
    this.spawnInterval = 1500;
    this.lastSpawnTime = 0;
    this.isPlaying = true;
    this.isPaused = false;
    this.isGameOver = false;

    try {
      this.highScore = parseInt(localStorage.getItem('whack_best') || '0', 10);
    } catch {
      this.highScore = 0;
    }

    // 先停掉旧计时器
    if (this.timerInterval) { clearInterval(this.timerInterval); this.timerInterval = null; }
    if (this.countdownInterval) { clearInterval(this.countdownInterval); this.countdownInterval = null; }

    // 3-2-1 引导倒计时后再正式开始 60s 计时
    this.countdown = 3;
    this.countdownInterval = setInterval(() => {
      if (this.isPaused) return;
      this.countdown--;
      if (this.countdown <= 0) {
        if (this.countdownInterval) { clearInterval(this.countdownInterval); this.countdownInterval = null; }
        this.startMainTimer();
      }
    }, 1000);

    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
    }
    this.lastTime = performance.now();
    this.gameLoop();
  }

  private startMainTimer(): void {
    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      if (!this.isPaused && this.isPlaying) {
        this.timeLeft--;
        // 每15秒升一级，加快速度
        if (this.timeLeft % 15 === 0 && this.timeLeft < 60) {
          this.level++;
          this.spawnInterval = Math.max(500, 1500 - (this.level - 1) * 200);
        }
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this.endGame();
        }
      }
    }, 1000);
  }

  pause(): void {
    if (!this.isPlaying || this.isGameOver) return;
    this.isPaused = true;
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  resume(): void {
    if (!this.isPaused) return;
    this.isPaused = false;
    this.lastTime = performance.now();
    this.gameLoop();
  }

  destroy(): void {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = null;
    }
    this.unbindInput();
    window.removeEventListener('resize', this.boundResize);
    if (this.canvas && this.container) {
      this.container.removeChild(this.canvas);
    }
    this.canvas = null;
    this.ctx = null;
    this.container = null;
  }

  getScore(): number {
    return this.score;
  }

  getState(): GameState {
    return {
      score: this.score,
      level: this.level,
      isPlaying: this.isPlaying,
      isPaused: this.isPaused,
      isGameOver: this.isGameOver,
      highScore: this.highScore,
    };
  }

  onGameOver(callback: (score: number) => void): void {
    this.gameOverCallback = callback;
  }

  // ========== 私有方法 ==========

  private resizeCanvas(): void {
    if (!this.canvas || !this.container) return;
    const rect = this.container.getBoundingClientRect();
    this.canvasWidth = rect.width;
    this.canvasHeight = rect.height;
    this.canvas.width = rect.width * this.dpr;
    this.canvas.height = rect.height * this.dpr;
    if (this.ctx) {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
  }

  private bindInput(): void {
    this.boundHandleClick = (e: MouseEvent) => this.handleHit(e.offsetX, e.offsetY);
    this.boundHandleTouch = (e: TouchEvent) => {
      e.preventDefault();
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      for (let i = 0; i < e.changedTouches.length; i++) {
        const touch = e.changedTouches[i];
        const x = touch.clientX - rect.left;
        const y = touch.clientY - rect.top;
        this.handleHit(x, y);
      }
    };

    this.canvas?.addEventListener('click', this.boundHandleClick);
    this.canvas?.addEventListener('touchstart', this.boundHandleTouch, { passive: false });
  }

  private unbindInput(): void {
    if (this.boundHandleClick) {
      this.canvas?.removeEventListener('click', this.boundHandleClick);
    }
    if (this.boundHandleTouch) {
      this.canvas?.removeEventListener('touchstart', this.boundHandleTouch);
    }
  }

  private handleHit(x: number, y: number): void {
    if (!this.isPlaying || this.isPaused || this.isGameOver) return;

    const grid = this.getGridMetrics();
    let hitAny = false;

    for (const mole of this.moles) {
      if (mole.state !== 'up' && mole.state !== 'rising') continue;

      const pos = this.getMolePosition(mole, grid);
      const moleRadius = grid.holeRadius * 0.7;
      const dx = x - pos.x;
      const dy = y - (pos.y - mole.progress * grid.holeRadius * 0.8);
      if (dx * dx + dy * dy < moleRadius * moleRadius) {
        this.whackMole(mole, pos);
        hitAny = true;
        break;
      }
    }

    if (!hitAny) {
      // 点击空白处，连击中断
      this.combo = 0;
    }
  }

  private whackMole(mole: Mole, pos: { x: number; y: number }): void {
    const grid = this.getGridMetrics();
    const moleY = pos.y - mole.progress * grid.holeRadius * 0.8;

    if (mole.type === 'bomb') {
      // 炸弹：扣分
      this.score = Math.max(0, this.score - 20);
      this.combo = 0;
      mole.state = 'hit';
      mole.progress = 1;
      // 爆炸粒子
      this.spawnExplosion(pos.x, moleY);
    } else {
      // 正常/金色地鼠：加分
      const basePoints = mole.type === 'golden' ? 30 : 10;
      this.combo++;
      const multiplier = Math.min(this.combo, 5);
      this.score += basePoints * multiplier;
      mole.state = 'hit';
      mole.progress = 1;
      // 星星粒子
      this.spawnStars(pos.x, moleY, mole.type === 'golden' ? '#ffd700' : '#fbbf24');
    }
  }

  private spawnStars(x: number, y: number, color: string): void {
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.5;
      const speed = 1.5 + Math.random() * 2;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 1,
        life: 1,
        maxLife: 1,
        color,
        size: 3 + Math.random() * 3,
        type: 'star',
      });
    }
  }

  private spawnExplosion(x: number, y: number): void {
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.3;
      const speed = 2 + Math.random() * 3;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 1,
        color: i % 2 === 0 ? '#ef4444' : '#1f2937',
        size: 2 + Math.random() * 4,
        type: 'sparkle',
      });
    }
  }

  private spawnLaugh(x: number, y: number): void {
    for (let i = 0; i < 3; i++) {
      this.particles.push({
        x: x + (i - 1) * 12,
        y: y - 10,
        vx: (i - 1) * 0.3,
        vy: -1.5,
        life: 1,
        maxLife: 1,
        color: '#fbbf24',
        size: 10,
        type: 'laugh',
      });
    }
  }

  private getGridMetrics() {
    const w = this.canvasWidth;
    const h = this.canvasHeight;
    const padding = 40;
    const headerHeight = 50;

    const gridW = w - padding * 2;
    const gridH = h - headerHeight - padding * 2;
    const cellW = gridW / 3;
    const cellH = gridH / 3;
    const holeRadius = Math.min(cellW, cellH) * 0.32;

    return { padding, headerHeight, gridW, gridH, cellW, cellH, holeRadius };
  }

  private getMolePosition(mole: Mole, grid: ReturnType<typeof this.getGridMetrics>) {
    return {
      x: grid.padding + grid.cellW * mole.col + grid.cellW / 2,
      y: grid.headerHeight + grid.padding + grid.cellH * mole.row + grid.cellH / 2 + grid.holeRadius * 0.3,
    };
  }

  private update(dt: number): void {
    if (!this.isPlaying || this.isPaused) return;
    if (this.countdown > 0) return;

    const now = performance.now();

    // 生成地鼠
    if (now - this.lastSpawnTime > this.spawnInterval) {
      this.spawnMole();
      this.lastSpawnTime = now;
    }

    // 更新地鼠
    for (const mole of this.moles) {
      switch (mole.state) {
        case 'rising':
          mole.progress += dt * 4;
          if (mole.progress >= 1) {
            mole.progress = 1;
            mole.state = 'up';
            mole.upTimer = 0;
          }
          break;
        case 'up':
          mole.upTimer += dt * 1000;
          if (mole.upTimer >= mole.upDuration) {
            mole.state = 'miss';
            this.combo = 0;
            // 嘲笑粒子
            const grid = this.getGridMetrics();
            const pos = this.getMolePosition(mole, grid);
            this.spawnLaugh(pos.x, pos.y - grid.holeRadius * 0.8);
          }
          break;
        case 'falling':
        case 'miss':
          mole.progress -= dt * 3;
          if (mole.progress <= 0) {
            mole.state = 'hidden';
            mole.progress = 0;
          }
          break;
        case 'hit':
          mole.progress -= dt * 5;
          if (mole.progress <= 0) {
            mole.state = 'hidden';
            mole.progress = 0;
          }
          break;
      }
    }

    // 更新粒子
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.05; // 重力
      p.life -= dt * 2;
    }
    this.particles = this.particles.filter(p => p.life > 0);
  }

  private spawnMole(): void {
    // 找空闲洞
    const occupied = new Set(this.moles.filter(m => m.state !== 'hidden').map(m => `${m.row},${m.col}`));
    const free: { row: number; col: number }[] = [];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        if (!occupied.has(`${r},${c}`)) free.push({ row: r, col: c });
      }
    }
    if (free.length === 0) return;

    const slot = free[Math.floor(Math.random() * free.length)];

    // 决定地鼠类型
    const rand = Math.random();
    let type: MoleType = 'normal';
    if (rand < 0.1) type = 'bomb';
    else if (rand < 0.25) type = 'golden';

    // 停留时间随等级减少
    const upDuration = Math.max(600, 1800 - (this.level - 1) * 250);

    // 复用或新建
    let mole = this.moles.find(m => m.row === slot.row && m.col === slot.col);
    if (mole) {
      mole.type = type;
      mole.state = 'rising';
      mole.progress = 0;
      mole.upDuration = upDuration;
      mole.upTimer = 0;
    } else {
      mole = { row: slot.row, col: slot.col, type, state: 'rising', progress: 0, upDuration, upTimer: 0 };
      this.moles.push(mole);
    }
  }

  private endGame(): void {
    this.isPlaying = false;
    this.isGameOver = true;
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    // 更新最高分
    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        localStorage.setItem('whack_best', String(this.highScore));
      } catch {
        // 忽略存储错误
      }
    }
    if (this.gameOverCallback) {
      this.gameOverCallback(this.score);
    }
  }

  private render(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const w = this.canvasWidth;
    const h = this.canvasHeight;

    // 背景
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    const grid = this.getGridMetrics();

    // 绘制草地纹理背景
    this.drawFieldBackground(ctx, w, h, grid);

    // 绘制洞和地鼠
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        const mole = this.moles.find(m => m.row === r && m.col === c);
        this.drawHole(ctx, r, c, grid, mole);
      }
    }

    // 绘制粒子
    this.drawParticles(ctx);

    // 绘制 HUD
    this.drawHUD(ctx, w);

    // 开局 3-2-1 引导
    if (this.isPlaying && this.countdown > 0) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
      ctx.fillRect(0, 0, w, h);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 96px Arial, sans-serif';
      ctx.fillText(String(this.countdown), w / 2, h / 2);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 20px Arial, sans-serif';
      ctx.fillText('准备开始…', w / 2, h / 2 + 80);
    }

    // 游戏结束画面
    if (this.isGameOver) {
      this.drawGameOver(ctx, w, h);
    }
  }

  private drawFieldBackground(ctx: CanvasRenderingContext2D, w: number, h: number, grid: ReturnType<typeof this.getGridMetrics>): void {
    // 草地区域
    const fieldY = grid.headerHeight;
    const fieldH = h - fieldY;

    // 深绿色草地渐变
    const grad = ctx.createLinearGradient(0, fieldY, 0, h);
    grad.addColorStop(0, '#1a3a1a');
    grad.addColorStop(1, '#0d260d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, fieldY, w, fieldH);

    // 草地纹理点
    ctx.fillStyle = 'rgba(34, 80, 34, 0.4)';
    for (let i = 0; i < 40; i++) {
      const gx = (i * 97 + 13) % w;
      const gy = fieldY + ((i * 73 + 29) % fieldH);
      ctx.beginPath();
      ctx.arc(gx, gy, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawHole(ctx: CanvasRenderingContext2D, row: number, col: number, grid: ReturnType<typeof this.getGridMetrics>, mole?: Mole): void {
    const x = grid.padding + grid.cellW * col + grid.cellW / 2;
    const y = grid.headerHeight + grid.padding + grid.cellH * row + grid.cellH / 2 + grid.holeRadius * 0.3;
    const r = grid.holeRadius;

    // 洞口阴影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.ellipse(x, y + 4, r * 1.1, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();

    // 洞口（深色椭圆）
    ctx.fillStyle = '#0a0a0a';
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // 洞口边缘高光
    ctx.strokeStyle = 'rgba(100, 70, 40, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y, r, r * 0.4, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 绘制地鼠
    if (mole && mole.state !== 'hidden') {
      this.drawMole(ctx, x, y, r, mole);
    }
  }

  private drawMole(ctx: CanvasRenderingContext2D, x: number, holeY: number, holeRadius: number, mole: Mole): void {
    const riseHeight = holeRadius * 0.8;
    const moleY = holeY - mole.progress * riseHeight;
    const moleR = holeRadius * 0.55;

    ctx.save();

    // 裁剪区域：地鼠不能超出洞口下方
    ctx.beginPath();
    ctx.rect(x - holeRadius * 1.5, 0, holeRadius * 3, holeY + holeRadius * 0.1);
    ctx.clip();

    // 地鼠身体
    const bodyColor = this.getMoleColor(mole.type);
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.ellipse(x, moleY, moleR, moleR * 1.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // 身体描边
    ctx.strokeStyle = this.getMoleBorderColor(mole.type);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, moleY, moleR, moleR * 1.1, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 肚子（浅色）
    if (mole.type !== 'bomb') {
      ctx.fillStyle = mole.type === 'golden' ? '#fff3b0' : '#d4a574';
      ctx.beginPath();
      ctx.ellipse(x, moleY + moleR * 0.2, moleR * 0.55, moleR * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 炸弹特殊绘制
    if (mole.type === 'bomb') {
      // 引线
      ctx.strokeStyle = '#a0a0a0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, moleY - moleR * 1.1);
      ctx.quadraticCurveTo(x + 8, moleY - moleR * 1.6, x + 4, moleY - moleR * 1.8);
      ctx.stroke();
      // 火花
      const sparkAlpha = 0.5 + Math.sin(Date.now() / 100) * 0.5;
      ctx.fillStyle = `rgba(255, 160, 0, ${sparkAlpha})`;
      ctx.beginPath();
      ctx.arc(x + 4, moleY - moleR * 1.8, 3, 0, Math.PI * 2);
      ctx.fill();
      // 骷髅标记
      ctx.fillStyle = '#ffffff';
      ctx.font = `${moleR * 0.7}px Arial`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('💀', x, moleY + moleR * 0.1);
    } else {
      // 眼睛
      const eyeOffsetX = moleR * 0.3;
      const eyeY = moleY - moleR * 0.2;

      if (mole.state === 'hit') {
        // 被打中：X 眼
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        const xSize = 4;
        // 左眼 X
        ctx.beginPath();
        ctx.moveTo(x - eyeOffsetX - xSize, eyeY - xSize);
        ctx.lineTo(x - eyeOffsetX + xSize, eyeY + xSize);
        ctx.moveTo(x - eyeOffsetX + xSize, eyeY - xSize);
        ctx.lineTo(x - eyeOffsetX - xSize, eyeY + xSize);
        ctx.stroke();
        // 右眼 X
        ctx.beginPath();
        ctx.moveTo(x + eyeOffsetX - xSize, eyeY - xSize);
        ctx.lineTo(x + eyeOffsetX + xSize, eyeY + xSize);
        ctx.moveTo(x + eyeOffsetX + xSize, eyeY - xSize);
        ctx.lineTo(x + eyeOffsetX - xSize, eyeY + xSize);
        ctx.stroke();
      } else if (mole.state === 'miss') {
        // 嘲笑：眯眼
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x - eyeOffsetX, eyeY, 4, Math.PI, 0);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + eyeOffsetX, eyeY, 4, Math.PI, 0);
        ctx.stroke();
      } else {
        // 正常眼睛
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(x - eyeOffsetX, eyeY, moleR * 0.18, moleR * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x + eyeOffsetX, eyeY, moleR * 0.18, moleR * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
        // 瞳孔
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.arc(x - eyeOffsetX + 1, eyeY, moleR * 0.09, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + eyeOffsetX + 1, eyeY, moleR * 0.09, 0, Math.PI * 2);
        ctx.fill();
      }

      // 鼻子
      ctx.fillStyle = mole.type === 'golden' ? '#cc9900' : '#8b5e3c';
      ctx.beginPath();
      ctx.ellipse(x, moleY + moleR * 0.05, moleR * 0.12, moleR * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();

      // 嘴巴
      if (mole.state === 'miss') {
        // 嘲笑嘴
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, moleY + moleR * 0.15, moleR * 0.2, 0, Math.PI);
        ctx.stroke();
      } else if (mole.state === 'hit') {
        // 被打嘴巴
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x - moleR * 0.15, moleY + moleR * 0.2);
        ctx.lineTo(x + moleR * 0.15, moleY + moleR * 0.2);
        ctx.stroke();
      } else {
        // 正常微笑
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, moleY + moleR * 0.05, moleR * 0.15, 0.1 * Math.PI, 0.9 * Math.PI);
        ctx.stroke();
      }

      // 金色地鼠：皇冠
      if (mole.type === 'golden') {
        ctx.fillStyle = '#ffd700';
        ctx.beginPath();
        const crownY = moleY - moleR * 1.05;
        const crownW = moleR * 0.6;
        ctx.moveTo(x - crownW, crownY);
        ctx.lineTo(x - crownW, crownY - moleR * 0.35);
        ctx.lineTo(x - crownW * 0.5, crownY - moleR * 0.15);
        ctx.lineTo(x, crownY - moleR * 0.45);
        ctx.lineTo(x + crownW * 0.5, crownY - moleR * 0.15);
        ctx.lineTo(x + crownW, crownY - moleR * 0.35);
        ctx.lineTo(x + crownW, crownY);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#b8860b';
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      // 腮红
      if (mole.state !== 'hit') {
        ctx.fillStyle = 'rgba(255, 150, 150, 0.3)';
        ctx.beginPath();
        ctx.ellipse(x - moleR * 0.55, moleY + moleR * 0.1, moleR * 0.12, moleR * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(x + moleR * 0.55, moleY + moleR * 0.1, moleR * 0.12, moleR * 0.08, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private getMoleColor(type: MoleType): string {
    switch (type) {
      case 'normal': return '#8b6914';
      case 'golden': return '#ffd700';
      case 'bomb': return '#dc2626';
    }
  }

  private getMoleBorderColor(type: MoleType): string {
    switch (type) {
      case 'normal': return '#6b4c10';
      case 'golden': return '#b8860b';
      case 'bomb': return '#7f1d1d';
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = alpha;

      if (p.type === 'star') {
        this.drawStar(ctx, p.x, p.y, p.size, p.color);
      } else if (p.type === 'sparkle') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.type === 'laugh') {
        ctx.fillStyle = p.color;
        ctx.font = `bold ${p.size}px Arial`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('😂', p.x, p.y);
      }
    }
    ctx.globalAlpha = 1;
  }

  private drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string): void {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const angle = (i * 4 * Math.PI) / 5 - Math.PI / 2;
      const r = i === 0 ? size : size;
      const method = i === 0 ? 'moveTo' : 'lineTo';
      ctx[method](x + Math.cos(angle) * r, y + Math.sin(angle) * r);
      const innerAngle = angle + (2 * Math.PI) / 10;
      ctx.lineTo(x + Math.cos(innerAngle) * r * 0.4, y + Math.sin(innerAngle) * r * 0.4);
    }
    ctx.closePath();
    ctx.fill();
  }

  private drawHUD(ctx: CanvasRenderingContext2D, w: number): void {
    // HUD 背景
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.fillRect(0, 0, w, 44);
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, 44);
    ctx.lineTo(w, 44);
    ctx.stroke();

    ctx.textBaseline = 'middle';
    const cy = 22;

    // 分数
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('分数', 12, cy - 8);
    ctx.fillStyle = '#f1f5f9';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillText(String(this.score), 12, cy + 10);

    // 时间
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = this.timeLeft <= 10 ? '#ef4444' : '#94a3b8';
    ctx.fillText('时间', w / 2, cy - 8);
    ctx.fillStyle = this.timeLeft <= 10 ? '#ef4444' : '#f1f5f9';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillText(`${this.timeLeft}s`, w / 2, cy + 10);

    // 连击
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillStyle = this.combo >= 3 ? '#fbbf24' : '#94a3b8';
    ctx.fillText('连击', w - 12, cy - 8);
    ctx.fillStyle = this.combo >= 3 ? '#fbbf24' : '#f1f5f9';
    ctx.font = 'bold 18px Arial, sans-serif';
    const comboText = this.combo > 0 ? `x${Math.min(this.combo, 5)}` : '-';
    ctx.fillText(comboText, w - 12, cy + 10);
  }

  private drawGameOver(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // 半透明遮罩
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(0, 0, w, h);

    // 面板
    const panelW = Math.min(280, w * 0.8);
    const panelH = 200;
    const px = (w - panelW) / 2;
    const py = (h - panelH) / 2;

    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    this.roundRect(ctx, px, py, panelW, panelH, 12);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 标题
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.fillStyle = '#f87171';
    ctx.fillText('游戏结束', w / 2, py + 40);

    // 分数
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillStyle = '#f1f5f9';
    ctx.fillText(`得分: ${this.score}`, w / 2, py + 85);

    // 最高分
    ctx.font = '16px Arial, sans-serif';
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`最高分: ${this.highScore}`, w / 2, py + 120);

    // 提示
    ctx.font = '14px Arial, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText('点击下方“再来一局”重新开始', w / 2, py + 165);
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  private gameLoop(): void {
    if (this.isPaused) return;

    const now = performance.now();
    const dt = Math.min((now - this.lastTime) / 1000, 0.1); // 限制最大 dt
    this.lastTime = now;

    this.update(dt);
    this.render();

    this.animFrameId = requestAnimationFrame(() => this.gameLoop());
  }
}
