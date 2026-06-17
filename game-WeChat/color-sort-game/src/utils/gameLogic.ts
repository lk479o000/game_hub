// ============================================
// 颜色分类（Water Sort Puzzle）- 核心逻辑
// ============================================

import { LevelConfig } from './levelConfig';

export type Tube = number[]; // 每个试管是一个颜色数组，索引0=底部

// Fisher-Yates 洗牌
function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// 生成初始棋盘
export function generatePuzzle(level: LevelConfig): Tube[] {
  const { colors, tubeCapacity, tubeCount } = level;

  // 创建颜色池：每种颜色 tubeCapacity 个
  const colorPool: number[] = [];
  for (let c = 1; c <= colors; c++) {
    for (let i = 0; i < tubeCapacity; i++) {
      colorPool.push(c);
    }
  }

  // 洗牌
  const shuffled = shuffleArray(colorPool);

  // 分配到试管中
  const tubes: Tube[] = [];
  for (let t = 0; t < colors; t++) {
    const tube: Tube = [];
    for (let i = 0; i < tubeCapacity; i++) {
      tube.push(shuffled[t * tubeCapacity + i]);
    }
    tubes.push(tube);
  }

  // 添加2个空试管
  for (let i = 0; i < tubeCount - colors; i++) {
    tubes.push([]);
  }

  return tubes;
}

// 判断试管是否已完整（全部同色且满）
export function isTubeComplete(tube: Tube, capacity: number): boolean {
  if (tube.length !== capacity) return false;
  const first = tube[0];
  return tube.every(c => c === first);
}

// 判断试管是否为空
export function isTubeEmpty(tube: Tube): boolean {
  return tube.length === 0;
}

// 获取试管顶部的连续同色层数
export function getTopSameCount(tube: Tube): number {
  if (tube.length === 0) return 0;
  const topColor = tube[tube.length - 1];
  let count = 0;
  for (let i = tube.length - 1; i >= 0; i--) {
    if (tube[i] === topColor) count++;
    else break;
  }
  return count;
}

// 获取试管顶部颜色
export function getTopColor(tube: Tube): number {
  if (tube.length === 0) return 0;
  return tube[tube.length - 1];
}

// 判断能否从 source 倒入 target
export function canPour(source: Tube, target: Tube, capacity: number): boolean {
  if (source.length === 0) return false;           // 源试管空
  if (target.length >= capacity) return false;      // 目标试管满

  const sourceTop = getTopColor(source);
  const targetTop = getTopColor(target);

  // 目标为空，或者顶部颜色相同
  if (target.length === 0) {
    // 不允许倒入空试管如果源试管已经是完整同色的（避免无意义操作）
    if (isTubeComplete(source, capacity)) return false;
    return true;
  }

  return sourceTop === targetTop;
}

// 执行倒入操作，返回倒了几层
export function pour(source: Tube, target: Tube, capacity: number): { newSource: Tube; newTarget: Tube; poured: number } {
  const sameCount = getTopSameCount(source);
  const targetSpace = capacity - target.length;
  const pourCount = Math.min(sameCount, targetSpace);

  const newSource = [...source];
  const newTarget = [...target];

  for (let i = 0; i < pourCount; i++) {
    newTarget.push(newSource.pop()!);
  }

  return { newSource, newTarget, poured: pourCount };
}

// 检查是否胜利
export function checkWin(tubes: Tube[], capacity: number): boolean {
  return tubes.every(tube => isTubeEmpty(tube) || isTubeComplete(tube, capacity));
}

// 检查是否还有可行操作
export function hasValidMove(tubes: Tube[], capacity: number): boolean {
  for (let i = 0; i < tubes.length; i++) {
    for (let j = 0; j < tubes.length; j++) {
      if (i !== j && canPour(tubes[i], tubes[j], capacity)) {
        return true;
      }
    }
  }
  return false;
}
