import { create } from 'zustand';

// 游戏状态接口
interface GameStore {
  currentGameId: string | null;
  startGame: (gameId: string) => void;
  stopGame: () => void;
}

export const useGameStore = create<GameStore>((set) => ({
  currentGameId: null,
  startGame: (gameId: string) => set({ currentGameId: gameId }),
  stopGame: () => set({ currentGameId: null }),
}));
