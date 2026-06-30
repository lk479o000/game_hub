import { create } from 'zustand';
import { GameStatus } from '../types/game';

interface GameState {
  status: GameStatus;
  score: number;
  combo: number;
  isPaused: boolean;
  setStatus: (s: GameStatus) => void;
  setScore: (score: number, combo: number) => void;
  pauseGame: () => void;
  resumeGame: () => void;
}

export const useGameStore = create<GameState>((set) => ({
  status: 'idle',
  score: 0,
  combo: 0,
  isPaused: false,
  setStatus: (status) => set({ status, isPaused: status === 'paused' }),
  setScore: (score, combo) => set({ score, combo }),
  pauseGame: () => set({ isPaused: true }),
  resumeGame: () => set({ isPaused: false }),
}));
