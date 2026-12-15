import type { GameBase, GameState } from './types';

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

// 7种标准方块定义
const TETROMINOES: Record<string, { shapes: number[][][]; color: string }> = {
  I: {
    shapes: [
      [[0,0],[0,1],[0,2],[0,3]],
      [[0,0],[1,0],[2,0],[3,0]],
      [[0,0],[0,1],[0,2],[0,3]],
      [[0,0],[1,0],[2,0],[3,0]],
    ],
    color: '#06b6d4', // cyan
  },
  O: {
    shapes: [
      [[0,0],[0,1],[1,0],[1,1]],
      [[0,0],[0,1],[1,0],[1,1]],
      [[0,0],[0,1],[1,0],[1,1]],
      [[0,0],[0,1],[1,0],[1,1]],
    ],
    color: '#eab308', // yellow
  },
  T: {
    shapes: [
      [[0,0],[0,1],[0,2],[1,1]],
      [[0,0],[1,0],[2,0],[1,1]],
      [[1,0],[1,1],[1,2],[0,1]],
      [[0,1],[1,0],[1,1],[2,1]],
    ],
    color: '#a855f7', // purple
  },
  S: {
    shapes: [
      [[0,1],[0,2],[1,0],[1,1]],
      [[0,0],[1,0],[1,1],[2,1]],
      [[0,1],[0,2],[1,0],[1,1]],
      [[0,0],[1,0],[1,1],[2,1]],
    ],
    color: '#22c55e', // green
  },
  Z: {
    shapes: [
      [[0,0],[0,1],[1,1],[1,2]],
      [[0,1],[1,0],[1,1],[2,0]],
      [[0,0],[0,1],[1,1],[1,2]],
      [[0,1],[1,0],[1,1],[2,0]],
    ],
    color: '#ef4444', // red
  },
  J: {
    shapes: [
      [[0,0],[1,0],[1,1],[1,2]],
      [[0,0],[0,1],[1,0],[2,0]],
      [[0,0],[0,1],[0,2],[1,2]],
      [[0,1],[1,1],[2,0],[2,1]],
    ],
    color: '#3b82f6', // blue
  },
  L: {
    shapes: [
      [[0,2],[1,0],[1,1],[1,2]],
      [[0,0],[1,0],[2,0],[2,1]],
      [[0,0],[0,1],[0,2],[1,0]],
      [[0,0],[0,1],[1,1],[2,1]],
    ],
    color: '#f97316', // orange
  },
};

const PIECE_TYPES = Object.keys(TETROMINOES);

const COLS = 10;
const ROWS = 20;
const STORAGE_KEY = 'tetris_best';

export class TetrisGame implements GameBase {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private dpr = 1;

  // 游戏区域偏移（居中显示）
  private offsetX = 0;
  private offsetY = 0;
  private cellSize = 0;

  // 游戏状态
  private board: (string | null)[][] = [];
  private score = 0;
  private level = 1;
  private lines = 0;
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private highScore = 0;

  // 当前方块
  private currentType = '';
  private currentRotation = 0;
  private currentX = 0;
  private currentY = 0;

  // 下一个方块
  private nextType = '';

  // 计时器
  private dropTimer: ReturnType<typeof setInterval> | null = null;
  private animFrameId: number | null = null;

  // 粒子
  private particles: Particle[] = [];

  // 回调
  private gameOverCallback: ((score: number) => void) | null = null;

  // 事件绑定引用
  private boundKeyDown: ((e: KeyboardEvent) => void) | null = null;
  private boundTouchStart: ((e: TouchEvent) => void) | null = null;
  private boundTouchMove: ((e: TouchEvent) => void) | null = null;
  private boundTouchEnd: ((e: TouchEvent) => void) | null = null;
  private boundResize: (() => void) | null = null;

  // 触摸
  private touchStartX = 0;
  private touchStartY = 0;
  private touchStartTime = 0;

