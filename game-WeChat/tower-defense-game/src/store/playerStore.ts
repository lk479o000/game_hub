import { create } from 'zustand';
import Taro from '@tarojs/taro';

const STORAGE_KEY = 'yin_town_td_progress';

interface LevelProgress {
  stars: number;
  bestScore: number;
}

interface PlayerState {
  totalKills: number;
  levelProgress: Record<number, LevelProgress>;
  load: () => void;
  save: () => void;
  recordLevelComplete: (levelId: number, stars: number, score: number, kills: number) => void;
  getLevelStars: (levelId: number) => number;
  isLevelUnlocked: (levelId: number) => boolean;
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  totalKills: 0,
  levelProgress: {},

  load: () => {
    try {
      const raw = Taro.getStorageSync(STORAGE_KEY);
      if (raw) {
        const data = JSON.parse(raw);
        set({
          totalKills: data.totalKills || 0,
          levelProgress: data.levelProgress || {},
        });
      }
    } catch {
      // ignore
    }
  },

  save: () => {
    const { totalKills, levelProgress } = get();
    Taro.setStorageSync(STORAGE_KEY, JSON.stringify({ totalKills, levelProgress }));
  },

  recordLevelComplete: (levelId, stars, score, kills) => {
    const prev = get().levelProgress[levelId] || { stars: 0, bestScore: 0 };
    set((s) => ({
      totalKills: s.totalKills + kills,
      levelProgress: {
        ...s.levelProgress,
        [levelId]: {
          stars: Math.max(prev.stars, stars),
          bestScore: Math.max(prev.bestScore, score),
        },
      },
    }));
    get().save();
  },

  getLevelStars: (levelId) => get().levelProgress[levelId]?.stars || 0,

  isLevelUnlocked: (levelId) => {
    if (levelId <= 1) return true;
    const prev = get().levelProgress[levelId - 1];
    return !!prev && prev.stars >= 1;
  },
}));
