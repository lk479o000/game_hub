import type { GameBase, GameState, GameResult } from './types';

// 方向类型
type Direction = 'up' | 'down' | 'left' | 'right';

interface Vector {
  r: number;
  c: number;
}

// 单个数字方块
interface Tile {
  id: number;
  value: number;
  row: number;
  col: number;
}

// 撤销快照
interface Snapshot {
  values: number[][];
  score: number;
  moveCount: number;
  reachedTarget: boolean;
}

const VECTORS: Record<Direction, Vector> = {
  up: { r: -1, c: 0 },
  down: { r: 1, c: 0 },
  left: { r: 0, c: -1 },
  right: { r: 0, c: 1 },
};

// 棋盘规格：更大棋盘提供更多格子与更高目标
const BOARD_SIZES = [
  { size: 4, label: '4×4', target: 2048 },
  { size: 5, label: '5×5', target: 4096 },
  { size: 6, label: '6×6', target: 8192 },
] as const;

// 方块配色
interface TileSkin {
  from: string;
  to: string;
  text: string;
}

const TILE_SKINS: Record<number, TileSkin> = {
  2:     { from: '#f5efe5', to: '#e5dac8', text: '#6f6558' },
  4:     { from: '#f2e4c6', to: '#e2cea6', text: '#6f6558' },
  8:     { from: '#ffb47c', to: '#f0925a', text: '#fff8f1' },
  16:    { from: '#ff9a66', to: '#ef7a48', text: '#fff8f1' },
  32:    { from: '#ff7b5c', to: '#e9553d', text: '#ffffff' },
  64:    { from: '#ff5f3d', to: '#d43a22', text: '#ffffff' },
  128:   { from: '#f8da77', to: '#e9be54', text: '#ffffff' },
  256:   { from: '#f8d05e', to: '#e6b53b', text: '#ffffff' },
  512:   { from: '#f8c946', to: '#e0a621', text: '#ffffff' },
  1024:  { from: '#f7c02f', to: '#db9611', text: '#ffffff' },
  2048:  { from: '#ffcd1f', to: '#e0a000', text: '#ffffff' },
  4096:  { from: '#ffa11c', to: '#e56700', text: '#ffffff' },
  8192:  { from: '#ff6b35', to: '#c2410c', text: '#ffffff' },
  16384: { from: '#b06bff', to: '#7c3aed', text: '#ffffff' },
  32768: { from: '#5b8cff', to: '#2563eb', text: '#ffffff' },
  65536: { from: '#33d6a6', to: '#0f9d76', text: '#ffffff' },
};

export class Game2048 implements GameBase {
  private container: HTMLElement | null = null;

  // 游戏状态
  private boardSize = 4;
  private grid: (Tile | null)[][] = [];
  private tiles = new Map<number, Tile>();
  private tileEls = new Map<number, HTMLElement>();
  private nextTileId = 1;
  private score = 0;
  private bestScore = 0;
  private moveCount = 0;
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private overlayOpen = false;
  private reachedTarget = false;
  private gameOverCallback: ((score: number, result?: GameResult) => void) | null = null;
  private history: Snapshot[] = [];
  private pendingMerges: { el: HTMLElement; value: number; timer: number }[] = [];
  private resultTimer: number | null = null;

  // DOM 元素引用
  private hudEl: HTMLElement | null = null;
  private progressRowEl: HTMLElement | null = null;
  private toolbarEl: HTMLElement | null = null;
  private boardAreaEl: HTMLElement | null = null;
  private boardEl: HTMLElement | null = null;
  private cellsEl: HTMLElement | null = null;
  private tilesEl: HTMLElement | null = null;
  private scoreValueEl: HTMLElement | null = null;
  private bestValueEl: HTMLElement | null = null;
  private movesValueEl: HTMLElement | null = null;
  private targetLabelEl: HTMLElement | null = null;
  private progressTextEl: HTMLElement | null = null;
  private progressFillEl: HTMLElement | null = null;
  private undoBtnEl: HTMLButtonElement | null = null;
  private sizeChipEls: HTMLButtonElement[] = [];
  private resizeObserver: ResizeObserver | null = null;

  // 布局尺寸
  private boardPx = 0;
  private geom = { cell: 0, gap: 10, pad: 10 };

  // 指针 / 触摸状态
  private pointerStartX = 0;
  private pointerStartY = 0;
  private pointerActive = false;

