import { MapConfig, WaveConfig } from '../../types';

const p = (x: number, y: number) => ({ x, y });

const level1Waves: WaveConfig[] = [
  { enemies: [{ type: 'basic', count: 6, spawnInterval: 1.4, spawnDelay: 0 }], bonusGold: 30 },
  { enemies: [{ type: 'basic', count: 10, spawnInterval: 1.1, spawnDelay: 0 }], bonusGold: 40 },
  { enemies: [{ type: 'basic', count: 8, spawnInterval: 1, spawnDelay: 0 }, { type: 'fast', count: 4, spawnInterval: 1.8, spawnDelay: 4 }], bonusGold: 50 },
  { enemies: [{ type: 'fast', count: 12, spawnInterval: 0.75, spawnDelay: 0 }], bonusGold: 55 },
  { enemies: [{ type: 'basic', count: 10, spawnInterval: 0.9, spawnDelay: 0 }, { type: 'tank', count: 2, spawnInterval: 2.5, spawnDelay: 6 }, { type: 'boss', count: 1, spawnInterval: 0, spawnDelay: 12 }], bonusGold: 80 },
];

const level2Waves: WaveConfig[] = [
  { enemies: [{ type: 'basic', count: 10, spawnInterval: 1.1, spawnDelay: 0 }], bonusGold: 35 },
  { enemies: [{ type: 'fast', count: 8, spawnInterval: 0.9, spawnDelay: 0 }], bonusGold: 45 },
  { enemies: [{ type: 'basic', count: 12, spawnInterval: 0.8, spawnDelay: 0 }, { type: 'tank', count: 3, spawnInterval: 2.2, spawnDelay: 5 }], bonusGold: 55 },
  { enemies: [{ type: 'fast', count: 14, spawnInterval: 0.65, spawnDelay: 0 }, { type: 'flying', count: 5, spawnInterval: 1.5, spawnDelay: 4 }], bonusGold: 60 },
  { enemies: [{ type: 'tank', count: 5, spawnInterval: 1.8, spawnDelay: 0 }, { type: 'boss', count: 2, spawnInterval: 4, spawnDelay: 8 }], bonusGold: 90 },
];

const level3Waves: WaveConfig[] = [
  { enemies: [{ type: 'basic', count: 14, spawnInterval: 0.9, spawnDelay: 0 }, { type: 'fast', count: 5, spawnInterval: 1.2, spawnDelay: 3 }], bonusGold: 40 },
  { enemies: [{ type: 'tank', count: 4, spawnInterval: 1.8, spawnDelay: 0 }, { type: 'flying', count: 6, spawnInterval: 1.3, spawnDelay: 4 }], bonusGold: 50 },
  { enemies: [{ type: 'fast', count: 18, spawnInterval: 0.55, spawnDelay: 0 }], bonusGold: 55 },
  { enemies: [{ type: 'tank', count: 6, spawnInterval: 1.5, spawnDelay: 0 }, { type: 'flying', count: 10, spawnInterval: 1, spawnDelay: 5 }], bonusGold: 65 },
  { enemies: [{ type: 'boss', count: 2, spawnInterval: 3.5, spawnDelay: 0 }, { type: 'basic', count: 22, spawnInterval: 0.4, spawnDelay: 6 }], bonusGold: 100 },
];

const level4Waves: WaveConfig[] = [
  { enemies: [{ type: 'fast', count: 22, spawnInterval: 0.45, spawnDelay: 0 }], bonusGold: 45 },
  { enemies: [{ type: 'tank', count: 8, spawnInterval: 1.4, spawnDelay: 0 }, { type: 'flying', count: 10, spawnInterval: 0.9, spawnDelay: 4 }], bonusGold: 55 },
  { enemies: [{ type: 'basic', count: 28, spawnInterval: 0.35, spawnDelay: 0 }, { type: 'tank', count: 5, spawnInterval: 1.8, spawnDelay: 6 }], bonusGold: 60 },
  { enemies: [{ type: 'fast', count: 20, spawnInterval: 0.5, spawnDelay: 0 }, { type: 'flying', count: 14, spawnInterval: 0.7, spawnDelay: 5 }], bonusGold: 70 },
  { enemies: [{ type: 'boss', count: 3, spawnInterval: 2.8, spawnDelay: 0 }, { type: 'tank', count: 10, spawnInterval: 0.9, spawnDelay: 8 }], bonusGold: 110 },
];

const level5Waves: WaveConfig[] = [
  { enemies: [{ type: 'basic', count: 32, spawnInterval: 0.35, spawnDelay: 0 }, { type: 'fast', count: 16, spawnInterval: 0.5, spawnDelay: 4 }], bonusGold: 50 },
  { enemies: [{ type: 'tank', count: 12, spawnInterval: 0.9, spawnDelay: 0 }, { type: 'flying', count: 16, spawnInterval: 0.55, spawnDelay: 5 }], bonusGold: 65 },
  { enemies: [{ type: 'fast', count: 28, spawnInterval: 0.35, spawnDelay: 0 }, { type: 'tank', count: 8, spawnInterval: 1.3, spawnDelay: 6 }], bonusGold: 75 },
  { enemies: [{ type: 'flying', count: 22, spawnInterval: 0.45, spawnDelay: 0 }, { type: 'basic', count: 35, spawnInterval: 0.28, spawnDelay: 4 }], bonusGold: 85 },
  { enemies: [{ type: 'boss', count: 4, spawnInterval: 2.2, spawnDelay: 0 }, { type: 'tank', count: 14, spawnInterval: 0.75, spawnDelay: 6 }, { type: 'fast', count: 30, spawnInterval: 0.25, spawnDelay: 10 }], bonusGold: 130 },
];

