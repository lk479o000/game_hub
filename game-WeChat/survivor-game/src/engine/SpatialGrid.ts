// ============================================
// 空间分区 - 加速碰撞检测
// ============================================

import { Point } from '../types/game';

export class SpatialGrid {
  private cellSize: number;
  private grid: Map<string, Set<string>> = new Map();

  constructor(cellSize: number = 64) {
    this.cellSize = cellSize;
  }

  clear() {
    this.grid.clear();
  }

  private getKey(x: number, y: number): string {
    const col = Math.floor(x / this.cellSize);
    const row = Math.floor(y / this.cellSize);
    return `${col},${row}`;
  }

  insert(id: string, pos: Point) {
    const key = this.getKey(pos.x, pos.y);
    if (!this.grid.has(key)) {
      this.grid.set(key, new Set());
    }
    this.grid.get(key)!.add(id);
  }

  remove(id: string, pos: Point) {
    const key = this.getKey(pos.x, pos.y);
    const cell = this.grid.get(key);
    if (cell) {
      cell.delete(id);
      if (cell.size === 0) {
        this.grid.delete(key);
      }
    }
  }

  query(pos: Point, radius: number): string[] {
    const results: string[] = [];
    const minCol = Math.floor((pos.x - radius) / this.cellSize);
    const maxCol = Math.floor((pos.x + radius) / this.cellSize);
    const minRow = Math.floor((pos.y - radius) / this.cellSize);
    const maxRow = Math.floor((pos.y + radius) / this.cellSize);

    for (let col = minCol; col <= maxCol; col++) {
      for (let row = minRow; row <= maxRow; row++) {
        const key = `${col},${row}`;
        const cell = this.grid.get(key);
        if (cell) {
          cell.forEach((id) => results.push(id));
        }
      }
    }

    return results;
  }
}
