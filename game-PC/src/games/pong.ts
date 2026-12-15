import type { GameBase, GameState, GameResult } from './types';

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

// 弹球对战游戏实现
export class PongGame implements GameBase {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  // 球
  private ball = {
    x: 0,
    y: 0,
    dx: 0,
    dy: 0,
    radius: 8,
    speed: 5,
    baseSpeed: 5,
    trail: [] as { x: number; y: number; alpha: number }[],
  };

  // 玩家挡板（左侧）
  private playerPaddle = {
    x: 0,
    y: 0,
    width: 12,
    height: 80,
    speed: 6,
  };

  // AI 挡板（右侧）
  private aiPaddle = {
    x: 0,
    y: 0,
    width: 12,
    height: 80,
    speed: 3.5,
  };

  private playerScore = 0;
  private aiScore = 0;
  private score = 0; // 综合分数（玩家得分）
  private level = 1;
  private bestScore = 0;
  private gameState: 'ready' | 'playing' | 'over' = 'ready';
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private animFrameId: number | null = null;
  private gameOverCallback: ((score: number, result?: GameResult) => void) | null = null;
  private particles: Particle[] = [];
  private keys: Set<string> = new Set();
  private dpr = 1;
  private canvasWidth = 0;
  private canvasHeight = 0;
  private mouseY = 0;
  private useMouseControl = false;
  private rallyCount = 0; // 回合数，用于加速球
  private winScore = 7;
  private scale = 1; // 响应式缩放因子

  // 基准尺寸（在 800×500 画布下的设计值）
  private static readonly BASE_BALL_RADIUS = 8;
  private static readonly BASE_PADDLE_WIDTH = 12;
  private static readonly BASE_PADDLE_HEIGHT = 80;
  private static readonly BASE_BALL_SPEED = 5;
  private static readonly BASE_PADDLE_SPEED = 6;
  private static readonly BASE_AI_SPEED = 3.5;
  private static readonly BASE_GRID_STEP = 40;
  private static readonly BASE_CENTER_RADIUS = 50;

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
    this.playerScore = 0;
    this.aiScore = 0;
    this.score = 0;
    this.level = 1;
    this.isGameOver = false;
    this.isPlaying = false;
    this.isPaused = false;
    this.gameState = 'ready';
    this.particles = [];
    this.rallyCount = 0;

    try {
      this.bestScore = parseInt(localStorage.getItem('pong_best') || '0', 10);
    } catch {
      this.bestScore = 0;
    }

