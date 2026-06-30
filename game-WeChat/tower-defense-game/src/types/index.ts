// ============================================
// 阴镇守塔 - 类型定义
// ============================================

export interface Point {
  x: number;
  y: number;
}

export type GameStatus = 'idle' | 'preparing' | 'playing' | 'paused' | 'won' | 'lost';

export type TileType = 'grass' | 'path' | 'water' | 'base' | 'gate';

export interface GridCell {
  type: TileType;
  position: Point;
  buildable: boolean;
  gateMultiplier?: number;
}

export interface MapConfig {
  id: number;
  name: string;
  chapter: string;
  description: string;
  gridSize: { rows: number; cols: number };
  path: Point[];
  buildableTiles: Point[];
  gateTiles?: Array<{ position: Point; multiplier: number }>;
  startSpawn: Point;
  basePosition: Point;
  waves: WaveConfig[];
  initialGold: number;
  starThresholds: {
    threeStars: number;
    twoStars: number;
    oneStar: number;
  };
}

export interface TowerType {
  id: string;
  name: string;
  emoji: string;
  description: string;
  baseCost: number;
  damage: number;
  range: number;
  attackSpeed: number;
  projectileColor: string;
  special?: string;
  upgrades: TowerUpgrade[];
}

export interface TowerUpgrade {
  level: number;
  cost: number;
  damageBonus: number;
  rangeBonus: number;
  speedBonus: number;
  special?: string;
}

export interface Tower {
  id: string;
  type: string;
  position: Point;
  level: number;
  damage: number;
  range: number;
  attackSpeed: number;
  lastAttackTime: number;
  target: string | null;
  gateBonus: number;
}

export interface EnemyConfig {
  id: string;
  name: string;
  emoji: string;
  health: number;
  speed: number;
  reward: number;
  damage: number;
  special?: string;
}

export interface Enemy {
  id: string;
  type: string;
  health: number;
  maxHealth: number;
  speed: number;
  position: Point;
  pathIndex: number;
  pathProgress: number;
  reward: number;
  damage: number;
  effects: StatusEffect[];
  alive: boolean;
}

export interface StatusEffect {
  type: 'slow' | 'burn' | 'stun' | 'freeze';
  value: number;
  duration: number;
}

export interface WaveConfig {
  enemies: SpawnConfig[];
  bonusGold?: number;
}

export interface SpawnConfig {
  type: string;
  count: number;
  spawnInterval: number;
  spawnDelay: number;
}

export interface Projectile {
  id: string;
  x: number;
  y: number;
  tx: number;
  ty: number;
  speed: number;
  damage: number;
  color: string;
  towerId: string;
  targetId: string;
  alive: boolean;
  splash?: number;
  chain?: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  life: number;
  color: string;
}

export interface SkillConfig {
  id: string;
  name: string;
  emoji: string;
  description: string;
  cooldown: number;
  color: string;
}

export interface GameState {
  status: GameStatus;
  currentLevel: number;
  currentWave: number;
  totalWaves: number;
  lives: number;
  maxLives: number;
  gold: number;
  score: number;
  kills: number;
  gameTime: number;
  speed: number;
  isPaused: boolean;
}

export interface ResultData {
  levelId: number;
  result: 'win' | 'lose';
  stars: number;
  score: number;
  gold: number;
  kills: number;
  time: number;
  towersPlaced: number;
}
