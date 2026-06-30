import { EnemyConfig } from '../../types';

export const BasicEnemy: EnemyConfig = {
  id: 'basic',
  name: '游魂',
  emoji: '👻',
  health: 55,
  speed: 1,
  reward: 12,
  damage: 1,
};

export const FastEnemy: EnemyConfig = {
  id: 'fast',
  name: '怨灵',
  emoji: '🦇',
  health: 35,
  speed: 2.2,
  reward: 18,
  damage: 1,
  special: '快速',
};

export const TankEnemy: EnemyConfig = {
  id: 'tank',
  name: '石傀',
  emoji: '🗿',
  health: 220,
  speed: 0.45,
  reward: 35,
  damage: 3,
  special: '高血',
};

export const FlyingEnemy: EnemyConfig = {
  id: 'flying',
  name: '飞尸',
  emoji: '💀',
  health: 45,
  speed: 1.6,
  reward: 22,
  damage: 2,
  special: '飞行',
};

export const BossEnemy: EnemyConfig = {
  id: 'boss',
  name: '鬼王',
  emoji: '👹',
  health: 550,
  speed: 0.35,
  reward: 120,
  damage: 8,
  special: 'Boss',
};

export const ENEMY_TYPES: EnemyConfig[] = [
  BasicEnemy,
  FastEnemy,
  TankEnemy,
  FlyingEnemy,
  BossEnemy,
];

export const getEnemyType = (id: string): EnemyConfig | undefined =>
  ENEMY_TYPES.find((e) => e.id === id);

export const getScaledEnemy = (
  config: EnemyConfig,
  levelId: number,
  waveIndex: number
): EnemyConfig => {
  const healthMul = 1 + (levelId - 1) * 0.12 + waveIndex * 0.06;
  const speedMul = 1 + (levelId - 1) * 0.03;
  const rewardMul = 1 + (levelId - 1) * 0.08;
  return {
    ...config,
    health: Math.floor(config.health * healthMul),
    speed: config.speed * speedMul,
    reward: Math.floor(config.reward * rewardMul),
  };
};
