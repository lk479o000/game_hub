import type { GameBase, GameState } from './types';

// 方向类型
type Direction = 'up' | 'down' | 'left' | 'right';

// 坐标点
interface Point {
  x: number;
  y: number;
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
}

export class SnakeGame implements GameBase {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private snake: Point[] = [];
  private food: Point = { x: 0, y: 0 };
  private direction: Direction = 'right';
  private nextDirection: Direction = 'right';
  private score = 0;
  private level = 1;
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private moveTimer: ReturnType<typeof setInterval> | null = null;
  private animFrameId: number | null = null;
  private gameOverCallback: ((score: number) => void) | null = null;
  private gridSize = 20;
  private cols = 0;
  private rows = 0;
  private particles: Particle[] = [];
  private highScore = 0;
  private dpr = 1;

  // 触摸相关状态
  private touchStartX = 0;
  private touchStartY = 0;
  private boundKeyDown: ((e: KeyboardEvent) => void) | null = null;
  private boundTouchStart: ((e: TouchEvent) => void) | null = null;
  private boundTouchEnd: ((e: TouchEvent) => void) | null = null;
  private boundResize: (() => void) | null = null;

  init(container: HTMLElement): void {
    this.container = container;
    this.dpr = window.devicePixelRatio || 1;

    // 创建画布
    this.canvas = document.createElement('canvas');
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.borderRadius = '8px';
    container.innerHTML = '';
    container.appendChild(this.canvas);

    this.ctx = this.canvas.getContext('2d');
    if (!this.ctx) return;

    // 计算网格尺寸
    this.resizeCanvas();

    // 绑定事件
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundTouchStart = this.handleTouchStart.bind(this);
    this.boundTouchEnd = this.handleTouchEnd.bind(this);
    this.boundResize = this.resizeCanvas.bind(this);

    window.addEventListener('keydown', this.boundKeyDown);
    this.canvas.addEventListener('touchstart', this.boundTouchStart, { passive: false });
    this.canvas.addEventListener('touchend', this.boundTouchEnd, { passive: false });
    window.addEventListener('resize', this.boundResize);

    // 绘制初始状态
    this.drawInitialScreen();
  }

  start(): void {
    // 重置游戏状态
    this.score = 0;
    this.level = 1;
    this.isPlaying = true;
    this.isPaused = false;
    this.isGameOver = false;
    this.direction = 'right';
    this.nextDirection = 'right';
    this.particles = [];

    // 初始化蛇（从中间开始，长度3）
    const startX = Math.floor(this.cols / 2);
    const startY = Math.floor(this.rows / 2);
    this.snake = [
      { x: startX, y: startY },
      { x: startX - 1, y: startY },
      { x: startX - 2, y: startY },
    ];

    // 生成食物
    this.spawnFood();

    // 启动移动定时器
    this.startMoveTimer();

    // 启动渲染循环
    this.startRenderLoop();
  }

  pause(): void {
    if (!this.isPlaying || this.isGameOver) return;
    this.isPaused = true;
    this.stopMoveTimer();
  }

  resume(): void {
    if (!this.isPlaying || this.isGameOver || !this.isPaused) return;
    this.isPaused = false;
    this.startMoveTimer();
  }

  destroy(): void {
    this.isPlaying = false;
    this.stopMoveTimer();
    this.stopRenderLoop();

    // 移除事件监听
    if (this.boundKeyDown) window.removeEventListener('keydown', this.boundKeyDown);
    if (this.boundTouchStart && this.canvas) {
      this.canvas.removeEventListener('touchstart', this.boundTouchStart);
    }
    if (this.boundTouchEnd && this.canvas) {
      this.canvas.removeEventListener('touchend', this.boundTouchEnd);
    }
    if (this.boundResize) window.removeEventListener('resize', this.boundResize);

    // 清理容器
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.canvas = null;
    this.ctx = null;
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
    const w = rect.width;
    const h = rect.height;

    this.canvas.width = w * this.dpr;
    this.canvas.height = h * this.dpr;

    this.cols = Math.floor(w / this.gridSize);
    this.rows = Math.floor(h / this.gridSize);

    // 如果正在游戏中，需要重新渲染
    if (this.isPlaying) {
      this.render();
    } else {
      this.drawInitialScreen();
    }
  }

  private drawInitialScreen(): void {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // 背景
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, w, h);

    // 绘制网格线
    this.drawGrid(ctx, w, h);

