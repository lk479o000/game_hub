// ============================================
// 游戏核心逻辑
// ============================================

import { LevelConfig, CELL_SIZE, ITEM_SIZE, MAX_SLOTS } from './levelConfig';

export interface BoardItem {
  id: number;
  type: number;   // 道具类型索引
  col: number;    // 列位置（可为小数，表示偏移）
  row: number;    // 行位置（可为小数，表示偏移）
  layer: number;  // 层级（0=最底层）
  removed: boolean;
}

// Fisher-Yates 洗牌
function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// 生成棋盘道具
export function generateBoard(level: LevelConfig): BoardItem[] {
  // 先计算每层可用位置（网格尺寸逐层递减）
  const layerPositions: { col: number; row: number }[][] = [];
  let totalCapacity = 0;
  for (let layer = 0; layer < level.layers; layer++) {
    const cols = Math.max(2, level.gridCols - layer);
    const rows = Math.max(2, level.gridRows - layer);
    const offset = layer % 2 === 1 ? 0.5 : 0;

    const positions: { col: number; row: number }[] = [];
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        positions.push({ col: c + offset, row: r + offset });
      }
    }
    layerPositions.push(positions);
    totalCapacity += positions.length;
  }

  // 总道具数 = min(类型池, 容量取3的倍数)，按整组（3个/组）选取，保证每种类型计数为3的倍数
  const poolSize = level.types * level.groupsPerType * 3;
  const totalItems = Math.min(poolSize, totalCapacity - (totalCapacity % 3));
  const groupsNeeded = totalItems / 3;

  const groupList: number[] = [];
  for (let t = 0; t < level.types; t++) {
    for (let g = 0; g < level.groupsPerType; g++) {
      groupList.push(t);
    }
  }
  const shuffledGroups = shuffleArray(groupList).slice(0, groupsNeeded);
  const typePool: number[] = [];
  for (const t of shuffledGroups) {
    typePool.push(t, t, t);
  }
  const shuffledTypes = shuffleArray(typePool);

  // 按容量比例把 totalItems 分配到各层（向下取整后补齐余数，且不超过单层容量）
  const layerCounts: number[] = layerPositions.map(p =>
    Math.floor((totalItems * p.length) / totalCapacity)
  );
  let leftover = totalItems - layerCounts.reduce((s, c) => s + c, 0);
  for (let i = 0; leftover > 0; i = (i + 1) % layerCounts.length) {
    if (layerCounts[i] < layerPositions[i].length) {
      layerCounts[i]++;
      leftover--;
    }
  }

  const items: BoardItem[] = [];
  let itemId = 0;
  let typeIdx = 0;

  for (let layer = 0; layer < level.layers; layer++) {
    const shuffledPositions = shuffleArray(layerPositions[layer]);
    const itemsOnLayer = Math.min(layerCounts[layer], shuffledPositions.length);

    for (let i = 0; i < itemsOnLayer; i++) {
      items.push({
        id: itemId++,
        type: shuffledTypes[typeIdx++],
        col: shuffledPositions[i].col,
        row: shuffledPositions[i].row,
        layer,
        removed: false,
      });
    }
  }

  return items;
}

// 判断道具是否被上层遮挡
export function isBlocked(item: BoardItem, allItems: BoardItem[]): boolean {
  const itemLeft = item.col * CELL_SIZE;
  const itemTop = item.row * CELL_SIZE;
  const itemRight = itemLeft + ITEM_SIZE;
  const itemBottom = itemTop + ITEM_SIZE;

  return allItems.some(other => {
    if (other.removed || other.layer <= item.layer || other.id === item.id) return false;

    const otherLeft = other.col * CELL_SIZE;
    const otherTop = other.row * CELL_SIZE;
    const otherRight = otherLeft + ITEM_SIZE;
    const otherBottom = otherTop + ITEM_SIZE;

    // 矩形相交判定
    return itemRight > otherLeft && itemLeft < otherRight &&
           itemBottom > otherTop && itemTop < otherBottom;
  });
}

// 将道具加入槽位栏，检测三消
export function addToSlots(
  slots: number[],
  itemType: number
): { newSlots: number[]; matched: boolean; gameOver: boolean } {
  const newSlots = [...slots, itemType];

  // 统计同类型数量
  const count = newSlots.filter(s => s === itemType).length;
  if (count >= 3) {
    // 移除3个同类型
    let removed = 0;
    const filtered = newSlots.filter(s => {
      if (s === itemType && removed < 3) {
        removed++;
        return false;
      }
      return true;
    });
    return { newSlots: filtered, matched: true, gameOver: false };
  }

  // 槽位满且未匹配 → 游戏结束
  if (newSlots.length >= MAX_SLOTS) {
    return { newSlots, matched: false, gameOver: true };
  }

  return { newSlots, matched: false, gameOver: false };
}

// 检查是否全部消除（胜利）
export function checkWin(items: BoardItem[]): boolean {
  return items.length > 0 && items.every(item => item.removed);
}

// 计算棋盘尺寸
export function getBoardDimensions(items: BoardItem[]): { width: number; height: number } {
  if (items.length === 0) return { width: 0, height: 0 };

  const maxCol = Math.max(...items.map(i => i.col));
  const maxRow = Math.max(...items.map(i => i.row));

  return {
    width: (maxCol + 1) * CELL_SIZE,
    height: (maxRow + 1) * CELL_SIZE,
  };
}

// 洗牌道具类型（道具位置不变，仅打乱类型）
export function shuffleItemTypes(items: BoardItem[]): BoardItem[] {
  const remaining = items.filter(i => !i.removed);
  const types = shuffleArray(remaining.map(i => i.type));

  let idx = 0;
  return items.map(item => {
    if (item.removed) return item;
    return { ...item, type: types[idx++] };
  });
}
