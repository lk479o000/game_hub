// ============================================
// 颜色分类（Water Sort Puzzle）- 关卡配置
// ============================================

export interface LevelConfig {
  id: number;
  name: string;
  tubeCount: number;      // 总试管数（含2个空试管）
  colors: number;         // 颜色种类数
  tubeCapacity: number;   // 每个试管容量
  description: string;
}

// 颜色定义
export const COLOR_MAP: Record<number, { color: string; name: string }> = {
  1:  { color: '#EF5350', name: '红色' },
  2:  { color: '#42A5F5', name: '蓝色' },
  3:  { color: '#66BB6A', name: '绿色' },
  4:  { color: '#FFA726', name: '橙色' },
  5:  { color: '#AB47BC', name: '紫色' },
  6:  { color: '#FFEE58', name: '黄色' },
  7:  { color: '#26C6DA', name: '青色' },
  8:  { color: '#EC407A', name: '粉色' },
  9:  { color: '#8D6E63', name: '棕色' },
  10: { color: '#78909C', name: '灰色' },
  11: { color: '#FF7043', name: '深橙' },
  12: { color: '#5C6BC0', name: '靛蓝' },
};

// 关卡配置
export const LEVELS: LevelConfig[] = [
  {
    id: 1,
    name: '入门',
    tubeCount: 5,    // 3色 + 2空
    colors: 3,
    tubeCapacity: 4,
    description: '3种颜色，轻松上手',
  },
  {
    id: 2,
    name: '初级',
    tubeCount: 7,    // 5色 + 2空
    colors: 5,
    tubeCapacity: 4,
    description: '5种颜色，需要思考',
  },
  {
    id: 3,
    name: '中级',
    tubeCount: 9,    // 7色 + 2空
    colors: 7,
    tubeCapacity: 4,
    description: '7种颜色，考验逻辑',
  },
  {
    id: 4,
    name: '高级',
    tubeCount: 11,   // 9色 + 2空
    colors: 9,
    tubeCapacity: 4,
    description: '9种颜色，烧脑挑战',
  },
  {
    id: 5,
    name: '大师',
    tubeCount: 14,   // 12色 + 2空
    colors: 12,
    tubeCapacity: 4,
    description: '12种颜色，终极考验',
  },
];

// 常量
export const TUBE_WIDTH = 100;    // rpx 试管宽度
export const TUBE_HEIGHT = 280;   // rpx 试管高度
export const LIQUID_HEIGHT = 60;  // rpx 每层液体高度
export const TUBE_GAP = 16;      // rpx 试管间距
