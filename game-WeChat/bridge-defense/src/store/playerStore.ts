import { create } from 'zustand';
import Taro from '@tarojs/taro';

const STORAGE_KEY = 'bridge_defense_player';

interface PlayerState {
  gold: number;
  upgradeLevels: Record<string, number>;
  levelProgress: Record<number, { cleared: boolean; stars: number; bestScore: number }>;
  highestLevel: number;

  addGold: (n: number) => void;
  spendGold: (n: number) => boolean;
  upgrade: (id: string, cost: number, maxLevel: number) => boolean;
  completeLevel: (levelId: number, stars: number, score: number) => void;
  isLevelUnlocked: (levelId: number) => boolean;
  getLevelStars: (levelId: number) => number;
  getStatBonus: () => { damage: number; speed: number; hp: number };
  loadFromStorage: () => void;
  saveToStorage: () => void;
}

const UPGRADE_BONUS: Record<string, { key: 'damage' | 'speed' | 'hp'; perLevel: number }> = {
  damage: { key: 'damage', perLevel: 0.08 },
  speed: { key: 'speed', perLevel: 0.06 },
  hp: { key: 'hp', perLevel: 0.1 },
};

export const usePlayerStore = create<PlayerState>((set, get) => ({
  gold: 200,
  upgradeLevels: { damage: 0, speed: 0, hp: 0 },
  levelProgress: {},
  highestLevel: 1,

  addGold: (n) => {
    set((s) => ({ gold: s.gold + n }));
    get().saveToStorage();
  },

  spendGold: (n) => {
    const { gold } = get();
    if (gold < n) return false;
    set({ gold: gold - n });
    get().saveToStorage();
    return true;
  },

  upgrade: (id, cost, maxLevel) => {
    const { upgradeLevels, spendGold } = get();
    const lv = upgradeLevels[id] || 0;
    if (lv >= maxLevel || !spendGold(cost)) return false;
    set({ upgradeLevels: { ...upgradeLevels, [id]: lv + 1 } });
    get().saveToStorage();
    return true;
  },

  completeLevel: (levelId, stars, score) => {
    const { levelProgress, highestLevel } = get();
    const prev = levelProgress[levelId];
    const updated = {
      cleared: true,
      stars: Math.max(prev?.stars || 0, stars),
      bestScore: Math.max(prev?.bestScore || 0, score),
    };
    set({
      levelProgress: { ...levelProgress, [levelId]: updated },
      highestLevel: Math.max(highestLevel, levelId + 1),
    });
    get().saveToStorage();
  },

  isLevelUnlocked: (levelId) => levelId <= get().highestLevel,

  getLevelStars: (levelId) => get().levelProgress[levelId]?.stars || 0,

  getStatBonus: () => {
    const { upgradeLevels } = get();
    return {
      damage: (upgradeLevels.damage || 0) * UPGRADE_BONUS.damage.perLevel,
      speed: (upgradeLevels.speed || 0) * UPGRADE_BONUS.speed.perLevel,
      hp: (upgradeLevels.hp || 0) * UPGRADE_BONUS.hp.perLevel,
    };
  },

  loadFromStorage: () => {
    try {
      const raw = Taro.getStorageSync(STORAGE_KEY);
      if (raw) set(JSON.parse(raw));
    } catch { /* ignore */ }
  },

  saveToStorage: () => {
    const { gold, upgradeLevels, levelProgress, highestLevel } = get();
    Taro.setStorageSync(STORAGE_KEY, JSON.stringify({ gold, upgradeLevels, levelProgress, highestLevel }));
  },
}));
