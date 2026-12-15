import type { GameBase, GameState } from './types';

// 管道接口
interface Pipe {
  x: number;
  topHeight: number;
  gap: number;
  scored: boolean;
}

// 云朵接口
interface Cloud {
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
}

// Flappy Bird 游戏实现
export class FlappyGame implements GameBase {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private bird = { x: 80, y: 0, velocity: 0, rotation: 0, width: 34, height: 24 };
  private pipes: Pipe[] = [];
  private clouds: Cloud[] = [];
  private score = 0;
  private bestScore = 0;
  private gameState: 'ready' | 'playing' | 'over' = 'ready';
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private animFrameId: number | null = null;
  private gameOverCallback: ((score: number) => void) | null = null;
  private groundX = 0;
  private cloudX = 0;
  private wingFrame = 0;
  private flashAlpha = 0; // 游戏结束闪白透明度
  private canvasWidth = 0;
  private canvasHeight = 0;
  private dpr = 1;
  private groundHeight = 60;
  private scale = 1; // 响应式缩放因子

  // 基准尺寸（在 400×500 画布下的设计值）
  private static readonly BASE_BIRD_WIDTH = 34;
  private static readonly BASE_BIRD_HEIGHT = 24;
  private static readonly BASE_BIRD_X = 80;
  private static readonly BASE_GROUND_HEIGHT = 60;
  private static readonly BASE_PIPE_WIDTH = 52;
  private static readonly BASE_PIPE_CAP_HEIGHT = 26;
  private static readonly BASE_PIPE_GAP = 150;
  private static readonly BASE_PIPE_SPACING = 200;
  private static readonly BASE_GRAVITY = 0.5;
  private static readonly BASE_JUMP_VELOCITY = -8;
  private static readonly BASE_PIPE_SPEED = 2;

  // 事件处理函数引用（用于移除监听）
  private boundHandleClick: (() => void) | null = null;
  private boundHandleKeydown: ((e: KeyboardEvent) => void) | null = null;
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

    // 设置画布尺寸
    this.resizeCanvas();
    window.addEventListener('resize', this.boundResize);

    // 初始化云朵
    this.initClouds();

