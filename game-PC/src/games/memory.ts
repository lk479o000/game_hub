import type { GameBase, GameState, GameResult } from './types';

// 卡牌数据
interface Card {
  id: number;
  symbol: string;
  isFlipped: boolean;
  isMatched: boolean;
}

// 难度配置
const DIFFICULTY_CONFIG = {
  easy: { cols: 4, rows: 3, pairs: 6 },
  normal: { cols: 4, rows: 4, pairs: 8 },
  hard: { cols: 6, rows: 4, pairs: 12 },
};

// 卡牌符号列表
const SYMBOLS = ['🍎', '🍊', '🍋', '🍇', '🍓', '🍑', '🍒', '🥝', '🍌', '🍍', '🥭', '🍉', '🫐', '🥥', '🍈', '🥑', '🍅', '🥕', '🌽', '🥦'];

// 注入的样式ID
const STYLE_ID = 'memory-game-styles';

export class MemoryGame implements GameBase {
  private container: HTMLElement | null = null;
  private cards: Card[] = [];
  private flippedIndices: number[] = [];
  private matchedPairs = 0;
  private totalPairs = 6;
  private moves = 0;
  private isLocked = false;
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private score = 0;
  private timer = 0;
  private timerInterval: ReturnType<typeof setInterval> | null = null;
  private matchTimer: ReturnType<typeof setTimeout> | null = null;
  private flipBackTimer: ReturnType<typeof setTimeout> | null = null;
  private destroyed = false;
  private gameOverCallback: ((score: number, result?: GameResult) => void) | null = null;
  private gridCols = 4;
  private gridRows = 3;
  private difficulty: 'easy' | 'normal' | 'hard' = 'normal';
  private highScore = 0;
  private level = 1;

  init(container: HTMLElement): void {
    this.container = container;
    container.innerHTML = '';

    // 注入样式
    this.injectStyles();

    // 创建游戏包裹层
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'display:flex;flex-direction:column;align-items:center;height:100%;background:#0f172a;font-family:system-ui,sans-serif;overflow:hidden;padding:12px;box-sizing:border-box;';

    // 顶部信息栏
    const topBar = document.createElement('div');
    topBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;width:100%;margin-bottom:12px;';
    topBar.innerHTML = `
      <div id="mem-moves" style="color:#e2e8f0;font-size:1rem;font-weight:600;">步数: 0</div>
      <div id="mem-pairs" style="color:#94a3b8;font-size:0.9rem;">配对: 0/${this.totalPairs}</div>
      <div id="mem-timer" style="color:#94a3b8;font-size:0.9rem;">时间: 0s</div>
    `;
    wrapper.appendChild(topBar);

    // 难度选择按钮
    const diffBar = document.createElement('div');
    diffBar.style.cssText = 'display:flex;gap:8px;margin-bottom:12px;';
    diffBar.innerHTML = `
      <button class="mem-diff-btn" data-diff="easy" style="padding:4px 14px;border-radius:6px;border:2px solid #475569;background:transparent;color:#94a3b8;font-size:0.85rem;cursor:pointer;">简单</button>
      <button class="mem-diff-btn" data-diff="normal" style="padding:4px 14px;border-radius:6px;border:2px solid #6366f1;background:#6366f1;color:#fff;font-size:0.85rem;cursor:pointer;">普通</button>
      <button class="mem-diff-btn" data-diff="hard" style="padding:4px 14px;border-radius:6px;border:2px solid #475569;background:transparent;color:#94a3b8;font-size:0.85rem;cursor:pointer;">困难</button>
    `;
    wrapper.appendChild(diffBar);

    // 卡牌网格容器
    const grid = document.createElement('div');
    grid.id = 'mem-grid';
    grid.style.cssText = 'display:grid;gap:8px;width:100%;max-width:500px;flex:1;align-content:center;justify-content:center;';
    wrapper.appendChild(grid);

    container.appendChild(wrapper);

    // 绑定难度切换事件
    const diffBtns = wrapper.querySelectorAll('.mem-diff-btn');
    diffBtns.forEach(btn => {
      btn.addEventListener('click', (e) => {
        const diff = (e.target as HTMLElement).dataset.diff as 'easy' | 'normal' | 'hard';
        if (diff) this.setDifficulty(diff);
      });
    });
  }

