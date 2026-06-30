// ============================================
// 关卡配置 - M7增强版
// ============================================

import { StageConfig, WaveConfig, SpawnConfig } from '../types/game';

const createWaves = (chapterId: number, stageIndex: number): WaveConfig[] => {
  const waveCount = 5 + Math.floor(stageIndex / 4);
  const waves: WaveConfig[] = [];

  for (let i = 0; i < waveCount; i++) {
    const isBossWave = i === waveCount - 1;
    const isMiniBoss = i === waveCount - 2;

    if (isBossWave) {
      const bossIds = ['boss_ancient_tree', 'boss_iron_giant', 'boss_mutant_0', 'boss_flame_lord', 'boss_void', 'boss_ice_queen', 'boss_shadow_king'];
      waves.push({
        waveIndex: i,
        duration: 30,
        isBossWave: true,
        bossId: bossIds[chapterId - 1] || bossIds[0],
        spawns: [
          { enemyType: 'zombie', count: 3 + chapterId, spawnInterval: 1, spawnDelay: 0, spawnArea: 'all' },
        ],
      });
    } else if (isMiniBoss) {
      waves.push({
        waveIndex: i,
        duration: 20,
        isBossWave: false,
        spawns: [
          { enemyType: 'zombie', count: 5 + chapterId * 2, spawnInterval: 0.8, spawnDelay: 0, spawnArea: 'all' },
          { enemyType: 'golem', count: 1 + Math.floor(chapterId / 2), spawnInterval: 3, spawnDelay: 2, spawnArea: 'all' },
        ],
      });
    } else {
      const baseTypes: SpawnConfig[] = [
        { enemyType: 'zombie', count: 3 + chapterId + i, spawnInterval: 1.2, spawnDelay: i * 0.5, spawnArea: 'all' },
        { enemyType: 'bat', count: 2 + i, spawnInterval: 1, spawnDelay: i * 0.5 + 0.3, spawnArea: 'all' },
      ];

      if (chapterId >= 1 && i >= 1) {
        baseTypes.push({ enemyType: 'skeleton_archer', count: 2 + Math.floor(i / 2), spawnInterval: 1.5, spawnDelay: i * 0.5 + 1, spawnArea: 'all' });
      }
      if (chapterId >= 2 && i >= 2) {
        baseTypes.push({ enemyType: 'bomber', count: 1 + Math.floor(i / 3), spawnInterval: 2, spawnDelay: i * 0.5 + 2, spawnArea: 'all' });
      }
      if (chapterId >= 3 && i >= 3) {
        baseTypes.push({ enemyType: 'necromancer', count: 1, spawnInterval: 4, spawnDelay: i * 0.5 + 3, spawnArea: 'all' });
      }
      // M7: New enemy types
      if (chapterId >= 2 && i >= 1) {
        baseTypes.push({ enemyType: 'phantom', count: 1 + Math.floor(i / 2), spawnInterval: 2, spawnDelay: i * 0.5 + 1, spawnArea: 'all' });
      }
      if (chapterId >= 3 && i >= 2) {
        baseTypes.push({ enemyType: 'spider', count: 2 + Math.floor(i / 2), spawnInterval: 1.5, spawnDelay: i * 0.5 + 1.5, spawnArea: 'all' });
      }
      if (chapterId >= 4 && i >= 2) {
        baseTypes.push({ enemyType: 'shadow', count: 1, spawnInterval: 3, spawnDelay: i * 0.5 + 2, spawnArea: 'all' });
      }
      if (chapterId >= 5 && i >= 3) {
        baseTypes.push({ enemyType: 'mage', count: 1 + Math.floor(i / 3), spawnInterval: 2, spawnDelay: i * 0.5 + 2, spawnArea: 'all' });
      }
      if (chapterId >= 6 && i >= 1) {
        baseTypes.push({ enemyType: 'gargoyle', count: 1, spawnInterval: 4, spawnDelay: i * 0.5 + 2, spawnArea: 'all' });
        baseTypes.push({ enemyType: 'vampire', count: 1 + Math.floor(i / 2), spawnInterval: 2, spawnDelay: i * 0.5 + 1, spawnArea: 'all' });
      }

      waves.push({
        waveIndex: i,
        duration: 15 + i * 2,
        isBossWave: false,
        spawns: baseTypes,
      });
    }
  }

  return waves;
};

