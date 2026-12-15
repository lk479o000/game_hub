import { AdService } from '../ads/AdService';
import type { AdScene } from '../ads/types';
import { DEBUG_BRIDGE_ENABLED } from '../config/gameConfig';
import { useGameStore } from '../store/gameStore';

/**
 * 开发/验证用调试桥。
 * 发布前把 config/gameConfig.ts 的 DEBUG_BRIDGE_ENABLED 改为 false。
 */
export function attachDebugBridge() {
  if (!DEBUG_BRIDGE_ENABLED) return;
  const g: any = typeof globalThis !== 'undefined' ? globalThis : {};
  if (g.__XIAODIE_DEBUG__) return;

  const bridge = {
    version: '0.2.0',
    getState: () => useGameStore.getState().debugStateSummary(),
    start: (count = 3, seed = 20261206) => {
      useGameStore.getState().debugStartMatch(count, seed);
      return useGameStore.getState().debugStateSummary();
    },
    autoPlayAll: () => {
      useGameStore.getState().debugAutoPlayAll();
      return useGameStore.getState().debugStateSummary();
    },
    playBest: () => {
      useGameStore.getState().debugPlayBestHuman();
      return useGameStore.getState().debugStateSummary();
    },
    showFreePlacement: () => {
      useGameStore.getState().debugShowFreePlacement();
      return useGameStore.getState().debugStateSummary();
    },
    freePlace: () => {
      useGameStore.getState().freePlace();
      return useGameStore.getState().debugStateSummary();
    },
    revive: () => useGameStore.getState().reviveWithAd(),
    restartGuide: () => {
      useGameStore.getState().restartGuide();
      return useGameStore.getState().debugStateSummary();
    },
    skipGuide: () => {
      useGameStore.getState().skipGuide();
      return useGameStore.getState().debugStateSummary();
    },
    showRewarded: (scene: AdScene = 'hint') => AdService.showRewarded(scene),
    showInterstitial: () => AdService.showInterstitial(),
    goHome: () => {
      useGameStore.getState().goHome();
      return useGameStore.getState().debugStateSummary();
    },
  };

  g.__XIAODIE_DEBUG__ = bridge;
  if (typeof tt !== 'undefined' && tt) {
    tt.__XIAODIE_DEBUG__ = bridge;
  }
  console.log('[debug] bridge attached, version=', bridge.version);
}
