import type { GameBase, GameState, GameResult } from './types';

// 棋子类型：0=空, 1=黑, 2=白
type CellState = 0 | 1 | 2;

// 坐标
interface Pos {
  row: number;
  col: number;
}

const BOARD_SIZE = 15;
const STORAGE_KEY = 'gomoku_best';

// 星位：天元 + 四角星
const STAR_POINTS: Pos[] = [
  { row: 7, col: 7 },   // 天元
  { row: 3, col: 3 },   // 左上
  { row: 3, col: 11 },  // 右上
  { row: 11, col: 3 },  // 左下
  { row: 11, col: 11 }, // 右下
];

// AI 评估分数表
const SCORE_TABLE: Record<number, number> = {
  5: 100000,   // 连五
  4: 10000,    // 活四
  3: 1000,     // 活三
  2: 100,      // 活二
  1: 10,       // 活一
};

export class GomokuGame implements GameBase {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;

  private board: CellState[][] = [];
  private currentPlayer: CellState = 1; // 1=黑(玩家), 2=白(AI)
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private score = 0;
  private level = 1;
  private highScore = 0;
  private gameOverCallback: ((score: number, result?: GameResult) => void) | null = null;

  private lastMove: Pos | null = null;
  private hoverPos: Pos | null = null;
  private winLine: Pos[] | null = null;

  // 布局参数
  private dpr = 1;
  private cellSize = 0;
  private padding = 0;
  private boardPixelSize = 0;

  // 事件绑定引用
  private boundClick: ((e: MouseEvent) => void) | null = null;
  private boundMouseMove: ((e: MouseEvent) => void) | null = null;
  private boundMouseLeave: (() => void) | null = null;
  private boundTouchStart: ((e: TouchEvent) => void) | null = null;
  private boundResize: (() => void) | null = null;

  // AI 延迟
  private aiTimer: ReturnType<typeof setTimeout> | null = null;

  init(container: HTMLElement): void {
    this.container = container;
    this.dpr = window.devicePixelRatio || 1;

    // 加载最高分
    try {
      this.highScore = parseInt(localStorage.getItem(STORAGE_KEY) || '0', 10);
    } catch { /* ignore */ }

    // 创建画布
    this.canvas = document.createElement('canvas');
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.borderRadius = '8px';
    this.canvas.style.cursor = 'pointer';
    container.innerHTML = '';
    container.appendChild(this.canvas);

    this.ctx = this.canvas.getContext('2d');
    if (!this.ctx) return;

    // 计算布局
    this.resizeCanvas();

    // 绑定事件
    this.boundClick = this.handleClick.bind(this);
    this.boundMouseMove = this.handleMouseMove.bind(this);
    this.boundMouseLeave = this.handleMouseLeave.bind(this);
    this.boundTouchStart = this.handleTouchStart.bind(this);
    this.boundResize = this.resizeCanvas.bind(this);

    this.canvas.addEventListener('click', this.boundClick);
    this.canvas.addEventListener('mousemove', this.boundMouseMove);
    this.canvas.addEventListener('mouseleave', this.boundMouseLeave);
    this.canvas.addEventListener('touchstart', this.boundTouchStart, { passive: false });
    window.addEventListener('resize', this.boundResize);

    // 绘制初始界面
    this.drawInitialScreen();
  }

  start(): void {
    this.resetBoard();
    this.isPlaying = true;
    this.isPaused = false;
    this.isGameOver = false;
    this.score = 0;
    this.currentPlayer = 1;
    this.lastMove = null;
    this.winLine = null;
    this.render();
  }

  pause(): void {
    if (!this.isPlaying || this.isGameOver) return;
    this.isPaused = true;
    this.render();
  }

  resume(): void {
    if (!this.isPlaying || this.isGameOver || !this.isPaused) return;
    this.isPaused = false;
    if (this.currentPlayer === 2) {
      this.scheduleAiMove();
    }
    this.render();
  }