    // 绑定输入事件
    this.bindInput();
  }

  start(): void {
    // 重置游戏状态
    this.score = 0;
    this.pipes = [];
    this.bird = { x: Math.min(FlappyGame.BASE_BIRD_X * this.scale, this.canvasWidth * 0.25), y: this.canvasHeight / 2 - this.bird.height / 2, velocity: 0, rotation: 0, width: FlappyGame.BASE_BIRD_WIDTH * this.scale, height: FlappyGame.BASE_BIRD_HEIGHT * this.scale };
    this.groundX = 0;
    this.cloudX = 0;
    this.wingFrame = 0;
    this.flashAlpha = 0;
    this.gameState = 'ready';
    this.isPlaying = false;
    this.isPaused = false;
    this.isGameOver = false;

    // 读取最高分
    try {
      this.bestScore = parseInt(localStorage.getItem('flappy_best') || '0', 10);
    } catch {
      this.bestScore = 0;
    }

    // 启动游戏循环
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
    // 移除事件监听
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
      level: 1,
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
    // 根据画布高度计算缩放因子（基准高度 500）
    this.scale = Math.max(0.5, this.canvasHeight / 500);
    this.groundHeight = FlappyGame.BASE_GROUND_HEIGHT * this.scale;
    this.bird.width = FlappyGame.BASE_BIRD_WIDTH * this.scale;
    this.bird.height = FlappyGame.BASE_BIRD_HEIGHT * this.scale;
    this.bird.x = Math.min(FlappyGame.BASE_BIRD_X * this.scale, this.canvasWidth * 0.25);
    // resize 时重置小鸟 y 坐标，防止越界
    if (this.gameState === 'ready') {
      this.bird.y = this.canvasHeight / 2 - this.bird.height / 2;
    } else {
      this.bird.y = Math.max(0, Math.min(this.bird.y, this.canvasHeight - this.groundHeight - this.bird.height));
    }
  }

  private initClouds(): void {
    this.clouds = [];
    for (let i = 0; i < 5; i++) {
      this.clouds.push({
        x: Math.random() * this.canvasWidth,
        y: 30 + Math.random() * (this.canvasHeight * 0.3),
        width: 60 + Math.random() * 80,
        height: 25 + Math.random() * 20,
        speed: 0.3 + Math.random() * 0.5,
      });
    }
  }

  private bindInput(): void {
    this.boundHandleClick = () => this.jump();
    this.boundHandleKeydown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        this.jump();
      }
    };
    this.boundHandleTouch = (e: TouchEvent) => {
      e.preventDefault();
      this.jump();
    };

    this.canvas?.addEventListener('click', this.boundHandleClick);
    window.addEventListener('keydown', this.boundHandleKeydown);
    this.canvas?.addEventListener('touchstart', this.boundHandleTouch, { passive: false });
  }

  private unbindInput(): void {
    if (this.boundHandleClick) {
      this.canvas?.removeEventListener('click', this.boundHandleClick);
    }
    if (this.boundHandleKeydown) {
      window.removeEventListener('keydown', this.boundHandleKeydown);
    }
    if (this.boundHandleTouch) {
      this.canvas?.removeEventListener('touchstart', this.boundHandleTouch);
    }
  }

  private jump(): void {
    if (this.isPaused) return;
    if (this.gameState === 'over') return;

    if (this.gameState === 'ready') {
      this.gameState = 'playing';
      this.isPlaying = true;
    }

    this.bird.velocity = FlappyGame.BASE_JUMP_VELOCITY * this.scale; // 跳跃力
  }

  private update(): void {
    if (this.gameState === 'ready') {
      // 准备状态：小鸟上下浮动
      this.bird.y = this.canvasHeight / 2 - this.bird.height / 2 + Math.sin(Date.now() / 300) * 10;
      this.wingFrame = (this.wingFrame + 0.1) % 2;
      // 地面滚动
      this.groundX = (this.groundX - 1 * this.scale) % (24 * this.scale);
      // 云朵移动
      this.updateClouds(0.5);
      return;
    }

    if (this.gameState !== 'playing') return;

    // 重力
    this.bird.velocity += FlappyGame.BASE_GRAVITY * this.scale;
    this.bird.y += this.bird.velocity;

    // 小鸟旋转
    this.bird.rotation = Math.max(-30, Math.min(90, this.bird.velocity * 3));

    // 翅膀动画
    this.wingFrame = (this.wingFrame + 0.15) % 2;

    // 地面滚动
    this.groundX = (this.groundX - 2 * this.scale) % (24 * this.scale);

    // 云朵移动
    this.updateClouds(1);

    // 管道移动和生成
    const pipeSpeed = FlappyGame.BASE_PIPE_SPEED * this.scale;
    const pipeWidth = FlappyGame.BASE_PIPE_WIDTH * this.scale;
    const gap = Math.max(100 * this.scale, FlappyGame.BASE_PIPE_GAP * this.scale - Math.floor(this.score / 5) * this.scale);

    // 移动管道
    for (const pipe of this.pipes) {
      pipe.x -= pipeSpeed;

      // 计分
      if (!pipe.scored && pipe.x + pipeWidth < this.bird.x) {
        pipe.scored = true;
        this.score++;
      }
    }

    // 移除屏幕外管道
    this.pipes = this.pipes.filter(p => p.x + pipeWidth > -10);

    // 生成新管道
    const lastPipe = this.pipes[this.pipes.length - 1];
    if (!lastPipe || lastPipe.x < this.canvasWidth - FlappyGame.BASE_PIPE_SPACING * this.scale) {
      const topHeight = 50 * this.scale + Math.random() * (this.canvasHeight - this.groundHeight - gap - 100 * this.scale);
      this.pipes.push({
        x: this.canvasWidth,
        topHeight,
        gap,
        scored: false,
      });
    }

    // 碰撞检测
    if (this.checkCollision()) {
      this.gameOver();
    }
  }

  private updateClouds(speed: number): void {
    for (const cloud of this.clouds) {
      cloud.x -= cloud.speed * speed;
      if (cloud.x + cloud.width < 0) {
        cloud.x = this.canvasWidth + Math.random() * 50;
        cloud.y = 30 + Math.random() * (this.canvasHeight * 0.3);
      }
    }
  }

  private checkCollision(): boolean {
    const bird = this.bird;
    const margin = 4; // 碰撞容差

    // 检测地面和天花板
    if (bird.y + bird.height - margin > this.canvasHeight - this.groundHeight) {
      return true;
    }
    if (bird.y + margin < 0) {
      return true;
    }

    // 检测管道碰撞
    const birdLeft = bird.x + margin;
    const birdRight = bird.x + bird.width - margin;
    const birdTop = bird.y + margin;
    const birdBottom = bird.y + bird.height - margin;

    for (const pipe of this.pipes) {
      const pipeLeft = pipe.x;
      const pipeRight = pipe.x + FlappyGame.BASE_PIPE_WIDTH * this.scale;
      const gapTop = pipe.topHeight;
      const gapBottom = pipe.topHeight + pipe.gap;

      // 水平方向重叠
      if (birdRight > pipeLeft && birdLeft < pipeRight) {
        // 上管道碰撞
        if (birdTop < gapTop) {
          return true;
        }
        // 下管道碰撞
        if (birdBottom > gapBottom) {
          return true;
        }
      }
    }

    return false;
  }

  private gameOver(): void {
    this.gameState = 'over';
    this.isPlaying = false;
    this.isGameOver = true;
    this.flashAlpha = 1;

    // 更新最高分
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      try {
        localStorage.setItem('flappy_best', String(this.bestScore));
      } catch {
        // 忽略存储错误
      }
    }

    // 触发回调
    if (this.gameOverCallback) {
      this.gameOverCallback(this.score);
    }
  }

  private render(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const w = this.canvasWidth;
    const h = this.canvasHeight;

    // 绘制背景
    this.drawBackground(ctx, w, h);

    // 绘制管道
    for (const pipe of this.pipes) {
      this.drawPipe(ctx, pipe);
    }

    // 绘制地面
    this.drawGround(ctx, w, h);

    // 绘制小鸟
    this.drawBird(ctx);

    // 绘制分数
    this.drawScore(ctx, w);

    // 游戏结束闪白效果
    if (this.flashAlpha > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${this.flashAlpha})`;
      ctx.fillRect(0, 0, w, h);
      this.flashAlpha = Math.max(0, this.flashAlpha - 0.05);
    }

    // 游戏结束画面
    if (this.gameState === 'over' && this.flashAlpha <= 0) {
      this.drawGameOver(ctx, w, h);
    }

    // 准备状态提示
    if (this.gameState === 'ready') {
      this.drawReadyText(ctx, w, h);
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

  private drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // 天空渐变
    const skyGrad = ctx.createLinearGradient(0, 0, 0, h - this.groundHeight);
    skyGrad.addColorStop(0, '#4dc9f6');
    skyGrad.addColorStop(1, '#87ceeb');
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h - this.groundHeight);

    // 绘制云朵
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    for (const cloud of this.clouds) {
      ctx.beginPath();
      ctx.ellipse(cloud.x, cloud.y, cloud.width / 2, cloud.height / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      // 附属云朵
      ctx.beginPath();
      ctx.ellipse(cloud.x - cloud.width * 0.25, cloud.y + 5, cloud.width * 0.3, cloud.height * 0.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cloud.x + cloud.width * 0.25, cloud.y + 3, cloud.width * 0.35, cloud.height * 0.45, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawGround(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const groundY = h - this.groundHeight;
    const s = this.scale;
    const grassH = 8 * s;

    // 草地
    ctx.fillStyle = '#4a7c2e';
    ctx.fillRect(0, groundY, w, grassH);

    // 泥土
    ctx.fillStyle = '#d2a056';
    ctx.fillRect(0, groundY + grassH, w, this.groundHeight - grassH);

    // 草地纹理条纹
    const stripeW = 24 * s;
    ctx.fillStyle = '#5a9c3a';
    for (let x = this.groundX; x < w; x += stripeW) {
      ctx.fillRect(x, groundY, 12 * s, grassH);
    }

    // 泥土纹理
    ctx.fillStyle = '#c29048';
    for (let x = this.groundX + 12 * s; x < w; x += 48 * s) {
      ctx.fillRect(x, groundY + 20 * s, 20 * s, 3 * s);
    }
  }

  private drawBird(ctx: CanvasRenderingContext2D): void {
    const bird = this.bird;
    const s = this.scale;
    ctx.save();
    ctx.translate(bird.x + bird.width / 2, bird.y + bird.height / 2);
    ctx.rotate((bird.rotation * Math.PI) / 180);

    // 身体（黄色圆形）
    ctx.fillStyle = '#f7dc6f';
    ctx.beginPath();
    ctx.ellipse(0, 0, bird.width / 2, bird.height / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d4a017';
    ctx.lineWidth = s;
    ctx.stroke();

    // 翅膀
    const wingOffset = Math.sin(this.wingFrame * Math.PI) * 4 * s;
    ctx.fillStyle = '#f0c040';
    ctx.beginPath();
    ctx.ellipse(-4 * s, wingOffset - 2 * s, 10 * s, 6 * s, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d4a017';
    ctx.lineWidth = 0.5 * s;
    ctx.stroke();

    // 眼睛（白色）
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(8 * s, -4 * s, 5 * s, 0, Math.PI * 2);
    ctx.fill();

    // 瞳孔（黑色）
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.arc(9 * s, -4 * s, 2.5 * s, 0, Math.PI * 2);
    ctx.fill();

    // 嘴巴（橙色三角形）
    ctx.fillStyle = '#e67e22';
    ctx.beginPath();
    ctx.moveTo(bird.width / 2 - 2 * s, -2 * s);
    ctx.lineTo(bird.width / 2 + 8 * s, s);
    ctx.lineTo(bird.width / 2 - 2 * s, 4 * s);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawPipe(ctx: CanvasRenderingContext2D, pipe: Pipe): void {
    const pipeWidth = FlappyGame.BASE_PIPE_WIDTH * this.scale;
    const capHeight = FlappyGame.BASE_PIPE_CAP_HEIGHT * this.scale;
    const capExtra = 4 * this.scale; // 帽子比管道宽出的部分

    // 上管道
    // 管道主体
    ctx.fillStyle = '#5cb85c';
    ctx.fillRect(pipe.x, 0, pipeWidth, pipe.topHeight);
    // 管道边框
    ctx.strokeStyle = '#3a7a3a';
    ctx.lineWidth = 2;
    ctx.strokeRect(pipe.x, 0, pipeWidth, pipe.topHeight);
    // 管道帽子
    ctx.fillStyle = '#5cb85c';
    ctx.fillRect(pipe.x - capExtra, pipe.topHeight - capHeight, pipeWidth + capExtra * 2, capHeight);
    ctx.strokeStyle = '#3a7a3a';
    ctx.lineWidth = 2;
    ctx.strokeRect(pipe.x - capExtra, pipe.topHeight - capHeight, pipeWidth + capExtra * 2, capHeight);
    // 管道高光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fillRect(pipe.x + 4 * this.scale, 0, 8 * this.scale, pipe.topHeight - capHeight);

    // 下管道
    const bottomY = pipe.topHeight + pipe.gap;
    const bottomHeight = this.canvasHeight - this.groundHeight - bottomY;
    // 管道帽子
    ctx.fillStyle = '#5cb85c';
    ctx.fillRect(pipe.x - capExtra, bottomY, pipeWidth + capExtra * 2, capHeight);
    ctx.strokeStyle = '#3a7a3a';
    ctx.lineWidth = 2;
    ctx.strokeRect(pipe.x - capExtra, bottomY, pipeWidth + capExtra * 2, capHeight);
    // 管道主体
    ctx.fillStyle = '#5cb85c';
    ctx.fillRect(pipe.x, bottomY + capHeight, pipeWidth, bottomHeight - capHeight);
    ctx.strokeStyle = '#3a7a3a';
    ctx.lineWidth = 2;
    ctx.strokeRect(pipe.x, bottomY + capHeight, pipeWidth, bottomHeight - capHeight);
    // 管道高光
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.fillRect(pipe.x + 4 * this.scale, bottomY + capHeight, 8 * this.scale, bottomHeight - capHeight);
  }

  private drawScore(ctx: CanvasRenderingContext2D, w: number): void {
    if (this.gameState === 'ready') return;

    const text = String(this.score);
    ctx.font = 'bold 48px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    // 黑色描边
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4;
    ctx.strokeText(text, w / 2, 50);

    // 白色填充
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, w / 2, 50);
  }

  private drawReadyText(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.font = 'bold 32px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 描边
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4;
    ctx.strokeText('点击开始', w / 2, h / 2 + 60);

    // 填充
    ctx.fillStyle = '#ffffff';
    ctx.fillText('点击开始', w / 2, h / 2 + 60);
  }

  private drawGameOver(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // 半透明遮罩
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    ctx.fillRect(0, 0, w, h);

    // 游戏结束文字
    ctx.font = 'bold 36px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 4;
    ctx.strokeText('游戏结束', w / 2, h / 2 - 40);
    ctx.fillStyle = '#ff4444';
    ctx.fillText('游戏结束', w / 2, h / 2 - 40);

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
    ctx.fillStyle = '#ffdd44';
    ctx.fillText(`最高分: ${this.bestScore}`, w / 2, h / 2 + 45);
  }

  private gameLoop(): void {
    if (this.isPaused) return;

    this.update();
    this.render();

    this.animFrameId = requestAnimationFrame(() => this.gameLoop());
  }
}
