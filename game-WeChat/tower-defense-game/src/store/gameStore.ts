import { create } from 'zustand';
import { GameState, ResultData } from '../types';
import { getLevelConfig, getTotalLevels } from '../utils/config/levels';
import { gameEngine } from '../utils/gameEngine';

interface GameStoreState extends GameState {
  completedLevels: Map<number, ResultData>;
  waveBonusGold: number;
  towersPlaced: number;
  prePauseStatus: GameState['status'] | null;

  startGame: (levelId: number) => void;
  pauseGame: () => void;
  resumeGame: () => void;
  resetGame: () => void;
  setStatus: (status: GameState['status']) => void;
  setSpeed: (speed: number) => void;

  addGold: (amount: number) => void;
  spendGold: (amount: number) => boolean;
  loseLife: (amount: number) => void;
  addKill: () => void;
  addScore: (amount: number) => void;

  startWave: () => void;
  completeWave: (bonusGold: number) => void;

  winGame: (stars: number) => void;
  loseGame: () => void;
  calculateStars: (livesLost: number) => number;

  replayLevel: () => void;
  nextLevel: () => number;
  getResult: () => ResultData | null;
}

export const useGameStore = create<GameStoreState>((set, get) => ({
  status: 'idle',
  currentLevel: 1,
  currentWave: 0,
  totalWaves: 0,
  lives: 20,
  maxLives: 20,
  gold: 0,
  score: 0,
  kills: 0,
  speed: 1,
  isPaused: false,
  completedLevels: new Map(),
  waveBonusGold: 0,
  towersPlaced: 0,
  prePauseStatus: null,

  startGame: (levelId) => {
    const config = getLevelConfig(levelId);
    if (!config) return;
    set({
      status: 'preparing',
      currentLevel: levelId,
      currentWave: 0,
      totalWaves: config.waves.length,
      lives: 20,
      maxLives: 20,
      gold: config.initialGold,
      score: 0,
      kills: 0,
      speed: 1,
      isPaused: false,
      waveBonusGold: 0,
      towersPlaced: 0,
      prePauseStatus: null,
    });
  },

  pauseGame: () => set((s) => ({ isPaused: true, status: 'paused', prePauseStatus: s.status === 'paused' ? s.prePauseStatus : s.status })),
  resumeGame: () => set((s) => ({ isPaused: false, status: s.prePauseStatus ?? 'playing', prePauseStatus: null })),
  setStatus: (status) => set({ status }),
  setSpeed: (speed) => set({ speed }),

  resetGame: () => {
    const { currentLevel } = get();
    get().startGame(currentLevel);
  },

  addGold: (amount) => set((s) => ({ gold: s.gold + amount })),
  spendGold: (amount) => {
    const state = get();
    if (state.gold < amount) return false;
    set({ gold: state.gold - amount });
    return true;
  },

  loseLife: (amount) => {
    const state = get();
    const newLives = Math.max(0, state.lives - amount);
    set({ lives: newLives });
    if (newLives <= 0) get().loseGame();
  },

  addKill: () => set((s) => ({ kills: s.kills + 1, score: s.score + 10 })),
  addScore: (amount) => set((s) => ({ score: s.score + amount })),

  startWave: () => {
    set({ status: 'playing', currentWave: get().currentWave + 1 });
  },

  completeWave: (bonusGold) => {
    const state = get();
    set({
      status: 'preparing',
      gold: state.gold + bonusGold,
      waveBonusGold: bonusGold,
      score: state.score + bonusGold * 5,
    });

    if (state.currentWave >= state.totalWaves) {
      const livesLost = state.maxLives - state.lives;
      const stars = get().calculateStars(livesLost);
      get().winGame(stars);
    }
  },

  winGame: (stars) => {
    const state = get();
    const result: ResultData = {
      levelId: state.currentLevel,
      result: 'win',
      stars,
      score: state.score + state.lives * 50,
      gold: state.gold,
      kills: state.kills,
      // 引擎自己累计的对局时间：墙钟秒表在后台会被限流，2 倍速下也会多算一倍
      time: Math.floor(gameEngine.getGameTime()),
      towersPlaced: state.towersPlaced,
    };
    set((s) => ({
      status: 'won',
      score: result.score,
      completedLevels: new Map(s.completedLevels).set(state.currentLevel, result),
    }));
  },

  loseGame: () => {
    const state = get();
    if (state.status === 'lost') return;
    gameEngine.pause();
    const result: ResultData = {
      levelId: state.currentLevel,
      result: 'lose',
      stars: 0,
      score: state.score,
      gold: state.gold,
      kills: state.kills,
      time: Math.floor(gameEngine.getGameTime()),
      towersPlaced: state.towersPlaced,
    };
    set((s) => ({
      status: 'lost',
      completedLevels: new Map(s.completedLevels).set(state.currentLevel, result),
    }));
  },

  calculateStars: (livesLost) => {
    const config = getLevelConfig(get().currentLevel);
    if (!config) return 0;
    if (livesLost <= config.starThresholds.threeStars) return 3;
    if (livesLost <= config.starThresholds.twoStars) return 2;
    if (livesLost <= config.starThresholds.oneStar) return 1;
    return 0;
  },

  replayLevel: () => get().startGame(get().currentLevel),

  nextLevel: () => {
    const next = Math.min(get().currentLevel + 1, getTotalLevels());
    get().startGame(next);
    return next;
  },

  getResult: () => get().completedLevels.get(get().currentLevel) || null,
}));
