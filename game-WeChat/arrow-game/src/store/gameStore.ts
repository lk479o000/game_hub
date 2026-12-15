// ============================================
// 箭头解谜（Arrow Path Puzzle）- 状态管理
// ============================================

import { create } from 'zustand';
import Taro from '@tarojs/taro';
import {
  cloneGrid,
  countArrows,
  canExit,
  removeArrow,
  checkWin,
  isStuck,
} from '../utils/gameLogic';
import { LEVELS, Grid, Direction } from '../utils/levelConfig';

interface FiredArrow {
  row: number;
  col: number;
  dir: Direction;
}

interface GameState {
  currentLevel: number;
  grid: Grid;
  arrowsRemaining: number;
  moves: number;
  gameStatus: 'idle' | 'playing' | 'won' | 'stuck';
  undoStack: Grid[];
  lastFired: FiredArrow | null;

  startGame: (level: number) => void;
  fireArrow: (row: number, col: number) => void;
  undoMove: () => void;
  resetGame: () => void;
  clearLastFired: () => void;
}

export const useGameStore = create<GameState>((set, get) => ({
  currentLevel: 0,
  grid: [],
  arrowsRemaining: 0,
  moves: 0,
  gameStatus: 'idle',
  undoStack: [],
  lastFired: null,

  startGame: (level: number) => {
    const levelConfig = LEVELS.find(l => l.id === level) || LEVELS[0];
    const grid = cloneGrid(levelConfig.grid);
    set({
      currentLevel: level,
      grid,
      arrowsRemaining: countArrows(grid),
      moves: 0,
      gameStatus: 'playing',
      undoStack: [],
      lastFired: null,
    });
  },

  fireArrow: (row: number, col: number) => {
    const state = get();
    if (state.gameStatus !== 'playing') return;

    const cell = state.grid[row]?.[col];
    if (!cell) return; // 空格不可点击

    // 校验能否滑出
    if (!canExit(state.grid, row, col)) {
      Taro.vibrateShort({ type: 'light' });
      return; // 路径被阻挡，箭头不动
    }

    // 保存撤销记录
    const undoStack = [...state.undoStack, cloneGrid(state.grid)];

    // 移除箭头
    const newGrid = removeArrow(state.grid, row, col);
    const remaining = state.arrowsRemaining - 1;

    // 判定胜负
    const won = checkWin(newGrid);
    const stuck = !won && isStuck(newGrid);

    set({
      grid: newGrid,
      arrowsRemaining: remaining,
      moves: state.moves + 1,
      undoStack,
      lastFired: { row, col, dir: cell.dir },
      gameStatus: won ? 'won' : stuck ? 'stuck' : 'playing',
    });
  },

  undoMove: () => {
    const state = get();
    // 卡住状态允许撤回以恢复，胜利状态不允许
    if (state.gameStatus !== 'playing' && state.gameStatus !== 'stuck') return;
    if (state.undoStack.length === 0) return;

    const prevGrid = state.undoStack[state.undoStack.length - 1];
    set({
      grid: prevGrid,
      arrowsRemaining: countArrows(prevGrid),
      moves: Math.max(0, state.moves - 1),
      undoStack: state.undoStack.slice(0, -1),
      lastFired: null,
      gameStatus: 'playing',
    });
  },

  resetGame: () => {
    const state = get();
    if (state.currentLevel > 0) {
      const levelConfig = LEVELS.find(l => l.id === state.currentLevel) || LEVELS[0];
      const grid = cloneGrid(levelConfig.grid);
      set({
        grid,
        arrowsRemaining: countArrows(grid),
        moves: 0,
        gameStatus: 'playing',
        undoStack: [],
        lastFired: null,
      });
    }
  },

  clearLastFired: () => {
    set({ lastFired: null });
  },
}));
