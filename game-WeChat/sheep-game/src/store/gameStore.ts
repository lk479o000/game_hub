// ============================================
// 游戏状态管理（Zustand）
// ============================================

import { create } from 'zustand';
import { BoardItem, generateBoard, isBlocked, checkWin, shuffleItemTypes } from '../utils/gameLogic';
import { LEVELS } from '../utils/levelConfig';

interface SlotItem {
  id: number;
  type: number;
}

interface GameState {
  currentLevel: number;
  items: BoardItem[];
  slots: SlotItem[];
  gameStatus: 'idle' | 'playing' | 'won' | 'lost';
  score: number;
  moves: number;
  shuffleCount: number;
  undoCount: number;

  startGame: (level: number) => void;
  tapItem: (itemId: number) => void;
  resetGame: () => void;
  shuffleBoard: () => void;
  undoMove: () => void;
}

export const useGameStore = create<GameState>((set, get) => ({
  currentLevel: 0,
  items: [],
  slots: [],
  gameStatus: 'idle',
  score: 0,
  moves: 0,
  shuffleCount: 3,
  undoCount: 3,

  startGame: (level: number) => {
    const levelConfig = LEVELS.find(l => l.id === level) || LEVELS[0];
    const items = generateBoard(levelConfig);
    set({
      currentLevel: level,
      items,
      slots: [],
      gameStatus: 'playing',
      score: 0,
      moves: 0,
      shuffleCount: 3,
      undoCount: 3,
    });
  },

  tapItem: (itemId: number) => {
    const state = get();
    if (state.gameStatus !== 'playing') return;

    const item = state.items.find(i => i.id === itemId);
    if (!item || item.removed) return;
    if (isBlocked(item, state.items)) return;

    // 检查槽位中同类型数量
    const sameTypeCount = state.slots.filter(s => s.type === item.type).length;

    if (sameTypeCount >= 2) {
      // 凑齐3个，移除同类型
      const newSlots = state.slots.filter(s => s.type !== item.type);
      const newItems = state.items.map(i =>
        i.id === itemId ? { ...i, removed: true } : i
      );
      const won = checkWin(newItems);

      set({
        items: newItems,
        slots: newSlots,
        gameStatus: won ? 'won' : 'playing',
        score: state.score + 30,
        moves: state.moves + 1,
      });
    } else {
      // 加入槽位
      const newSlotItem: SlotItem = { id: item.id, type: item.type };
      const newSlots = [...state.slots, newSlotItem];
      const newItems = state.items.map(i =>
        i.id === itemId ? { ...i, removed: true } : i
      );

      // 槽位满且无法消除 → 游戏结束
      if (newSlots.length >= 7) {
        // 再检查一次是否有可消除的
        const typesInSlots = new Map<number, number>();
        newSlots.forEach(s => {
          typesInSlots.set(s.type, (typesInSlots.get(s.type) || 0) + 1);
        });
        const hasMatch = Array.from(typesInSlots.values()).some(c => c >= 3);

        if (!hasMatch) {
          set({
            items: newItems,
            slots: newSlots,
            gameStatus: 'lost',
            score: state.score + 10,
            moves: state.moves + 1,
          });
          return;
        }
      }

      set({
        items: newItems,
        slots: newSlots,
        gameStatus: 'playing',
        score: state.score + 10,
        moves: state.moves + 1,
      });
    }
  },

  resetGame: () => {
    const state = get();
    if (state.currentLevel > 0) {
      const levelConfig = LEVELS.find(l => l.id === state.currentLevel) || LEVELS[0];
      const items = generateBoard(levelConfig);
      set({
        items,
        slots: [],
        gameStatus: 'playing',
        score: 0,
        moves: 0,
        shuffleCount: 3,
        undoCount: 3,
      });
    }
  },

  shuffleBoard: () => {
    const state = get();
    if (state.gameStatus !== 'playing' || state.shuffleCount <= 0) return;

    const newItems = shuffleItemTypes(state.items);
    set({
      items: newItems,
      shuffleCount: state.shuffleCount - 1,
      score: Math.max(0, state.score - 10),
    });
  },

  undoMove: () => {
    const state = get();
    if (state.gameStatus !== 'playing' || state.undoCount <= 0 || state.slots.length === 0) return;

    // 移除最后一个槽位道具，恢复到棋盘
    const lastSlot = state.slots[state.slots.length - 1];
    const newSlots = state.slots.slice(0, -1);
    const newItems = state.items.map(i =>
      i.id === lastSlot.id ? { ...i, removed: false } : i
    );

    set({
      items: newItems,
      slots: newSlots,
      undoCount: state.undoCount - 1,
      score: Math.max(0, state.score - 5),
    });
  },
}));