  init(container: HTMLElement): void {
    this.container = container;
    container.innerHTML = '';
    this.injectStyles();
    this.buildShell();

    window.addEventListener('keydown', this.handleKeyDown);

    if (typeof ResizeObserver !== 'undefined' && this.boardAreaEl) {
      this.resizeObserver = new ResizeObserver(() => this.layoutBoard());
      this.resizeObserver.observe(this.boardAreaEl);
    }

    this.layoutBoard();
    requestAnimationFrame(() => this.layoutBoard());
  }

  start(): void {
    if (this.resultTimer !== null) {
      clearTimeout(this.resultTimer);
      this.resultTimer = null;
    }
    this.pendingMerges.forEach(p => clearTimeout(p.timer));
    this.pendingMerges = [];

    this.score = 0;
    this.moveCount = 0;
    this.isPlaying = true;
    this.isPaused = false;
    this.isGameOver = false;
    this.overlayOpen = false;
    this.reachedTarget = false;
    this.history = [];
    this.bestScore = this.loadBest();

    this.resetBoard();
    this.buildCells();
    this.addRandomTile();
    this.addRandomTile();

    this.layoutBoard();
    this.syncAll();
    this.updateHud();
    this.updateSizeChips();

    if (this.boardEl) this.boardEl.style.filter = '';
  }

  pause(): void {
    if (!this.isPlaying || this.isPaused) return;
    this.isPaused = true;
    if (this.boardEl) {
      this.boardEl.style.filter = 'saturate(.35) brightness(.65)';
      this.boardEl.style.pointerEvents = 'none';
    }
  }

  resume(): void {
    if (!this.isPlaying || !this.isPaused) return;
    this.isPaused = false;
    if (this.boardEl) {
      this.boardEl.style.filter = '';
      this.boardEl.style.pointerEvents = 'auto';
    }
  }

  destroy(): void {
    this.isPlaying = false;

    window.removeEventListener('keydown', this.handleKeyDown);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }

    if (this.resultTimer !== null) {
      clearTimeout(this.resultTimer);
      this.resultTimer = null;
    }
    this.pendingMerges.forEach(p => clearTimeout(p.timer));
    this.pendingMerges = [];

