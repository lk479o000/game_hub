import type { GameBase, GameState } from './types';

type Phase = 'idle' | 'waiting' | 'ready' | 'result' | 'foul' | 'done';

// 评级阈值（ms）
const RANK_GOD = 200;
const RANK_FAST = 250;
const RANK_GOOD = 300;
const RANK_NORMAL = 400;

const TOTAL_ROUNDS = 5;

// 反应力测试游戏实现
export class ReactionGame implements GameBase {
  private container: HTMLElement | null = null;
  private phase: Phase = 'idle';
  private isPlaying = false;
  private isPaused = false;
  private isGameOver = false;
  private gameOverCallback: ((score: number) => void) | null = null;

  private currentRound = 0;
  private times: number[] = [];
  private startTime = 0;
  private waitTimer: number | null = null;
  private bestTime = Infinity;
  private avgTime = 0;

  // DOM 元素
  private panelEl: HTMLElement | null = null;
  private titleEl: HTMLElement | null = null;
  private hintEl: HTMLElement | null = null;
  private roundEl: HTMLElement | null = null;
  private statsEl: HTMLElement | null = null;

  // 事件绑定
  private boundHandleClick: ((e: MouseEvent) => void) | null = null;
  private boundHandleTouch: ((e: TouchEvent) => void) | null = null;
  private boundHandleKey: ((e: KeyboardEvent) => void) | null = null;

