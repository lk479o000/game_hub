import type { GameBase, GameState } from './types';

type Player = 'X' | 'O';
type Cell = Player | null;
type Board = Cell[];

// 胜利组合
const WIN_LINES: number[][] = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8], // 行
  [0, 3, 6], [1, 4, 7], [2, 5, 8], // 列
  [0, 4, 8], [2, 4, 6],             // 对角线
];

// 井字棋游戏实现
export class TicTacToeGame implements GameBase {
  private container: HTMLElement | null = null;
  private board: Board = Array(9).fill(null);
  private currentPlayer: Player = 'X';
  private gameState: 'ready' | 'playing' | 'over' = 'ready';
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private gameOverCallback: ((score: number) => void) | null = null;

  // 计分
  private score = 0;
  private wins = 0;
  private losses = 0;
  private draws = 0;
  private bestScore = 0;

  // DOM 元素
  private boardEl: HTMLElement | null = null;
  private statusEl: HTMLElement | null = null;
  private cells: HTMLElement[] = [];

  // 事件绑定
  private boundHandleClick: ((e: MouseEvent) => void) | null = null;
  private boundHandleTouch: ((e: TouchEvent) => void) | null = null;

  private aiTimer: ReturnType<typeof setTimeout> | null = null;
  private aiPending = false;
  private destroyed = false;

  init(container: HTMLElement): void {
    this.container = container;
    container.innerHTML = '';

    // 读取最高分
    try {
      this.bestScore = parseInt(localStorage.getItem('tictactoe_best') || '0', 10);
    } catch {
      this.bestScore = 0;
    }

    // 创建游戏布局
    const wrapper = document.createElement('div');
    wrapper.style.cssText = `
      display: flex; flex-direction: column; align-items: center;
      justify-content: center; height: 100%; width: 100%;
      font-family: system-ui, -apple-system, sans-serif;
      user-select: none; -webkit-user-select: none;
      gap: 16px; padding: 16px; box-sizing: border-box;
    `;

    // 状态栏
    this.statusEl = document.createElement('div');
    this.statusEl.style.cssText = `
      font-size: clamp(1rem, 3vw, 1.5rem); font-weight: 600;
      color: #e2e8f0; text-align: center; min-height: 2em;
    `;
    wrapper.appendChild(this.statusEl);

    // 棋盘
    this.boardEl = document.createElement('div');
    this.boardEl.style.cssText = `
      display: grid; grid-template-columns: repeat(3, 1fr);
      gap: 8px; width: min(80vw, 80vh, 360px); height: min(80vw, 80vh, 360px);
      background: #1e293b; padding: 8px; border-radius: 12px;
      box-shadow: 0 0 20px rgba(99, 102, 241, 0.15);
    `;

    // 创建 9 个格子
    for (let i = 0; i < 9; i++) {
      const cell = document.createElement('div');
      cell.style.cssText = `
        background: #0f172a; border-radius: 8px;
        display: flex; align-items: center; justify-content: center;
        font-size: clamp(2rem, 8vw, 3.5rem); font-weight: bold;
        cursor: pointer; transition: all 0.2s ease;
        border: 2px solid transparent;
      `;
      cell.dataset.index = String(i);
      this.boardEl.appendChild(cell);
      this.cells.push(cell);
    }
    wrapper.appendChild(this.boardEl);

    // 计分板
    const scoreBoard = document.createElement('div');
    scoreBoard.style.cssText = `
      display: flex; gap: 24px; font-size: 0.875rem; color: #94a3b8;
    `;
    scoreBoard.innerHTML = `
      <span>胜: <strong style="color:#22c55e">${this.wins}</strong></span>
      <span>负: <strong style="color:#ef4444">${this.losses}</strong></span>
      <span>平: <strong style="color:#eab308">${this.draws}</strong></span>
      <span>最高: <strong style="color:#6366f1">${this.bestScore}</strong></span>
    `;
    scoreBoard.className = 'tictactoe-scoreboard';
    wrapper.appendChild(scoreBoard);

    container.appendChild(wrapper);

    // 绑定事件
    this.boundHandleClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const cell = target.closest('[data-index]') as HTMLElement;
      if (cell) this.handleCellClick(parseInt(cell.dataset.index!, 10));
    };
    this.boundHandleTouch = (e: TouchEvent) => {
      e.preventDefault();
      const target = e.target as HTMLElement;
      const cell = target.closest('[data-index]') as HTMLElement;
      if (cell) this.handleCellClick(parseInt(cell.dataset.index!, 10));
    };

    this.boardEl.addEventListener('click', this.boundHandleClick);
    this.boardEl.addEventListener('touchstart', this.boundHandleTouch, { passive: false });

