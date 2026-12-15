import type { GameBase, GameState, GameResult } from './types';

// 单元格状态
interface Cell {
  isMine: boolean;
  isRevealed: boolean;
  isFlagged: boolean;
  adjacentMines: number;
}

// 难度预设
interface DifficultyPreset {
  rows: number;
  cols: number;
  mines: number;
  label: string;
}

const DIFFICULTIES: Record<string, DifficultyPreset> = {
  easy: { rows: 9, cols: 9, mines: 10, label: '初级' },
  medium: { rows: 16, cols: 16, mines: 40, label: '中级' },
  hard: { rows: 30, cols: 16, mines: 99, label: '高级' },
};

// 数字颜色映射
const NUMBER_COLORS: Record<number, string> = {
  1: '#3b82f6',   // blue
  2: '#22c55e',   // green
  3: '#ef4444',   // red
  4: '#1e3a8a',   // darkblue
  5: '#991b1b',   // darkred
  6: '#06b6d4',   // cyan
  7: '#1f2937',   // black
  8: '#9ca3af',   // gray
};

export class MinesweeperGame implements GameBase {
  private container: HTMLElement | null = null;
  private board: Cell[][] = [];
  private rows = 9;
  private cols = 9;
  private mineCount = 10;
  private flagCount = 0;
  private revealedCount = 0;
  private isFirstClick = true;
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private score = 0;
  private timer = 0;
  private timerInterval: number | null = null;
  private gameOverCallback: ((score: number, result?: GameResult) => void) | null = null;
  private difficulty: 'easy' | 'medium' | 'hard' = 'easy';
  private highScore = 0;

  // DOM 引用
  private gridEl: HTMLDivElement | null = null;
  private mineCounterEl: HTMLSpanElement | null = null;
  private timerEl: HTMLSpanElement | null = null;
  private cellEls: HTMLDivElement[][] = [];
  private longPressTimer: number | null = null;

  init(container: HTMLElement): void {
    this.container = container;
    this.renderShell();
  }

  start(): void {
    this.newGame();
  }

  pause(): void {
    if (!this.isPlaying || this.isPaused) return;
    this.isPaused = true;
    this.stopTimer();
    if (this.gridEl) {
      this.gridEl.style.opacity = '0.3';
      this.gridEl.style.pointerEvents = 'none';
    }
  }

  resume(): void {
    if (!this.isPlaying || !this.isPaused) return;
    this.isPaused = false;
    this.startTimer();
    if (this.gridEl) {
      this.gridEl.style.opacity = '1';
      this.gridEl.style.pointerEvents = 'auto';
    }
  }

