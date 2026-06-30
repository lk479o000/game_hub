import type { GameBase, GameState } from './types';

// 方向类型
type Direction = 'up' | 'down' | 'left' | 'right';

// 瓦片颜色映射
const TILE_COLORS: Record<number, { bg: string; text: string }> = {
  2:    { bg: '#eee4da', text: '#776e65' },
  4:    { bg: '#ede0c8', text: '#776e65' },
  8:    { bg: '#f2b179', text: '#f9f6f2' },
  16:   { bg: '#f59563', text: '#f9f6f2' },
  32:   { bg: '#f67c5f', text: '#f9f6f2' },
  64:   { bg: '#f65e3b', text: '#f9f6f2' },
  128:  { bg: '#edcf72', text: '#f9f6f2' },
  256:  { bg: '#edcc61', text: '#f9f6f2' },
  512:  { bg: '#edc850', text: '#f9f6f2' },
  1024: { bg: '#edc53f', text: '#f9f6f2' },
  2048: { bg: '#edc22e', text: '#f9f6f2' },
};

export class Game2048 implements GameBase {
  private container: HTMLElement | null = null;
  private board: number[][] = [];
  private score = 0;
  private bestScore = 0;
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private isWin = false;
  private gameOverCallback: ((score: number) => void) | null = null;
  private moveCount = 0;

  // DOM 元素引用
  private boardEl: HTMLElement | null = null;
  private tileElements: (HTMLElement | null)[][] = [];

  // 触摸相关状态
  private touchStartX = 0;
  private touchStartY = 0;
  private boundKeyDown: ((e: KeyboardEvent) => void) | null = null;
  private boundTouchStart: ((e: TouchEvent) => void) | null = null;
  private boundTouchEnd: ((e: TouchEvent) => void) | null = null;

  init(container: HTMLElement): void {
    this.container = container;
    container.innerHTML = '';

    // 创建游戏容器
    const wrapper = document.createElement('div');
    wrapper.style.cssText = `
      display: flex; flex-direction: column; align-items: center;
      justify-content: center; height: 100%; width: 100%;
      font-family: 'Clear Sans', 'Helvetica Neue', Arial, sans-serif;
      user-select: none; -webkit-user-select: none;
    `;

    this.boardEl = document.createElement('div');
    this.boardEl.style.cssText = `
      position: relative; background: #bbada0; border-radius: 6px;
      padding: 8px; display: grid; grid-template-columns: repeat(4, 1fr);
      gap: 8px; aspect-ratio: 1; max-width: 400px; max-height: 400px;
      width: min(90vw, 90vh, 400px);
    `;

    wrapper.appendChild(this.boardEl);
    container.appendChild(wrapper);

    // 绑定事件
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundTouchStart = this.handleTouchStart.bind(this);
    this.boundTouchEnd = this.handleTouchEnd.bind(this);

    window.addEventListener('keydown', this.boundKeyDown);
    this.boardEl.addEventListener('touchstart', this.boundTouchStart, { passive: false });
    this.boardEl.addEventListener('touchend', this.boundTouchEnd, { passive: false });

    // 绘制初始空棋盘
    this.createBoard();
  }

  start(): void {
    // 重置状态
    this.score = 0;
    this.isPlaying = true;
    this.isPaused = false;
    this.isGameOver = false;
    this.isWin = false;
    this.moveCount = 0;

    // 初始化4x4棋盘
    this.board = Array.from({ length: 4 }, () => Array(4).fill(0));

    // 添加两个初始瓦片
    this.addRandomTile();
    this.addRandomTile();

    // 渲染
    this.render();
  }

  pause(): void {
    // 2048 不需要暂停逻辑，但保留接口
    this.isPaused = true;
  }

  resume(): void {
    this.isPaused = false;
  }

  destroy(): void {
    this.isPlaying = false;

    // 移除事件监听
    if (this.boundKeyDown) window.removeEventListener('keydown', this.boundKeyDown);
    if (this.boundTouchStart && this.boardEl) {
      this.boardEl.removeEventListener('touchstart', this.boundTouchStart);
    }
    if (this.boundTouchEnd && this.boardEl) {
      this.boardEl.removeEventListener('touchend', this.boundTouchEnd);
    }

    // 清理容器
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.boardEl = null;
    this.tileElements = [];

    // 移除注入的动画样式
    const style = document.getElementById('g2048-animations');
    if (style) {
      style.remove();
    }
  }

