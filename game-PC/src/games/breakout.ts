import type { GameBase, GameState, GameResult } from './types';

// 砖块接口
interface Brick {
  x: number;
  y: number;
  width: number;
  height: number;
  hits: number;
  maxHits: number;
  color: string;
  points: number;
  powerUp?: 'wide' | 'multi' | 'slow' | 'life';
  alive: boolean;
}

// 道具接口
interface PowerUp {
  x: number;
  y: number;
  type: 'wide' | 'multi' | 'slow' | 'life';
  dy: number;
  active: boolean;
}

// 球接口
interface Ball {
  x: number;
  y: number;
  dx: number;
  dy: number;
  radius: number;
  speed: number;
  trail: { x: number; y: number; alpha: number }[];
}

// 粒子接口
interface Particle {
  x: number;
  y: number;
  dx: number;
  dy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

// 道具颜色映射
const POWER_UP_COLORS: Record<string, string> = {
  wide: '#22c55e',
  multi: '#06b6d4',
  slow: '#eab308',
  life: '#ef4444',
};

const POWER_UP_LABELS: Record<string, string> = {
  wide: 'W',
  multi: 'M',
  slow: 'S',
  life: '+',
};

// 行颜色（1-hit 砖块）
const ROW_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6'];

// 打砖块游戏实现
export class BreakoutGame implements GameBase {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private paddle = { x: 0, y: 0, width: 100, height: 14, speed: 8, baseWidth: 100 };
  private balls: Ball[] = [];
  private bricks: Brick[] = [];
  private powerUps: PowerUp[] = [];
  private lives = 3;
  private score = 0;
  private level = 1;
  private gameState: 'ready' | 'playing' | 'over' | 'levelComplete' = 'ready';
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private animFrameId: number | null = null;
  private gameOverCallback: ((score: number, result?: GameResult) => void) | null = null;
  private activeEffects: { type: string; endTime: number }[] = [];
  private particles: Particle[] = [];
  private keys: Set<string> = new Set();
  private dpr = 1;
  private canvasWidth = 0;
  private canvasHeight = 0;
  private mouseX = 0;
  private ballLaunched = false; // 球是否已发射
  private bestScore = 0;
  private scale = 1; // 响应式缩放因子

  // 基准尺寸（在 600×500 画布下的设计值）
  private static readonly BASE_PADDLE_WIDTH = 100;
  private static readonly BASE_PADDLE_HEIGHT = 14;
  private static readonly BASE_PADDLE_SPEED = 8;
  private static readonly BASE_BALL_RADIUS = 8;
  private static readonly BASE_BRICK_HEIGHT = 22;
  private static readonly BASE_GRID_STEP = 40;
  private static readonly BASE_POWERUP_SIZE = 20;

  // 事件处理函数引用
  private boundHandleKeydown: ((e: KeyboardEvent) => void) | null = null;
  private boundHandleKeyup: ((e: KeyboardEvent) => void) | null = null;
  private boundHandleMousemove: ((e: MouseEvent) => void) | null = null;
  private boundHandleTouchmove: ((e: TouchEvent) => void) | null = null;
  private boundHandleClick: (() => void) | null = null;
  private boundHandleTouch: ((e: TouchEvent) => void) | null = null;

  init(container: HTMLElement): void {
    this.container = container;
    this.dpr = window.devicePixelRatio || 1;

    // 创建画布
    const canvas = document.createElement('canvas');
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    container.appendChild(canvas);
    this.canvas = canvas;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    this.ctx = ctx;

    this.resizeCanvas();
    window.addEventListener('resize', this.boundResize);

    this.bindInput();
  }

  start(): void {
    this.score = 0;
    this.level = 1;
    this.lives = 3;
    this.isGameOver = false;
    this.isPlaying = false;
    this.isPaused = false;
    this.gameState = 'ready';
    this.activeEffects = [];
    this.particles = [];
    this.powerUps = [];
    this.ballLaunched = false;
    this.paddle.width = this.paddle.baseWidth;

    // 读取最高分
    try {
      this.bestScore = parseInt(localStorage.getItem('breakout_best') || '0', 10);
    } catch {
      this.bestScore = 0;
    }

    this.createLevel(this.level);
    this.resetBall();

    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
    }
    this.gameLoop();
  }