  destroy(): void {
    this.stopTimer();
    if (this.longPressTimer !== null) {
      clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.gridEl = null;
    this.mineCounterEl = null;
    this.timerEl = null;
    this.cellEls = [];
  }

  getScore(): number {
    return this.score;
  }

  getState(): GameState {
    return {
      score: this.score,
      level: this.difficulty === 'easy' ? 1 : this.difficulty === 'medium' ? 2 : 3,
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

  private renderShell(): void {
    if (!this.container) return;
    this.container.innerHTML = '';

    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:12px;padding:12px;height:100%;overflow:auto;';

    // 难度按钮
    const diffBar = document.createElement('div');
    diffBar.style.cssText = 'display:flex;gap:8px;';
    for (const key of ['easy', 'medium', 'hard'] as const) {
      const btn = document.createElement('button');
      btn.textContent = DIFFICULTIES[key].label;
      btn.dataset.diff = key;
      btn.style.cssText = `padding:6px 16px;border-radius:6px;font-size:14px;cursor:pointer;border:2px solid transparent;transition:all 0.15s;background:${key === this.difficulty ? '#6366f1' : '#374151'};color:${key === this.difficulty ? '#fff' : '#94a3b8'};border-color:${key === this.difficulty ? '#818cf8' : 'transparent'};`;
      btn.addEventListener('click', () => {
        this.setDifficulty(key);
      });
      diffBar.appendChild(btn);
    }
    wrapper.appendChild(diffBar);

    // 信息栏：雷数 | 重新开始 | 计时器
    const infoBar = document.createElement('div');
    infoBar.style.cssText = 'display:flex;align-items:center;gap:16px;font-size:16px;color:#e2e8f0;';

    const mineCounter = document.createElement('span');
    mineCounter.textContent = `💣 ${this.mineCount}`;
    this.mineCounterEl = mineCounter;
    infoBar.appendChild(mineCounter);

    const restartBtn = document.createElement('button');
    restartBtn.textContent = '😊';
    restartBtn.style.cssText = 'font-size:24px;cursor:pointer;background:none;border:none;padding:4px;';
    restartBtn.addEventListener('click', () => this.newGame());
    infoBar.appendChild(restartBtn);

    const timerSpan = document.createElement('span');
    timerSpan.textContent = '⏱ 0';
    this.timerEl = timerSpan;
    infoBar.appendChild(timerSpan);

    wrapper.appendChild(infoBar);

    // 网格容器
    const grid = document.createElement('div');
    grid.style.cssText = 'display:inline-grid;gap:1px;background:#1a202c;border:2px solid #4a5568;border-radius:4px;';
    this.gridEl = grid;
    wrapper.appendChild(grid);

    this.container.appendChild(wrapper);
  }

  private newGame(): void {
    this.stopTimer();
    const preset = DIFFICULTIES[this.difficulty];
    this.rows = preset.rows;
    this.cols = preset.cols;
    this.mineCount = preset.mines;
    this.flagCount = 0;
    this.revealedCount = 0;
    this.isFirstClick = true;
    this.isPlaying = false;
    this.isPaused = false;
    this.isGameOver = false;
    this.score = 0;
    this.timer = 0;

    // 初始化空白棋盘
    this.board = [];
    for (let r = 0; r < this.rows; r++) {
      this.board[r] = [];
      for (let c = 0; c < this.cols; c++) {
        this.board[r][c] = {
          isMine: false,
          isRevealed: false,
          isFlagged: false,
          adjacentMines: 0,
        };
      }
    }

    this.buildGrid();
    this.updateInfo();
  }

  private buildGrid(): void {
    if (!this.gridEl) return;
    this.gridEl.innerHTML = '';
    this.cellEls = [];

    // 计算单元格大小
    const maxGridWidth = Math.min(window.innerWidth - 48, 600);
    const cellSize = Math.max(20, Math.min(32, Math.floor(maxGridWidth / this.cols) - 1));

    this.gridEl.style.gridTemplateColumns = `repeat(${this.cols}, ${cellSize}px)`;
    this.gridEl.style.gridTemplateRows = `repeat(${this.rows}, ${cellSize}px)`;

    for (let r = 0; r < this.rows; r++) {
      this.cellEls[r] = [];
      for (let c = 0; c < this.cols; c++) {
        const cell = document.createElement('div');
        cell.style.cssText = `width:${cellSize}px;height:${cellSize}px;display:flex;align-items:center;justify-content:center;font-size:${Math.max(10, cellSize * 0.5)}px;font-weight:bold;cursor:pointer;user-select:none;transition:background 0.1s;`;
        cell.dataset.row = String(r);
        cell.dataset.col = String(c);

        // 未揭开样式
        this.applyUnrevealedStyle(cell);

        // 左键点击
        cell.addEventListener('click', (e) => {
          e.preventDefault();
          this.handleCellClick(r, c);
        });

        // 右键标旗
        cell.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          this.handleRightClick(r, c);
        });

        // 双击/中键 chord
        cell.addEventListener('dblclick', (e) => {
          e.preventDefault();
          this.handleChord(r, c);
        });
        cell.addEventListener('mousedown', (e) => {
          if (e.button === 1) {
            e.preventDefault();
            this.handleChord(r, c);
          }
        });

        // 移动端长按标旗
        cell.addEventListener('touchstart', (e) => {
          this.longPressTimer = window.setTimeout(() => {
            e.preventDefault();
            this.handleRightClick(r, c);
            this.longPressTimer = null;
          }, 500);
        }, { passive: false });
        cell.addEventListener('touchend', () => {
          if (this.longPressTimer !== null) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = null;
          }
        });
        cell.addEventListener('touchmove', () => {
          if (this.longPressTimer !== null) {
            clearTimeout(this.longPressTimer);
            this.longPressTimer = null;
          }
        });

        this.gridEl!.appendChild(cell);
        this.cellEls[r][c] = cell;
      }
    }
  }

  private applyUnrevealedStyle(cell: HTMLDivElement): void {
    cell.style.background = '#4a5568';
    cell.style.borderTop = '2px solid #718096';
    cell.style.borderLeft = '2px solid #718096';
    cell.style.borderBottom = '2px solid #2d3748';
    cell.style.borderRight = '2px solid #2d3748';
  }

  private applyRevealedStyle(cell: HTMLDivElement): void {
    cell.style.background = '#2d3748';
    cell.style.border = '1px solid #1a202c';
  }

