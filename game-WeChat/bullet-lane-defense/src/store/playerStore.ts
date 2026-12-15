import { create } from 'zustand';
import Taro from '@tarojs/taro';
import { LEVELS } from '../config/levels';

const STORAGE_KEY = 'bld_player_data';

interface PersistedData {
  gold: number;
  maxUnlocked: number;
  cleared: number[];
}

interface PlayerState {
  gold: number;
  maxUnlocked: number;
  cleared: number[];
  addGold: (amount: number) => void;
  registerResult: (levelId: number, won: boolean) => void;
  isUnlocked: (levelId: number) => boolean;
  loadFromStorage: () => void;
  saveToStorage: () => void;
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  gold: 0,
  maxUnlocked: 1,
  cleared: [],

  addGold: (amount) => {
    if (amount <= 0) return;
    set((s) => ({ gold: s.gold + amount }));
    get().saveToStorage();
  },

  registerResult: (levelId, won) => {
    if (!won) return;
    const s = get();
    const maxLevel = LEVELS.length;
    const cleared = s.cleared.includes(levelId) ? s.cleared : [...s.cleared, levelId];
    const maxUnlocked = Math.min(maxLevel, Math.max(s.maxUnlocked, levelId + 1));
    set({ cleared, maxUnlocked });
    get().saveToStorage();
  },

  isUnlocked: (levelId) => levelId <= get().maxUnlocked,

  loadFromStorage: () => {
    try {
      const raw = Taro.getStorageSync(STORAGE_KEY);
      if (!raw) return;
      const data = (typeof raw === 'string' ? JSON.parse(raw) : raw) as Partial<PersistedData>;
      const maxLevel = LEVELS.length;
      set({
        gold: typeof data.gold === 'number' ? data.gold : 0,
        maxUnlocked: Math.min(maxLevel, Math.max(1, data.maxUnlocked ?? 1)),
        cleared: Array.isArray(data.cleared) ? data.cleared.filter((id) => id >= 1 && id <= maxLevel) : [],
      });
    } catch {
      // ignore corrupt storage
    }
  },

  saveToStorage: () => {
    try {
      const s = get();
      const data: PersistedData = { gold: s.gold, maxUnlocked: s.maxUnlocked, cleared: s.cleared };
      Taro.setStorageSync(STORAGE_KEY, data);
    } catch {
      // ignore storage failures
    }
  },
}));
