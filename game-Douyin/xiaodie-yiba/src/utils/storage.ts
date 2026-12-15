import Taro from '@tarojs/taro';

export interface Profile {
  starCoins: number;
  bestScore: number;
  matches: number;
  lastInterstitialAt: number;
  /** 历史最高叠击连击 */
  bestCombo: number;
  /** 是否已完成新手引导 */
  onboardingDone: boolean;
}

const STORAGE_KEY = 'xiaodie-yiba.profile.v1';

const DEFAULT_PROFILE: Profile = {
  starCoins: 0,
  bestScore: 0,
  matches: 0,
  lastInterstitialAt: 0,
  bestCombo: 0,
  onboardingDone: false,
};

export function loadProfile(): Profile {
  try {
    const raw = Taro.getStorageSync(STORAGE_KEY);
    if (raw && typeof raw === 'object') {
      return {
        starCoins: Number(raw.starCoins) || 0,
        bestScore: Number(raw.bestScore) || 0,
        matches: Number(raw.matches) || 0,
        lastInterstitialAt: Number(raw.lastInterstitialAt) || 0,
        bestCombo: Number(raw.bestCombo) || 0,
        onboardingDone: raw.onboardingDone === true,
      };
    }
  } catch (err) {
    console.warn('[storage] load failed', err);
  }
  return { ...DEFAULT_PROFILE };
}

export function saveProfile(profile: Profile): void {
  try {
    Taro.setStorageSync(STORAGE_KEY, profile);
  } catch (err) {
    console.warn('[storage] save failed', err);
  }
}