  private handleCellClick(row: number, col: number): void {
    if (this.isGameOver || this.isPaused) return;
    const cell = this.board[row][col];
    if (cell.isFlagged || cell.isRevealed) return;

    // 首次点击安全
    if (this.isFirstClick) {
      this.isFirstClick = false;
      this.isPlaying = true;
      this.generateBoard(row, col);
      this.calculateAdjacent();
      this.startTimer();
    }

    this.reveal(row, col);
    this.render();
    this.updateInfo();

    if (this.checkWin()) {
      this.handleWin();
    }
  }

  private handleRightClick(row: number, col: number): void {
    if (this.isGameOver || this.isPaused) return;
    if (!this.isPlaying) return;
    const cell = this.board[row][col];
    if (cell.isRevealed) return;
    this.toggleFlag(row, col);
    this.render();
    this.updateInfo();
  }

  private handleChord(row: number, col: number): void {
    if (this.isGameOver || this.isPaused) return;
    if (!this.isPlaying) return;
    this.chord(row, col);
    this.render();
    this.updateInfo();
    if (this.checkWin()) {
      this.handleWin();
    }
  }

  private generateBoard(safeRow: number, safeCol: number): void {
    // 在安全区域外放置地雷
    let placed = 0;
    while (placed < this.mineCount) {
      const r = Math.floor(Math.random() * this.rows);
      const c = Math.floor(Math.random() * this.cols);
      // 安全区域：首次点击位置及其8个邻居
      if (Math.abs(r - safeRow) <= 1 && Math.abs(c - safeCol) <= 1) continue;
      if (this.board[r][c].isMine) continue;
      this.board[r][c].isMine = true;
      placed++;
    }
  }

