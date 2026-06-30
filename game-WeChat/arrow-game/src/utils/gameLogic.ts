// ============================================
// 箭头解谜（Arrow Path Puzzle）- 核心逻辑
// ============================================

import { Grid, Direction } from './levelConfig';

// 深拷贝网格（用于撤销历史）
export function cloneGrid(grid: Grid): Grid {
  return grid.map(row => row.map(cell => (cell ? { dir: cell.dir } : null)));
}

// 统计剩余箭头数量
export function countArrows(grid: Grid): number {
  let count = 0;
  for (const row of grid) {
    for (const cell of row) {
      if (cell !== null) count++;
    }
  }
  return count;
}

// 判断位于 (row, col) 的箭头能否沿其方向滑出网格
// 规则：从该格到对应边界的所有中间格必须为空
export function canExit(grid: Grid, row: number, col: number): boolean {
  const cell = grid[row]?.[col];
  if (!cell) return false;
  const N = grid.length;
  const dir = cell.dir;

  switch (dir) {
    case 'up':
      // 检查上方所有格子（row-1 到 0）是否为空
      for (let r = row - 1; r >= 0; r--) {
        if (grid[r][col] !== null) return false;
      }
      return true;
    case 'down':
      // 检查下方所有格子（row+1 到 N-1）是否为空
      for (let r = row + 1; r < N; r++) {
        if (grid[r][col] !== null) return false;
      }
      return true;
    case 'left':
      // 检查左侧所有格子（col-1 到 0）是否为空
      for (let c = col - 1; c >= 0; c--) {
        if (grid[row][c] !== null) return false;
      }
      return true;
    case 'right':
      // 检查右侧所有格子（col+1 到 N-1）是否为空
      for (let c = col + 1; c < N; c++) {
        if (grid[row][c] !== null) return false;
      }
      return true;
    default:
      return false;
  }
}

// 移除指定位置的箭头，返回新网格
export function removeArrow(grid: Grid, row: number, col: number): Grid {
  const newGrid = cloneGrid(grid);
  newGrid[row][col] = null;
  return newGrid;
}

// 检查是否胜利（网格为空，所有箭头已退出）
export function checkWin(grid: Grid): boolean {
  return grid.every(row => row.every(cell => cell === null));
}

// 检查是否卡住（没有任何箭头可以退出）
export function isStuck(grid: Grid): boolean {
  const N = grid.length;
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      if (grid[r][c] !== null && canExit(grid, r, c)) {
        return false;
      }
    }
  }
  return true;
}

// 获取箭头滑出方向上的位移距离（rpx），用于动画
export function getSlideDistance(
  size: number,
  row: number,
  col: number,
  dir: Direction,
  cellSize: number
): { dx: number; dy: number } {
  switch (dir) {
    case 'up':
      return { dx: 0, dy: -(row + 1) * cellSize };
    case 'down':
      return { dx: 0, dy: (size - row) * cellSize };
    case 'left':
      return { dx: -(col + 1) * cellSize, dy: 0 };
    case 'right':
      return { dx: (size - col) * cellSize, dy: 0 };
    default:
      return { dx: 0, dy: 0 };
  }
}