  start(): void {
    this.cancelPendingTimers();
    this.score = 0;
    this.moves = 0;
    this.timer = 0;
    this.matchedPairs = 0;
    this.isGameOver = false;
    this.isPlaying = true;
    this.isPaused = false;
    this.isLocked = false;
    this.flippedIndices = [];

    // 应用当前难度配置
    const config = DIFFICULTY_CONFIG[this.difficulty];
    this.gridCols = config.cols;
    this.gridRows = config.rows;
    this.totalPairs = config.pairs;

    // 更新配对显示
    const pairsEl = this.container?.querySelector('#mem-pairs');
    if (pairsEl) pairsEl.textContent = `配对: 0/${this.totalPairs}`;

    // 生成卡牌
    this.dealCards();

    // 启动计时器
    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      if (this.isPaused || this.isGameOver) return;
      this.timer++;
      const timerEl = this.container?.querySelector('#mem-timer');
      if (timerEl) timerEl.textContent = `时间: ${this.timer}s`;
    }, 1000);

    this.updateMovesDisplay();
  }

  pause(): void {
    this.isPaused = true;
  }

  resume(): void {
    this.isPaused = false;
  }

  destroy(): void {
    this.destroyed = true;
    this.isPlaying = false;
    this.cancelPendingTimers();
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.removeStyles();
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

  // 设置难度
  private setDifficulty(level: 'easy' | 'normal' | 'hard'): void {
    if (this.isPlaying && !this.isGameOver) return;
    this.difficulty = level;

    // 更新按钮样式
    const btns = this.container?.querySelectorAll('.mem-diff-btn');
    btns?.forEach(btn => {
      const diff = (btn as HTMLElement).dataset.diff;
      if (diff === level) {
        (btn as HTMLElement).style.background = '#6366f1';
        (btn as HTMLElement).style.borderColor = '#6366f1';
        (btn as HTMLElement).style.color = '#fff';
      } else {
        (btn as HTMLElement).style.background = 'transparent';
        (btn as HTMLElement).style.borderColor = '#475569';
        (btn as HTMLElement).style.color = '#94a3b8';
      }
    });

    // 更新配置
    const config = DIFFICULTY_CONFIG[level];
    this.gridCols = config.cols;
    this.gridRows = config.rows;
    this.totalPairs = config.pairs;

    const pairsEl = this.container?.querySelector('#mem-pairs');
    if (pairsEl) pairsEl.textContent = `配对: 0/${this.totalPairs}`;

    // 游戏结束后或未开始时，切换难度自动重新开始
    this.start();
  }

  // 生成并洗牌卡牌
  private dealCards(): void {
    const grid = this.container?.querySelector('#mem-grid');
    if (!grid) return;

    const gridEl = grid as HTMLDivElement;
    gridEl.innerHTML = '';

    // 设置网格列数
    gridEl.style.gridTemplateColumns = `repeat(${this.gridCols}, 1fr)`;

    // 选取符号
    const selectedSymbols = SYMBOLS.slice(0, this.totalPairs);
    // 创建配对
    const cardSymbols = [...selectedSymbols, ...selectedSymbols];
    // 洗牌
    const shuffled = this.shuffle(cardSymbols);

    // 创建卡牌数据
    this.cards = shuffled.map((symbol, index) => ({
      id: index,
      symbol,
      isFlipped: false,
      isMatched: false,
    }));

    // 创建卡牌DOM
    this.cards.forEach((card, index) => {
      const cardEl = document.createElement('div');
      cardEl.className = 'memory-card';
      cardEl.dataset.index = String(index);
      cardEl.innerHTML = `
        <div class="card-inner">
          <div class="card-front">${card.symbol}</div>
          <div class="card-back">?</div>
        </div>
      `;
      cardEl.addEventListener('click', () => this.flipCard(index));
      grid.appendChild(cardEl);
    });
  }

  // Fisher-Yates 洗牌算法
  private shuffle<T>(array: T[]): T[] {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  // 翻牌
  private flipCard(index: number): void {
    if (this.isLocked || this.isPaused || this.isGameOver) return;
    if (!this.isPlaying) return;

    const card = this.cards[index];
    if (!card || card.isFlipped || card.isMatched) return;
    if (this.flippedIndices.length >= 2) return;
    if (this.flippedIndices.includes(index)) return;

    // 翻牌
    card.isFlipped = true;
    this.flippedIndices.push(index);
    this.updateCardDOM(index);

    // 翻了两张牌后检查匹配
    if (this.flippedIndices.length === 2) {
      this.moves++;
      this.updateMovesDisplay();
      this.checkMatch();
    }
  }

  // 检查两张翻开的牌是否匹配
  private checkMatch(): void {
    const [i1, i2] = this.flippedIndices;
    const card1 = this.cards[i1];
    const card2 = this.cards[i2];

    if (card1.symbol === card2.symbol) {
      // 匹配成功
      this.isLocked = true;
      this.matchTimer = setTimeout(() => {
        this.matchTimer = null;
        if (this.destroyed) return;
        card1.isMatched = true;
        card2.isMatched = true;
        this.matchedPairs++;
        this.updateCardDOM(i1);
        this.updateCardDOM(i2);
        this.flippedIndices = [];
        this.isLocked = false;

        // 更新配对显示
        const pairsEl = this.container?.querySelector('#mem-pairs');
        if (pairsEl) pairsEl.textContent = `配对: ${this.matchedPairs}/${this.totalPairs}`;

        // 检查是否全部匹配
        if (this.checkWin()) {
          this.endGame();
        }
      }, 400);
    } else {
      // 不匹配，翻回去
      this.isLocked = true;
      this.flipBackTimer = setTimeout(() => {
        this.flipBackTimer = null;
        if (this.destroyed) return;
        card1.isFlipped = false;
        card2.isFlipped = false;
        this.updateCardDOM(i1);
        this.updateCardDOM(i2);
        this.flippedIndices = [];
        this.isLocked = false;
      }, 800);
    }
  }

  private cancelPendingTimers(): void {
    if (this.matchTimer !== null) {
      clearTimeout(this.matchTimer);
      this.matchTimer = null;
    }
    if (this.flipBackTimer !== null) {
      clearTimeout(this.flipBackTimer);
      this.flipBackTimer = null;
    }
  }

  // 检查是否全部匹配
  private checkWin(): boolean {
    return this.matchedPairs >= this.totalPairs;
  }

  // 游戏结束
  private endGame(): void {
    this.isGameOver = true;
    this.isPlaying = false;
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }

    // 计算分数: max(0, 1000 - (moves - pairs) * 20 - time_seconds * 2)
    this.score = Math.max(0, 1000 - (this.moves - this.totalPairs) * 20 - this.timer * 2);

    if (this.score > this.highScore) {
      this.highScore = this.score;
    }

    if (this.gameOverCallback) {
      this.gameOverCallback(this.score, { win: true });
    }
  }

  // 更新单个卡牌的DOM状态
  private updateCardDOM(index: number): void {
    const cardEl = this.container?.querySelector(`.memory-card[data-index="${index}"]`);
    if (!cardEl) return;

    const card = this.cards[index];

    if (card.isMatched) {
      cardEl.classList.add('matched');
      cardEl.classList.remove('flipped');
    } else if (card.isFlipped) {
      cardEl.classList.add('flipped');
    } else {
      cardEl.classList.remove('flipped');
      cardEl.classList.remove('matched');
    }
  }

  // 更新步数显示
  private updateMovesDisplay(): void {
    const el = this.container?.querySelector('#mem-moves');
    if (el) el.textContent = `步数: ${this.moves}`;
  }

  // 注入CSS样式
  private injectStyles(): void {
    if (document.getElementById(STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .memory-card {
        perspective: 600px;
        cursor: pointer;
        aspect-ratio: 3/4;
        min-height: 60px;
      }
      .card-inner {
        position: relative;
        width: 100%;
        height: 100%;
        transition: transform 0.5s;
        transform-style: preserve-3d;
      }
      .memory-card.flipped .card-inner {
        transform: rotateY(180deg);
      }
      .card-front, .card-back {
        position: absolute;
        width: 100%;
        height: 100%;
        backface-visibility: hidden;
        border-radius: 8px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .card-front {
        transform: rotateY(180deg);
        background: #1e293b;
        font-size: 2rem;
        border: 2px solid #334155;
      }
      .card-back {
        background: linear-gradient(135deg, #312e81, #4338ca);
        font-size: 1.5rem;
        color: #818cf8;
        font-weight: bold;
        border: 2px solid #4338ca;
      }
      .memory-card.matched .card-inner {
        transform: rotateY(180deg);
      }
      .memory-card.matched .card-front {
        border-color: #22c55e;
        box-shadow: 0 0 12px rgba(34, 197, 94, 0.5);
        animation: mem-bounce 0.4s ease;
      }
      @keyframes mem-bounce {
        0% { transform: rotateY(180deg) scale(1); }
        50% { transform: rotateY(180deg) scale(1.1); }
        100% { transform: rotateY(180deg) scale(1); }
      }
      .memory-card:not(.flipped):not(.matched):hover .card-back {
        border-color: #6366f1;
        box-shadow: 0 0 8px rgba(99, 102, 241, 0.4);
      }
    `;
    document.head.appendChild(style);
  }

  // 移除注入的样式
  private removeStyles(): void {
    const style = document.getElementById(STYLE_ID);
    if (style) style.remove();
  }
}
