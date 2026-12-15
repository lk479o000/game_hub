import type { GameBase, GameState } from './types';

// 宝石类型
type GemType = 0 | 1 | 2 | 3 | 4 | 5;

// 宝石视觉对象
interface Gem {
  type: GemType;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  scale: number;
  alpha: number;
}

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

// 宝石颜色配置
const GEM_COLORS: Record<GemType, { fill: string; stroke: string; glow: string }> = {
  0: { fill: '#ef4444', stroke: '#dc2626', glow: '#fca5a5' }, // 红色圆形
  1: { fill: '#3b82f6', stroke: '#2563eb', glow: '#93c5fd' }, // 蓝色菱形
  2: { fill: '#22c55e', stroke: '#16a34a', glow: '#86efac' }, // 绿色六边形
  3: { fill: '#eab308', stroke: '#ca8a04', glow: '#fde047' }, // 黄色星形
  4: { fill: '#a855f7', stroke: '#9333ea', glow: '#d8b4fe' }, // 紫色三角形
  5: { fill: '#f97316', stroke: '#ea580c', glow: '#fdba74' }, // 橙色方形
};

const MODE_KEY = 'm3_mode';
const readMode = (): 'timed' | 'moves' => {
  try { return localStorage.getItem(MODE_KEY) === 'timed' ? 'timed' : 'moves'; } catch { return 'moves'; }
};

export class Match3Game implements GameBase {
  private container: HTMLElement | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private board: (GemType | null)[][] = [];
  private gems: Gem[][] = [];
  private rows = 8;
  private cols = 8;
  private selected: [number, number] | null = null;
  private score = 0;
  private combo = 0;
  private movesLeft = 30;
  private timeLeft = 60;
  // GameContainer builds a brand-new instance for every round, so the mode has to
  // survive the instance or the selector can never take effect.
  private mode: 'timed' | 'moves' = readMode();
  private isAnimating = false;
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private animFrameId: number | null = null;
  private timerInterval: ReturnType<typeof setInterval> | null = null;
  private destroyed = false;
  private gameOverCallback: ((score: number) => void) | null = null;
  private cellSize = 0;
  private canvasSize = 0;
  private offsetX = 0;
  private offsetY = 0;
  private dpr = 1;
  private particles: Particle[] = [];
  private comboText = '';
  private comboTextTimer = 0;
  private highScore = 0;
  private level = 1;
  private swapAnim: {
    r1: number; c1: number; r2: number; c2: number;
    progress: number; reverting: boolean;
  } | null = null;

  init(container: HTMLElement): void {
    this.container = container;
    this.dpr = window.devicePixelRatio || 1;
    container.innerHTML = '';

    // 创建游戏包裹层
    const wrapper = document.createElement('div');
    wrapper.style.cssText = 'display:flex;flex-direction:column;align-items:center;height:100%;background:#0f172a;font-family:system-ui,sans-serif;overflow:hidden;';

    // 顶部信息栏
    const topBar = document.createElement('div');
    topBar.style.cssText = 'display:flex;align-items:center;justify-content:space-between;width:100%;padding:8px 16px;box-sizing:border-box;';
    topBar.innerHTML = `
      <div id="m3-score" style="color:#e2e8f0;font-size:1.1rem;font-weight:700;">分数: 0</div>
      <div id="m3-mode-info" style="color:#94a3b8;font-size:0.9rem;">步数: 30</div>
      <div id="m3-combo" style="color:#fbbf24;font-size:1rem;font-weight:700;min-width:80px;text-align:right;"></div>
    `;
    wrapper.appendChild(topBar);

    // 模式选择按钮
    const modeBar = document.createElement('div');
    modeBar.style.cssText = 'display:flex;gap:8px;margin-bottom:8px;';
    modeBar.innerHTML = `
      <button id="m3-mode-moves" style="padding:4px 16px;border-radius:6px;border:2px solid #6366f1;background:#6366f1;color:#fff;font-size:0.85rem;cursor:pointer;">限步</button>
      <button id="m3-mode-timed" style="padding:4px 16px;border-radius:6px;border:2px solid #475569;background:transparent;color:#94a3b8;font-size:0.85rem;cursor:pointer;">限时</button>
    `;
    wrapper.appendChild(modeBar);

    // 画布容器
    const canvasWrap = document.createElement('div');
    canvasWrap.style.cssText = 'flex:1;display:flex;align-items:center;justify-content:center;width:100%;position:relative;';

    const canvas = document.createElement('canvas');
    canvas.style.cssText = 'display:block;';
    this.canvas = canvas;
    // gameLoop 依赖 this.ctx 存在才会启动，必须在创建画布时取得 2D 上下文
    this.ctx = canvas.getContext('2d');
    canvasWrap.appendChild(canvas);
    wrapper.appendChild(canvasWrap);

    container.appendChild(wrapper);

    // 绑定模式切换事件
    const movesBtn = wrapper.querySelector('#m3-mode-moves') as HTMLButtonElement;
    const timedBtn = wrapper.querySelector('#m3-mode-timed') as HTMLButtonElement;
    movesBtn.addEventListener('click', () => this.setMode('moves'));
    timedBtn.addEventListener('click', () => this.setMode('timed'));
    // 按钮高亮和文案要跟随持久化下来的模式，不能写死成限步
    this.setMode(this.mode);

    // 绑定画布点击事件
    canvas.addEventListener('click', (e) => this.handleClick(e));

    // 计算画布尺寸
    this.resizeCanvas();
    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    this.resizeCanvas();
  };