    // 提示文字
    ctx.fillStyle = '#94a3b8';
    ctx.font = `${16 * this.dpr}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('按开始按钮开始游戏', w / 2, h / 2);
  }

  private drawGrid(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.03)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= this.cols; x++) {
      ctx.beginPath();
      ctx.moveTo(x * this.gridSize * this.dpr, 0);
      ctx.lineTo(x * this.gridSize * this.dpr, h);
      ctx.stroke();
    }
    for (let y = 0; y <= this.rows; y++) {
      ctx.beginPath();
      ctx.moveTo(0, y * this.gridSize * this.dpr);
      ctx.lineTo(w, y * this.gridSize * this.dpr);
      ctx.stroke();
    }
  }

  private startMoveTimer(): void {
    this.stopMoveTimer();
    this.moveTimer = setInterval(() => this.move(), this.getSpeed());
  }

  private stopMoveTimer(): void {
    if (this.moveTimer !== null) {
      clearInterval(this.moveTimer);
      this.moveTimer = null;
    }
  }

  private startRenderLoop(): void {
    this.stopRenderLoop();
    const loop = () => {
      this.render();
      this.animFrameId = requestAnimationFrame(loop);
    };
    this.animFrameId = requestAnimationFrame(loop);
  }

  private stopRenderLoop(): void {
    if (this.animFrameId !== null) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
  }

  private move(): void {
    if (!this.isPlaying || this.isPaused || this.isGameOver) return;

    // 应用方向
    this.direction = this.nextDirection;

    // 计算新头部位置
    const head = this.snake[0];
    const newHead = { ...head };

    switch (this.direction) {
      case 'up': newHead.y -= 1; break;
      case 'down': newHead.y += 1; break;
      case 'left': newHead.x -= 1; break;
      case 'right': newHead.x += 1; break;
    }

    // 检查墙壁碰撞
    if (newHead.x < 0 || newHead.x >= this.cols || newHead.y < 0 || newHead.y >= this.rows) {
      this.endGame();
      return;
    }

    // 检查自身碰撞（非进食帧蛇尾会移走，排除末段）
    const willGrow = newHead.x === this.food.x && newHead.y === this.food.y;
    const checkLength = willGrow ? this.snake.length : this.snake.length - 1;
    for (let i = 0; i < checkLength; i++) {
      if (this.snake[i].x === newHead.x && this.snake[i].y === newHead.y) {
        this.endGame();
        return;
      }
    }

    // 移动蛇
    this.snake.unshift(newHead);

    // 检查是否吃到食物
    if (newHead.x === this.food.x && newHead.y === this.food.y) {
      this.score += 10;
      this.level = Math.floor(this.score / 50) + 1;
      // 生成粒子效果
      this.spawnParticles(this.food.x, this.food.y);
      // 生成新食物
      this.spawnFood();
      // 更新速度
      this.startMoveTimer();
    } else {
      // 没吃到食物，移除尾部
      this.snake.pop();
    }
  }

  private render(): void {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const gs = this.gridSize * this.dpr;

    // 清空画布
    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, w, h);

    // 绘制网格线
    this.drawGrid(ctx, w, h);

    // 绘制食物（带发光效果）
    this.renderFood(ctx, gs);

    // 绘制蛇
    this.renderSnake(ctx, gs);

    // 更新和绘制粒子
    this.updateAndRenderParticles(ctx);

    // 游戏结束遮罩
    if (this.isGameOver) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ef4444';
      ctx.font = `bold ${28 * this.dpr}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('游戏结束', w / 2, h / 2 - 20 * this.dpr);
      ctx.fillStyle = '#f9f6f2';
      ctx.font = `${18 * this.dpr}px system-ui, sans-serif`;
      ctx.fillText(`得分: ${this.score}`, w / 2, h / 2 + 20 * this.dpr);
    }

    // 暂停遮罩
    if (this.isPaused && !this.isGameOver) {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f9f6f2';
      ctx.font = `bold ${24 * this.dpr}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('已暂停', w / 2, h / 2);
    }
  }

  private renderFood(ctx: CanvasRenderingContext2D, gs: number): void {
    const fx = this.food.x * gs + gs / 2;
    const fy = this.food.y * gs + gs / 2;
    const radius = gs * 0.35;

    // 发光效果
    ctx.save();
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 15 * this.dpr;
    ctx.beginPath();
    ctx.arc(fx, fy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
    ctx.restore();

    // 食物本体
    ctx.beginPath();
    ctx.arc(fx, fy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#ef4444';
    ctx.fill();
  }

  private renderSnake(ctx: CanvasRenderingContext2D, gs: number): void {
    const len = this.snake.length;
    for (let i = len - 1; i >= 0; i--) {
      const seg = this.snake[i];
      const x = seg.x * gs;
      const y = seg.y * gs;
      const ratio = i / Math.max(len - 1, 1); // 0=头部, 1=尾部

      // 渐变颜色：头部 #4ade80，尾部 #166534
      const r = Math.round(74 + (22 - 74) * ratio);
      const g = Math.round(222 + (101 - 222) * ratio);
      const b = Math.round(128 + (52 - 128) * ratio);
      ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;

      if (i === 0) {
        // 蛇头稍大，带圆角
        const headSize = gs * 0.95;
        const offset = (gs - headSize) / 2;
        const cornerRadius = gs * 0.2;
        this.roundRect(ctx, x + offset, y + offset, headSize, headSize, cornerRadius);
        ctx.fill();

        // 绘制眼睛
        this.renderEyes(ctx, x, y, gs);
      } else {
        // 蛇身
        const bodySize = gs * 0.85;
        const offset = (gs - bodySize) / 2;
        const cornerRadius = gs * 0.15;
        this.roundRect(ctx, x + offset, y + offset, bodySize, bodySize, cornerRadius);
        ctx.fill();
      }
    }
  }

  private renderEyes(ctx: CanvasRenderingContext2D, x: number, y: number, gs: number): void {
    const eyeRadius = gs * 0.08;
    const pupilRadius = gs * 0.04;
    let eye1x: number, eye1y: number, eye2x: number, eye2y: number;

    const cx = x + gs / 2;
    const cy = y + gs / 2;
    const eyeOffset = gs * 0.2;
    const eyeForward = gs * 0.15;

    switch (this.direction) {
      case 'right':
        eye1x = cx + eyeForward; eye1y = cy - eyeOffset;
        eye2x = cx + eyeForward; eye2y = cy + eyeOffset;
        break;
      case 'left':
        eye1x = cx - eyeForward; eye1y = cy - eyeOffset;
        eye2x = cx - eyeForward; eye2y = cy + eyeOffset;
        break;
      case 'up':
        eye1x = cx - eyeOffset; eye1y = cy - eyeForward;
        eye2x = cx + eyeOffset; eye2y = cy - eyeForward;
        break;
      case 'down':
        eye1x = cx - eyeOffset; eye1y = cy + eyeForward;
        eye2x = cx + eyeOffset; eye2y = cy + eyeForward;
        break;
    }

    // 眼白
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(eye1x, eye1y, eyeRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eye2x, eye2y, eyeRadius, 0, Math.PI * 2);
    ctx.fill();

    // 瞳孔
    ctx.fillStyle = '#1a1a2e';
    ctx.beginPath();
    ctx.arc(eye1x, eye1y, pupilRadius, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(eye2x, eye2y, pupilRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number, y: number, w: number, h: number, r: number
  ): void {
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

  private spawnFood(): void {
    // 找到所有空位
    const emptyCells: Point[] = [];
    for (let x = 0; x < this.cols; x++) {
      for (let y = 0; y < this.rows; y++) {
        if (!this.snake.some(seg => seg.x === x && seg.y === y)) {
          emptyCells.push({ x, y });
        }
      }
    }
    if (emptyCells.length === 0) {
      // 没有空位了，游戏胜利
      this.endGame();
      return;
    }
    const idx = Math.floor(Math.random() * emptyCells.length);
    this.food = emptyCells[idx];
  }

  private getSpeed(): number {
    // 根据分数调整速度
    if (this.score >= 500) return 65;
    if (this.score >= 300) return 80;
    if (this.score >= 150) return 100;
    if (this.score >= 50) return 120;
    return 150;
  }

  private spawnParticles(gx: number, gy: number): void {
    const gs = this.gridSize * this.dpr;
    const cx = gx * gs + gs / 2;
    const cy = gy * gs + gs / 2;
    const colors = ['#ef4444', '#f97316', '#eab308', '#f9f6f2'];
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.5;
      const speed = 2 + Math.random() * 3;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed * this.dpr,
        vy: Math.sin(angle) * speed * this.dpr,
        life: 1,
        maxLife: 1,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: (2 + Math.random() * 3) * this.dpr,
      });
    }
  }

  private updateAndRenderParticles(ctx: CanvasRenderingContext2D): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.03;
      p.vx *= 0.96;
      p.vy *= 0.96;

      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }

      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private endGame(): void {
    this.isPlaying = false;
    this.isGameOver = true;
    this.stopMoveTimer();

    // 更新最高分
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }

    // 触发回调
    if (this.gameOverCallback) {
      this.gameOverCallback(this.score);
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.isPlaying || this.isGameOver) return;

    const key = e.key;
    let newDir: Direction | null = null;

    switch (key) {
      case 'ArrowUp': case 'w': case 'W': newDir = 'up'; break;
      case 'ArrowDown': case 's': case 'S': newDir = 'down'; break;
      case 'ArrowLeft': case 'a': case 'A': newDir = 'left'; break;
      case 'ArrowRight': case 'd': case 'D': newDir = 'right'; break;
    }

    if (newDir) {
      e.preventDefault();
      // 不允许反向移动
      if (!this.isOppositeDirection(newDir, this.direction)) {
        this.nextDirection = newDir;
      }
    }
  }

  private isOppositeDirection(a: Direction, b: Direction): boolean {
    return (
      (a === 'up' && b === 'down') ||
      (a === 'down' && b === 'up') ||
      (a === 'left' && b === 'right') ||
      (a === 'right' && b === 'left')
    );
  }

  private handleTouchStart(e: TouchEvent): void {
    e.preventDefault();
    const touch = e.touches[0];
    this.touchStartX = touch.clientX;
    this.touchStartY = touch.clientY;
  }

  private handleTouchEnd(e: TouchEvent): void {
    e.preventDefault();
    if (!this.isPlaying || this.isGameOver) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - this.touchStartX;
    const dy = touch.clientY - this.touchStartY;
    const minSwipe = 30;

    if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return;

    let newDir: Direction;
    if (Math.abs(dx) > Math.abs(dy)) {
      newDir = dx > 0 ? 'right' : 'left';
    } else {
      newDir = dy > 0 ? 'down' : 'up';
    }

    if (!this.isOppositeDirection(newDir, this.direction)) {
      this.nextDirection = newDir;
    }
  }
}