  init(container: HTMLElement): void {
    this.container = container;
    container.innerHTML = '';

    // 读取历史最佳
    try {
      const stored = localStorage.getItem('reaction_best');
      this.bestTime = stored ? parseInt(stored, 10) : Infinity;
    } catch {
      this.bestTime = Infinity;
    }

    const wrapper = document.createElement('div');
    wrapper.style.cssText = `
      display: flex; flex-direction: column; align-items: center;
      justify-content: center; height: 100%; width: 100%;
      font-family: system-ui, -apple-system, sans-serif;
      user-select: none; -webkit-user-select: none;
      gap: 12px; padding: 16px; box-sizing: border-box;
    `;

    // 轮次指示
    this.roundEl = document.createElement('div');
    this.roundEl.style.cssText = `
      font-size: 0.875rem; color: #94a3b8; letter-spacing: 0.05em;
    `;
    wrapper.appendChild(this.roundEl);

    // 主面板（点击区）
    this.panelEl = document.createElement('div');
    this.panelEl.style.cssText = `
      display: flex; flex-direction: column; align-items: center;
      justify-content: center; width: min(90vw, 520px); height: min(60vh, 360px);
      border-radius: 16px; cursor: pointer; transition: background 0.15s ease;
      background: #1e293b; box-shadow: 0 0 24px rgba(99, 102, 241, 0.15);
      gap: 8px; padding: 24px; box-sizing: border-box; text-align: center;
    `;

    this.titleEl = document.createElement('div');
    this.titleEl.style.cssText = `
      font-size: clamp(1.5rem, 5vw, 2.25rem); font-weight: 700; color: #e2e8f0;
    `;
    this.panelEl.appendChild(this.titleEl);

    this.hintEl = document.createElement('div');
    this.hintEl.style.cssText = `
      font-size: clamp(0.875rem, 2.5vw, 1.125rem); color: #94a3b8;
    `;
    this.panelEl.appendChild(this.hintEl);

    wrapper.appendChild(this.panelEl);

    // 统计区
    this.statsEl = document.createElement('div');
    this.statsEl.style.cssText = `
      font-size: 0.875rem; color: #94a3b8; min-height: 1.5em; text-align: center;
    `;
    wrapper.appendChild(this.statsEl);

    container.appendChild(wrapper);

    // 绑定事件
    this.boundHandleClick = () => this.handleAction();
    this.boundHandleTouch = (e: TouchEvent) => {
      e.preventDefault();
      this.handleAction();
    };
    this.boundHandleKey = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        this.handleAction();
      }
    };

    this.panelEl.addEventListener('click', this.boundHandleClick);
    this.panelEl.addEventListener('touchstart', this.boundHandleTouch, { passive: false });
    window.addEventListener('keydown', this.boundHandleKey);

    this.renderIdle();
  }

  start(): void {
    this.currentRound = 0;
    this.times = [];
    this.avgTime = 0;
    this.isPlaying = true;
    this.isPaused = false;
    this.isGameOver = false;
    this.beginRound();
  }

  pause(): void {
    if (!this.isPlaying || this.isGameOver) return;
    this.isPaused = true;
    if (this.waitTimer !== null) {
      clearTimeout(this.waitTimer);
      this.waitTimer = null;
    }
  }

  resume(): void {
    if (!this.isPaused) return;
    this.isPaused = false;
    // 恢复时重新开始当前轮等待
    if (this.phase === 'waiting') {
      this.beginWait();
    }
  }

  destroy(): void {
    if (this.waitTimer !== null) {
      clearTimeout(this.waitTimer);
      this.waitTimer = null;
    }
    if (this.boundHandleClick && this.panelEl) {
      this.panelEl.removeEventListener('click', this.boundHandleClick);
    }
    if (this.boundHandleTouch && this.panelEl) {
      this.panelEl.removeEventListener('touchstart', this.boundHandleTouch);
    }
    if (this.boundHandleKey) {
      window.removeEventListener('keydown', this.boundHandleKey);
    }
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
    this.panelEl = null;
    this.titleEl = null;
    this.hintEl = null;
    this.roundEl = null;
    this.statsEl = null;
  }

  getScore(): number {
    // 分数 = 反应越快分越高；用 1000 - avgTime 作为分数（最低0）
    if (this.times.length === 0) return 0;
    return Math.max(0, Math.round(1000 - this.avgTime));
  }

  getState(): GameState {
    return {
      score: this.getScore(),
      level: this.currentRound,
      isPlaying: this.isPlaying,
      isPaused: this.isPaused,
      isGameOver: this.isGameOver,
      highScore: this.bestTime === Infinity ? 0 : Math.max(0, 1000 - this.bestTime),
    };
  }

  onGameOver(callback: (score: number) => void): void {
    this.gameOverCallback = callback;
  }

  // ========== 私有方法 ==========

  private handleAction(): void {
    if (this.isPaused) return;
    // 结算后（结束遮罩已弹出）忽略一切输入：键盘事件挂在 window 上，
    // 否则会在遮罩下层偷偷重开一局并二次上报分数
    if (this.isGameOver) return;

    switch (this.phase) {
      case 'idle':
      case 'done':
        this.start();
        break;
      case 'waiting':
        // 提前点击 = 犯规
        this.foul();
        break;
      case 'ready':
        // 记录反应时间
        this.recordTime();
        break;
      case 'result':
        // 进入下一轮
        this.beginRound();
        break;
      case 'foul':
        // 犯规后进入下一轮尝试（保证 5 次尝试内必然结束）
        this.beginRound();
        break;
    }
  }

  private beginRound(): void {
    this.currentRound++;
    if (this.currentRound > TOTAL_ROUNDS) {
      this.finishGame();
      return;
    }
    this.updateRound();
    this.beginWait();
  }

  private beginWait(): void {
    this.phase = 'waiting';
    if (this.panelEl) this.panelEl.style.background = '#dc2626';
    if (this.titleEl) this.titleEl.textContent = '等待变绿...';
    if (this.hintEl) this.hintEl.textContent = '看到绿色立刻点击 / 按空格';

    const delay = 1000 + Math.random() * 4000; // 1-5秒
    this.waitTimer = window.setTimeout(() => {
      if (this.phase !== 'waiting') return;
      this.phase = 'ready';
      this.startTime = performance.now();
      if (this.panelEl) this.panelEl.style.background = '#22c55e';
      if (this.titleEl) this.titleEl.textContent = '点击！';
      if (this.hintEl) this.hintEl.textContent = '快！';
    }, delay);
  }

  private recordTime(): void {
    const reaction = Math.round(performance.now() - this.startTime);
    this.times.push(reaction);
    this.avgTime = Math.round(this.times.reduce((a, b) => a + b, 0) / this.times.length);

    this.phase = 'result';
    if (this.panelEl) this.panelEl.style.background = '#1e293b';
    if (this.titleEl) {
      this.titleEl.textContent = `${reaction} ms`;
      this.titleEl.style.color = this.getRankColor(reaction);
    }
    if (this.hintEl) {
      const rank = this.getRank(reaction);
      this.hintEl.textContent = `${rank} · 点击继续${this.currentRound >= TOTAL_ROUNDS ? '（查看结果）' : ''}`;
    }
    this.updateStats();
  }

  private foul(): void {
    if (this.waitTimer !== null) {
      clearTimeout(this.waitTimer);
      this.waitTimer = null;
    }
    this.phase = 'foul';
    if (this.panelEl) this.panelEl.style.background = '#f59e0b';
    if (this.titleEl) {
      this.titleEl.textContent = '太早了！';
      this.titleEl.style.color = '#fbbf24';
    }
    if (this.hintEl) this.hintEl.textContent = '点击继续下一轮';
  }

  private finishGame(): void {
    this.phase = 'done';
    this.isPlaying = false;
    this.isGameOver = true;

    const hasValid = this.times.length > 0;
    const best = hasValid ? Math.min(...this.times) : 0;
    if (hasValid && best < this.bestTime) {
      this.bestTime = best;
      try {
        localStorage.setItem('reaction_best', String(best));
      } catch {
        // 忽略存储错误
      }
    }

    if (this.panelEl) this.panelEl.style.background = '#1e293b';
    if (this.titleEl) {
      this.titleEl.textContent = hasValid ? `平均 ${this.avgTime} ms` : '没有有效反应记录';
      this.titleEl.style.color = hasValid ? this.getRankColor(this.avgTime) : '#f87171';
    }
    if (this.hintEl) {
      const rank = hasValid ? `${this.getRank(this.avgTime)} · ` : '';
      const bestText = hasValid ? `最佳 ${best} ms · ` : '';
      this.hintEl.textContent = `${rank}${bestText}点击重新开始`;
    }
    this.updateRound(true);
    this.updateStats();

    if (this.gameOverCallback) {
      this.gameOverCallback(this.getScore());
    }
  }

  private renderIdle(): void {
    this.phase = 'idle';
    if (this.panelEl) this.panelEl.style.background = '#1e293b';
    if (this.titleEl) {
      this.titleEl.textContent = '反应力测试';
      this.titleEl.style.color = '#e2e8f0';
    }
    if (this.hintEl) {
      const bestText = this.bestTime === Infinity ? '尚无记录' : `最佳 ${this.bestTime} ms`;
      this.hintEl.textContent = `点击 / 按空格开始 · ${bestText}`;
    }
    if (this.roundEl) this.roundEl.textContent = `${TOTAL_ROUNDS} 轮取平均`;
    if (this.statsEl) this.statsEl.textContent = '';
  }

  private updateRound(done = false): void {
    if (!this.roundEl) return;
    if (done) {
      this.roundEl.textContent = `已完成 ${TOTAL_ROUNDS}/${TOTAL_ROUNDS} 轮`;
    } else {
      this.roundEl.textContent = `第 ${this.currentRound}/${TOTAL_ROUNDS} 轮`;
    }
  }

  private updateStats(): void {
    if (!this.statsEl) return;
    const timesText = this.times.map(t => `${t}ms`).join(' · ');
    const best = this.times.length ? Math.min(...this.times) : 0;
    this.statsEl.innerHTML = `
      本轮记录：${timesText || '—'}<br/>
      <span style="color:#6366f1">最快 ${best}ms</span> ·
      <span style="color:#22c55e">平均 ${this.avgTime}ms</span>
    `;
  }

  private getRank(ms: number): string {
    if (ms < RANK_GOD) return '神级反应 ⚡';
    if (ms < RANK_FAST) return '极快 🚀';
    if (ms < RANK_GOOD) return '优秀 👍';
    if (ms < RANK_NORMAL) return '普通 🙂';
    return '需要练习 💪';
  }

  private getRankColor(ms: number): string {
    if (ms < RANK_GOD) return '#a78bfa';
    if (ms < RANK_FAST) return '#22c55e';
    if (ms < RANK_GOOD) return '#60a5fa';
    if (ms < RANK_NORMAL) return '#eab308';
    return '#f87171';
  }
}