  private resizeCanvas(): void {
    if (!this.canvas || !this.container) return;
    const wrap = this.canvas.parentElement!;
    const maxW = wrap.clientWidth;
    const maxH = wrap.clientHeight;
    const size = Math.min(maxW, maxH);
    const canvasSize = Math.floor(size);

    // 高清屏适配：画布缓冲区按设备像素放大，CSS 尺寸保持逻辑像素，
    // 否则浏览器会把 1x 画布拉伸到 2x，导致整个棋盘发虚。
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.floor(canvasSize * this.dpr);
    this.canvas.height = Math.floor(canvasSize * this.dpr);
    this.canvas.style.width = `${canvasSize}px`;
    this.canvas.style.height = `${canvasSize}px`;
    if (this.ctx) {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    this.canvasSize = canvasSize;
    this.cellSize = canvasSize / this.cols;
    this.offsetX = 0;
    this.offsetY = 0;

    // 更新宝石目标位置
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        if (this.gems[r]?.[c]) {
          this.gems[r][c].targetX = c * this.cellSize + this.cellSize / 2;
          this.gems[r][c].targetY = r * this.cellSize + this.cellSize / 2;
        }
      }
    }
  }

  private setMode(mode: 'timed' | 'moves'): void {
    if (this.isAnimating) return;
    this.mode = mode;
    try { localStorage.setItem(MODE_KEY, mode); } catch { /* 忽略存储失败 */ }
    // 更新按钮样式
    const movesBtn = this.container?.querySelector('#m3-mode-moves') as HTMLButtonElement;
    const timedBtn = this.container?.querySelector('#m3-mode-timed') as HTMLButtonElement;
    if (movesBtn && timedBtn) {
      if (mode === 'moves') {
        movesBtn.style.background = '#6366f1';
        movesBtn.style.borderColor = '#6366f1';
        movesBtn.style.color = '#fff';
        timedBtn.style.background = 'transparent';
        timedBtn.style.borderColor = '#475569';
        timedBtn.style.color = '#94a3b8';
      } else {
        timedBtn.style.background = '#6366f1';
        timedBtn.style.borderColor = '#6366f1';
        timedBtn.style.color = '#fff';
        movesBtn.style.background = 'transparent';
        movesBtn.style.borderColor = '#475569';
        movesBtn.style.color = '#94a3b8';
      }
    }
    // 正在进行的一局仍按旧模式跑，重开才能真正切换；结束后则交给下一局读取
    if (this.isPlaying) this.start();
    else this.updateModeInfo();
  }

  start(): void {
    this.score = 0;
    this.combo = 0;
    this.movesLeft = 30;
    this.timeLeft = 60;
    this.isGameOver = false;
    this.isPlaying = true;
    this.isPaused = false;
    this.selected = null;
    this.isAnimating = false;
    this.particles = [];
    this.comboText = '';
    this.comboTextTimer = 0;
    this.swapAnim = null;

    this.initBoard();
    this.updateScoreDisplay();
    this.updateModeInfo();

    // 启动计时器（限时模式）
    if (this.timerInterval) clearInterval(this.timerInterval);
    if (this.mode === 'timed') {
      this.timerInterval = setInterval(() => {
        if (this.isPaused || this.isGameOver) return;
        this.timeLeft--;
        this.updateModeInfo();
        if (this.timeLeft <= 0) {
          this.timeLeft = 0;
          this.endGame();
        }
      }, 1000);
    }

    // 启动渲染循环：先取消上一局的循环，否则重新开局会叠出第二条 loop
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    this.gameLoop();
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
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    window.removeEventListener('resize', this.handleResize);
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

  // 初始化棋盘，确保没有初始匹配
  private initBoard(): void {
    this.board = [];
    this.gems = [];
    for (let r = 0; r < this.rows; r++) {
      this.board[r] = [];
      this.gems[r] = [];
      for (let c = 0; c < this.cols; c++) {
        let type: GemType;
        do {
          type = Math.floor(Math.random() * 6) as GemType;
        } while (this.wouldMatch(r, c, type));
        this.board[r][c] = type;
        this.gems[r][c] = {
          type,
          x: c * this.cellSize + this.cellSize / 2,
          y: r * this.cellSize + this.cellSize / 2,
          targetX: c * this.cellSize + this.cellSize / 2,
          targetY: r * this.cellSize + this.cellSize / 2,
          scale: 1,
          alpha: 1,
        };
      }
    }
  }

  // 检查放置宝石是否会形成初始匹配
  private wouldMatch(r: number, c: number, type: GemType): boolean {
    // 检查水平方向
    if (c >= 2 && this.board[r][c - 1] === type && this.board[r][c - 2] === type) return true;
    // 检查垂直方向
    if (r >= 2 && this.board[r - 1]?.[c] === type && this.board[r - 2]?.[c] === type) return true;
    return false;
  }

  // 查找所有匹配
  private findMatches(): [number, number][] {
    const matched = new Set<string>();

    // 水平匹配
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols - 2; c++) {
        const t = this.board[r][c];
        if (t === null) continue;
        if (this.board[r][c + 1] === t && this.board[r][c + 2] === t) {
          let end = c + 2;
          while (end + 1 < this.cols && this.board[r][end + 1] === t) end++;
          for (let i = c; i <= end; i++) matched.add(`${r},${i}`);
        }
      }
    }

    // 垂直匹配
    for (let c = 0; c < this.cols; c++) {
      for (let r = 0; r < this.rows - 2; r++) {
        const t = this.board[r][c];
        if (t === null) continue;
        if (this.board[r + 1][c] === t && this.board[r + 2][c] === t) {
          let end = r + 2;
          while (end + 1 < this.rows && this.board[end + 1][c] === t) end++;
          for (let i = r; i <= end; i++) matched.add(`${i},${c}`);
        }
      }
    }

    return Array.from(matched).map(s => {
      const [r, c] = s.split(',').map(Number);
      return [r, c] as [number, number];
    });
  }

  // 移除匹配的宝石并计分
  private removeMatches(matches: [number, number][]): void {
    // 按行分组统计匹配长度，用于计分
    const matchGroups = this.groupMatches(matches);
    let baseScore = 0;

    for (const group of matchGroups) {
      const len = group.length;
      if (len === 3) baseScore += 30;
      else if (len === 4) baseScore += 60;
      else baseScore += 100;
    }

    // 连击倍率
    const multiplier = this.combo === 0 ? 1
      : this.combo === 1 ? 1
      : this.combo === 2 ? 1.5
      : this.combo === 3 ? 2
      : 3;

    this.score += Math.floor(baseScore * multiplier);

    // 显示连击文字
    if (this.combo >= 2) {
      this.comboText = `连击 x${this.combo}!`;
      this.comboTextTimer = 60;
    }

    // 生成粒子效果并移除宝石
    for (const [r, c] of matches) {
      const gem = this.gems[r][c];
      if (gem) {
        this.spawnParticles(gem.x, gem.y, GEM_COLORS[gem.type].fill);
      }
      this.board[r][c] = null;
      this.gems[r][c] = null;
    }

    this.updateScoreDisplay();
  }

  // 将匹配位置分组（用于判断匹配长度）
  private groupMatches(matches: [number, number][]): [number, number][][] {
    const set = new Set(matches.map(([r, c]) => `${r},${c}`));
    const visited = new Set<string>();
    const groups: [number, number][][] = [];

    for (const [r, c] of matches) {
      const key = `${r},${c}`;
      if (visited.has(key)) continue;

      const group: [number, number][] = [];
      const queue: [number, number][] = [[r, c]];
      visited.add(key);

      while (queue.length > 0) {
        const [cr, cc] = queue.shift()!;
        group.push([cr, cc]);

        // 检查四个方向的相邻同类型
        for (const [dr, dc] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
          const nr = cr + dr;
          const nc = cc + dc;
          const nk = `${nr},${nc}`;
          if (set.has(nk) && !visited.has(nk)) {
            visited.add(nk);
            queue.push([nr, nc]);
          }
        }
      }

      groups.push(group);
    }

    return groups;
  }

  // 应用重力，宝石下落，顶部生成新宝石
  private applyGravity(): void {
    for (let c = 0; c < this.cols; c++) {
      let writeRow = this.rows - 1;
      // 从底部向上扫描，将非空宝石下移
      for (let r = this.rows - 1; r >= 0; r--) {
        if (this.board[r][c] !== null) {
          if (r !== writeRow) {
            this.board[writeRow][c] = this.board[r][c];
            this.board[r][c] = null;
            // 更新宝石视觉对象
            this.gems[writeRow][c] = this.gems[r][c];
            this.gems[r][c] = null;
            this.gems[writeRow][c]!.targetY = writeRow * this.cellSize + this.cellSize / 2;
          }
          writeRow--;
        }
      }

      // 在顶部空位生成新宝石
      for (let r = writeRow; r >= 0; r--) {
        const type = Math.floor(Math.random() * 6) as GemType;
        this.board[r][c] = type;
        this.gems[r][c] = {
          type,
          x: c * this.cellSize + this.cellSize / 2,
          y: -(writeRow - r + 1) * this.cellSize + this.cellSize / 2, // 从画面上方掉落
          targetX: c * this.cellSize + this.cellSize / 2,
          targetY: r * this.cellSize + this.cellSize / 2,
          scale: 1,
          alpha: 1,
        };
      }
    }
  }

  // 交换两个宝石
  private async swapGems(r1: number, c1: number, r2: number, c2: number): Promise<boolean> {
    this.isAnimating = true;

    // 播放交换动画
    await this.animateSwap(r1, c1, r2, c2);
    if (this.destroyed) { this.isAnimating = false; return false; }

    // 在数据层交换
    const temp = this.board[r1][c1];
    this.board[r1][c1] = this.board[r2][c2];
    this.board[r2][c2] = temp;

    const tempGem = this.gems[r1][c1];
    this.gems[r1][c1] = this.gems[r2][c2];
    this.gems[r2][c2] = tempGem;

    // 更新宝石目标位置
    this.gems[r1][c1]!.targetX = c1 * this.cellSize + this.cellSize / 2;
    this.gems[r1][c1]!.targetY = r1 * this.cellSize + this.cellSize / 2;
    this.gems[r2][c2]!.targetX = c2 * this.cellSize + this.cellSize / 2;
    this.gems[r2][c2]!.targetY = r2 * this.cellSize + this.cellSize / 2;

    // 检查是否有匹配
    const matches = this.findMatches();
    if (matches.length === 0) {
      // 没有匹配，交换回来
      await this.animateSwap(r1, c1, r2, c2);

      const temp2 = this.board[r1][c1];
      this.board[r1][c1] = this.board[r2][c2];
      this.board[r2][c2] = temp2;

      const tempGem2 = this.gems[r1][c1];
      this.gems[r1][c1] = this.gems[r2][c2];
      this.gems[r2][c2] = tempGem2;

      this.gems[r1][c1]!.targetX = c1 * this.cellSize + this.cellSize / 2;
      this.gems[r1][c1]!.targetY = r1 * this.cellSize + this.cellSize / 2;
      this.gems[r2][c2]!.targetX = c2 * this.cellSize + this.cellSize / 2;
      this.gems[r2][c2]!.targetY = r2 * this.cellSize + this.cellSize / 2;

      this.isAnimating = false;
      return false;
    }

    // 有匹配，消耗步数（限步模式）
    if (this.mode === 'moves') {
      this.movesLeft--;
      this.updateModeInfo();
    }

    // 处理连锁消除
    this.combo = 0;
    let currentMatches = matches;
    while (currentMatches.length > 0) {
      this.combo++;
      this.removeMatches(currentMatches);
      this.applyGravity();
      await this.waitForAnimations();
      if (this.destroyed) { this.isAnimating = false; return false; }
      currentMatches = this.findMatches();
    }
    this.combo = 0;

    this.isAnimating = false;

    // 检查游戏结束条件
    if (this.mode === 'moves' && this.movesLeft <= 0) {
      this.endGame();
    }

    // 检查是否还有可用的移动
    if (!this.hasValidMoves()) {
      // 重新洗牌棋盘
      this.shuffleBoard();
      this.comboText = '无可用步，洗牌！';
      this.comboTextTimer = 90;
    }

    return true;
  }

  // 交换动画
  private animateSwap(r1: number, c1: number, r2: number, c2: number): Promise<void> {
    return new Promise(resolve => {
      const gem1 = this.gems[r1][c1];
      const gem2 = this.gems[r2][c2];
      if (!gem1 || !gem2) { resolve(); return; }

      const startX1 = gem1.x, startY1 = gem1.y;
      const startX2 = gem2.x, startY2 = gem2.y;
      const endX1 = c2 * this.cellSize + this.cellSize / 2;
      const endY1 = r2 * this.cellSize + this.cellSize / 2;
      const endX2 = c1 * this.cellSize + this.cellSize / 2;
      const endY2 = r1 * this.cellSize + this.cellSize / 2;

      const duration = 200;
      const startTime = performance.now();

      const animate = (now: number) => {
        if (this.destroyed) { resolve(); return; }
        const elapsed = now - startTime;
        const t = Math.min(1, elapsed / duration);
        const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

        gem1.x = startX1 + (endX1 - startX1) * ease;
        gem1.y = startY1 + (endY1 - startY1) * ease;
        gem2.x = startX2 + (endX2 - startX2) * ease;
        gem2.y = startY2 + (endY2 - startY2) * ease;

        if (t < 1) {
          requestAnimationFrame(animate);
        } else {
          gem1.x = endX1; gem1.y = endY1;
          gem2.x = endX2; gem2.y = endY2;
          resolve();
        }
      };
      requestAnimationFrame(animate);
    });
  }

  // 等待所有宝石到达目标位置
  private waitForAnimations(): Promise<void> {
    return new Promise(resolve => {
      const check = () => {
        if (this.destroyed) { resolve(); return; }
        let allDone = true;
        for (let r = 0; r < this.rows; r++) {
          for (let c = 0; c < this.cols; c++) {
            const gem = this.gems[r][c];
            if (!gem) continue;
            const dx = Math.abs(gem.x - gem.targetX);
            const dy = Math.abs(gem.y - gem.targetY);
            if (dx > 0.5 || dy > 0.5) {
              allDone = false;
            }
          }
        }
        if (allDone) {
          resolve();
        } else {
          requestAnimationFrame(check);
        }
      };
      // 给一帧时间让动画开始
      requestAnimationFrame(check);
    });
  }

  // 处理点击事件
  private handleClick(e: MouseEvent): void {
    if (this.isAnimating || this.isPaused || this.isGameOver || !this.isPlaying) return;

    const rect = this.canvas!.getBoundingClientRect();
    const x = e.clientX - rect.left - this.offsetX;
    const y = e.clientY - rect.top - this.offsetY;

    const col = Math.floor(x / this.cellSize);
    const row = Math.floor(y / this.cellSize);

    if (row < 0 || row >= this.rows || col < 0 || col >= this.cols) return;

    if (this.selected === null) {
      // 选中第一个宝石
      this.selected = [row, col];
    } else {
      const [sr, sc] = this.selected;
      // 检查是否相邻
      const isAdjacent = (Math.abs(sr - row) === 1 && sc === col) ||
                         (Math.abs(sc - col) === 1 && sr === row);

      if (isAdjacent) {
        // 交换宝石
        this.selected = null;
        this.swapGems(sr, sc, row, col);
      } else if (row === sr && col === sc) {
        // 取消选择
        this.selected = null;
      } else {
        // 选择新的宝石
        this.selected = [row, col];
      }
    }
  }

  // 检查是否还有有效的移动
  private hasValidMoves(): boolean {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        // 尝试向右交换
        if (c + 1 < this.cols) {
          this.swapBoard(r, c, r, c + 1);
          if (this.findMatches().length > 0) {
            this.swapBoard(r, c, r, c + 1);
            return true;
          }
          this.swapBoard(r, c, r, c + 1);
        }
        // 尝试向下交换
        if (r + 1 < this.rows) {
          this.swapBoard(r, c, r + 1, c);
          if (this.findMatches().length > 0) {
            this.swapBoard(r, c, r + 1, c);
            return true;
          }
          this.swapBoard(r, c, r + 1, c);
        }
      }
    }
    return false;
  }

  // 仅在数据层交换棋盘位置
  private swapBoard(r1: number, c1: number, r2: number, c2: number): void {
    const temp = this.board[r1][c1];
    this.board[r1][c1] = this.board[r2][c2];
    this.board[r2][c2] = temp;
  }

  // 重新洗牌棋盘
  private shuffleBoard(maxRetries = 100): void {
    const types: GemType[] = [];
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        types.push(this.board[r][c]!);
      }
    }
    // Fisher-Yates 洗牌
    for (let i = types.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [types[i], types[j]] = [types[j], types[i]];
    }
    let idx = 0;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        this.board[r][c] = types[idx++];
        this.gems[r][c] = {
          type: this.board[r][c]!,
          x: c * this.cellSize + this.cellSize / 2,
          y: r * this.cellSize + this.cellSize / 2,
          targetX: c * this.cellSize + this.cellSize / 2,
          targetY: r * this.cellSize + this.cellSize / 2,
          scale: 1,
          alpha: 1,
        };
      }
    }
    // 如果洗牌后仍有匹配或无有效移动，递归洗牌（限制最大重试次数）
    if ((this.findMatches().length > 0 || !this.hasValidMoves()) && maxRetries > 0) {
      this.shuffleBoard(maxRetries - 1);
    }
  }

  // 生成粒子效果
  private spawnParticles(x: number, y: number, color: string): void {
    for (let i = 0; i < 8; i++) {
      const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.5;
      const speed = 2 + Math.random() * 3;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 30,
        maxLife: 30,
        color,
        size: 3 + Math.random() * 3,
      });
    }
  }

  // 更新粒子
  private updateParticles(): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.1; // 重力
      p.life--;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  // 更新宝石位置（动画插值）
  private updateGems(): void {
    const speed = 0.15;
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const gem = this.gems[r][c];
        if (!gem) continue;

        // 水平移动
        const dx = gem.targetX - gem.x;
        if (Math.abs(dx) > 0.5) {
          gem.x += dx * speed;
        } else {
          gem.x = gem.targetX;
        }

        // 垂直移动（使用弹跳缓动）
        const dy = gem.targetY - gem.y;
        if (Math.abs(dy) > 0.5) {
          // 下落使用更快的速度
          gem.y += dy * 0.2;
        } else {
          gem.y = gem.targetY;
        }
      }
    }
  }

  // 游戏结束
  private endGame(): void {
    this.isGameOver = true;
    this.isPlaying = false;
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
    if (this.gameOverCallback) {
      this.gameOverCallback(this.score);
    }
  }

  // 更新分数显示
  private updateScoreDisplay(): void {
    const el = this.container?.querySelector('#m3-score');
    if (el) el.textContent = `分数: ${this.score}`;
  }

  // 更新模式信息显示
  private updateModeInfo(): void {
    const el = this.container?.querySelector('#m3-mode-info');
    if (el) {
      el.textContent = this.mode === 'moves'
        ? `步数: ${this.movesLeft}`
        : `时间: ${this.timeLeft}s`;
    }
  }

  // 渲染循环
  private gameLoop = (): void => {
    if (!this.canvas || !this.ctx) return;

    const ctx = this.canvas.getContext('2d')!;
    this.ctx = ctx;

    // 清空画布（当前变换已按 dpr 缩放，这里使用逻辑尺寸）
    ctx.clearRect(0, 0, this.canvasSize, this.canvasSize);

    // 绘制背景
    this.drawBackground(ctx);

    // 更新宝石位置
    this.updateGems();

    // 绘制宝石
    this.drawGems(ctx);

    // 绘制选中高亮
    this.drawSelection(ctx);

    // 更新和绘制粒子
    this.updateParticles();
    this.drawParticles(ctx);

    // 绘制连击文字
    this.drawComboText(ctx);

    this.animFrameId = requestAnimationFrame(this.gameLoop);
  };

  // 绘制背景网格
  private drawBackground(ctx: CanvasRenderingContext2D): void {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const x = c * this.cellSize + this.offsetX;
        const y = r * this.cellSize + this.offsetY;
        ctx.fillStyle = (r + c) % 2 === 0 ? '#1e293b' : '#1a2332';
        ctx.fillRect(x, y, this.cellSize, this.cellSize);
      }
    }
  }

  // 绘制所有宝石
  private drawGems(ctx: CanvasRenderingContext2D): void {
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        const gem = this.gems[r][c];
        if (!gem) continue;
        this.drawGem(ctx, gem);
      }
    }
  }

  // 绘制单个宝石
  private drawGem(ctx: CanvasRenderingContext2D, gem: Gem): void {
    const colors = GEM_COLORS[gem.type];
    const size = this.cellSize * 0.35 * gem.scale;

    ctx.save();
    ctx.globalAlpha = gem.alpha;
    ctx.translate(gem.x + this.offsetX, gem.y + this.offsetY);

    // 绘制发光效果
    ctx.shadowColor = colors.glow;
    ctx.shadowBlur = 8;

    ctx.fillStyle = colors.fill;
    ctx.strokeStyle = colors.stroke;
    ctx.lineWidth = 2;

    switch (gem.type) {
      case 0: // 红色圆形
        ctx.beginPath();
        ctx.arc(0, 0, size, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        break;

      case 1: // 蓝色菱形
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size, 0);
        ctx.lineTo(0, size);
        ctx.lineTo(-size, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;

      case 2: // 绿色六边形
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const angle = (Math.PI / 3) * i - Math.PI / 6;
          const px = Math.cos(angle) * size;
          const py = Math.sin(angle) * size;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;

      case 3: // 黄色星形
        ctx.beginPath();
        for (let i = 0; i < 5; i++) {
          const outerAngle = (Math.PI * 2 * i) / 5 - Math.PI / 2;
          const innerAngle = outerAngle + Math.PI / 5;
          ctx.lineTo(Math.cos(outerAngle) * size, Math.sin(outerAngle) * size);
          ctx.lineTo(Math.cos(innerAngle) * size * 0.4, Math.sin(innerAngle) * size * 0.4);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;

      case 4: // 紫色三角形
        ctx.beginPath();
        ctx.moveTo(0, -size);
        ctx.lineTo(size, size * 0.7);
        ctx.lineTo(-size, size * 0.7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        break;

      case 5: { // 橙色方形
        const half = size * 0.8;
        ctx.beginPath();
        ctx.rect(-half, -half, half * 2, half * 2);
        ctx.fill();
        ctx.stroke();
        break;
      }
    }

    // 高光效果
    ctx.shadowBlur = 0;
    ctx.globalAlpha = gem.alpha * 0.3;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-size * 0.25, -size * 0.25, size * 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // 绘制选中高亮
  private drawSelection(ctx: CanvasRenderingContext2D): void {
    if (!this.selected) return;
    const [r, c] = this.selected;
    const x = c * this.cellSize + this.offsetX;
    const y = r * this.cellSize + this.offsetY;

    ctx.save();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 10;
    const pad = 3;
    ctx.strokeRect(x + pad, y + pad, this.cellSize - pad * 2, this.cellSize - pad * 2);
    ctx.restore();
  }

  // 绘制粒子
  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x + this.offsetX, p.y + this.offsetY, p.size * (p.life / p.maxLife), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 绘制连击文字
  private drawComboText(ctx: CanvasRenderingContext2D): void {
    if (this.comboTextTimer <= 0) return;
    this.comboTextTimer--;

    ctx.save();
    const alpha = Math.min(1, this.comboTextTimer / 20);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 28px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = '#fbbf24';
    ctx.shadowBlur = 15;
    ctx.fillText(this.comboText, this.canvasSize / 2, this.canvasSize / 2 - 40);
    ctx.restore();
  }
}
