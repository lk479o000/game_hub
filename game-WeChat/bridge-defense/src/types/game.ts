export type GameStatus = 'idle' | 'playing' | 'paused' | 'pickup' | 'won' | 'lost';

export interface Point {
  x: number;
  y: number;
}

export interface PlayerStats {
  squadCount: number;
  attackSpeed: number;
  bulletDamage: number;
  bridgeHp: number;
  bridgeMaxHp: number;
}

export interface LevelConfig {
  levelId: number;
  name: string;
  scrollDistance: number;
  scrollSpeed: number;
  chestHpBase: number;
  enemyHp: number;
  enemyDamage: number;
  enemySpeed: number;
  segments: LevelSegment[];
}

export interface LevelSegment {
  at: number;
  chests?: ChestSpawn[];
  gates?: GateSpawn[];
  enemies?: EnemySpawn[];
}

export interface ChestSpawn {
  offsetY: number;
  hp: number;
  lootId?: string;
}

export interface GateSpawn {
  offsetY: number;
  stat: GateStat;
  op: GateOp;
  value: number;
  label: string;
}

export interface EnemySpawn {
  offsetY: number;
  count: number;
  hp?: number;
}

export type GateStat = 'attackSpeed' | 'bulletDamage' | 'squadCount';
export type GateOp = 'multiply' | 'divide' | 'add' | 'subtract';

export interface LootItem {
  id: string;
  name: string;
  icon: string;
  description: string;
  apply: (stats: PlayerStats) => PlayerStats;
}

export interface Chest {
  id: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  width: number;
  height: number;
  lootId: string;
  alive: boolean;
}

export interface Gate {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  stat: GateStat;
  op: GateOp;
  value: number;
  label: string;
  triggered: boolean;
  isGood: boolean;
}

export interface Enemy {
  id: string;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  alive: boolean;
  wobble: number;
}

export interface Bullet {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  alive: boolean;
  radius: number;
}

export interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  vy: number;
}

export interface StageProgress {
  cleared: boolean;
  stars: number;
  bestScore: number;
}