    if (this.boardEl) {
      this.boardEl.removeEventListener('pointerdown', this.handlePointerDown);
      this.boardEl.removeEventListener('pointerup', this.handlePointerUp);
      this.boardEl.removeEventListener('pointercancel', this.handlePointerCancel);
    }

    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }

    this.hudEl = null;
    this.progressRowEl = null;
    this.toolbarEl = null;
    this.boardAreaEl = null;
    this.boardEl = null;
    this.cellsEl = null;
    this.tilesEl = null;
    this.scoreValueEl = null;
    this.bestValueEl = null;
    this.movesValueEl = null;
    this.targetLabelEl = null;
    this.progressTextEl = null;
    this.progressFillEl = null;
    this.undoBtnEl = null;
    this.sizeChipEls = [];
    this.tiles.clear();
    this.tileEls.clear();
    this.grid = [];

    const style = document.getElementById('g2048-styles');
    if (style) style.remove();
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

  onGameOver(callback: (score: number, result?: GameResult) => void): void {
    this.gameOverCallback = callback;
  }

  // ========== 界面搭建 ==========

  private injectStyles(): void {
    if (document.getElementById('g2048-styles')) return;
    const style = document.createElement('style');
    style.id = 'g2048-styles';
    style.textContent = `
      @keyframes g2048-appear {
        0% { transform: scale(.25); opacity: 0; }
        65% { transform: scale(1.08); opacity: 1; }
        100% { transform: scale(1); }
      }
      @keyframes g2048-pop {
        0% { transform: scale(1); }
        45% { transform: scale(1.16); }
        100% { transform: scale(1); }
      }
      @keyframes g2048-bump {
        0% { transform: scale(1); }
        50% { transform: scale(1.16); color: #ffd166; }
        100% { transform: scale(1); }
      }
      @keyframes g2048-fade {
        from { opacity: 0; transform: translateY(8px); }
        to { opacity: 1; transform: translateY(0); }
      }
      .g2048-tile {
        position: absolute;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 800;
        letter-spacing: -.02em;
        box-sizing: border-box;
        z-index: 2;
        transition: left .11s ease, top .11s ease;
        will-change: left, top;
      }
      .g2048-tile-appear { animation: g2048-appear .18s cubic-bezier(.2, .85, .35, 1.15) both; }
      .g2048-tile-pop { animation: g2048-pop .16s ease; }
      .g2048-score-bump { animation: g2048-bump .24s ease; }
      .g2048-btn {
        font-family: inherit;
        cursor: pointer;
        border: none;
        transition: background .15s ease, color .15s ease, transform .1s ease, opacity .15s ease;
      }
      .g2048-btn:active { transform: scale(.93); }
      .g2048-chip {
        background: #1a222f;
        color: #94a3b8;
        border: 1px solid #2b3648;
        border-radius: 999px;
        padding: 4px 11px;
        font-size: 12px;
        font-weight: 600;
        line-height: 1.4;
      }
      .g2048-chip:hover { color: #e2e8f0; border-color: #3c4a61; }
      .g2048-chip.is-active {
        background: linear-gradient(135deg, #f8c245, #e08c00);
        color: #2a1c04;
        border-color: transparent;
        box-shadow: 0 2px 10px rgba(240, 160, 20, .35);
      }
      .g2048-action {
        background: #1a222f;
        color: #94a3b8;
        border: 1px solid #2b3648;
        border-radius: 8px;
        padding: 4px 10px;
        font-size: 12px;
        font-weight: 600;
        line-height: 1.4;
      }
      .g2048-action:hover:not(:disabled) { background: #243043; color: #e2e8f0; }
      .g2048-action:disabled { opacity: .35; cursor: not-allowed; }
      .g2048-dpad {
        display: none;
        grid-template-columns: repeat(3, 46px);
        grid-template-rows: repeat(3, 46px);
        gap: 6px;
        flex: 0 0 auto;
      }
      .g2048-dpad-btn {
        width: 46px;
        height: 46px;
        border-radius: 12px;
        background: #1a222f;
        border: 1px solid #2b3648;
        color: #cbd5e1;
        font-size: 18px;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
      }
      .g2048-dpad-btn:hover { background: #243043; color: #fff; }
      @media (max-width: 700px), (pointer: coarse) {
        .g2048-dpad { display: grid; }
      }
      @media (max-height: 560px) {
        .g2048-dpad { display: none; }
      }
      .g2048-win { animation: g2048-fade .18s ease both; }
      .g2048-win-btn {
        border: none;
        border-radius: 10px;
        padding: 8px 18px;
        font-size: 14px;
        font-weight: 700;
        cursor: pointer;
        font-family: inherit;
        transition: transform .1s ease, filter .15s ease;
      }
      .g2048-win-btn:active { transform: scale(.95); }
      .g2048-win-btn.primary {
        background: linear-gradient(135deg, #f8c245, #e08c00);
        color: #2a1c04;
      }
      .g2048-win-btn.secondary { background: #2a3444; color: #e2e8f0; }
    `;
    document.head.appendChild(style);
  }

  private buildShell(): void {
    if (!this.container) return;

    const wrapper = document.createElement('div');
    wrapper.style.cssText = `
      height: 100%; width: 100%; box-sizing: border-box;
      display: flex; flex-direction: column; align-items: center;
      gap: 9px; padding: 10px 12px; overflow: hidden;
      user-select: none; -webkit-user-select: none;
      font-family: 'Clear Sans', 'Helvetica Neue', Arial, sans-serif;
      color: #e7edf6;
    `;

    // 分数面板
    const hud = document.createElement('div');
    hud.style.cssText = 'display: flex; gap: 8px; flex: 0 0 auto;';
    const scoreCard = this.createStatCard('得分', '#ffd166');
    const bestCard = this.createStatCard('最高分', '#e2e8f0');
    const movesCard = this.createStatCard('步数', '#9fb3c8');
    this.scoreValueEl = scoreCard.value;
    this.bestValueEl = bestCard.value;
    this.movesValueEl = movesCard.value;
    hud.append(scoreCard.card, bestCard.card, movesCard.card);
    this.hudEl = hud;

    // 目标进度
    const progressRow = document.createElement('div');
    progressRow.style.cssText = 'display: flex; flex-direction: column; gap: 3px; flex: 0 0 auto;';
    const progressLabels = document.createElement('div');
    progressLabels.style.cssText = 'display: flex; justify-content: space-between; font-size: 10px; color: #7e8ea4; font-weight: 600; letter-spacing: .04em;';
    const targetLabel = document.createElement('span');
    targetLabel.textContent = '目标 2048';
    const progressText = document.createElement('span');
    progressText.textContent = '2 / 2048';
    progressLabels.append(targetLabel, progressText);
    const progressTrack = document.createElement('div');
    progressTrack.style.cssText = 'height: 5px; border-radius: 999px; background: #1a222f; overflow: hidden;';
    const progressFill = document.createElement('div');
    progressFill.style.cssText = `
      height: 100%; width: 0%; border-radius: 999px;
      background: linear-gradient(90deg, #ffb703, #f97316);
      box-shadow: 0 0 8px rgba(249, 115, 22, .55);
      transition: width .3s ease;
    `;
    progressTrack.appendChild(progressFill);
    progressRow.append(progressLabels, progressTrack);
    this.progressRowEl = progressRow;
    this.targetLabelEl = targetLabel;
    this.progressTextEl = progressText;
    this.progressFillEl = progressFill;

    // 工具栏：棋盘规格 + 操作
    const toolbar = document.createElement('div');
    toolbar.style.cssText = 'display: flex; align-items: center; flex-wrap: wrap; gap: 6px; flex: 0 0 auto;';

    const sizeGroup = document.createElement('div');
    sizeGroup.style.cssText = 'display: flex; gap: 6px;';
    for (const option of BOARD_SIZES) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'g2048-btn g2048-chip';
      chip.textContent = option.label;
      chip.dataset.size = String(option.size);
      chip.setAttribute('aria-label', `切换到 ${option.label} 棋盘`);
      chip.addEventListener('click', () => {
        if (this.boardSize === option.size) return;
        this.boardSize = option.size;
        this.start();
      });
      sizeGroup.appendChild(chip);
      this.sizeChipEls.push(chip);
    }

    const actions = document.createElement('div');
    actions.style.cssText = 'display: flex; align-items: center; gap: 6px; margin-left: auto;';

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'g2048-btn g2048-action';
    undoBtn.textContent = '↶ 撤销';
    undoBtn.title = '撤销上一步（Z）';
    undoBtn.disabled = true;
    undoBtn.addEventListener('click', () => this.undo());
    this.undoBtnEl = undoBtn;

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'g2048-btn g2048-action';
    restartBtn.textContent = '↻ 重开';
    restartBtn.title = '重新开始当前棋盘';
    restartBtn.addEventListener('click', () => this.start());

    actions.append(undoBtn, restartBtn);
    toolbar.append(sizeGroup, actions);
    this.toolbarEl = toolbar;

    // 棋盘区域
    const boardArea = document.createElement('div');
    boardArea.style.cssText = 'flex: 1 1 auto; width: 100%; min-height: 0; display: flex; align-items: center; justify-content: center;';
    this.boardAreaEl = boardArea;

    const board = document.createElement('div');
    board.style.cssText = `
      position: relative; flex: 0 0 auto; border-radius: 14px;
      background: linear-gradient(150deg, #2c2521 0%, #211b18 100%);
      box-shadow: 0 18px 36px rgba(0, 0, 0, .45), inset 0 1px 0 rgba(255, 255, 255, .06);
      touch-action: none; overflow: hidden; box-sizing: border-box;
    `;
    this.boardEl = board;

    const cells = document.createElement('div');
    cells.style.cssText = 'position: absolute; inset: 0; display: grid; box-sizing: border-box;';
    this.cellsEl = cells;

    const tiles = document.createElement('div');
    tiles.style.cssText = 'position: absolute; inset: 0; pointer-events: none;';
    this.tilesEl = tiles;

    board.append(cells, tiles);
    boardArea.appendChild(board);

    // 触屏方向键
    const dpad = document.createElement('div');
    dpad.className = 'g2048-dpad';
    const dpadDefs: { label: string; dir: Direction; area: string; aria: string }[] = [
      { label: '↑', dir: 'up', area: '1 / 2 / 2 / 3', aria: '上滑' },
      { label: '←', dir: 'left', area: '2 / 1 / 3 / 2', aria: '左滑' },
      { label: '↓', dir: 'down', area: '2 / 2 / 3 / 3', aria: '下滑' },
      { label: '→', dir: 'right', area: '2 / 3 / 3 / 4', aria: '右滑' },
    ];
    for (const def of dpadDefs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'g2048-btn g2048-dpad-btn';
      btn.textContent = def.label;
      btn.style.gridArea = def.area;
      btn.setAttribute('aria-label', def.aria);
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.move(def.dir);
      });
      dpad.appendChild(btn);
    }

    wrapper.append(hud, progressRow, toolbar, boardArea, dpad);
    this.container.appendChild(wrapper);

    board.addEventListener('pointerdown', this.handlePointerDown);
    board.addEventListener('pointerup', this.handlePointerUp);
    board.addEventListener('pointercancel', this.handlePointerCancel);
  }

  private createStatCard(label: string, valueColor: string): { card: HTMLElement; value: HTMLElement } {
    const card = document.createElement('div');
    card.style.cssText = `
      flex: 1 1 0; min-width: 0; display: flex; flex-direction: column;
      align-items: center; gap: 1px; padding: 5px 8px; border-radius: 10px;
      background: linear-gradient(160deg, #1b2432, #141b26);
      border: 1px solid #2a3547;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, .04);
    `;
    const labelEl = document.createElement('div');
    labelEl.textContent = label;
    labelEl.style.cssText = 'font-size: 10px; letter-spacing: .12em; color: #7e8ea4; font-weight: 600;';
    const valueEl = document.createElement('div');
    valueEl.textContent = '0';
    valueEl.style.cssText = `
      font-size: 19px; font-weight: 800; color: ${valueColor};
      font-variant-numeric: tabular-nums; line-height: 1.2;
    `;
    card.append(labelEl, valueEl);
    return { card, value: valueEl };
  }

  private buildCells(): void {
    if (!this.cellsEl) return;
    const n = this.boardSize;
    this.cellsEl.innerHTML = '';
    this.cellsEl.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
    this.cellsEl.style.gridTemplateRows = `repeat(${n}, 1fr)`;
    for (let i = 0; i < n * n; i++) {
      const cell = document.createElement('div');
      cell.style.cssText = `
        background: rgba(255, 255, 255, .055);
        border: 1px solid rgba(255, 255, 255, .035);
        border-radius: 6px; box-sizing: border-box;
      `;
      this.cellsEl.appendChild(cell);
    }
  }

  // ========== 布局 ==========

  private layoutBoard(): void {
    if (!this.boardAreaEl || !this.boardEl || !this.cellsEl) return;
    const areaW = this.boardAreaEl.clientWidth;
    const areaH = this.boardAreaEl.clientHeight;
    if (areaW <= 0 || areaH <= 0) return;

    const maxSize = Number.isFinite(areaW) && Number.isFinite(areaH) ? Math.min(areaW, areaH, 520) : 320;
    const size = Math.max(160, Math.floor(maxSize));
    this.boardPx = size;

    this.boardEl.style.width = `${size}px`;
    this.boardEl.style.height = `${size}px`;

    const gap = size < 360 ? 6 : 10;
    const pad = gap;
    const n = this.boardSize;
    const cell = (size - pad * 2 - gap * (n - 1)) / n;
    this.geom = { cell, gap, pad };

    this.cellsEl.style.padding = `${pad}px`;
    this.cellsEl.style.gap = `${gap}px`;

    for (const el of [this.hudEl, this.progressRowEl, this.toolbarEl]) {
      if (el) el.style.width = `${size}px`;
    }

    // 尺寸变化时直接落位，避免方块从旧位置滑动
    for (const tile of this.tiles.values()) {
      const el = this.tileEls.get(tile.id);
      if (!el) continue;
      el.style.transition = 'none';
      this.positionTile(el, tile.row, tile.col, Number(el.dataset.value ?? tile.value));
    }
    if (this.tileEls.size > 0) {
      requestAnimationFrame(() => {
        for (const el of this.tileEls.values()) el.style.transition = '';
      });
    }
  }

  private positionTile(el: HTMLElement, row: number, col: number, value: number): void {
    const { cell, gap, pad } = this.geom;
    el.style.width = `${cell}px`;
    el.style.height = `${cell}px`;
    el.style.left = `${pad + col * (cell + gap)}px`;
    el.style.top = `${pad + row * (cell + gap)}px`;
    el.style.fontSize = `${this.fontSizeFor(value, cell)}px`;
    el.style.borderRadius = `${Math.max(4, Math.round(cell * 0.1))}px`;
  }

  private fontSizeFor(value: number, cell: number): number {
    const digits = String(value).length;
    const ratio = digits <= 2 ? 0.52 : digits === 3 ? 0.44 : digits === 4 ? 0.36 : digits === 5 ? 0.29 : 0.24;
    return Math.max(10, Math.round(cell * ratio));
  }

  // ========== 游戏逻辑 ==========

  private resetBoard(): void {
    this.tiles.clear();
    this.tileEls.clear();
    this.pendingMerges.forEach(p => clearTimeout(p.timer));
    this.pendingMerges = [];
    if (this.tilesEl) this.tilesEl.innerHTML = '';

    const n = this.boardSize;
    this.grid = Array.from({ length: n }, () => Array<Tile | null>(n).fill(null));

    if (this.boardEl) {
      const overlay = this.boardEl.querySelector('.g2048-win');
      if (overlay) overlay.remove();
    }
  }

  private addRandomTile(): void {
    const empty: { r: number; c: number }[] = [];
    for (let r = 0; r < this.boardSize; r++) {
      for (let c = 0; c < this.boardSize; c++) {
        if (!this.grid[r][c]) empty.push({ r, c });
      }
    }
    if (empty.length === 0) return;

    const { r, c } = empty[Math.floor(Math.random() * empty.length)];
    const tile: Tile = {
      id: this.nextTileId++,
      value: Math.random() < 0.9 ? 2 : 4,
      row: r,
      col: c,
    };
    this.grid[r][c] = tile;
    this.tiles.set(tile.id, tile);
  }

  private move(direction: Direction): void {
    if (!this.canPlay()) return;

    this.flushPendingValues();

    const vector = VECTORS[direction];
    const rows = this.range(this.boardSize);
    const cols = this.range(this.boardSize);
    if (vector.r === 1) rows.reverse();
    if (vector.c === 1) cols.reverse();

    const snapshot: Snapshot = {
      values: this.grid.map(row => row.map(t => (t ? t.value : 0))),
      score: this.score,
      moveCount: this.moveCount,
      reachedTarget: this.reachedTarget,
    };

    const mergedIds = new Set<number>();
    const absorbed: { src: Tile; target: Tile }[] = [];
    let moved = false;
    let gained = 0;

    for (const r of rows) {
      for (const c of cols) {
        const tile = this.grid[r][c];
        if (!tile) continue;

        const { farthest, next } = this.findFarthest(r, c, vector);

        if (next && next.value === tile.value && !mergedIds.has(next.id)) {
          // 合并：被吞掉的方块滑入目标格后消失
          this.grid[r][c] = null;
          tile.row = next.row;
          tile.col = next.col;
          next.value *= 2;
          mergedIds.add(next.id);
          gained += next.value;
          absorbed.push({ src: tile, target: next });
          this.tiles.delete(tile.id);
          moved = true;
        } else if (farthest.r !== r || farthest.c !== c) {
          this.grid[r][c] = null;
          this.grid[farthest.r][farthest.c] = tile;
          tile.row = farthest.r;
          tile.col = farthest.c;
          moved = true;
        }
      }
    }

    if (!moved) return;

    this.history.push(snapshot);
    if (this.history.length > 6) this.history.shift();

    this.score += gained;
    this.moveCount++;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      this.saveBest();
    }

    this.addRandomTile();

    // 被吞并的方块滑向目标位置
    for (const { src, target } of absorbed) {
      const el = this.tileEls.get(src.id);
      if (!el) continue;
      el.style.zIndex = '1';
      this.positionTile(el, target.row, target.col, Number(el.dataset.value ?? src.value));
      this.tileEls.delete(src.id);
      window.setTimeout(() => el.remove(), 140);
    }

    // 合并目标的数值稍后更新，保证滑动到位后再弹出
    for (const id of mergedIds) {
      const tile = this.tiles.get(id);
      const el = this.tileEls.get(id);
      if (!tile || !el) continue;
      const value = tile.value;
      const timer = window.setTimeout(() => {
        this.updateTileAppearance(el, value);
        el.classList.remove('g2048-tile-pop');
        void el.offsetWidth;
        el.classList.add('g2048-tile-pop');
        this.pendingMerges = this.pendingMerges.filter(p => p.timer !== timer);
      }, 120);
      this.pendingMerges.push({ el, value, timer });
    }

    this.syncAll(mergedIds);
    this.updateHud();

    if (mergedIds.size > 0) this.bumpScore();
    if (mergedIds.size > 0) this.vibrate(8);

    const reachedNow = this.markTargetReached();

    if (this.checkGameOver()) {
      this.isGameOver = true;
      this.isPlaying = false;
      this.resultTimer = window.setTimeout(() => {
        this.resultTimer = null;
        this.gameOverCallback?.(this.score);
      }, 260);
    } else if (reachedNow) {
      this.overlayOpen = true;
      this.resultTimer = window.setTimeout(() => {
        this.resultTimer = null;
        this.showWinOverlay();
      }, 220);
    }
  }

  private findFarthest(row: number, col: number, vector: Vector): { farthest: { r: number; c: number }; next: Tile | null } {
    let fr = row;
    let fc = col;
    let nr = row + vector.r;
    let nc = col + vector.c;

    while (this.inBounds(nr, nc) && !this.grid[nr][nc]) {
      fr = nr;
      fc = nc;
      nr += vector.r;
      nc += vector.c;
    }

    return {
      farthest: { r: fr, c: fc },
      next: this.inBounds(nr, nc) ? this.grid[nr][nc] : null,
    };
  }

  private inBounds(r: number, c: number): boolean {
    return r >= 0 && r < this.boardSize && c >= 0 && c < this.boardSize;
  }

  private range(n: number): number[] {
    return Array.from({ length: n }, (_, i) => i);
  }

  private checkGameOver(): boolean {
    const n = this.boardSize;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const tile = this.grid[r][c];
        if (!tile) return false;
        if (c + 1 < n && this.grid[r][c + 1]?.value === tile.value) return false;
        if (r + 1 < n && this.grid[r + 1][c]?.value === tile.value) return false;
      }
    }
    return true;
  }

  private maxTileValue(): number {
    let max = 0;
    for (const tile of this.tiles.values()) {
      if (tile.value > max) max = tile.value;
    }
    return max;
  }

  private currentTarget(): number {
    return BOARD_SIZES.find(o => o.size === this.boardSize)?.target ?? 2048;
  }

  private markTargetReached(): boolean {
    if (this.reachedTarget) return false;
    if (this.maxTileValue() < this.currentTarget()) return false;
    this.reachedTarget = true;
    this.updateHud();
    return true;
  }

  // ========== 渲染 ==========

  private syncAll(skipValueIds?: Set<number>): void {
    for (const tile of this.tiles.values()) {
      let el = this.tileEls.get(tile.id);

      if (!el) {
        el = document.createElement('div');
        el.className = 'g2048-tile';
        el.style.transition = 'none';
        this.tilesEl?.appendChild(el);
        this.updateTileAppearance(el, tile.value);
        this.positionTile(el, tile.row, tile.col, tile.value);
        this.tileEls.set(tile.id, el);

        el.classList.add('g2048-tile-appear');
        window.setTimeout(() => el?.classList.remove('g2048-tile-appear'), 220);
        requestAnimationFrame(() => {
          if (el) el.style.transition = '';
        });
        continue;
      }

      this.positionTile(el, tile.row, tile.col, Number(el.dataset.value ?? tile.value));
      if (!skipValueIds?.has(tile.id) && el.dataset.value !== String(tile.value)) {
        this.updateTileAppearance(el, tile.value);
      }
    }
  }

  private updateTileAppearance(el: HTMLElement, value: number): void {
    const skin = TILE_SKINS[value] ?? { from: '#2f9e8f', to: '#116e63', text: '#ffffff' };
    el.textContent = String(value);
    el.dataset.value = String(value);
    el.style.background = `linear-gradient(145deg, ${skin.from}, ${skin.to})`;
    el.style.color = skin.text;
    el.style.boxShadow = value >= 1024
      ? 'inset 0 2px 0 rgba(255,255,255,.28), 0 4px 10px rgba(0,0,0,.3), 0 0 18px rgba(255,190,40,.35)'
      : 'inset 0 2px 0 rgba(255,255,255,.22), 0 4px 10px rgba(0,0,0,.28)';
    el.style.fontSize = `${this.fontSizeFor(value, this.geom.cell)}px`;
  }

  private flushPendingValues(): void {
    for (const p of this.pendingMerges) {
      clearTimeout(p.timer);
      this.updateTileAppearance(p.el, p.value);
    }
    this.pendingMerges = [];
  }

  private updateHud(): void {
    if (this.scoreValueEl) this.scoreValueEl.textContent = String(this.score);
    if (this.bestValueEl) this.bestValueEl.textContent = String(this.bestScore);
    if (this.movesValueEl) this.movesValueEl.textContent = String(this.moveCount);

    const target = this.currentTarget();
    const maxTile = this.maxTileValue();
    if (this.targetLabelEl) this.targetLabelEl.textContent = `目标 ${target}`;
    if (this.progressTextEl) this.progressTextEl.textContent = `${Math.min(maxTile, target)} / ${target}`;
    if (this.progressFillEl) {
      this.progressFillEl.style.width = `${Math.min(100, (maxTile / target) * 100)}%`;
    }
    if (this.undoBtnEl) this.undoBtnEl.disabled = this.history.length === 0;
  }

  private updateSizeChips(): void {
    for (const chip of this.sizeChipEls) {
      chip.classList.toggle('is-active', Number(chip.dataset.size) === this.boardSize);
    }
  }

  private bumpScore(): void {
    if (!this.scoreValueEl) return;
    this.scoreValueEl.classList.remove('g2048-score-bump');
    void this.scoreValueEl.offsetWidth;
    this.scoreValueEl.classList.add('g2048-score-bump');
  }

  private showWinOverlay(): void {
    if (!this.boardEl || !this.container) return;
    if (this.boardEl.querySelector('.g2048-win')) return;

    const target = this.currentTarget();
    const overlay = document.createElement('div');
    overlay.className = 'g2048-win';
    overlay.style.cssText = `
      position: absolute; inset: 0; z-index: 20; display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 6px; padding: 16px;
      border-radius: inherit; background: rgba(12, 10, 8, .8); backdrop-filter: blur(3px);
      text-align: center;
    `;

    const title = document.createElement('div');
    title.textContent = `🎉 达成 ${target}！`;
    title.style.cssText = 'font-size: 26px; font-weight: 800; color: #ffd166; text-shadow: 0 2px 12px rgba(255,190,40,.35);';

    const subtitle = document.createElement('div');
    subtitle.textContent = '还想更高？继续挑战吧';
    subtitle.style.cssText = 'font-size: 12px; color: #a8b7c9; margin-bottom: 8px;';

    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display: flex; gap: 10px;';

    const continueBtn = document.createElement('button');
    continueBtn.type = 'button';
    continueBtn.className = 'g2048-btn g2048-win-btn primary';
    continueBtn.textContent = '继续挑战';
    continueBtn.addEventListener('click', () => {
      overlay.remove();
      this.overlayOpen = false;
      this.layoutBoard();
    });

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'g2048-btn g2048-win-btn secondary';
    restartBtn.textContent = '重新开始';
    restartBtn.addEventListener('click', () => this.start());

    btnRow.append(continueBtn, restartBtn);
    overlay.append(title, subtitle, btnRow);
    this.boardEl.appendChild(overlay);
  }

  // ========== 撤销 ==========

  private undo(): void {
    if (!this.isPlaying || this.isGameOver || this.isPaused || this.overlayOpen) return;
    if (this.history.length === 0) return;

    this.flushPendingValues();
    const snapshot = this.history.pop();
    if (!snapshot) return;

    const n = this.boardSize;
    this.tiles.clear();
    this.tileEls.clear();
    if (this.tilesEl) this.tilesEl.innerHTML = '';
    this.grid = Array.from({ length: n }, () => Array<Tile | null>(n).fill(null));

    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const value = snapshot.values[r]?.[c] ?? 0;
        if (value === 0) continue;
        const tile: Tile = { id: this.nextTileId++, value, row: r, col: c };
        this.grid[r][c] = tile;
        this.tiles.set(tile.id, tile);
      }
    }

    this.score = snapshot.score;
    this.moveCount = snapshot.moveCount;
    this.reachedTarget = snapshot.reachedTarget;
    this.isGameOver = false;

    this.syncAll();
    this.updateHud();
  }

  // ========== 输入 ==========

  private canPlay(): boolean {
    return this.isPlaying && !this.isGameOver && !this.isPaused && !this.overlayOpen;
  }

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (!this.canPlay()) return;

    let direction: Direction | null = null;
    switch (e.key) {
      case 'ArrowUp': case 'w': case 'W': direction = 'up'; break;
      case 'ArrowDown': case 's': case 'S': direction = 'down'; break;
      case 'ArrowLeft': case 'a': case 'A': direction = 'left'; break;
      case 'ArrowRight': case 'd': case 'D': direction = 'right'; break;
      case 'z': case 'Z':
        e.preventDefault();
        this.undo();
        return;
    }

    if (direction) {
      e.preventDefault();
      this.move(direction);
    }
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (!this.canPlay()) return;
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
    this.pointerActive = true;
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      /* 部分浏览器不支持指针捕获，忽略 */
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (!this.pointerActive) return;
    this.pointerActive = false;

    const dx = e.clientX - this.pointerStartX;
    const dy = e.clientY - this.pointerStartY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) return;

    if (Math.abs(dx) > Math.abs(dy)) {
      this.move(dx > 0 ? 'right' : 'left');
    } else {
      this.move(dy > 0 ? 'down' : 'up');
    }
  };

  private handlePointerCancel = (): void => {
    this.pointerActive = false;
  };

  // ========== 其他 ==========

  private bestKey(): string {
    return `g2048_best_${this.boardSize}`;
  }

  private loadBest(): number {
    try {
      const raw = Number(localStorage.getItem(this.bestKey()));
      return Number.isFinite(raw) && raw > 0 ? raw : 0;
    } catch {
      return 0;
    }
  }

  private saveBest(): void {
    try {
      localStorage.setItem(this.bestKey(), String(this.bestScore));
    } catch {
      /* 无痕模式下忽略 */
    }
  }

  private vibrate(ms: number): void {
    if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    try {
      navigator.vibrate(ms);
    } catch {
      /* 忽略震动失败 */
    }
  }
}
