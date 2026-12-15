// ============================================
// 状态管理 - 玩家数据（M5增强版）
// ============================================

import { create } from 'zustand';
import Taro from '@tarojs/taro';
import { CharacterStats } from '../types/game';
import { UPGRADES, getUpgradeConfig, getUpgradeCost } from '../config/upgrades';
import { getChallengeConfig } from '../config/challenges';
import { getStageConfig } from '../config/stages';

const STORAGE_KEY = 'survivor_player_data';

interface PersistedPlayerData {
  gold: number;
  gems: number;
  upgradeLevels: Record<string, number>;
  ownedSkins: string[];
  equippedSkin: string;
  stageProgress: Record<string, StageProgress>;
  highestStage: string;
  dailyReward: DailyReward;
  totalKills: number;
  totalGames: number;
  totalGoldEarned: number;
  completedChallenges: string[];
}

interface StageProgress {
  cleared: boolean;
  stars: number;
  bestScore: number;
  bestKills: number;
}

interface DailyReward {
  lastClaimDate: string;
  consecutiveDays: number;
}

interface PlayerState {
  userId: string;
  nickname: string;
  avatarUrl: string;

  gold: number;
  gems: number;

  upgradeLevels: Record<string, number>;
  ownedSkins: string[];
  equippedSkin: string;

  stageProgress: Record<string, StageProgress>;
  highestStage: string;

  dailyReward: DailyReward;
  totalKills: number;
  totalGames: number;
  totalGoldEarned: number;

  completedChallenges: string[];

  combatPower: number;

  setUserId: (id: string) => void;
  setProfile: (nick: string, avatar: string) => void;
  addGold: (amount: number) => void;
  spendGold: (amount: number) => boolean;
  addGems: (amount: number) => void;
  spendGems: (amount: number) => boolean;
  upgradeSkill: (upgradeId: string) => boolean;
  unlockSkin: (skinId: string) => void;
  equipSkin: (skinId: string) => void;
  completeStage: (stageId: string, stars: number, score: number, kills: number) => void;
  completeChallenge: (challengeId: string, score: number, kills: number) => void;
  addKill: () => void;
  addGame: () => void;
  claimDailyReward: () => { gold: number; day: number } | null;
  loadFromStorage: () => void;
  saveToStorage: () => void;
  isStageUnlocked: (stageId: string) => boolean;
  getStageStars: (stageId: string) => number;
  getTotalStars: () => number;
  calculateCombatPower: () => void;
  getStatBonus: () => Partial<CharacterStats>;
  getEconomyBonus: () => { goldFind: number; expBoost: number };
}

const persistFields = (state: PlayerState): PersistedPlayerData => ({
  gold: state.gold,
  gems: state.gems,
  upgradeLevels: state.upgradeLevels,
  ownedSkins: state.ownedSkins,
  equippedSkin: state.equippedSkin,
  stageProgress: state.stageProgress,
  highestStage: state.highestStage,
  dailyReward: state.dailyReward,
  totalKills: state.totalKills,
  totalGames: state.totalGames,
  totalGoldEarned: state.totalGoldEarned,
  completedChallenges: state.completedChallenges,
});