  destroy(): void {
    this.isPlaying = false;
    this.cancelAiTimer();

    if (this.boundClick && this.canvas) {
      this.canvas.removeEventListener('click', this.boundClick);
    }
    if (this.boundMouseMove && this.canvas) {
      this.canvas.removeEventListener('mousemove', this.boundMouseMove);
    }
    if (this.boundMouseLeave && this.canvas) {
      this.canvas.removeEventListener('mouseleave', this.boundMouseLeave);
    }
    if (this.boundTouchStart && this.canvas) {
      this.canvas.removeEventListener('touchstart', this.boundTouchStart);
    }
    if (this.boundResize) {
      window.removeEventListener('resize', this.boundResize);
    }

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

  private resetBoard(): void {
    this.board = [];
    for (let r = 0; r < BOARD_SIZE; r++) {
      this.board[r] = [];
      for (let c = 0; c < BOARD_SIZE; c++) {
        this.board[r][c] = 0;
      }
    }
  }

  private resizeCanvas(): void {
    if (!this.canvas || !this.container) return;
    const rect = this.container.getBoundingClientRect();
    const size = Math.min(rect.width, rect.height);

    this.canvas.width = size * this.dpr;
    this.canvas.height = size * this.dpr;
    this.canvas.style.width = `${size}px`;
    this.canvas.style.height = `${size}px`;

    // 计算棋盘布局
    this.padding = Math.max(20, size * 0.04);
    this.cellSize = (size - this.padding * 2) / (BOARD_SIZE - 1);
    this.boardPixelSize = size;

    if (this.isPlaying || this.isGameOver) {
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

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    this.drawBoard(ctx);

    // 提示文字
    ctx.fillStyle = '#94a3b8';
    ctx.font = `${16 * this.dpr}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('点击开始按钮开始游戏', w / 2, h / 2);
  }

  private render(): void {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // 背景
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, w, h);

    // 棋盘
    this.drawBoard(ctx);

    // 棋子
    this.drawStones(ctx);

    // 悬停预览
    if (this.hoverPos && !this.isGameOver && !this.isPaused && this.currentPlayer === 1) {
      this.drawHoverPreview(ctx);
    }

    // 最后落子标记
    if (this.lastMove && !this.isGameOver) {
      this.drawLastMoveIndicator(ctx);
    }

    // 胜利连线
    if (this.winLine) {
      this.drawWinLine(ctx);
    }

    // 信息栏
    this.drawInfoBar(ctx);

    // 游戏结束遮罩
    if (this.isGameOver) {
      this.drawGameOverOverlay(ctx);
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

  private drawBoard(ctx: CanvasRenderingContext2D): void {
    const p = this.padding * this.dpr;
    const cs = this.cellSize * this.dpr;

    // 棋盘底色
    const boardLeft = p;
    const boardTop = p;
    const boardRight = p + (BOARD_SIZE - 1) * cs;
    const boardBottom = p + (BOARD_SIZE - 1) * cs;

    ctx.fillStyle = '#1e293b';
    ctx.fillRect(
      boardLeft - cs * 0.5,
      boardTop - cs * 0.5,
      (BOARD_SIZE - 1) * cs + cs,
      (BOARD_SIZE - 1) * cs + cs
    );

    // 网格线
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1 * this.dpr;
    for (let i = 0; i < BOARD_SIZE; i++) {
      // 横线
      ctx.beginPath();
      ctx.moveTo(boardLeft, p + i * cs);
      ctx.lineTo(boardRight, p + i * cs);
      ctx.stroke();
      // 竖线
      ctx.beginPath();
      ctx.moveTo(p + i * cs, boardTop);
      ctx.lineTo(p + i * cs, boardBottom);
      ctx.stroke();
    }

    // 星位
    for (const sp of STAR_POINTS) {
      const x = p + sp.col * cs;
      const y = p + sp.row * cs;
      ctx.beginPath();
      ctx.arc(x, y, 4 * this.dpr, 0, Math.PI * 2);
      ctx.fillStyle = '#475569';
      ctx.fill();
    }
  }

  private drawStones(ctx: CanvasRenderingContext2D): void {
    const p = this.padding * this.dpr;
    const cs = this.cellSize * this.dpr;
    const radius = cs * 0.42;

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cell = this.board[r][c];
        if (cell === 0) continue;

        const x = p + c * cs;
        const y = p + r * cs;

        if (cell === 1) {
          // 黑子
          this.drawBlackStone(ctx, x, y, radius);
        } else {
          // 白子
          this.drawWhiteStone(ctx, x, y, radius);
        }
      }
    }
  }

  private drawBlackStone(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
    // 阴影
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)';
    ctx.shadowBlur = 6 * this.dpr;
    ctx.shadowOffsetX = 2 * this.dpr;
    ctx.shadowOffsetY = 2 * this.dpr;

    // 渐变
    const grad = ctx.createRadialGradient(
      x - radius * 0.3, y - radius * 0.3, radius * 0.1,
      x, y, radius
    );
    grad.addColorStop(0, '#555555');
    grad.addColorStop(1, '#111111');

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
  }

  private drawWhiteStone(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
    // 阴影
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
    ctx.shadowBlur = 6 * this.dpr;
    ctx.shadowOffsetX = 2 * this.dpr;
    ctx.shadowOffsetY = 2 * this.dpr;

    // 渐变
    const grad = ctx.createRadialGradient(
      x - radius * 0.3, y - radius * 0.3, radius * 0.1,
      x, y, radius
    );
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(1, '#cccccc');

    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // 边框
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#999999';
    ctx.lineWidth = 1 * this.dpr;
    ctx.stroke();
  }

  private drawHoverPreview(ctx: CanvasRenderingContext2D): void {
    if (!this.hoverPos) return;
    const { row, col } = this.hoverPos;
    if (this.board[row][col] !== 0) return;

    const p = this.padding * this.dpr;
    const cs = this.cellSize * this.dpr;
    const x = p + col * cs;
    const y = p + row * cs;
    const radius = cs * 0.42;

    ctx.globalAlpha = 0.4;
    this.drawBlackStone(ctx, x, y, radius);
    ctx.globalAlpha = 1;
  }

  private drawLastMoveIndicator(ctx: CanvasRenderingContext2D): void {
    if (!this.lastMove) return;
    const p = this.padding * this.dpr;
    const cs = this.cellSize * this.dpr;
    const x = p + this.lastMove.col * cs;
    const y = p + this.lastMove.row * cs;
    const cell = this.board[this.lastMove.row][this.lastMove.col];

    const indicatorRadius = cs * 0.12;
    ctx.beginPath();
    ctx.arc(x, y, indicatorRadius, 0, Math.PI * 2);
    ctx.fillStyle = cell === 1 ? '#ef4444' : '#fbbf24';
    ctx.fill();
  }

  private drawWinLine(ctx: CanvasRenderingContext2D): void {
    if (!this.winLine || this.winLine.length < 2) return;
    const p = this.padding * this.dpr;
    const cs = this.cellSize * this.dpr;

    const first = this.winLine[0];
    const last = this.winLine[this.winLine.length - 1];

    ctx.save();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3 * this.dpr;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#ef4444';
    ctx.shadowBlur = 10 * this.dpr;

    ctx.beginPath();
    ctx.moveTo(p + first.col * cs, p + first.row * cs);
    ctx.lineTo(p + last.col * cs, p + last.row * cs);
    ctx.stroke();
    ctx.restore();

    // 高亮胜利棋子
    for (const pos of this.winLine) {
      const x = p + pos.col * cs;
      const y = p + pos.row * cs;
      const radius = this.cellSize * this.dpr * 0.42;
      ctx.beginPath();
      ctx.arc(x, y, radius + 2 * this.dpr, 0, Math.PI * 2);
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2 * this.dpr;
      ctx.stroke();
    }
  }

  private drawInfoBar(ctx: CanvasRenderingContext2D): void {
    const w = this.canvas!.width;
    const fontSize = 14 * this.dpr;

    ctx.save();
    ctx.font = `${fontSize}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';

    const y = 4 * this.dpr;
    const label = this.isGameOver
      ? '游戏结束'
      : this.currentPlayer === 1
        ? '黑方回合'
        : '白方回合';

    ctx.fillStyle = this.currentPlayer === 1 ? '#e2e8f0' : '#94a3b8';
    ctx.fillText(label, w / 2, y);
    ctx.restore();
  }

  private drawGameOverOverlay(ctx: CanvasRenderingContext2D): void {
    const w = this.canvas!.width;
    const h = this.canvas!.height;

    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(0, 0, w, h);

    const isWin = this.score === 100;
    const isDraw = this.score === 50;

    let title: string;
    let titleColor: string;
    if (isWin) {
      title = '黑方胜利！';
      titleColor = '#22c55e';
    } else if (isDraw) {
      title = '平局';
      titleColor = '#eab308';
    } else {
      title = '白方胜利！';
      titleColor = '#ef4444';
    }

    ctx.fillStyle = titleColor;
    ctx.font = `bold ${28 * this.dpr}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(title, w / 2, h / 2 - 20 * this.dpr);

    ctx.fillStyle = '#f9f6f2';
    ctx.font = `${18 * this.dpr}px system-ui, sans-serif`;
    ctx.fillText(`得分: ${this.score}`, w / 2, h / 2 + 20 * this.dpr);
  }

  // ========== 事件处理 ==========

  private getGridPos(clientX: number, clientY: number): Pos | null {
    if (!this.canvas) return null;
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left) * this.dpr;
    const y = (clientY - rect.top) * this.dpr;

    const p = this.padding * this.dpr;
    const cs = this.cellSize * this.dpr;

    const col = Math.round((x - p) / cs);
    const row = Math.round((y - p) / cs);

    if (row < 0 || row >= BOARD_SIZE || col < 0 || col >= BOARD_SIZE) return null;

    // 检查是否足够接近交叉点
    const gridX = p + col * cs;
    const gridY = p + row * cs;
    const dist = Math.sqrt((x - gridX) ** 2 + (y - gridY) ** 2);
    if (dist > cs * 0.5) return null;

    return { row, col };
  }

  private handleClick(e: MouseEvent): void {
    if (this.isGameOver || this.isPaused || this.currentPlayer !== 1) return;
    const pos = this.getGridPos(e.clientX, e.clientY);
    if (!pos) return;
    this.placeStone(pos.row, pos.col);
  }

  private handleMouseMove(e: MouseEvent): void {
    if (this.isGameOver || this.isPaused) {
      if (this.hoverPos) {
        this.hoverPos = null;
        this.render();
      }
      return;
    }
    const pos = this.getGridPos(e.clientX, e.clientY);
    if (!pos) {
      if (this.hoverPos) {
        this.hoverPos = null;
        this.render();
      }
      return;
    }
    if (!this.hoverPos || this.hoverPos.row !== pos.row || this.hoverPos.col !== pos.col) {
      this.hoverPos = pos;
      this.render();
    }
  }

  private handleMouseLeave(): void {
    if (this.hoverPos) {
      this.hoverPos = null;
      this.render();
    }
  }

  private handleTouchStart(e: TouchEvent): void {
    e.preventDefault();
    if (this.isGameOver || this.isPaused || this.currentPlayer !== 1) return;
    const touch = e.touches[0];
    const pos = this.getGridPos(touch.clientX, touch.clientY);
    if (!pos) return;
    this.placeStone(pos.row, pos.col);
  }

  // ========== 游戏逻辑 ==========

  private placeStone(row: number, col: number): void {
    if (this.board[row][col] !== 0) return;

    this.board[row][col] = this.currentPlayer;
    this.lastMove = { row, col };

    // 检查胜利
    const winLine = this.checkWin(row, col, this.currentPlayer);
    if (winLine) {
      this.winLine = winLine;
      this.handleGameEnd(this.currentPlayer);
      return;
    }

    // 检查平局
    if (this.isBoardFull()) {
      this.handleGameEnd(0);
      return;
    }

    // 切换玩家
    this.currentPlayer = this.currentPlayer === 1 ? 2 : 1;
    this.render();

    // AI 回合
    if (this.currentPlayer === 2 && !this.isGameOver) {
      this.scheduleAiMove();
    }
  }

  private scheduleAiMove(): void {
    this.cancelAiTimer();
    this.aiTimer = setTimeout(() => {
      this.aiMove();
    }, 300);
  }

  private cancelAiTimer(): void {
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
  }

  private aiMove(): void {
    if (this.isGameOver || this.isPaused || this.currentPlayer !== 2) return;

    const move = this.findBestMove();
    if (move) {
      this.placeStone(move.row, move.col);
    }
  }

  private findBestMove(): Pos | null {
    // 1. 检查 AI 是否能直接赢
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (this.board[r][c] !== 0) continue;
        this.board[r][c] = 2;
        if (this.checkWin(r, c, 2)) {
          this.board[r][c] = 0;
          return { row: r, col: c };
        }
        this.board[r][c] = 0;
      }
    }

    // 2. 检查是否需要阻挡玩家获胜
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (this.board[r][c] !== 0) continue;
        this.board[r][c] = 1;
        if (this.checkWin(r, c, 1)) {
          this.board[r][c] = 0;
          return { row: r, col: c };
        }
        this.board[r][c] = 0;
      }
    }

    // 3. 评分选择最佳位置
    let bestScore = -1;
    let bestMoves: Pos[] = [];

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (this.board[r][c] !== 0) continue;
        if (!this.hasNeighbor(r, c, 2)) continue; // 只考虑附近有棋子的位置

        const score = this.evaluatePosition(r, c);
        if (score > bestScore) {
          bestScore = score;
          bestMoves = [{ row: r, col: c }];
        } else if (score === bestScore) {
          bestMoves.push({ row: r, col: c });
        }
      }
    }

    if (bestMoves.length === 0) {
      // 没有邻居限制的位置，选择中心附近
      if (this.board[7][7] === 0) return { row: 7, col: 7 };
      for (let r = 0; r < BOARD_SIZE; r++) {
        for (let c = 0; c < BOARD_SIZE; c++) {
          if (this.board[r][c] === 0) return { row: r, col: c };
        }
      }
      return null;
    }

    return bestMoves[Math.floor(Math.random() * bestMoves.length)];
  }

  private evaluatePosition(row: number, col: number): number {
    // 综合评估 AI 进攻和防守分数
    const attackScore = this.evaluatePointForPlayer(row, col, 2);
    const defendScore = this.evaluatePointForPlayer(row, col, 1);
    // 进攻略优先，但防守也很重要
    return attackScore * 1.1 + defendScore;
  }

  private evaluatePointForPlayer(row: number, col: number, player: CellState): number {
    let totalScore = 0;
    const directions = [
      [0, 1],  // 水平
      [1, 0],  // 垂直
      [1, 1],  // 对角线
      [1, -1], // 反对角线
    ];

    for (const [dr, dc] of directions) {
      const { count, openEnds } = this.countLine(row, col, dr, dc, player);
      if (count >= 5) {
        totalScore += SCORE_TABLE[5];
      } else if (openEnds === 0) {
        // 两端都被堵，无价值
        continue;
      } else {
        // 根据连子数和开放端数评估
        const key = Math.min(count, 4);
        let score = SCORE_TABLE[key] || 0;
        // 半开放（一端被堵）降分
        if (openEnds === 1) {
          score *= 0.5;
        }
        // 四连且有一端开放，非常危险/有价值
        if (count === 4 && openEnds >= 1) {
          score = SCORE_TABLE[4];
        }
        totalScore += score;
      }
    }

    return totalScore;
  }

  private countLine(
    row: number, col: number, dr: number, dc: number, player: CellState
  ): { count: number; openEnds: number } {
    let count = 1;
    let openEnds = 0;

    // 正方向
    let r = row + dr;
    let c = col + dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && this.board[r][c] === player) {
      count++;
      r += dr;
      c += dc;
    }
    if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && this.board[r][c] === 0) {
      openEnds++;
    }

    // 反方向
    r = row - dr;
    c = col - dc;
    while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && this.board[r][c] === player) {
      count++;
      r -= dr;
      c -= dc;
    }
    if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && this.board[r][c] === 0) {
      openEnds++;
    }

    return { count, openEnds };
  }

  private hasNeighbor(row: number, col: number, distance: number): boolean {
    for (let dr = -distance; dr <= distance; dr++) {
      for (let dc = -distance; dc <= distance; dc++) {
        if (dr === 0 && dc === 0) continue;
        const r = row + dr;
        const c = col + dc;
        if (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && this.board[r][c] !== 0) {
          return true;
        }
      }
    }
    return false;
  }

  private checkWin(row: number, col: number, player: CellState): Pos[] | null {
    const directions = [
      [0, 1],  // 水平
      [1, 0],  // 垂直
      [1, 1],  // 对角线
      [1, -1], // 反对角线
    ];

    for (const [dr, dc] of directions) {
      const line: Pos[] = [{ row, col }];

      // 正方向
      let r = row + dr;
      let c = col + dc;
      while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && this.board[r][c] === player) {
        line.push({ row: r, col: c });
        r += dr;
        c += dc;
      }

      // 反方向
      r = row - dr;
      c = col - dc;
      while (r >= 0 && r < BOARD_SIZE && c >= 0 && c < BOARD_SIZE && this.board[r][c] === player) {
        line.unshift({ row: r, col: c });
        r -= dr;
        c -= dc;
      }

      if (line.length >= 5) {
        return line;
      }
    }

    return null;
  }

  private isBoardFull(): boolean {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        if (this.board[r][c] === 0) return false;
      }
    }
    return true;
  }

  private handleGameEnd(winner: CellState): void {
    this.isGameOver = true;
    this.isPlaying = false;
    this.cancelAiTimer();

    if (winner === 1) {
      this.score = 100; // 玩家(黑方)赢
    } else if (winner === 2) {
      this.score = 0;   // AI(白方)赢
    } else {
      this.score = 50;  // 平局
    }

    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        localStorage.setItem(STORAGE_KEY, String(this.highScore));
      } catch { /* ignore */ }
    }

    this.render();

    if (this.gameOverCallback) {
      this.gameOverCallback(this.score, { win: winner === 1 });
    }
  }
}
