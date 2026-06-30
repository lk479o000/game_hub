import type { GameBase } from './types';
import { getGameById } from './registry';

// 游戏加载器映射
const gameLoaders: Record<string, () => Promise<{ default: new () => GameBase }>> = {
  snake: () => import('./snake').then(m => ({ default: m.SnakeGame })),
  '2048': () => import('./g2048').then(m => ({ default: m.Game2048 })),
  minesweeper: () => import('./minesweeper').then(m => ({ default: m.MinesweeperGame })),
  sudoku: () => import('./sudoku').then(m => ({ default: m.SudokuGame })),
  match3: () => import('./match3').then(m => ({ default: m.Match3Game })),
  memory: () => import('./memory').then(m => ({ default: m.MemoryGame })),
  flappy: () => import('./flappy').then(m => ({ default: m.FlappyGame })),
  breakout: () => import('./breakout').then(m => ({ default: m.BreakoutGame })),
  gomoku: () => import('./gomoku').then(m => ({ default: m.GomokuGame })),
  tetris: () => import('./tetris').then(m => ({ default: m.TetrisGame })),
  pong: () => import('./pong').then(m => ({ default: m.PongGame })),
  whack: () => import('./whack').then(m => ({ default: m.WhackGame })),
  tictactoe: () => import('./tictactoe').then(m => ({ default: m.TicTacToeGame })),
  reaction: () => import('./reaction').then(m => ({ default: m.ReactionGame })),
};

// 动态加载游戏实例
export async function loadGame(gameId: string): Promise<GameBase | null> {
  const config = getGameById(gameId);
  if (!config) return null;

  const loader = gameLoaders[gameId];
  if (!loader) {
    // 游戏尚未实现，返回一个占位实例
    return new PlaceholderGame(config.name);
  }

  const module = await loader();
  return new module.default();
}

// 占位游戏（游戏未实现时使用）
class PlaceholderGame implements GameBase {
  private container: HTMLElement | null = null;
  private gameOverCallback: ((score: number) => void) | null = null;
  private name: string;

  constructor(name: string) {
    this.name = name;
  }

  init(container: HTMLElement): void {
    this.container = container;
    container.innerHTML = `
      <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;color:#94a3b8;font-family:system-ui;">
        <div style="font-size:3rem;margin-bottom:1rem;">🚧</div>
        <div style="font-size:1.25rem;font-weight:600;margin-bottom:0.5rem;">${this.name}</div>
        <div style="font-size:0.875rem;">游戏开发中，敬请期待...</div>
      </div>
    `;
  }

  start(): void {}
  pause(): void {}
  resume(): void {}
  destroy(): void {
    if (this.container) {
      this.container.innerHTML = '';
      this.container = null;
    }
  }
  getScore(): number { return 0; }
  getState() {
    return {
      score: 0,
      level: 1,
      isPlaying: false,
      isPaused: false,
      isGameOver: false,
      highScore: 0,
    };
  }
  onGameOver(callback: (score: number) => void): void {
    this.gameOverCallback = callback;
  }
}
