export type GameCategory = 'puzzle' | 'casual' | 'action' | 'strategy';
export type GameRenderType = 'canvas' | 'dom';

export interface GameConfig {
  id: string;
  name: string;
  category: GameCategory;
  renderType: GameRenderType;
  description: string;
  controls: string;
  icon: string; // emoji 图标
  color: string; // 卡片使用的 tailwind 颜色类名
}

export interface GameState {
  score: number;
  level: number;
  isPlaying: boolean;
  isPaused: boolean;
  isGameOver: boolean;
  highScore: number;
}

export interface GameResult {
  win?: boolean;
}

export interface GameBase {
  init(container: HTMLElement): void;
  start(): void;
  pause(): void;
  resume(): void;
  destroy(): void;
  getScore(): number;
  getState(): GameState;
  onGameOver(callback: (score: number, result?: GameResult) => void): void;
}