  private calculateAdjacent(): void {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.board[r][c].isMine) continue;
        let count = 0;
        this.forEachNeighbor(r, c, (nr, nc) => {
          if (this.board[nr][nc].isMine) count++;
        });
        this.board[r][c].adjacentMines = count;
      }
    }
  }

  private reveal(row: number, col: number): void {
    const cell = this.board[row][col];
    if (cell.isRevealed || cell.isFlagged) return;

    cell.isRevealed = true;
    this.revealedCount++;

    if (cell.isMine) {
      this.handleGameOver();
      return;
    }

    // 空白格洪水填充
    if (cell.adjacentMines === 0) {
      this.forEachNeighbor(row, col, (nr, nc) => {
        this.reveal(nr, nc);
      });
    }
  }

  private toggleFlag(row: number, col: number): void {
    const cell = this.board[row][col];
    if (cell.isRevealed) return;
    cell.isFlagged = !cell.isFlagged;
    this.flagCount += cell.isFlagged ? 1 : -1;
  }

  private chord(row: number, col: number): void {
    const cell = this.board[row][col];
    if (!cell.isRevealed || cell.adjacentMines === 0) return;

    // 统计周围旗帜数
    let flagsAround = 0;
    this.forEachNeighbor(row, col, (nr, nc) => {
      if (this.board[nr][nc].isFlagged) flagsAround++;
    });

    // 旗帜数等于数字时，揭开未标旗邻居
    if (flagsAround === cell.adjacentMines) {
      this.forEachNeighbor(row, col, (nr, nc) => {
        if (!this.board[nr][nc].isFlagged && !this.board[nr][nc].isRevealed) {
          this.reveal(nr, nc);
        }
      });
    }
  }

  private checkWin(): boolean {
    const totalCells = this.rows * this.cols;
    const nonMineCells = totalCells - this.mineCount;
    let revealedNonMine = 0;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = this.board[r][c];
        if (cell.isRevealed && !cell.isMine) revealedNonMine++;
      }
    }
    return revealedNonMine === nonMineCells;
  }

  private handleWin(): void {
    // 一次洪水填充/和弦可能触发多次判定，只结算第一次
    if (this.isGameOver) return;
    this.isGameOver = true;
    this.isPlaying = false;
    this.stopTimer();

    // 自动标旗所有未标旗的地雷
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.board[r][c].isMine && !this.board[r][c].isFlagged) {
          this.board[r][c].isFlagged = true;
        }
      }
    }
    this.flagCount = this.mineCount;

    // 计算分数
    const baseScore = 1000;
    const timeBonus = Math.max(0, 300 - this.timer * 2);
    const difficultyMultiplier = this.difficulty === 'easy' ? 1 : this.difficulty === 'medium' ? 1.5 : 2;
    this.score = Math.round((baseScore + timeBonus) * difficultyMultiplier);
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }

    this.render();
    this.updateInfo();
    this.showGameOverMessage(true);

    if (this.gameOverCallback) {
      this.gameOverCallback(this.score, { win: true });
    }
  }

  private handleGameOver(): void {
    // reveal() 会在一次和弦中逐个揭开多颗雷，必须只结算一次
    if (this.isGameOver) return;
    this.isGameOver = true;
    this.isPlaying = false;
    this.stopTimer();

    // 计算部分分数
    const totalCells = this.rows * this.cols;
    const nonMineCells = totalCells - this.mineCount;
    this.score = Math.round((this.revealedCount / nonMineCells) * 500);
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }

    this.render();
    this.updateInfo();
    this.showGameOverMessage(false);

    if (this.gameOverCallback) {
      this.gameOverCallback(this.score, { win: false });
    }
  }

  private showGameOverMessage(isWin: boolean): void {
    if (!this.gridEl || !this.gridEl.parentElement) return;

    // 移除旧消息
    const oldMsg = this.gridEl.parentElement.querySelector('.minesweeper-msg');
    if (oldMsg) oldMsg.remove();

    const msg = document.createElement('div');
    msg.className = 'minesweeper-msg';
    msg.style.cssText = 'text-align:center;padding:12px;font-size:18px;font-weight:bold;';
    msg.style.color = isWin ? '#22c55e' : '#ef4444';
    msg.textContent = isWin ? `🎉 恭喜通关！得分: ${this.score}` : `💥 踩到地雷！得分: ${this.score}`;
    this.gridEl.parentElement.appendChild(msg);
  }

  private render(): void {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const cell = this.board[r][c];
        const el = this.cellEls[r]?.[c];
        if (!el) continue;

        if (cell.isRevealed) {
          this.applyRevealedStyle(el);
          if (cell.isMine) {
            el.textContent = '💣';
            el.style.background = '#991b1b';
          } else if (cell.adjacentMines > 0) {
            el.textContent = String(cell.adjacentMines);
            el.style.color = NUMBER_COLORS[cell.adjacentMines] || '#e2e8f0';
          } else {
            el.textContent = '';
          }
        } else if (cell.isFlagged) {
          this.applyUnrevealedStyle(el);
          if (this.isGameOver && !cell.isMine) {
            // 错误标旗
            el.textContent = '❌';
          } else {
            el.textContent = '🚩';
          }
        } else {
          this.applyUnrevealedStyle(el);
          el.textContent = '';
        }
      }
    }

    // 游戏结束时显示所有地雷
    if (this.isGameOver) {
      for (let r = 0; r < this.rows; r++) {
        for (let c = 0; c < this.cols; c++) {
          const cell = this.board[r][c];
          const el = this.cellEls[r]?.[c];
          if (!el) continue;
          if (cell.isMine && !cell.isRevealed && !cell.isFlagged) {
            this.applyRevealedStyle(el);
            el.textContent = '💣';
          }
        }
      }
    }
  }

  private updateInfo(): void {
    if (this.mineCounterEl) {
      const remaining = Math.max(0, this.mineCount - this.flagCount);
      this.mineCounterEl.textContent = `💣 ${remaining}`;
    }
    if (this.timerEl) {
      this.timerEl.textContent = `⏱ ${this.timer}`;
    }
  }

  private setDifficulty(level: 'easy' | 'medium' | 'hard'): void {
    this.difficulty = level;
    // 更新按钮样式
    if (this.container) {
      const buttons = this.container.querySelectorAll('button[data-diff]');
      buttons.forEach((btn) => {
        const el = btn as HTMLButtonElement;
        const isActive = el.dataset.diff === level;
        el.style.background = isActive ? '#6366f1' : '#374151';
        el.style.color = isActive ? '#fff' : '#94a3b8';
        el.style.borderColor = isActive ? '#818cf8' : 'transparent';
      });
    }
    this.newGame();
  }

  private startTimer(): void {
    this.stopTimer();
    this.timerInterval = window.setInterval(() => {
      this.timer++;
      if (this.timerEl) {
        this.timerEl.textContent = `⏱ ${this.timer}`;
      }
    }, 1000);
  }

  private stopTimer(): void {
    if (this.timerInterval !== null) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  private forEachNeighbor(row: number, col: number, fn: (r: number, c: number) => void): void {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        const nr = row + dr;
        const nc = col + dc;
        if (nr >= 0 && nr < this.rows && nc >= 0 && nc < this.cols) {
          fn(nr, nc);
        }
      }
    }
  }
}