export const CHAPTER_STAGES: StageConfig[] = [];

const CHAPTER_NAMES: Record<number, string> = {
  1: '森林',
  2: '废墟',
  3: '实验室',
  4: '地狱',
  5: '太空',
  6: '虚空',
};

for (let ch = 1; ch <= 6; ch++) {
  const themes: Record<number, string> = { 1: 'forest', 2: 'ruins', 3: 'lab', 4: 'hell', 5: 'space', 6: 'void' };
  for (let st = 1; st <= 20; st++) {
    const stageId = `${ch}-${String(st).padStart(2, '0')}`;
    CHAPTER_STAGES.push({
      stageId,
      chapterId: ch,
      stageIndex: st,
      name: `${CHAPTER_NAMES[ch]} ${st}`,
      mapTheme: themes[ch] || 'forest',
      mapSize: { width: 750, height: 1334 },
      obstacles: [],
      waves: createWaves(ch, st),
      rewards: {
        firstClear: [{ itemId: 'gold', quantity: 100 + ch * 50, probability: 1 }],
        normalDrop: [{ itemId: 'gold', quantity: 20 + ch * 10, probability: 0.5 }],
      },
      difficulty: ch * 2 + Math.floor(st / 5),
      recommendedPower: ch * 100 + st * 20,
    });
  }
}

export const ENDLESS_STAGE: StageConfig = {
  stageId: 'endless',
  chapterId: 0,
  stageIndex: 0,
  name: '无尽挑战',
  mapTheme: 'void',
  mapSize: { width: 750, height: 1334 },
  obstacles: [],
  waves: createWaves(3, 10),
  rewards: {
    firstClear: [{ itemId: 'gold', quantity: 100, probability: 1 }],
    normalDrop: [{ itemId: 'gold', quantity: 30, probability: 0.5 }],
  },
  difficulty: 5,
  recommendedPower: 300,
};

export const generateEndlessWave = (waveNum: number): WaveConfig => {
  const tier = Math.floor(waveNum / 3);
  const types = ['zombie', 'bat', 'skeleton_archer', 'bomber', 'phantom', 'spider', 'shadow', 'mage'];
  const enemyType = types[Math.min(tier, types.length - 1)];
  const isBossWave = waveNum > 0 && waveNum % 5 === 0;

  if (isBossWave) {
    const bossIds = ['boss_ancient_tree', 'boss_iron_giant', 'boss_mutant_0', 'boss_flame_lord', 'boss_void'];
    return {
      waveIndex: waveNum,
      duration: 30,
      isBossWave: true,
      bossId: bossIds[Math.floor(waveNum / 5) % bossIds.length],
      spawns: [{ enemyType: 'zombie', count: 2 + tier, spawnInterval: 1.2, spawnDelay: 0, spawnArea: 'all' }],
    };
  }

  return {
    waveIndex: waveNum,
    duration: 15 + tier * 2,
    isBossWave: false,
    spawns: [
      { enemyType, count: 4 + tier * 2 + waveNum, spawnInterval: 1, spawnDelay: 0, spawnArea: 'all' },
      { enemyType: 'bat', count: 2 + tier, spawnInterval: 0.8, spawnDelay: 1, spawnArea: 'all' },
    ],
  };
};

export const getStageConfig = (stageId: string): StageConfig | undefined => {
  if (stageId === 'endless') return ENDLESS_STAGE;
  return CHAPTER_STAGES.find((s) => s.stageId === stageId);
};

export const getChapterStages = (chapterId: number): StageConfig[] =>
  CHAPTER_STAGES.filter((s) => s.chapterId === chapterId);