  pause(): void {
    if (!this.isPlaying || this.isGameOver) return;
    this.isPaused = true;
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    this.render();
  }

  resume(): void {
    if (!this.isPaused) return;
    this.isPaused = false;
    this.gameLoop();
  }

  destroy(): void {
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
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
      highScore: this.bestScore,
    };
  }

  onGameOver(callback: (score: number) => void): void {
    this.gameOverCallback = callback;
  }

  // ========== 私有方法 ==========

  private boundResize = () => this.resizeCanvas();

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
    // 根据画布尺寸计算缩放因子（基准 600×500）
    this.scale = Math.max(0.5, Math.min(this.canvasWidth / 600, this.canvasHeight / 500));
    // 更新挡板和球尺寸
    this.paddle.baseWidth = BreakoutGame.BASE_PADDLE_WIDTH * this.scale;
    this.paddle.width = this.paddle.baseWidth;
    this.paddle.height = BreakoutGame.BASE_PADDLE_HEIGHT * this.scale;
    this.paddle.speed = BreakoutGame.BASE_PADDLE_SPEED * this.scale;
    // 更新挡板位置
    this.paddle.y = this.canvasHeight - 40 * this.scale;
    if (this.paddle.x === 0 || this.paddle.x + this.paddle.width > this.canvasWidth) {
      this.paddle.x = this.canvasWidth / 2 - this.paddle.width / 2;
    }
    // 更新已有球的半径
    for (const ball of this.balls) {
      ball.radius = BreakoutGame.BASE_BALL_RADIUS * this.scale;
    }
    // 游戏进行中时仅重算砖块坐标，保留存活/血量/道具状态
    if (this.bricks.length > 0 && this.gameState !== 'over') {
      this.relayoutBricks();
    }
  }

  private relayoutBricks(): void {
    const cols = 8;
    const brickPadding = 4 * this.scale;
    const brickOffsetTop = 60 * this.scale;
    const brickOffsetLeft = 20 * this.scale;
    const brickWidth = (this.canvasWidth - brickOffsetLeft * 2 - brickPadding * (cols - 1)) / cols;
    const brickHeight = BreakoutGame.BASE_BRICK_HEIGHT * this.scale;

    for (let i = 0; i < this.bricks.length; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const brick = this.bricks[i];
      brick.x = brickOffsetLeft + col * (brickWidth + brickPadding);
      brick.y = brickOffsetTop + row * (brickHeight + brickPadding);
      brick.width = brickWidth;
      brick.height = brickHeight;
    }
  }

  private bindInput(): void {
    this.boundHandleKeydown = (e: KeyboardEvent) => {
      this.keys.add(e.key);
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        this.launchBall();
      }
    };
    this.boundHandleKeyup = (e: KeyboardEvent) => {
      this.keys.delete(e.key);
    };
    this.boundHandleMousemove = (e: MouseEvent) => {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = e.clientX - rect.left;
    };
    this.boundHandleTouchmove = (e: TouchEvent) => {
      e.preventDefault();
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = e.touches[0].clientX - rect.left;
    };
    this.boundHandleClick = () => this.launchBall();
    this.boundHandleTouch = (e: TouchEvent) => {
      e.preventDefault();
      this.launchBall();
    };

    window.addEventListener('keydown', this.boundHandleKeydown);
    window.addEventListener('keyup', this.boundHandleKeyup);
    this.canvas?.addEventListener('mousemove', this.boundHandleMousemove);
    this.canvas?.addEventListener('touchmove', this.boundHandleTouchmove, { passive: false });
    this.canvas?.addEventListener('click', this.boundHandleClick);
    this.canvas?.addEventListener('touchstart', this.boundHandleTouch, { passive: false });
  }

  private unbindInput(): void {
    if (this.boundHandleKeydown) window.removeEventListener('keydown', this.boundHandleKeydown);
    if (this.boundHandleKeyup) window.removeEventListener('keyup', this.boundHandleKeyup);
    if (this.boundHandleMousemove) this.canvas?.removeEventListener('mousemove', this.boundHandleMousemove);
    if (this.boundHandleTouchmove) this.canvas?.removeEventListener('touchmove', this.boundHandleTouchmove);
    if (this.boundHandleClick) this.canvas?.removeEventListener('click', this.boundHandleClick);
    if (this.boundHandleTouch) this.canvas?.removeEventListener('touchstart', this.boundHandleTouch);
  }

  private launchBall(): void {
    if (this.ballLaunched) return;
    if (this.gameState === 'over') return;
    if (this.isPaused) return;

    if (this.gameState === 'ready') {
      this.gameState = 'playing';
      this.isPlaying = true;
    }

    this.ballLaunched = true;
    const ball = this.balls[0];
    if (ball) {
      // 随机角度发射（偏上方）
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.6;
      ball.dx = Math.cos(angle) * ball.speed;
      ball.dy = Math.sin(angle) * ball.speed;
    }
  }

  private createLevel(level: number): void {
    this.bricks = [];
    this.powerUps = [];
    this.particles = [];

    const cols = 8;
    const brickPadding = 4 * this.scale;
    const brickOffsetTop = 60 * this.scale;
    const brickOffsetLeft = 20 * this.scale;
    const brickWidth = (this.canvasWidth - brickOffsetLeft * 2 - brickPadding * (cols - 1)) / cols;
    const brickHeight = BreakoutGame.BASE_BRICK_HEIGHT * this.scale;

    let rows: number;
    if (level === 1) rows = 5;
    else if (level === 2) rows = 6;
    else rows = 7;

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = brickOffsetLeft + col * (brickWidth + brickPadding);
        const y = brickOffsetTop + row * (brickHeight + brickPadding);

        let hits = 1;
        let color = ROW_COLORS[row % ROW_COLORS.length];
        let points = 10;

        // 根据关卡设置砖块血量
        if (level === 2 && row < 2) {
          hits = 2;
          color = '#c0c0c0'; // 银色
          points = 20;
        } else if (level === 3) {
          if (row < 1) {
            hits = 3;
            color = '#ffd700'; // 金色
            points = 30;
          } else if (row < 4) {
            hits = 2;
            color = '#c0c0c0';
            points = 20;
          }
        }

        // 10% 概率掉落道具
        let powerUp: Brick['powerUp'];
        if (Math.random() < 0.1) {
          const types: Array<'wide' | 'multi' | 'slow' | 'life'> = ['wide', 'multi', 'slow', 'life'];
          powerUp = types[Math.floor(Math.random() * types.length)];
        }

        this.bricks.push({
          x,
          y,
          width: brickWidth,
          height: brickHeight,
          hits,
          maxHits: hits,
          color,
          points,
          powerUp,
          alive: true,
        });
      }
    }
  }

  private resetBall(): void {
    this.ballLaunched = false;
    this.balls = [];
    const speed = (4 + (this.level - 1) * 0.5) * this.scale;
    const radius = BreakoutGame.BASE_BALL_RADIUS * this.scale;

    this.balls.push({
      x: this.paddle.x + this.paddle.width / 2,
      y: this.paddle.y - radius,
      dx: 0,
      dy: 0,
      radius,
      speed,
      trail: [],
    });
  }

  private update(): void {
    if (this.gameState !== 'playing') return;

    // 更新挡板位置
    this.updatePaddle();

    // 更新球位置
    this.updateBalls();

    // 更新道具
    this.updatePowerUps();

    // 更新粒子
    this.updateParticles();

    // 更新道具效果
    this.updateEffects();

    // 检查关卡完成
    if (this.bricks.every(b => !b.alive)) {
      this.nextLevel();
    }
  }

  private updatePaddle(): void {
    // 鼠标/触摸控制
    const targetX = this.mouseX - this.paddle.width / 2;

    // 键盘控制
    if (this.keys.has('ArrowLeft') || this.keys.has('a') || this.keys.has('A')) {
      this.paddle.x -= this.paddle.speed;
    }
    if (this.keys.has('ArrowRight') || this.keys.has('d') || this.keys.has('D')) {
      this.paddle.x += this.paddle.speed;
    }

    // 如果没有键盘输入，使用鼠标
    if (!this.keys.has('ArrowLeft') && !this.keys.has('a') && !this.keys.has('A') &&
        !this.keys.has('ArrowRight') && !this.keys.has('d') && !this.keys.has('D')) {
      this.paddle.x = targetX;
    }

    // 限制挡板范围
    this.paddle.x = Math.max(0, Math.min(this.canvasWidth - this.paddle.width, this.paddle.x));

    // 未发射时球跟随挡板
    if (!this.ballLaunched && this.balls.length > 0) {
      this.balls[0].x = this.paddle.x + this.paddle.width / 2;
      this.balls[0].y = this.paddle.y - this.balls[0].radius;
    }
  }

  private updateBalls(): void {
    const ballsToRemove: number[] = [];

    for (let i = 0; i < this.balls.length; i++) {
      const ball = this.balls[i];
      if (!this.ballLaunched && i === 0) continue;

      // 记录轨迹
      ball.trail.push({ x: ball.x, y: ball.y, alpha: 1 });
      if (ball.trail.length > 10) {
        ball.trail.shift();
      }
      // 衰减轨迹透明度
      for (const t of ball.trail) {
        t.alpha *= 0.85;
      }

      // 移动球
      ball.x += ball.dx;
      ball.y += ball.dy;

      // 墙壁碰撞
      this.checkWallCollision(ball);

      // 挡板碰撞
      this.checkPaddleCollision(ball);

      // 砖块碰撞
      this.checkBrickCollision(ball);

      // 球掉出底部
      if (ball.y - ball.radius > this.canvasHeight) {
        ballsToRemove.push(i);
      }
    }

    // 移除掉落的球
    for (let i = ballsToRemove.length - 1; i >= 0; i--) {
      this.balls.splice(ballsToRemove[i], 1);
    }

    // 所有球都掉了
    if (this.balls.length === 0) {
      this.loseLife();
    }
  }

  private checkWallCollision(ball: Ball): void {
    // 左右墙壁
    if (ball.x - ball.radius <= 0) {
      ball.x = ball.radius;
      ball.dx = Math.abs(ball.dx);
    }
    if (ball.x + ball.radius >= this.canvasWidth) {
      ball.x = this.canvasWidth - ball.radius;
      ball.dx = -Math.abs(ball.dx);
    }
    // 顶部墙壁
    if (ball.y - ball.radius <= 0) {
      ball.y = ball.radius;
      ball.dy = Math.abs(ball.dy);
    }
  }

  private checkPaddleCollision(ball: Ball): void {
    const paddle = this.paddle;

    // 球在挡板上方且向下移动
    if (ball.dy > 0 &&
        ball.y + ball.radius >= paddle.y &&
        ball.y + ball.radius <= paddle.y + paddle.height &&
        ball.x >= paddle.x - ball.radius &&
        ball.x <= paddle.x + paddle.width + ball.radius) {

      // 根据球击中挡板的位置计算反弹角度
      const hitPos = (ball.x - paddle.x) / paddle.width; // 0~1
      const angle = (hitPos - 0.5) * Math.PI * 0.7; // -63° ~ +63°

      ball.dx = ball.speed * Math.sin(angle);
      ball.dy = -ball.speed * Math.cos(angle);

      // 确保球不会卡在挡板内
      ball.y = paddle.y - ball.radius;
    }
  }

  private checkBrickCollision(ball: Ball): void {
    for (const brick of this.bricks) {
      if (!brick.alive) continue;

      // AABB 碰撞检测
      const closestX = Math.max(brick.x, Math.min(ball.x, brick.x + brick.width));
      const closestY = Math.max(brick.y, Math.min(ball.y, brick.y + brick.height));
      const distX = ball.x - closestX;
      const distY = ball.y - closestY;
      const dist = Math.sqrt(distX * distX + distY * distY);

      if (dist <= ball.radius) {
        // 确定碰撞方向
        const overlapX = ball.radius - Math.abs(distX);
        const overlapY = ball.radius - Math.abs(distY);

        if (overlapX < overlapY) {
          ball.dx = -ball.dx;
        } else {
          ball.dy = -ball.dy;
        }

        // 减少砖块血量
        brick.hits--;
        if (brick.hits <= 0) {
          brick.alive = false;
          this.score += brick.points;

          // 生成粒子效果
          this.spawnParticles(brick.x + brick.width / 2, brick.y + brick.height / 2, brick.color);

          // 掉落道具
          if (brick.powerUp) {
            this.powerUps.push({
              x: brick.x + brick.width / 2,
              y: brick.y + brick.height,
              type: brick.powerUp,
              dy: 2,
              active: true,
            });
          }
        }

        break; // 每帧只处理一次碰撞
      }
    }
  }

  private spawnParticles(x: number, y: number, color: string): void {
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12 + Math.random() * 0.5;
      const speed = 2 + Math.random() * 3;
      this.particles.push({
        x,
        y,
        dx: Math.cos(angle) * speed,
        dy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 1,
        color,
        size: 3 + Math.random() * 3,
      });
    }
  }

  private updatePowerUps(): void {
    for (let i = this.powerUps.length - 1; i >= 0; i--) {
      const pu = this.powerUps[i];
      if (!pu.active) continue;

      pu.y += pu.dy;

      // 检测是否被挡板接住
      if (pu.y >= this.paddle.y &&
          pu.y <= this.paddle.y + this.paddle.height &&
          pu.x >= this.paddle.x &&
          pu.x <= this.paddle.x + this.paddle.width) {
        this.applyPowerUp(pu.type);
        pu.active = false;
        continue;
      }

      // 超出屏幕
      if (pu.y > this.canvasHeight + 20) {
        pu.active = false;
      }
    }

    // 清理不活跃的道具
    this.powerUps = this.powerUps.filter(p => p.active);
  }

  private applyPowerUp(type: string): void {
    switch (type) {
      case 'wide':
        this.paddle.width = this.paddle.baseWidth * 1.5;
        this.activeEffects.push({ type: 'wide', endTime: Date.now() + 10000 });
        break;
      case 'multi': {
        // 生成2个额外球
        const mainBall = this.balls[0];
        if (mainBall) {
          for (let i = 0; i < 2; i++) {
            const angle = (Math.random() - 0.5) * Math.PI * 0.8;
            this.balls.push({
              x: mainBall.x,
              y: mainBall.y,
              dx: mainBall.speed * Math.sin(angle),
              dy: -mainBall.speed * Math.cos(angle),
              radius: mainBall.radius,
              speed: mainBall.speed,
              trail: [],
            });
          }
        }
        break;
      }
      case 'slow':
        for (const ball of this.balls) {
          const oldSpeed = ball.speed;
          ball.speed *= 0.7;
          const ratio = ball.speed / oldSpeed;
          ball.dx *= ratio;
          ball.dy *= ratio;
        }
        this.activeEffects.push({ type: 'slow', endTime: Date.now() + 8000 });
        break;
      case 'life':
        this.lives = Math.min(this.lives + 1, 5);
        break;
    }
  }

  private updateEffects(): void {
    const now = Date.now();
    for (let i = this.activeEffects.length - 1; i >= 0; i--) {
      const effect = this.activeEffects[i];
      if (now >= effect.endTime) {
        // 效果结束，恢复原状
        if (effect.type === 'wide') {
          this.paddle.width = this.paddle.baseWidth;
        } else if (effect.type === 'slow') {
          for (const ball of this.balls) {
            ball.speed /= 0.7;
            const currentSpeed = Math.sqrt(ball.dx * ball.dx + ball.dy * ball.dy);
            if (currentSpeed > 0) {
              const ratio = ball.speed / currentSpeed;
              ball.dx *= ratio;
              ball.dy *= ratio;
            }
          }
        }
        this.activeEffects.splice(i, 1);
      }
    }
  }

  private updateParticles(): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.dx;
      p.y += p.dy;
      p.dy += 0.1; // 重力
      p.life -= 0.03;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  private loseLife(): void {
    this.lives--;
    if (this.lives <= 0) {
      this.gameOver();
    } else {
      this.resetBall();
    }
  }

  private nextLevel(): void {
    this.level++;
    if (this.level > 3) {
      // 通关
      this.gameOver();
      return;
    }
    this.createLevel(this.level);
    this.resetBall();
    this.paddle.width = this.paddle.baseWidth;
    this.activeEffects = [];
  }

  private gameOver(): void {
    this.gameState = 'over';
    this.isPlaying = false;
    this.isGameOver = true;

    // 更新最高分
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      try {
        localStorage.setItem('breakout_best', String(this.bestScore));
      } catch {
        // 忽略存储错误
      }
    }

    if (this.gameOverCallback) {
      this.gameOverCallback(this.score, { win: this.level > 3 });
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

    // 背景网格
    const gridStep = BreakoutGame.BASE_GRID_STEP * this.scale;
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.1)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += gridStep) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += gridStep) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // 绘制砖块
    for (const brick of this.bricks) {
      if (brick.alive) {
        this.drawBrick(ctx, brick);
      }
    }

    // 绘制道具
    for (const pu of this.powerUps) {
      if (pu.active) {
        this.drawPowerUp(ctx, pu);
      }
    }

    // 绘制球
    for (const ball of this.balls) {
      this.drawBall(ctx, ball);
    }

    // 绘制挡板
    this.drawPaddle(ctx);

    // 绘制粒子
    for (const p of this.particles) {
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // 绘制 UI
    this.drawUI(ctx, w);

    // 准备状态提示
    if (this.gameState === 'ready' || (this.gameState === 'playing' && !this.ballLaunched)) {
      this.drawLaunchHint(ctx, w, h);
    }

    // 游戏结束画面
    if (this.gameState === 'over') {
      this.drawGameOver(ctx, w, h);
    }

    // 暂停遮罩
    if (this.isPaused && this.gameState !== 'over') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#f9f6f2';
      ctx.font = `bold ${28 * this.dpr}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('已暂停', w / 2, h / 2);
    }
  }

  private drawBrick(ctx: CanvasRenderingContext2D, brick: Brick): void {
    const s = this.scale;
    // 砖块主体
    ctx.fillStyle = brick.color;
    const r = 3 * s;
    ctx.beginPath();
    ctx.roundRect(brick.x, brick.y, brick.width, brick.height, r);
    ctx.fill();

    // 高光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.roundRect(brick.x, brick.y, brick.width, brick.height / 2, [r, r, 0, 0]);
    ctx.fill();

    // 多血量砖块裂纹效果
    if (brick.maxHits > 1) {
      const damageRatio = 1 - brick.hits / brick.maxHits;
      if (damageRatio > 0) {
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.lineWidth = 1.5 * s;
        // 裂纹线条
        const cx = brick.x + brick.width / 2;
        const cy = brick.y + brick.height / 2;
        ctx.beginPath();
        ctx.moveTo(cx - 8 * s, cy - 4 * s);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx + 6 * s, cy - 6 * s);
        ctx.stroke();
        if (damageRatio > 0.5) {
          ctx.beginPath();
          ctx.moveTo(cx - 4 * s, cy + 4 * s);
          ctx.lineTo(cx + 2 * s, cy + 2 * s);
          ctx.lineTo(cx + 10 * s, cy + 6 * s);
          ctx.stroke();
        }
      }
    }

    // 边框
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.lineWidth = s;
    ctx.beginPath();
    ctx.roundRect(brick.x, brick.y, brick.width, brick.height, r);
    ctx.stroke();
  }

  private drawBall(ctx: CanvasRenderingContext2D, ball: Ball): void {
    // 绘制轨迹
    for (const t of ball.trail) {
      ctx.globalAlpha = t.alpha * 0.3;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(t.x, t.y, ball.radius * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 绘制球
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fill();

    // 球的高光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.beginPath();
    ctx.arc(ball.x - 2 * this.scale, ball.y - 2 * this.scale, ball.radius * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawPaddle(ctx: CanvasRenderingContext2D): void {
    const p = this.paddle;
    const s = this.scale;
    const radius = 7 * s;

    // 挡板阴影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    ctx.beginPath();
    ctx.roundRect(p.x + 2 * s, p.y + 2 * s, p.width, p.height, radius);
    ctx.fill();

    // 挡板主体渐变
    const grad = ctx.createLinearGradient(p.x, p.y, p.x, p.y + p.height);
    grad.addColorStop(0, '#60a5fa');
    grad.addColorStop(1, '#3b82f6');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, p.width, p.height, radius);
    ctx.fill();

    // 高光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.beginPath();
    ctx.roundRect(p.x + 4 * s, p.y + 2 * s, p.width - 8 * s, p.height / 2 - s, 3 * s);
    ctx.fill();
  }

  private drawPowerUp(ctx: CanvasRenderingContext2D, pu: PowerUp): void {
    const color = POWER_UP_COLORS[pu.type];
    const label = POWER_UP_LABELS[pu.type];
    const size = BreakoutGame.BASE_POWERUP_SIZE * this.scale;

    // 发光效果
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;

    // 道具背景
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pu.x, pu.y, size / 2, 0, Math.PI * 2);
    ctx.fill();

    // 道具文字
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, pu.x, pu.y);
  }

  private drawUI(ctx: CanvasRenderingContext2D, w: number): void {
    // 分数
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`分数: ${this.score}`, 15, 15);

    // 关卡
    ctx.textAlign = 'center';
    ctx.fillText(`第 ${this.level} 关`, w / 2, 15);

    // 生命值
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ef4444';
    let livesText = '';
    for (let i = 0; i < this.lives; i++) {
      livesText += '❤ ';
    }
    ctx.fillText(livesText.trim(), w - 15, 15);

    // 活跃效果提示
    const now = Date.now();
    let effectY = 40;
    for (const effect of this.activeEffects) {
      const remaining = Math.ceil((effect.endTime - now) / 1000);
      const color = POWER_UP_COLORS[effect.type] || '#ffffff';
      ctx.fillStyle = color;
      ctx.font = '14px Arial, sans-serif';
      ctx.textAlign = 'left';
      const label = effect.type === 'wide' ? '加宽' : effect.type === 'slow' ? '减速' : effect.type;
      ctx.fillText(`${label}: ${remaining}s`, 15, effectY);
      effectY += 20;
    }
  }

  private drawLaunchHint(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.font = '20px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.fillText('点击或按空格发射', w / 2, h / 2 + 40);
  }

  private drawGameOver(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // 半透明遮罩
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(0, 0, w, h);

    // 游戏结束文字
    ctx.font = 'bold 36px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const isWin = this.level > 3;
    const title = isWin ? '恭喜通关！' : '游戏结束';

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4;
    ctx.strokeText(title, w / 2, h / 2 - 40);
    ctx.fillStyle = isWin ? '#22c55e' : '#ef4444';
    ctx.fillText(title, w / 2, h / 2 - 40);

    // 分数
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.strokeText(`得分: ${this.score}`, w / 2, h / 2 + 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`得分: ${this.score}`, w / 2, h / 2 + 10);

    // 最高分
    ctx.font = '18px Arial, sans-serif';
    ctx.strokeText(`最高分: ${this.bestScore}`, w / 2, h / 2 + 45);
    ctx.fillStyle = '#eab308';
    ctx.fillText(`最高分: ${this.bestScore}`, w / 2, h / 2 + 45);
  }

  private gameLoop(): void {
    if (this.isPaused) return;

    this.update();
    this.render();

    this.animFrameId = requestAnimationFrame(() => this.gameLoop());
  }
}
