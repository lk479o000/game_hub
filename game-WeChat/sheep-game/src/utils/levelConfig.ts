// ============================================
// 关卡配置 & 道具类型定义
// ============================================

export interface LevelConfig {
  id: number;
  name: string;
  types: number;         // 道具种类数
  groupsPerType: number; // 每种道具的组数（每组3个）
  layers: number;        // 层数
  gridCols: number;      // 底层网格列数
  gridRows: number;      // 底层网格行数
  description: string;
}

export interface ItemType {
  emoji: string;
  name: string;
  color: string;
}

// 道具类型（可爱主题）
export const ITEM_TYPES: ItemType[] = [
  { emoji: '🐑', name: '小羊', color: '#FFF3E0' },
  { emoji: '🌸', name: '樱花', color: '#FCE4EC' },
  { emoji: '🍎', name: '苹果', color: '#FFEBEE' },
  { emoji: '🍊', name: '橘子', color: '#FFF8E1' },
  { emoji: '🌿', name: '小草', color: '#E8F5E9' },
  { emoji: '🍄', name: '蘑菇', color: '#EFEBE9' },
  { emoji: '🦋', name: '蝴蝶', color: '#F3E5F5' },
  { emoji: '🐝', name: '蜜蜂', color: '#FFFDE7' },
  { emoji: '🌻', name: '向日葵', color: '#FFF9C4' },
  { emoji: '🍒', name: '樱桃', color: '#FFCDD2' },
  { emoji: '🍀', name: '四叶草', color: '#C8E6C9' },
  { emoji: '🎀', name: '蝴蝶结', color: '#F8BBD0' },
];

// 关卡配置
export const LEVELS: LevelConfig[] = [
  {
    id: 1,
    name: '初级牧场',
    types: 4,
    groupsPerType: 2,
    layers: 2,
    gridCols: 4,
    gridRows: 4,
    description: '简单热身，轻松上手',
  },
  {
    id: 2,
    name: '中级牧场',
    types: 6,
    groupsPerType: 2,
    layers: 3,
    gridCols: 5,
    gridRows: 5,
    description: '稍有难度，需要策略',
  },
  {
    id: 3,
    name: '高级牧场',
    types: 9,
    groupsPerType: 2,
    layers: 4,
    gridCols: 6,
    gridRows: 6,
    description: '地狱难度，你敢挑战吗',
  },
];

// 常量
export const CELL_SIZE = 100; // rpx，每个格子大小
export const ITEM_SIZE = 86;  // rpx，道具大小
export const MAX_SLOTS = 7;   // 槽位最大数量