    this.updateStatus('点击任意格子开始');
  }

  start(): void {
    this.board = Array(9).fill(null);
    this.currentPlayer = 'X';
    this.gameState = 'playing';
    this.isPlaying = true;
    this.isPaused = false;
    this.isGameOver = false;
    this.score = 0;
    this.aiPending = false;
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }

    // 清空格子
    for (const cell of this.cells) {
      cell.textContent = '';
      cell.style.color = '';
      cell.style.background = '#0f172a';
      cell.style.borderColor = 'transparent';
      cell.style.cursor = 'pointer';
    }

    this.updateStatus('你的回合（X）');
  }

  pause(): void {
    if (!this.isPlaying || this.isGameOver) return;
    this.isPaused = true;
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
      this.aiPending = true;
    }
  }

  resume(): void {
    if (!this.isPaused) return;
    this.isPaused = false;
    if (this.aiPending) {
      this.aiPending = false;
      if (this.gameState === 'playing' && this.currentPlayer === 'O') {
        this.scheduleAiMove();
      }
    }
  }

  destroy(): void {
    this.destroyed = true;
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    if (this.boundHandleClick && this.boardEl) {
      this.boardEl.removeEventListener('click', this.boundHandleClick);
    }
    if (this.boundHandleTouch && this.boardEl) {
      this.boardEl.removeEventListener('touchstart', this.boundHandleTouch);
    }
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.boardEl = null;
    this.statusEl = null;
    this.cells = [];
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

  private handleCellClick(index: number): void {
    if (this.gameState !== 'playing' || this.isPaused) return;
    if (this.board[index] !== null) return;
    if (this.currentPlayer !== 'X') return; // 玩家回合

    this.makeMove(index, 'X');

    // 检查游戏状态
    const result = this.checkWinner();
    if (result) {
      this.endGame(result);
      return;
    }

    // AI 回合
    this.currentPlayer = 'O';
    this.updateStatus('AI 思考中...');
    this.scheduleAiMove();
  }

  private scheduleAiMove(): void {
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
    }
    // 延迟一下让玩家看到
    this.aiTimer = setTimeout(() => {
      this.aiTimer = null;
      if (this.destroyed || this.gameState !== 'playing') return;
      const aiMove = this.getBestMove();
      if (aiMove >= 0) {
        this.makeMove(aiMove, 'O');
        const aiResult = this.checkWinner();
        if (aiResult) {
          this.endGame(aiResult);
          return;
        }
        this.currentPlayer = 'X';
        this.updateStatus('你的回合（X）');
      }
    }, 400);
  }

  private makeMove(index: number, player: Player): void {
    this.board[index] = player;
    const cell = this.cells[index];
    if (cell) {
      cell.textContent = player;
      cell.style.color = player === 'X' ? '#60a5fa' : '#f87171';
      cell.style.cursor = 'default';
    }
  }

  private checkWinner(): Player | 'draw' | null {
    for (const line of WIN_LINES) {
      const [a, b, c] = line;
      if (this.board[a] && this.board[a] === this.board[b] && this.board[a] === this.board[c]) {
        // 高亮胜利组合
        for (const idx of line) {
          this.cells[idx].style.background = 'rgba(34, 197, 94, 0.2)';
          this.cells[idx].style.borderColor = '#22c55e';
        }
        return this.board[a];
      }
    }
    if (this.board.every(c => c !== null)) return 'draw';
    return null;
  }

  private endGame(result: Player | 'draw'): void {
    this.gameState = 'over';
    this.isPlaying = false;
    this.isGameOver = true;

    if (result === 'X') {
      this.wins++;
      this.score = 10;
      this.updateStatus('🎉 你赢了！');
    } else if (result === 'O') {
      this.losses++;
      this.score = 0;
      this.updateStatus('😢 AI 获胜');
    } else {
      this.draws++;
      this.score = 5;
      this.updateStatus('🤝 平局');
    }

    // 更新最高分
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      try {
        localStorage.setItem('tictactoe_best', String(this.bestScore));
      } catch {
        // 忽略存储错误
      }
    }

    // 更新计分板
    this.updateScoreBoard();

    // 禁用剩余格子
    for (const cell of this.cells) {
      cell.style.cursor = 'default';
    }

    if (this.gameOverCallback) {
      this.gameOverCallback(this.score);
    }
  }

  private updateStatus(text: string): void {
    if (this.statusEl) {
      this.statusEl.textContent = text;
    }
  }

  private updateScoreBoard(): void {
    const scoreBoard = this.container?.querySelector('.tictactoe-scoreboard');
    if (scoreBoard) {
      scoreBoard.innerHTML = `
        <span>胜: <strong style="color:#22c55e">${this.wins}</strong></span>
        <span>负: <strong style="color:#ef4444">${this.losses}</strong></span>
        <span>平: <strong style="color:#eab308">${this.draws}</strong></span>
        <span>最高: <strong style="color:#6366f1">${this.bestScore}</strong></span>
      `;
    }
  }

  // ========== Minimax AI ==========

  private getBestMove(): number {
    let bestScore = -Infinity;
    let bestMove = -1;

    for (let i = 0; i < 9; i++) {
      if (this.board[i] === null) {
        this.board[i] = 'O';
        const score = this.minimax(this.board, 0, false);
        this.board[i] = null;
        if (score > bestScore) {
          bestScore = score;
          bestMove = i;
        }
      }
    }
    return bestMove;
  }

  private minimax(board: Board, depth: number, isMaximizing: boolean): number {
    const winner = this.checkWinnerOnBoard(board);
    if (winner === 'O') return 10 - depth;
    if (winner === 'X') return depth - 10;
    if (winner === 'draw') return 0;

    if (isMaximizing) {
      let best = -Infinity;
      for (let i = 0; i < 9; i++) {
        if (board[i] === null) {
          board[i] = 'O';
          best = Math.max(best, this.minimax(board, depth + 1, false));
          board[i] = null;
        }
      }
      return best;
    } else {
      let best = Infinity;
      for (let i = 0; i < 9; i++) {
        if (board[i] === null) {
          board[i] = 'X';
          best = Math.min(best, this.minimax(board, depth + 1, true));
          board[i] = null;
        }
      }
      return best;
    }
  }

  private checkWinnerOnBoard(board: Board): Player | 'draw' | null {
    for (const line of WIN_LINES) {
      const [a, b, c] = line;
      if (board[a] && board[a] === board[b] && board[a] === board[c]) {
        return board[a];
      }
    }
    if (board.every(c => c !== null)) return 'draw';
    return null;
  }
}
