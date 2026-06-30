// ============================================
// 箭头解谜（Arrow Path Puzzle）- 关卡配置
// ============================================

export type Direction = 'up' | 'down' | 'left' | 'right';

export interface ArrowCell {
  dir: Direction;
}

export type Grid = (ArrowCell | null)[][];

export interface LevelConfig {
  id: number;
  name: string;
  size: number;        // 网格尺寸 N×N
  arrows: number;      // 箭头数量
  grid: Grid;          // 初始布局
  description: string;
}

// 方向 emoji 映射
export const DIR_EMOJI: Record<Direction, string> = {
  up: '↑',
  down: '↓',
  left: '←',
  right: '→',
};

// 字符 → 方向 解析（用于可读的关卡布局定义）
const CHAR_TO_DIR: Record<string, Direction> = {
  '^': 'up',
  'v': 'down',
  '<': 'left',
  '>': 'right',
};

// 将字符串数组解析为 Grid
// '.' = 空格，'^v<>' = 对应方向箭头，空格作为分隔符会被忽略
function parseLayout(rows: string[]): Grid {
  return rows.map(row =>
    row.split('').filter(ch => ch !== ' ').map(ch => {
      if (ch === '.') return null;
      const dir = CHAR_TO_DIR[ch];
      return dir ? { dir } : null;
    })
  );
}

// 关卡配置
export const LEVELS: LevelConfig[] = [
  {
    id: 1,
    name: '入门',
    size: 5,
    arrows: 3,
    grid: parseLayout([
      '. . . . .',
      '. ^ . > .',
      '. . . . .',
      '. . v . .',
      '. . . . .',
    ]),
    description: '全部朝外，轻松上手',
  },
  {
    id: 2,
    name: '初级',
    size: 5,
    arrows: 5,
    grid: parseLayout([
      '. . . . .',
      '. ^ . . <',
      '. . . . .',
      '. ^ . > .',
      '. . . v .',
    ]),
    description: '部分箭头互相阻挡',
  },
  {
    id: 3,
    name: '中级',
    size: 6,
    arrows: 7,
    grid: parseLayout([
      '. . . v . .',
      '. ^ . . . <',
      '. . . . . .',
      '. ^ . > . .',
      '. . . . . .',
      '. ^ . . v .',
    ]),
    description: '需要特定顺序',
  },
  {
    id: 4,
    name: '高级',
    size: 6,
    arrows: 9,
    grid: parseLayout([
      '. . . v . .',
      '. ^ . . . <',
      '. . . v . .',
      '. ^ . > . .',
      '. . . . . <',
      '. ^ . . v .',
    ]),
    description: '多重连锁依赖',
  },
  {
    id: 5,
    name: '大师',
    size: 7,
    arrows: 12,
    grid: parseLayout([
      '. . . v . . .',
      '. ^ . . . < .',
      '. . . v . . .',
      '. ^ . > . . .',
      '> . . . . v .',
      '. ^ . . . . .',
      '> . . > . > .',
    ]),
    description: '复杂排序谜题',
  },
];

// 常量
export const CELL_SIZE = 96;  // rpx，每个格子大小
export const ARROW_SIZE = 72; // rpx，箭头大小
