import { create } from 'zustand';

// 游戏状态接口
interface GameStore {
  currentGameId: string | null;
  isPlaying: boolean;
  isPaused: boolean;
  score: number;
  highScore: number;
  isFullscreen: boolean;
  isSoundOn: boolean;
  startGame: (gameId: string) => void;
  stopGame: () => void;
  pauseGame: () => void;
  resumeGame: () => void;
  setScore: (score: number) => void;
  setHighScore: (gameId: string, score: number) => void;
  getHighScore: (gameId: string) => number;
  toggleFullscreen: () => void;
  toggleSound: () => void;
}

export const useGameStore = create<GameStore>((set) => ({
  currentGameId: null,
  isPlaying: false,
  isPaused: false,
  score: 0,
  highScore: 0,
  isFullscreen: false,
  isSoundOn: true,

  startGame: (gameId: string) => set({ currentGameId: gameId, isPlaying: true, isPaused: false, score: 0 }),
  stopGame: () => set({ currentGameId: null, isPlaying: false, isPaused: false, score: 0 }),
  pauseGame: () => set({ isPaused: true }),
  resumeGame: () => set({ isPaused: false }),
  setScore: (score: number) => set({ score }),
  setHighScore: (gameId: string, score: number) => {
    const key = `gamehub_highscore_${gameId}`;
    const current = parseInt(localStorage.getItem(key) || '0', 10);
    if (score > current) {
      localStorage.setItem(key, String(score));
      set({ highScore: score });
    }
  },
  getHighScore: (gameId: string) => {
    const key = `gamehub_highscore_${gameId}`;
    return parseInt(localStorage.getItem(key) || '0', 10);
  },
  toggleFullscreen: () => set((state) => ({ isFullscreen: !state.isFullscreen })),
  toggleSound: () => set((state) => ({ isSoundOn: !state.isSoundOn })),
}));