    this.resetPositions();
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
    // 根据画布尺寸计算缩放因子（基准 800×500）
    this.scale = Math.max(0.5, Math.min(this.canvasWidth / 800, this.canvasHeight / 500));
    this.updateDimensions();
    this.resetPositions();
  }

  private updateDimensions(): void {
    const s = this.scale;
    this.ball.radius = PongGame.BASE_BALL_RADIUS * s;
    this.ball.baseSpeed = PongGame.BASE_BALL_SPEED * s;
    this.playerPaddle.width = PongGame.BASE_PADDLE_WIDTH * s;
    this.playerPaddle.height = PongGame.BASE_PADDLE_HEIGHT * s;
    this.playerPaddle.speed = PongGame.BASE_PADDLE_SPEED * s;
    this.aiPaddle.width = PongGame.BASE_PADDLE_WIDTH * s;
    this.aiPaddle.height = PongGame.BASE_PADDLE_HEIGHT * s;
    this.aiPaddle.speed = PongGame.BASE_AI_SPEED * s;
  }

  private resetPositions(): void {
    const w = this.canvasWidth;
    const h = this.canvasHeight;
    const offset = 20 * this.scale;

    this.playerPaddle.x = offset;
    this.playerPaddle.y = h / 2 - this.playerPaddle.height / 2;

    this.aiPaddle.x = w - offset - this.aiPaddle.width;
    this.aiPaddle.y = h / 2 - this.aiPaddle.height / 2;
  }

  private resetBall(): void {
    this.ball.x = this.canvasWidth / 2;
    this.ball.y = this.canvasHeight / 2;
    this.ball.speed = this.ball.baseSpeed;
    this.ball.trail = [];
    this.rallyCount = 0;

    // 随机方向发球
    const angle = (Math.random() - 0.5) * Math.PI * 0.5;
    const direction = Math.random() > 0.5 ? 1 : -1;
    this.ball.dx = Math.cos(angle) * this.ball.speed * direction;
    this.ball.dy = Math.sin(angle) * this.ball.speed;
  }

  private bindInput(): void {
    this.boundHandleKeydown = (e: KeyboardEvent) => {
      this.keys.add(e.key);
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        this.useMouseControl = false;
      }
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        this.startPlaying();
      }
    };
    this.boundHandleKeyup = (e: KeyboardEvent) => {
      this.keys.delete(e.key);
    };
    this.boundHandleMousemove = (e: MouseEvent) => {
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      this.mouseY = e.clientY - rect.top;
      this.useMouseControl = true;
    };
    this.boundHandleTouchmove = (e: TouchEvent) => {
      e.preventDefault();
      if (!this.canvas) return;
      const rect = this.canvas.getBoundingClientRect();
      this.mouseY = e.touches[0].clientY - rect.top;
      this.useMouseControl = true;
    };
    this.boundHandleClick = () => this.startPlaying();
    this.boundHandleTouch = (e: TouchEvent) => {
      e.preventDefault();
      this.startPlaying();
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

  private startPlaying(): void {
    if (this.gameState === 'over') return;
    if (this.isPaused) return;
    if (this.gameState === 'ready') {
      this.gameState = 'playing';
      this.isPlaying = true;
    }
  }

  private update(): void {
    if (this.gameState === 'ready') return;
    if (this.gameState !== 'playing') return;

    this.updatePlayerPaddle();
    this.updateAIPaddle();
    this.updateBall();
    this.updateParticles();
  }

  private updatePlayerPaddle(): void {
    const paddle = this.playerPaddle;

    if (this.useMouseControl) {
      const targetY = this.mouseY - paddle.height / 2;
      const diff = targetY - paddle.y;
      paddle.y += diff * 0.15;
    } else {
      if (this.keys.has('ArrowUp') || this.keys.has('w') || this.keys.has('W')) {
        paddle.y -= paddle.speed;
      }
      if (this.keys.has('ArrowDown') || this.keys.has('s') || this.keys.has('S')) {
        paddle.y += paddle.speed;
      }
    }

    paddle.y = Math.max(0, Math.min(this.canvasHeight - paddle.height, paddle.y));
  }

  private updateAIPaddle(): void {
    const paddle = this.aiPaddle;
    const paddleCenter = paddle.y + paddle.height / 2;
    const diff = this.ball.y - paddleCenter;

    // AI 难度：根据分差调整速度
    const difficultyMultiplier = 0.85 + Math.min(this.aiScore * 0.03, 0.3);
    const aiSpeed = paddle.speed * difficultyMultiplier;

    // 只有当球朝 AI 方向移动时才积极追踪
    if (this.ball.dx > 0) {
      if (Math.abs(diff) > 10) {
        paddle.y += Math.sign(diff) * Math.min(Math.abs(diff) * 0.08, aiSpeed);
      }
    } else {
      // 球远离时缓慢回中
      const centerY = this.canvasHeight / 2;
      const centerDiff = centerY - paddleCenter;
      paddle.y += Math.sign(centerDiff) * Math.min(Math.abs(centerDiff) * 0.02, 1.5);
    }

    paddle.y = Math.max(0, Math.min(this.canvasHeight - paddle.height, paddle.y));
  }

  private updateBall(): void {
    const ball = this.ball;

    // 记录轨迹
    ball.trail.push({ x: ball.x, y: ball.y, alpha: 1 });
    if (ball.trail.length > 15) {
      ball.trail.shift();
    }
    for (const t of ball.trail) {
      t.alpha *= 0.82;
    }

    // 生成粒子拖尾
    if (Math.random() < 0.6) {
      this.spawnTrailParticle(ball.x, ball.y);
    }

    // 移动球
    ball.x += ball.dx;
    ball.y += ball.dy;

    // 上下墙壁碰撞
    if (ball.y - ball.radius <= 0) {
      ball.y = ball.radius;
      ball.dy = Math.abs(ball.dy);
      this.spawnWallParticles(ball.x, ball.y);
    }
    if (ball.y + ball.radius >= this.canvasHeight) {
      ball.y = this.canvasHeight - ball.radius;
      ball.dy = -Math.abs(ball.dy);
      this.spawnWallParticles(ball.x, ball.y);
    }

    // 玩家挡板碰撞
    this.checkPaddleCollision(this.playerPaddle, 1);

    // AI 挡板碰撞
    this.checkPaddleCollision(this.aiPaddle, -1);

    // 得分判定
    if (ball.x - ball.radius <= 0) {
      // AI 得分
      this.aiScore++;
      this.spawnScoreParticles(0, ball.y, '#ef4444');
      this.checkWin();
    }
    if (ball.x + ball.radius >= this.canvasWidth) {
      // 玩家得分
      this.playerScore++;
      this.score = this.playerScore;
      this.spawnScoreParticles(this.canvasWidth, ball.y, '#22c55e');
      this.checkWin();
    }
  }

  private checkPaddleCollision(paddle: { x: number; y: number; width: number; height: number }, directionX: number): void {
    const ball = this.ball;

    // 检查球是否与挡板重叠
    if (ball.y + ball.radius >= paddle.y &&
        ball.y - ball.radius <= paddle.y + paddle.height) {
      // 左侧挡板
      if (directionX === 1 &&
          ball.x - ball.radius <= paddle.x + paddle.width &&
          ball.x - ball.radius >= paddle.x &&
          ball.dx < 0) {
        // 根据击球位置计算反弹角度
        const hitPos = (ball.y - paddle.y) / paddle.height; // 0~1
        const angle = (hitPos - 0.5) * Math.PI * 0.6;

        this.rallyCount++;
        ball.speed = ball.baseSpeed + this.rallyCount * 0.15;

        ball.dx = Math.cos(angle) * ball.speed;
        ball.dy = Math.sin(angle) * ball.speed;
        ball.x = paddle.x + paddle.width + ball.radius;

        this.spawnPaddleHitParticles(paddle.x + paddle.width, ball.y, '#60a5fa');
      }

      // 右侧挡板
      if (directionX === -1 &&
          ball.x + ball.radius >= paddle.x &&
          ball.x + ball.radius <= paddle.x + paddle.width &&
          ball.dx > 0) {
        const hitPos = (ball.y - paddle.y) / paddle.height;
        const angle = (hitPos - 0.5) * Math.PI * 0.6;

        this.rallyCount++;
        ball.speed = ball.baseSpeed + this.rallyCount * 0.15;

        ball.dx = -Math.cos(angle) * ball.speed;
        ball.dy = Math.sin(angle) * ball.speed;
        ball.x = paddle.x - ball.radius;

        this.spawnPaddleHitParticles(paddle.x, ball.y, '#f87171');
      }
    }
  }

  private checkWin(): void {
    if (this.playerScore >= this.winScore || this.aiScore >= this.winScore) {
      this.gameOver();
    } else {
      this.resetBall();
    }
  }

  private gameOver(): void {
    this.gameState = 'over';
    this.isPlaying = false;
    this.isGameOver = true;

    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      try {
        localStorage.setItem('pong_best', String(this.bestScore));
      } catch {
        // 忽略存储错误
      }
    }

    if (this.gameOverCallback) {
      this.gameOverCallback(this.score, { win: this.playerScore >= this.winScore });
    }
  }

  private spawnTrailParticle(x: number, y: number): void {
    this.particles.push({
      x: x + (Math.random() - 0.5) * 4,
      y: y + (Math.random() - 0.5) * 4,
      dx: (Math.random() - 0.5) * 0.5,
      dy: (Math.random() - 0.5) * 0.5,
      life: 0.6,
      maxLife: 0.6,
      color: '#a78bfa',
      size: 2 + Math.random() * 2,
    });
  }

  private spawnPaddleHitParticles(x: number, y: number, color: string): void {
    for (let i = 0; i < 8; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 3;
      this.particles.push({
        x,
        y,
        dx: Math.cos(angle) * speed,
        dy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 1,
        color,
        size: 2 + Math.random() * 3,
      });
    }
  }

  private spawnWallParticles(x: number, y: number): void {
    for (let i = 0; i < 5; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 1 + Math.random() * 2;
      this.particles.push({
        x,
        y,
        dx: Math.cos(angle) * speed,
        dy: Math.sin(angle) * speed,
        life: 0.7,
        maxLife: 0.7,
        color: '#94a3b8',
        size: 2 + Math.random() * 2,
      });
    }
  }

  private spawnScoreParticles(x: number, y: number, color: string): void {
    for (let i = 0; i < 15; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 4;
      this.particles.push({
        x,
        y,
        dx: Math.cos(angle) * speed,
        dy: Math.sin(angle) * speed,
        life: 1,
        maxLife: 1,
        color,
        size: 3 + Math.random() * 4,
      });
    }
  }

  private updateParticles(): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.dx;
      p.y += p.dy;
      p.life -= 0.03;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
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
    const gridStep = PongGame.BASE_GRID_STEP * this.scale;
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.08)';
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

    // 中线
    this.drawCenterLine(ctx, w, h);

    // 粒子
    for (const p of this.particles) {
      ctx.globalAlpha = p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 球轨迹
    this.drawBallTrail(ctx);

    // 球
    this.drawBall(ctx);

    // 挡板
    this.drawPaddle(ctx, this.playerPaddle, '#60a5fa', '#3b82f6');
    this.drawPaddle(ctx, this.aiPaddle, '#f87171', '#ef4444');

    // 分数
    this.drawScore(ctx, w);

    // 准备状态提示
    if (this.gameState === 'ready') {
      this.drawReadyText(ctx, w, h);
    }

    // 游戏结束画面
    if (this.gameState === 'over') {
      this.drawGameOver(ctx, w, h);
    }

    // 暂停遮罩
    if (this.isPaused && this.gameState !== 'over') {
      this.drawPauseOverlay(ctx, w, h);
    }
  }

  private drawPauseOverlay(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#f9f6f2';
    ctx.font = `bold ${28 * this.dpr}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('已暂停', w / 2, h / 2);
  }

  private drawCenterLine(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();
    ctx.setLineDash([]);

    // 中心圆
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, PongGame.BASE_CENTER_RADIUS * this.scale, 0, Math.PI * 2);
    ctx.stroke();
  }

  private drawBallTrail(ctx: CanvasRenderingContext2D): void {
    const ball = this.ball;
    for (const t of ball.trail) {
      ctx.globalAlpha = t.alpha * 0.4;
      ctx.fillStyle = '#a78bfa';
      ctx.beginPath();
      ctx.arc(t.x, t.y, ball.radius * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawBall(ctx: CanvasRenderingContext2D): void {
    const ball = this.ball;

    // 霓虹发光
    ctx.shadowColor = '#a78bfa';
    ctx.shadowBlur = 20;

    // 球主体
    ctx.fillStyle = '#e0d4ff';
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.radius, 0, Math.PI * 2);
    ctx.fill();

    // 内部高光
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
    ctx.beginPath();
    ctx.arc(ball.x - 2, ball.y - 2, ball.radius * 0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.shadowBlur = 0;
  }

  private drawPaddle(ctx: CanvasRenderingContext2D, paddle: { x: number; y: number; width: number; height: number }, glowColor: string, bodyColor: string): void {
    // 霓虹发光
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 15;

    // 挡板主体
    const grad = ctx.createLinearGradient(paddle.x, paddle.y, paddle.x + paddle.width, paddle.y);
    grad.addColorStop(0, glowColor);
    grad.addColorStop(1, bodyColor);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(paddle.x, paddle.y, paddle.width, paddle.height, 6);
    ctx.fill();

    ctx.shadowBlur = 0;

    // 高光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.beginPath();
    ctx.roundRect(paddle.x + 2, paddle.y + 4, paddle.width - 4, paddle.height / 2 - 4, 3);
    ctx.fill();
  }

  private drawScore(ctx: CanvasRenderingContext2D, w: number): void {
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textBaseline = 'top';

    // 玩家标签和分数
    ctx.textAlign = 'center';
    ctx.fillStyle = '#60a5fa';
    ctx.fillText('玩家', w / 4, 12);
    ctx.font = 'bold 32px Arial, sans-serif';
    ctx.fillText(String(this.playerScore), w / 4, 30);

    // AI 标签和分数
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillStyle = '#f87171';
    ctx.fillText('电脑', (w * 3) / 4, 12);
    ctx.font = 'bold 32px Arial, sans-serif';
    ctx.fillText(String(this.aiScore), (w * 3) / 4, 30);

    // 分数标签
    ctx.font = '12px Arial, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.textAlign = 'center';
    ctx.fillText(`分数: ${this.score}`, w / 2, 12);
  }

  private drawReadyText(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.strokeText('弹球对战', w / 2, h / 2 - 30);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('弹球对战', w / 2, h / 2 - 30);

    ctx.font = '16px Arial, sans-serif';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeText('点击或按空格开始', w / 2, h / 2 + 10);
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('点击或按空格开始', w / 2, h / 2 + 10);

    ctx.font = '13px Arial, sans-serif';
    ctx.fillStyle = '#64748b';
    ctx.fillText('鼠标 / 方向键 / 触摸 控制挡板', w / 2, h / 2 + 40);
    ctx.fillText(`先得 ${this.winScore} 分者获胜`, w / 2, h / 2 + 60);
  }

  private drawGameOver(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // 半透明遮罩
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(0, 0, w, h);

    const isWin = this.playerScore >= this.winScore;
    const title = isWin ? '玩家获胜！' : '电脑获胜！';
    const titleColor = isWin ? '#22c55e' : '#ef4444';

    ctx.font = 'bold 36px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4;
    ctx.strokeText(title, w / 2, h / 2 - 50);
    ctx.fillStyle = titleColor;
    ctx.fillText(title, w / 2, h / 2 - 50);

    // 比分
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.strokeText(`${this.playerScore} : ${this.aiScore}`, w / 2, h / 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${this.playerScore} : ${this.aiScore}`, w / 2, h / 2);

    // 最高分
    ctx.font = '18px Arial, sans-serif';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 2;
    ctx.strokeText(`最高分: ${this.bestScore}`, w / 2, h / 2 + 40);
    ctx.fillStyle = '#eab308';
    ctx.fillText(`最高分: ${this.bestScore}`, w / 2, h / 2 + 40);
  }

  private gameLoop(): void {
    if (this.isPaused) return;

    this.update();
    this.render();

    this.animFrameId = requestAnimationFrame(() => this.gameLoop());
  }
}