export const LEVELS: MapConfig[] = [
  {
    id: 1,
    name: '古墟入口',
    chapter: '练气期',
    description: '阴风阵阵，游魂初现',
    gridSize: { rows: 8, cols: 8 },
    path: [p(0, 3), p(2, 3), p(2, 1), p(5, 1), p(5, 5), p(7, 5)],
    buildableTiles: [p(1, 2), p(1, 4), p(3, 2), p(3, 4), p(4, 2), p(4, 4), p(6, 4), p(6, 6)],
    startSpawn: p(0, 3),
    basePosition: p(7, 5),
    waves: level1Waves,
    initialGold: 180,
    starThresholds: { threeStars: 0, twoStars: 5, oneStar: 19 },
  },
  {
    id: 2,
    name: '阴巷迷途',
    chapter: '练气期',
    description: '怨灵出没，小心快攻',
    gridSize: { rows: 8, cols: 8 },
    path: [p(0, 2), p(3, 2), p(3, 6), p(6, 6), p(6, 2), p(7, 2)],
    buildableTiles: [p(1, 1), p(1, 3), p(2, 1), p(2, 3), p(4, 5), p(4, 7), p(5, 5), p(5, 7)],
    startSpawn: p(0, 2),
    basePosition: p(7, 2),
    waves: level2Waves,
    initialGold: 200,
    starThresholds: { threeStars: 0, twoStars: 8, oneStar: 19 },
  },
  {
    id: 3,
    name: '法阵残迹',
    chapter: '筑基期',
    description: '残存法阵可增幅塔力',
    gridSize: { rows: 10, cols: 10 },
    path: [p(0, 4), p(2, 4), p(2, 1), p(4, 1), p(4, 8), p(6, 8), p(6, 4), p(9, 4)],
    buildableTiles: [p(1, 3), p(1, 5), p(3, 2), p(3, 0), p(3, 7), p(3, 9), p(5, 7), p(5, 3), p(7, 5), p(7, 3)],
    gateTiles: [{ position: p(3, 2), multiplier: 1.5 }, { position: p(5, 3), multiplier: 2 }],
    startSpawn: p(0, 4),
    basePosition: p(9, 4),
    waves: level3Waves,
    initialGold: 220,
    starThresholds: { threeStars: 0, twoStars: 10, oneStar: 19 },
  },
  {
    id: 4,
    name: '鬼市外围',
    chapter: '筑基期',
    description: '飞尸群袭，双线压力',
    gridSize: { rows: 10, cols: 10 },
    path: [p(0, 1), p(1, 1), p(1, 8), p(4, 8), p(4, 1), p(7, 1), p(7, 8), p(9, 8)],
    buildableTiles: [p(0, 0), p(0, 2), p(2, 0), p(2, 2), p(3, 0), p(3, 2), p(5, 0), p(5, 2), p(6, 0), p(6, 2), p(8, 0), p(8, 2)],
    gateTiles: [{ position: p(2, 0), multiplier: 1.8 }],
    startSpawn: p(0, 1),
    basePosition: p(9, 8),
    waves: level4Waves,
    initialGold: 240,
    starThresholds: { threeStars: 0, twoStars: 12, oneStar: 19 },
  },
  {
    id: 5,
    name: '鬼王殿',
    chapter: '筑基期',
    description: '终极试炼，鬼王降临',
    gridSize: { rows: 12, cols: 12 },
    path: [p(0, 5), p(3, 5), p(3, 2), p(6, 2), p(6, 9), p(9, 9), p(9, 5), p(11, 5)],
    buildableTiles: [p(1, 4), p(1, 6), p(2, 3), p(2, 1), p(4, 3), p(4, 1), p(5, 4), p(5, 6), p(7, 8), p(7, 10), p(10, 4), p(10, 6)],
    gateTiles: [{ position: p(4, 3), multiplier: 2 }, { position: p(5, 6), multiplier: 1.5 }],
    startSpawn: p(0, 5),
    basePosition: p(11, 5),
    waves: level5Waves,
    initialGold: 260,
    starThresholds: { threeStars: 0, twoStars: 15, oneStar: 19 },
  },
];

export const getLevelConfig = (id: number): MapConfig | undefined =>
  LEVELS.find((l) => l.id === id);

export const getTotalLevels = (): number => LEVELS.length;

export const getChapterLevels = (chapter: string) =>
  LEVELS.filter((l) => l.chapter === chapter);

export const CHAPTERS = ['练气期', '筑基期'];