  getScore(): number {
    return this.score;
  }

  getState(): GameState {
    return {
      score: this.score,
      level: Math.floor(this.score / 500) + 1,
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

  private createBoard(): void {
    if (!this.boardEl) return;
    this.boardEl.innerHTML = '';
    this.tileElements = [];

    for (let r = 0; r < 4; r++) {
      this.tileElements[r] = [];
      for (let c = 0; c < 4; c++) {
        const cell = document.createElement('div');
        cell.style.cssText = `
          background: #cdc1b4; border-radius: 4px;
          aspect-ratio: 1; position: relative; overflow: hidden;
        `;
        this.boardEl.appendChild(cell);
        this.tileElements[r][c] = cell;
      }
    }
  }

  private addRandomTile(): void {
    // 收集所有空格
    const empty: { r: number; c: number }[] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (this.board[r][c] === 0) {
          empty.push({ r, c });
        }
      }
    }
    if (empty.length === 0) return;

    const { r, c } = empty[Math.floor(Math.random() * empty.length)];
    // 90% 概率为 2，10% 概率为 4
    this.board[r][c] = Math.random() < 0.9 ? 2 : 4;
  }

  private move(direction: Direction): void {
    if (!this.isPlaying || this.isGameOver || this.isWin) return;

    const prevBoard = this.board.map(row => [...row]);
    let moveScore = 0;

    // 根据方向处理每一行/列
    if (direction === 'left') {
      for (let r = 0; r < 4; r++) {
        const result = this.slideAndMerge(this.board[r]);
        this.board[r] = result.row;
        moveScore += result.score;
      }
    } else if (direction === 'right') {
      for (let r = 0; r < 4; r++) {
        const result = this.slideAndMerge([...this.board[r]].reverse());
        this.board[r] = result.row.reverse();
        moveScore += result.score;
      }
    } else if (direction === 'up') {
      for (let c = 0; c < 4; c++) {
        const col = [this.board[0][c], this.board[1][c], this.board[2][c], this.board[3][c]];
        const result = this.slideAndMerge(col);
        for (let r = 0; r < 4; r++) {
          this.board[r][c] = result.row[r];
        }
        moveScore += result.score;
      }
    } else if (direction === 'down') {
      for (let c = 0; c < 4; c++) {
        const col = [this.board[3][c], this.board[2][c], this.board[1][c], this.board[0][c]];
        const result = this.slideAndMerge(col);
        const reversed = result.row.reverse();
        for (let r = 0; r < 4; r++) {
          this.board[r][c] = reversed[r];
        }
        moveScore += result.score;
      }
    }

    // 检查是否有变化
    const changed = !prevBoard.every((row, r) =>
      row.every((val, c) => val === this.board[r][c])
    );

    if (!changed) return;

    this.score += moveScore;
    this.moveCount++;

    // 更新最高分
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
    }

    // 添加新瓦片
    this.addRandomTile();

    // 渲染
    this.render();

    // 检查胜利
    if (this.checkWin()) {
      this.isWin = true;
      this.showOverlay('恭喜达到 2048！', '#edc22e');
      if (this.gameOverCallback) {
        this.gameOverCallback(this.score);
      }
      return;
    }