export const usePlayerStore = create<PlayerState>((set, get) => ({
  userId: '',
  nickname: '',
  avatarUrl: '',
  gold: 0,
  gems: 0,
  upgradeLevels: {},
  ownedSkins: ['skin_001'],
  equippedSkin: 'skin_001',
  stageProgress: {},
  highestStage: '1-01',
  dailyReward: { lastClaimDate: '', consecutiveDays: 0 },
  totalKills: 0,
  totalGames: 0,
  totalGoldEarned: 0,
  completedChallenges: [],
  combatPower: 0,

  setUserId: (id) => set({ userId: id }),
  setProfile: (nick, avatar) => set({ nickname: nick, avatarUrl: avatar }),

  addGold: (amount) => set((s) => ({
    gold: s.gold + amount,
    totalGoldEarned: s.totalGoldEarned + amount,
  })),

  spendGold: (amount) => {
    const s = get();
    if (s.gold < amount) return false;
    set({ gold: s.gold - amount });
    return true;
  },

  addGems: (amount) => set((s) => ({ gems: s.gems + amount })),

  spendGems: (amount) => {
    const s = get();
    if (s.gems < amount) return false;
    set({ gems: s.gems - amount });
    return true;
  },

  upgradeSkill: (upgradeId) => {
    const s = get();
    const config = getUpgradeConfig(upgradeId);
    if (!config) return false;

    const currentLevel = s.upgradeLevels[upgradeId] || 0;
    if (currentLevel >= config.maxLevel) return false;

    const cost = getUpgradeCost(config, currentLevel);
    if (s.gold < cost) return false;

    set({
      gold: s.gold - cost,
      upgradeLevels: { ...s.upgradeLevels, [upgradeId]: currentLevel + 1 },
    });
    return true;
  },

  unlockSkin: (skinId) => {
    const s = get();
    if (s.ownedSkins.includes(skinId)) return;
    set({ ownedSkins: [...s.ownedSkins, skinId] });
  },

  equipSkin: (skinId) => {
    const s = get();
    if (!s.ownedSkins.includes(skinId)) return;
    set({ equippedSkin: skinId });
  },

  completeStage: (stageId, stars, score, kills) => {
    const s = get();
    const existing = s.stageProgress[stageId];
    const newProgress = { ...s.stageProgress };

    const { goldFind } = get().getEconomyBonus();
    const parts = stageId.split('-');
    const chapter = parseInt(parts[0]);
    const baseReward = 20 + chapter * 10;
    const goldEarned = Math.floor((baseReward + Math.floor(score / 10)) * (1 + goldFind));

    newProgress[stageId] = {
      cleared: true,
      stars: existing ? Math.max(existing.stars, stars) : stars,
      bestScore: existing ? Math.max(existing.bestScore, score) : score,
      bestKills: existing ? Math.max(existing.bestKills, kills) : kills,
    };

    const stageNum = parseInt(parts[1]);
    const nextStage = `${parts[0]}-${String(stageNum + 1).padStart(2, '0')}`;
    const highest = get().highestStage;
    // 通关每章第 20 关时 nextStage 并不存在，推进过去会写入一个查不到配置的关卡号
    const newHighest = (!existing || stageId === highest) && getStageConfig(nextStage) ? nextStage : highest;

    set({
      stageProgress: newProgress,
      gold: s.gold + goldEarned,
      highestStage: newHighest,
      totalGames: s.totalGames + 1,
      totalKills: s.totalKills + kills,
    });
    get().saveToStorage();
  },

  completeChallenge: (challengeId, score, kills) => {
    const s = get();
    const config = getChallengeConfig(challengeId);
    if (!config) return;

    const alreadyDone = s.completedChallenges.includes(challengeId);
    const bonusGold = alreadyDone ? Math.floor(config.rewards.gold * 0.3) : config.rewards.gold;
    const bonusGems = alreadyDone ? 0 : config.rewards.gems;

    set({
      gold: s.gold + bonusGold + Math.floor(score / 20),
      gems: s.gems + bonusGems,
      totalGames: s.totalGames + 1,
      totalKills: s.totalKills + kills,
      completedChallenges: alreadyDone ? s.completedChallenges : [...s.completedChallenges, challengeId],
    });
    get().saveToStorage();
  },

  addKill: () => set((s) => ({ totalKills: s.totalKills + 1 })),

  addGame: () => set((s) => ({ totalGames: s.totalGames + 1 })),

  claimDailyReward: () => {
    const s = get();
    const today = new Date().toDateString();

    if (s.dailyReward.lastClaimDate === today) return null;

    const yesterday = new Date(Date.now() - 86400000).toDateString();
    const isConsecutive = s.dailyReward.lastClaimDate === yesterday;
    const newDay = isConsecutive ? Math.min(s.dailyReward.consecutiveDays + 1, 7) : 1;

    const goldRewards: Record<number, number> = {
      1: 50, 2: 80, 3: 120, 4: 180, 5: 250, 6: 350, 7: 500,
    };
    const goldAmount = goldRewards[newDay] || 50;

    set({
      gold: s.gold + goldAmount,
      dailyReward: { lastClaimDate: today, consecutiveDays: newDay },
      totalGoldEarned: s.totalGoldEarned + goldAmount,
    });

    return { gold: goldAmount, day: newDay };
  },

  loadFromStorage: () => {
    try {
      const raw = Taro.getStorageSync(STORAGE_KEY);
      if (!raw) return;
      const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
      set({
        gold: data.gold ?? 0,
        gems: data.gems ?? 0,
        upgradeLevels: data.upgradeLevels ?? {},
        ownedSkins: data.ownedSkins ?? ['skin_001'],
        equippedSkin: data.equippedSkin ?? 'skin_001',
        stageProgress: data.stageProgress ?? {},
        highestStage: data.highestStage ?? '1-01',
        dailyReward: data.dailyReward ?? { lastClaimDate: '', consecutiveDays: 0 },
        totalKills: data.totalKills ?? 0,
        totalGames: data.totalGames ?? 0,
        totalGoldEarned: data.totalGoldEarned ?? 0,
        completedChallenges: data.completedChallenges ?? [],
      });
    } catch {
      // ignore corrupt storage
    }
  },

  saveToStorage: () => {
    try {
      Taro.setStorageSync(STORAGE_KEY, persistFields(get()));
    } catch {
      // ignore storage failures
    }
  },

  isStageUnlocked: (stageId) => {
    const s = get();
    if (stageId === '1-01') return true;
    const parts = stageId.split('-');
    const chapter = parseInt(parts[0]);
    const stageNum = parseInt(parts[1]);

    if (stageNum > 1) {
      const prevStage = `${chapter}-${String(stageNum - 1).padStart(2, '0')}`;
      return !!s.stageProgress[prevStage]?.cleared;
    } else if (chapter > 1) {
      const prevChapterLast = `${chapter - 1}-20`;
      return !!s.stageProgress[prevChapterLast]?.cleared;
    }
    return true;
  },

  getStageStars: (stageId) => {
    return get().stageProgress[stageId]?.stars || 0;
  },

  getTotalStars: () => {
    const progress = get().stageProgress;
    return Object.values(progress).reduce((sum, p) => sum + p.stars, 0);
  },

  calculateCombatPower: () => {
    const s = get();
    const bonuses = get().getStatBonus();
    const power = Math.floor(
      (100 + (bonuses.maxHp || 0) * 10) +
      (10 + (bonuses.attackDamage || 0)) * 5 +
      (2 + (bonuses.attackSpeed || 0)) * 10 +
      ((bonuses.critRate || 0) * 100) * 3
    );
    set({ combatPower: power });
  },

  getStatBonus: () => {
    const s = get();
    const levels = s.upgradeLevels;
    const bonuses: Partial<CharacterStats> = {};

    UPGRADES.forEach(config => {
      const level = levels[config.id] || 0;
      if (level > 0) {
        const totalValue = config.effect.valuePerLevel * level;
        if (config.effect.isPercentage) {
          (bonuses as any)[config.effect.stat] = totalValue;
        } else {
          (bonuses as any)[config.effect.stat] = ((bonuses as any)[config.effect.stat] || 0) + totalValue;
        }
      }
    });

    return bonuses;
  },

  getEconomyBonus: () => {
    const s = get();
    const levels = s.upgradeLevels;
    return {
      goldFind: (levels['up_gold_find'] || 0) * 0.15,
      expBoost: (levels['up_exp_boost'] || 0) * 0.12,
    };
  },
}));

usePlayerStore.subscribe(() => {
  usePlayerStore.getState().saveToStorage();
});
