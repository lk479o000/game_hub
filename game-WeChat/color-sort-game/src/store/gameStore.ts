// ============================================
// 颜色分类（Water Sort Puzzle）- 状态管理
// ============================================

import { create } from 'zustand';
import { Tube, generatePuzzle, canPour, pour, checkWin, hasValidMove } from '../utils/gameLogic';
import { LEVELS } from '../utils/levelConfig';

interface GameState {
  currentLevel: number;
  tubes: Tube[];
  selectedTube: number;       // 选中的试管索引，-1表示未选中
  gameStatus: 'idle' | 'playing' | 'won' | 'stuck';
  moves: number;
  undoStack: { tubes: Tube[]; moves: number }[];
  tubeCapacity: number;
  extraTubeCount: number;

  startGame: (level: number) => void;
  tapTube: (tubeIndex: number) => void;
  resetGame: () => void;
  undoMove: () => void;
  addExtraTube: () => void;
}

const MAX_EXTRA_TUBES = 2;

export const useGameStore = create<GameState>((set, get) => ({
  currentLevel: 0,
  tubes: [],
  selectedTube: -1,
  gameStatus: 'idle',
  moves: 0,
  undoStack: [],
  tubeCapacity: 4,
  extraTubeCount: MAX_EXTRA_TUBES,

  startGame: (level: number) => {
    const levelConfig = LEVELS.find(l => l.id === level) || LEVELS[0];
    const tubes = generatePuzzle(levelConfig);
    set({
      currentLevel: level,
      tubes,
      selectedTube: -1,
      gameStatus: 'playing',
      moves: 0,
      undoStack: [],
      tubeCapacity: levelConfig.tubeCapacity,
      extraTubeCount: MAX_EXTRA_TUBES,
    });
  },

  tapTube: (tubeIndex: number) => {
    const state = get();
    if (state.gameStatus !== 'playing') return;

    const { tubes, selectedTube, tubeCapacity } = state;
    if (!tubes[tubeIndex]) return;

    // 没有选中 → 选中当前试管
    if (selectedTube === -1) {
      if (tubes[tubeIndex].length === 0) return; // 空试管不可选中
      set({ selectedTube: tubeIndex });
      return;
    }

    // 点击同一个试管 → 取消选中
    if (selectedTube === tubeIndex) {
      set({ selectedTube: -1 });
      return;
    }

    // 尝试倒入
    const source = tubes[selectedTube];
    const target = tubes[tubeIndex];

    if (!canPour(source, target, tubeCapacity)) {
      // 不能倒入，切换选中到当前试管（如果非空）
      if (tubes[tubeIndex].length > 0) {
        set({ selectedTube: tubeIndex });
      } else {
        set({ selectedTube: -1 });
      }
      return;
    }

    // 执行倒入
    const { newSource, newTarget } = pour(source, target, tubeCapacity);
    const newTubes = [...tubes];
    newTubes[selectedTube] = newSource;
    newTubes[tubeIndex] = newTarget;

    // 保存撤销记录
    const undoStack = [...state.undoStack, { tubes: [...tubes.map(t => [...t])], moves: state.moves }];

    // 检查胜利
    const won = checkWin(newTubes, tubeCapacity);
    // 检查是否卡住
    const stuck = !won && !hasValidMove(newTubes, tubeCapacity);

    set({
      tubes: newTubes,
      selectedTube: -1,
      moves: state.moves + 1,
      undoStack,
      gameStatus: won ? 'won' : stuck ? 'stuck' : 'playing',
    });
  },

  resetGame: () => {
    const state = get();
    if (state.currentLevel > 0) {
      const levelConfig = LEVELS.find(l => l.id === state.currentLevel) || LEVELS[0];
      const tubes = generatePuzzle(levelConfig);
      set({
        tubes,
        selectedTube: -1,
        gameStatus: 'playing',
        moves: 0,
        undoStack: [],
        extraTubeCount: MAX_EXTRA_TUBES,
      });
    }
  },

  undoMove: () => {
    const state = get();
    if (state.gameStatus !== 'playing' && state.gameStatus !== 'stuck') return;
    if (state.undoStack.length === 0) return;

    const prev = state.undoStack[state.undoStack.length - 1];
    set({
      tubes: prev.tubes,
      moves: prev.moves,
      undoStack: state.undoStack.slice(0, -1),
      selectedTube: -1,
      gameStatus: 'playing',
    });
  },

  addExtraTube: () => {
    const state = get();
    if (state.gameStatus !== 'playing' && state.gameStatus !== 'stuck') return;
    if (state.extraTubeCount <= 0) return;
    // 添加一个空试管
    const newTubes = [...state.tubes, []];
    set({
      tubes: newTubes,
      gameStatus: 'playing',
      selectedTube: -1,
      extraTubeCount: state.extraTubeCount - 1,
    });
  },
}));