  init(container: HTMLElement): void {
    this.container = container;
    this.dpr = window.devicePixelRatio || 1;

    // 读取最高分
    this.highScore = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10);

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

    this.resizeCanvas();

    // 绑定事件
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundTouchStart = this.handleTouchStart.bind(this);
    this.boundTouchMove = this.handleTouchMove.bind(this);
    this.boundTouchEnd = this.handleTouchEnd.bind(this);
    this.boundResize = this.resizeCanvas.bind(this);

    window.addEventListener('keydown', this.boundKeyDown);
    this.canvas.addEventListener('touchstart', this.boundTouchStart, { passive: false });
    this.canvas.addEventListener('touchmove', this.boundTouchMove, { passive: false });
    this.canvas.addEventListener('touchend', this.boundTouchEnd, { passive: false });
    window.addEventListener('resize', this.boundResize);

    this.drawInitialScreen();
  }

  start(): void {
    this.score = 0;
    this.level = 1;
    this.lines = 0;
    this.isPlaying = true;
    this.isPaused = false;
    this.isGameOver = false;
    this.particles = [];

    // 初始化棋盘
    this.board = [];
    for (let r = 0; r < ROWS; r++) {
      this.board.push(new Array(COLS).fill(null));
    }

    // 生成方块
    this.nextType = this.randomPiece();
    this.spawnPiece();

    // 启动下落计时器
    this.startDropTimer();

    // 启动渲染循环
    this.startRenderLoop();
  }

  pause(): void {
    if (!this.isPlaying || this.isGameOver) return;
    this.isPaused = true;
    this.stopDropTimer();
  }

  resume(): void {
    if (!this.isPlaying || this.isGameOver || !this.isPaused) return;
    this.isPaused = false;
    this.startDropTimer();
  }

  destroy(): void {
    this.isPlaying = false;
    this.stopDropTimer();
    this.stopRenderLoop();

    if (this.boundKeyDown) window.removeEventListener('keydown', this.boundKeyDown);
    if (this.boundTouchStart && this.canvas) {
      this.canvas.removeEventListener('touchstart', this.boundTouchStart);
    }
    if (this.boundTouchMove && this.canvas) {
      this.canvas.removeEventListener('touchmove', this.boundTouchMove);
    }
    if (this.boundTouchEnd && this.canvas) {
      this.canvas.removeEventListener('touchend', this.boundTouchEnd);
    }
    if (this.boundResize) window.removeEventListener('resize', this.boundResize);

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

    this.calculateLayout(w, h);

    if (this.isPlaying) {
      this.render();
    } else {
      this.drawInitialScreen();
    }
  }

  private calculateLayout(containerW: number, containerH: number): void {
    // 侧边信息栏宽度占比（窄屏时不保留侧边栏空间）
    const sidePanelRatio = containerW < 350 ? 0 : 0.28;
    const sidePanelW = containerW * sidePanelRatio;
    const gameAreaW = containerW - sidePanelW;
    const gameAreaH = containerH;

    // 计算格子大小，使 10x20 网格适配游戏区域
    const cellByW = gameAreaW / COLS;
    const cellByH = gameAreaH / ROWS;
    this.cellSize = Math.floor(Math.min(cellByW, cellByH));

    // 游戏区域实际像素
    const gridW = this.cellSize * COLS;
    const gridH = this.cellSize * ROWS;

    // 居中偏移（在游戏区域内居中）
    this.offsetX = (gameAreaW - gridW) / 2;
    this.offsetY = (gameAreaH - gridH) / 2;
  }

  private drawInitialScreen(): void {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    this.drawGridBackground(ctx);

    ctx.fillStyle = '#94a3b8';
    ctx.font = `${16 * this.dpr}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('按开始按钮开始游戏', w / 2, h / 2);
  }

  private drawGridBackground(ctx: CanvasRenderingContext2D): void {
    const gs = this.cellSize * this.dpr;
    const ox = this.offsetX * this.dpr;
    const oy = this.offsetY * this.dpr;

    // 游戏区域背景
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(ox, oy, COLS * gs, ROWS * gs);

    // 网格线
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
    ctx.lineWidth = 1;
    for (let c = 0; c <= COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(ox + c * gs, oy);
      ctx.lineTo(ox + c * gs, oy + ROWS * gs);
      ctx.stroke();
    }
    for (let r = 0; r <= ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(ox, oy + r * gs);
      ctx.lineTo(ox + COLS * gs, oy + r * gs);
      ctx.stroke();
    }

    // 边框
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.15)';
    ctx.lineWidth = 2 * this.dpr;
    ctx.strokeRect(ox, oy, COLS * gs, ROWS * gs);
  }

  private startDropTimer(): void {
    this.stopDropTimer();
    this.dropTimer = setInterval(() => this.tick(), this.getSpeed());
  }

  private stopDropTimer(): void {
    if (this.dropTimer !== null) {
      clearInterval(this.dropTimer);
      this.dropTimer = null;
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

  private randomPiece(): string {
    return PIECE_TYPES[Math.floor(Math.random() * PIECE_TYPES.length)];
  }

  private spawnPiece(): void {
    this.currentType = this.nextType;
    this.nextType = this.randomPiece();
    this.currentRotation = 0;
    this.currentX = Math.floor(COLS / 2) - 1;
    this.currentY = 0;

    // 检查是否可以放置
    if (!this.canPlace(this.currentType, this.currentRotation, this.currentX, this.currentY)) {
      this.endGame();
    }
  }

  private getShape(type: string, rotation: number): number[][] {
    return TETROMINOES[type].shapes[rotation % TETROMINOES[type].shapes.length];
  }

  private canPlace(type: string, rotation: number, x: number, y: number): boolean {
    const shape = this.getShape(type, rotation);
    for (const [dy, dx] of shape) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < 0 || nx >= COLS || ny >= ROWS) return false;
      if (ny >= 0 && this.board[ny][nx] !== null) return false;
    }
    return true;
  }

  private lockPiece(): void {
    const shape = this.getShape(this.currentType, this.currentRotation);
    const color = TETROMINOES[this.currentType].color;
    for (const [dy, dx] of shape) {
      const nx = this.currentX + dx;
      const ny = this.currentY + dy;
      if (ny >= 0 && ny < ROWS && nx >= 0 && nx < COLS) {
        this.board[ny][nx] = color;
      }
    }

    // 检查消行
    this.clearLines();

    // 生成新方块
    this.spawnPiece();
  }

  private clearLines(): void {
    const fullRows: number[] = [];
    for (let r = 0; r < ROWS; r++) {
      if (this.board[r].every(cell => cell !== null)) {
        fullRows.push(r);
      }
    }

    if (fullRows.length === 0) return;

    // 生成粒子效果
    for (const row of fullRows) {
      this.spawnLineParticles(row);
    }

    // 消除行
    for (const row of fullRows) {
      this.board.splice(row, 1);
      this.board.unshift(new Array(COLS).fill(null));
    }

    // 计分
    const lineScores = [0, 100, 300, 500, 800];
    this.score += (lineScores[fullRows.length] || 800) * this.level;
    this.lines += fullRows.length;
    this.level = Math.floor(this.lines / 10) + 1;

    // 更新速度
    this.startDropTimer();
  }

  private getGhostY(): number {
    let ghostY = this.currentY;
    while (this.canPlace(this.currentType, this.currentRotation, this.currentX, ghostY + 1)) {
      ghostY++;
    }
    return ghostY;
  }

  private tick(): void {
    if (!this.isPlaying || this.isPaused || this.isGameOver) return;
    if (this.canPlace(this.currentType, this.currentRotation, this.currentX, this.currentY + 1)) {
      this.currentY++;
    } else {
      this.lockPiece();
    }
  }

  private moveLeft(): void {
    if (this.canPlace(this.currentType, this.currentRotation, this.currentX - 1, this.currentY)) {
      this.currentX--;
    }
  }

  private moveRight(): void {
    if (this.canPlace(this.currentType, this.currentRotation, this.currentX + 1, this.currentY)) {
      this.currentX++;
    }
  }

  private moveDown(): void {
    if (this.canPlace(this.currentType, this.currentRotation, this.currentX, this.currentY + 1)) {
      this.currentY++;
    }
  }

  private rotate(): void {
    const newRotation = (this.currentRotation + 1) % TETROMINOES[this.currentType].shapes.length;
    // 尝试原位旋转
    if (this.canPlace(this.currentType, newRotation, this.currentX, this.currentY)) {
      this.currentRotation = newRotation;
      return;
    }
    // 墙踢：尝试左移1格
    if (this.canPlace(this.currentType, newRotation, this.currentX - 1, this.currentY)) {
      this.currentX -= 1;
      this.currentRotation = newRotation;
      return;
    }
    // 墙踢：尝试右移1格
    if (this.canPlace(this.currentType, newRotation, this.currentX + 1, this.currentY)) {
      this.currentX += 1;
      this.currentRotation = newRotation;
      return;
    }
    // 墙踢：尝试左移2格（I型）
    if (this.canPlace(this.currentType, newRotation, this.currentX - 2, this.currentY)) {
      this.currentX -= 2;
      this.currentRotation = newRotation;
      return;
    }
    // 墙踢：尝试右移2格（I型）
    if (this.canPlace(this.currentType, newRotation, this.currentX + 2, this.currentY)) {
      this.currentX += 2;
      this.currentRotation = newRotation;
      return;
    }
  }

  private hardDrop(): void {
    const ghostY = this.getGhostY();
    this.score += (ghostY - this.currentY) * 2;
    this.currentY = ghostY;
    this.lockPiece();
  }

  private getSpeed(): number {
    // 等级越高速度越快
    const speeds = [800, 720, 630, 550, 470, 380, 300, 220, 150, 100, 80, 60, 50, 40, 30];
    return speeds[Math.min(this.level - 1, speeds.length - 1)];
  }

  private render(): void {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const gs = this.cellSize * this.dpr;
    const ox = this.offsetX * this.dpr;
    const oy = this.offsetY * this.dpr;

    // 清空
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // 绘制网格背景
    this.drawGridBackground(ctx);

    // 绘制已锁定的方块
    this.renderBoard(ctx, gs, ox, oy);

    if (!this.isGameOver && this.isPlaying) {
      // 绘制幽灵方块
      this.renderGhost(ctx, gs, ox, oy);

      // 绘制当前方块
      this.renderCurrentPiece(ctx, gs, ox, oy);
    }

    // 更新和绘制粒子
    this.updateAndRenderParticles(ctx);

    // 绘制侧边信息
    this.renderSidePanel(ctx, w);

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

  private renderBoard(ctx: CanvasRenderingContext2D, gs: number, ox: number, oy: number): void {
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const color = this.board[r][c];
        if (color) {
          this.drawCell(ctx, ox + c * gs, oy + r * gs, gs, color, 1);
        }
      }
    }
  }

  private renderCurrentPiece(ctx: CanvasRenderingContext2D, gs: number, ox: number, oy: number): void {
    const shape = this.getShape(this.currentType, this.currentRotation);
    const color = TETROMINOES[this.currentType].color;
    for (const [dy, dx] of shape) {
      const nx = this.currentX + dx;
      const ny = this.currentY + dy;
      if (ny >= 0) {
        this.drawCell(ctx, ox + nx * gs, oy + ny * gs, gs, color, 1);
      }
    }
  }

  private renderGhost(ctx: CanvasRenderingContext2D, gs: number, ox: number, oy: number): void {
    const ghostY = this.getGhostY();
    if (ghostY === this.currentY) return;
    const shape = this.getShape(this.currentType, this.currentRotation);
    const color = TETROMINOES[this.currentType].color;
    for (const [dy, dx] of shape) {
      const nx = this.currentX + dx;
      const ny = ghostY + dy;
      if (ny >= 0) {
        this.drawCell(ctx, ox + nx * gs, oy + ny * gs, gs, color, 0.2);
      }
    }
  }

  private drawCell(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, alpha: number): void {
    const padding = 1 * this.dpr;
    const cellW = size - padding * 2;

    ctx.globalAlpha = alpha;

    // 主体
    ctx.fillStyle = color;
    ctx.fillRect(x + padding, y + padding, cellW, cellW);

    // 高光（左上）
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(x + padding, y + padding, cellW, cellW * 0.15);
    ctx.fillRect(x + padding, y + padding, cellW * 0.15, cellW);

    // 阴影（右下）
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.fillRect(x + padding, y + padding + cellW * 0.85, cellW, cellW * 0.15);
    ctx.fillRect(x + padding + cellW * 0.85, y + padding, cellW * 0.15, cellW);

    ctx.globalAlpha = 1;
  }

  private renderSidePanel(ctx: CanvasRenderingContext2D, canvasW: number): void {
    const gridW = this.cellSize * COLS * this.dpr;
    const panelX = this.offsetX * this.dpr + gridW + 20 * this.dpr;
    const panelY = this.offsetY * this.dpr;
    const panelW = canvasW - panelX - 10 * this.dpr;

    if (panelW < 40 * this.dpr) return; // 空间太小不绘制

    const labelSize = Math.max(10, Math.min(13, panelW / 7)) * this.dpr;
    const valueSize = Math.max(14, Math.min(20, panelW / 4)) * this.dpr;

    let y = panelY;

    // 分数
    ctx.fillStyle = '#94a3b8';
    ctx.font = `${labelSize}px system-ui, sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('分数', panelX, y);
    y += labelSize + 4 * this.dpr;
    ctx.fillStyle = '#f9f6f2';
    ctx.font = `bold ${valueSize}px system-ui, sans-serif`;
    ctx.fillText(`${this.score}`, panelX, y);
    y += valueSize + 16 * this.dpr;

    // 等级
    ctx.fillStyle = '#94a3b8';
    ctx.font = `${labelSize}px system-ui, sans-serif`;
    ctx.fillText('等级', panelX, y);
    y += labelSize + 4 * this.dpr;
    ctx.fillStyle = '#f9f6f2';
    ctx.font = `bold ${valueSize}px system-ui, sans-serif`;
    ctx.fillText(`${this.level}`, panelX, y);
    y += valueSize + 16 * this.dpr;

    // 行数
    ctx.fillStyle = '#94a3b8';
    ctx.font = `${labelSize}px system-ui, sans-serif`;
    ctx.fillText('行数', panelX, y);
    y += labelSize + 4 * this.dpr;
    ctx.fillStyle = '#f9f6f2';
    ctx.font = `bold ${valueSize}px system-ui, sans-serif`;
    ctx.fillText(`${this.lines}`, panelX, y);
    y += valueSize + 20 * this.dpr;

    // 下一个
    ctx.fillStyle = '#94a3b8';
    ctx.font = `${labelSize}px system-ui, sans-serif`;
    ctx.fillText('下一个', panelX, y);
    y += labelSize + 8 * this.dpr;

    // 绘制下一个方块预览
    this.renderNextPreview(ctx, panelX, y, panelW);
  }

  private renderNextPreview(ctx: CanvasRenderingContext2D, px: number, py: number, panelW: number): void {
    const shape = this.getShape(this.nextType, 0);
    const color = TETROMINOES[this.nextType].color;

    // 计算预览方块的边界
    let minC = Infinity, maxC = -Infinity, minR = Infinity, maxR = -Infinity;
    for (const [r, c] of shape) {
      minC = Math.min(minC, c);
      maxC = Math.max(maxC, c);
      minR = Math.min(minR, r);
      maxR = Math.max(maxR, r);
    }
    const pieceW = maxC - minC + 1;
    const pieceH = maxR - minR + 1;

    const previewCellSize = Math.min(panelW / 5, 24 * this.dpr);
    const previewW = pieceW * previewCellSize;
    const previewH = pieceH * previewCellSize;
    const startX = px + (panelW - previewW) / 2;
    const startY = py;

    // 预览背景
    ctx.fillStyle = 'rgba(30, 41, 59, 0.6)';
    const bgPad = 8 * this.dpr;
    this.roundRect(ctx, px - bgPad / 2, startY - bgPad / 2, panelW + bgPad, previewH + bgPad, 6 * this.dpr);
    ctx.fill();

    for (const [r, c] of shape) {
      const x = startX + (c - minC) * previewCellSize;
      const y = startY + (r - minR) * previewCellSize;
      this.drawCell(ctx, x, y, previewCellSize, color, 1);
    }
  }

  private spawnLineParticles(row: number): void {
    const gs = this.cellSize * this.dpr;
    const ox = this.offsetX * this.dpr;
    const oy = this.offsetY * this.dpr;
    const cy = oy + row * gs + gs / 2;
    const colors = ['#06b6d4', '#eab308', '#a855f7', '#22c55e', '#ef4444', '#3b82f6', '#f97316', '#f9f6f2'];

    for (let c = 0; c < COLS; c++) {
      const cx = ox + c * gs + gs / 2;
      for (let i = 0; i < 4; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.5 + Math.random() * 3;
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
  }

  private updateAndRenderParticles(ctx: CanvasRenderingContext2D): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.025;
      p.vx *= 0.97;
      p.vy *= 0.97;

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

  private endGame(): void {
    // 结算只允许发生一次（spawnPiece/lockPiece 可能重入）
    if (this.isGameOver) return;
    this.isPlaying = false;
    this.isGameOver = true;
    this.stopDropTimer();

    // 更新最高分
    if (this.score > this.highScore) {
      this.highScore = this.score;
      localStorage.setItem(STORAGE_KEY, String(this.highScore));
    }

    if (this.gameOverCallback) {
      this.gameOverCallback(this.score);
    }
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.isPlaying || this.isGameOver) return;
    if (this.isPaused && e.key !== 'Escape') return;

    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        this.moveLeft();
        break;
      case 'ArrowRight':
        e.preventDefault();
        this.moveRight();
        break;
      case 'ArrowDown':
        e.preventDefault();
        this.moveDown();
        break;
      case 'ArrowUp':
        e.preventDefault();
        this.rotate();
        break;
      case ' ':
        e.preventDefault();
        this.hardDrop();
        break;
    }
  }

  private handleTouchStart(e: TouchEvent): void {
    e.preventDefault();
    const touch = e.touches[0];
    this.touchStartX = touch.clientX;
    this.touchStartY = touch.clientY;
    this.touchStartTime = Date.now();
  }

  private handleTouchMove(e: TouchEvent): void {
    e.preventDefault();
  }

  private handleTouchEnd(e: TouchEvent): void {
    e.preventDefault();
    if (!this.isPlaying || this.isGameOver || this.isPaused) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - this.touchStartX;
    const dy = touch.clientY - this.touchStartY;
    const dt = Date.now() - this.touchStartTime;
    const minSwipe = 30;

    // 短按 = 旋转
    if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe && dt < 300) {
      this.rotate();
      return;
    }

    if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      // 水平滑动
      if (dx > 0) this.moveRight();
      else this.moveLeft();
    } else {
      // 垂直滑动
      if (dy > minSwipe * 2) {
        // 快速下滑 = 硬降
        this.hardDrop();
      } else if (dy > 0) {
        this.moveDown();
      }
    }
  }
}
