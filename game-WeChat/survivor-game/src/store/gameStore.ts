// ============================================
// 状态管理 - 战斗状态
// ============================================

import { create } from 'zustand';
import { GameState, GameStatus } from '../types/game';

interface GameStoreState extends GameState {
  startGame: (stageId: string) => void;
  pauseGame: () => void;
  resumeGame: () => void;
  setStatus: (status: GameStatus) => void;
  addKill: () => void;
  addDamage: (amount: number) => void;
  addScore: (amount: number) => void;
  startWave: () => void;
  completeWave: () => void;
  nextStage: () => void;
  resetGame: () => void;
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  status: 'idle',
  currentStage: '',
  currentWave: 0,
  totalWaves: 0,
  gameTime: 0,
  score: 0,
  kills: 0,
  totalDamage: 0,
  speed: 1,
  isPaused: false,

  startGame: (stageId) => {
    set({
      status: 'preparing',
      currentStage: stageId,
      currentWave: 0,
      totalWaves: 0,
      gameTime: 0,
      score: 0,
      kills: 0,
      totalDamage: 0,
      speed: 1,
      isPaused: false,
    });
  },

  pauseGame: () => set({ isPaused: true }),
  resumeGame: () => set({ isPaused: false }),
  setStatus: (status) => set({ status }),

  addKill: () => set((s) => ({ kills: s.kills + 1 })),
  addDamage: (amount) => set((s) => ({ totalDamage: s.totalDamage + amount })),
  addScore: (amount) => set((s) => ({ score: s.score + amount })),

  startWave: () => set((s) => ({
    currentWave: s.currentWave + 1,
  })),

  completeWave: () => {
    const s = get();
    if (s.currentWave >= s.totalWaves) {
      set({ status: 'won' });
    }
  },

  nextStage: () => set((s) => ({
    currentStage: String(Number(s.currentStage) + 1),
    currentWave: 0,
    status: 'idle',
  })),

  resetGame: () => set({
    status: 'idle',
    currentWave: 0,
    gameTime: 0,
    score: 0,
    kills: 0,
    totalDamage: 0,
    isPaused: false,
  }),
}));