    // 检查游戏结束
    if (this.checkGameOver()) {
      this.isGameOver = true;
      this.isPlaying = false;
      this.showOverlay('游戏结束', '#776e65');
      if (this.gameOverCallback) {
        this.gameOverCallback(this.score);
      }
    }
  }

  // 向左滑动并合并一行
  private slideAndMerge(row: number[]): { row: number[]; score: number } {
    // 去掉零
    const filtered = row.filter(v => v !== 0);
    let score = 0;

    // 合并相邻相同的值
    const merged: number[] = [];
    let i = 0;
    while (i < filtered.length) {
      if (i + 1 < filtered.length && filtered[i] === filtered[i + 1]) {
        const val = filtered[i] * 2;
        merged.push(val);
        score += val;
        i += 2;
      } else {
        merged.push(filtered[i]);
        i++;
      }
    }

    // 补零
    while (merged.length < 4) {
      merged.push(0);
    }

    return { row: merged, score };
  }

  private checkGameOver(): boolean {
    // 有空格则未结束
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (this.board[r][c] === 0) return false;
      }
    }
    // 有相邻相同的值则未结束
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const val = this.board[r][c];
        if (c + 1 < 4 && this.board[r][c + 1] === val) return false;
        if (r + 1 < 4 && this.board[r + 1][c] === val) return false;
      }
    }
    return true;
  }

  private checkWin(): boolean {
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (this.board[r][c] === 2048) return true;
      }
    }
    return false;
  }

  private render(): void {
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        const cell = this.tileElements[r]?.[c];
        if (!cell) continue;

        const value = this.board[r][c];
        cell.innerHTML = '';

        if (value === 0) continue;

        const tile = document.createElement('div');
        const colors = this.getTileColor(value);
        const fontSize = value >= 1024 ? '1.5rem' : value >= 128 ? '2rem' : '2.5rem';

        tile.style.cssText = `
          position: absolute; inset: 0; display: flex; align-items: center;
          justify-content: center; border-radius: 4px;
          background: ${colors.bg}; color: ${colors.text};
          font-weight: bold; font-size: ${fontSize};
          animation: tileAppear 0.15s ease-out;
        `;
        tile.textContent = String(value);
        cell.appendChild(tile);
      }
    }

    // 注入动画样式（仅一次）
    this.ensureAnimationStyles();
  }

  private ensureAnimationStyles(): void {
    if (document.getElementById('g2048-animations')) return;
    const style = document.createElement('style');
    style.id = 'g2048-animations';
    style.textContent = `
      @keyframes tileAppear {
        0% { transform: scale(0); opacity: 0; }
        50% { transform: scale(1.1); }
        100% { transform: scale(1); opacity: 1; }
      }
    `;
    document.head.appendChild(style);
  }

  private getTileColor(value: number): { bg: string; text: string } {
    return TILE_COLORS[value] || { bg: '#3c3a32', text: '#f9f6f2' };
  }

  private showOverlay(message: string, color: string): void {
    if (!this.boardEl) return;

    // 移除已有遮罩
    const existing = this.boardEl.querySelector('.game-overlay');
    if (existing) existing.remove();

    const overlay = document.createElement('div');
    overlay.className = 'game-overlay';
    overlay.style.cssText = `
      position: absolute; inset: 0; display: flex; flex-direction: column;
      align-items: center; justify-content: center; border-radius: 6px;
      background: rgba(238, 228, 218, 0.73); z-index: 10;
    `;

    const msg = document.createElement('div');
    msg.style.cssText = `
      font-size: 2.5rem; font-weight: bold; color: ${color}; margin-bottom: 0.5rem;
    `;
    msg.textContent = message;

    const scoreText = document.createElement('div');
    scoreText.style.cssText = `font-size: 1.2rem; color: #776e65;`;
    scoreText.textContent = `得分: ${this.score}`;

    overlay.appendChild(msg);
    overlay.appendChild(scoreText);
    this.boardEl.appendChild(overlay);
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.isPlaying || this.isGameOver || this.isWin) return;

    const key = e.key;
    let direction: Direction | null = null;

    switch (key) {
      case 'ArrowUp': case 'w': case 'W': direction = 'up'; break;
      case 'ArrowDown': case 's': case 'S': direction = 'down'; break;
      case 'ArrowLeft': case 'a': case 'A': direction = 'left'; break;
      case 'ArrowRight': case 'd': case 'D': direction = 'right'; break;
    }

    if (direction) {
      e.preventDefault();
      this.move(direction);
    }
  }

  private handleTouchStart(e: TouchEvent): void {
    e.preventDefault();
    const touch = e.touches[0];
    this.touchStartX = touch.clientX;
    this.touchStartY = touch.clientY;
  }

  private handleTouchEnd(e: TouchEvent): void {
    e.preventDefault();
    if (!this.isPlaying || this.isGameOver || this.isWin) return;

    const touch = e.changedTouches[0];
    const dx = touch.clientX - this.touchStartX;
    const dy = touch.clientY - this.touchStartY;
    const minSwipe = 30;

    if (Math.abs(dx) < minSwipe && Math.abs(dy) < minSwipe) return;

    let direction: Direction;
    if (Math.abs(dx) > Math.abs(dy)) {
      direction = dx > 0 ? 'right' : 'left';
    } else {
      direction = dy > 0 ? 'down' : 'up';
    }

    this.move(direction);
  }
}
