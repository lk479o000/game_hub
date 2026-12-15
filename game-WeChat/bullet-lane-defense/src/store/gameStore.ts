import { create } from 'zustand';
import { HudState, RunResult } from '../types/game';

const initialHud: HudState = {
  status: 'idle',
  wave: 0,
  totalWaves: 0,
  baseHp: 20,
  maxBaseHp: 20,
  kills: 0,
  chars: 1,
  bullets: 1,
  attack: 1,
  critChance: 0,
  pierce: 0,
  fireInterval: 1,
  timeSec: 0,
  gold: 0,
  speed: 1,
};

interface GameStoreState {
  hud: HudState;
  isPaused: boolean;
  lastResult: RunResult | null;
  setHud: (hud: HudState) => void;
  setPaused: (paused: boolean) => void;
  setLastResult: (result: RunResult) => void;
  reset: () => void;
}

export const useGameStore = create<GameStoreState>((set) => ({
  hud: initialHud,
  isPaused: false,
  lastResult: null,
  setHud: (hud) => set({ hud }),
  setPaused: (isPaused) => set({ isPaused }),
  // 结算数据以对象形式交接：H5 里 redirectTo 之后目标页拿不到 URL query，靠参数传会显示成全 0
  setLastResult: (lastResult) => set({ lastResult }),
  reset: () => set({ hud: initialHud, isPaused: false }),
}));
