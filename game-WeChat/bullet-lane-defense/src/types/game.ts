export type GameStatus = 'idle' | 'playing' | 'paused' | 'intermission' | 'won' | 'lost';

export type EnemyKind = 'normal' | 'elite' | 'miniBoss' | 'bigBoss';

export type BonusType = 'attack' | 'fireRate' | 'critChance' | 'critDamage' | 'pierce';

export type MovingType = 'character' | 'bullet';

export type FloatType = 'hit' | 'crit' | 'kill' | 'reveal' | 'penalty' | 'bonus' | 'base' | 'item';

export interface FloatText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
  size: number;
  type: FloatType;
}

export interface BarrierDef {
  yRatio: number;
  left: number;
  right: number;
}

export interface StaticLaneDef {
  count: number;
  hpMin: number;
  hpMax: number;
}

export interface MovingDemandDef {
  min: number;
  max: number;
  every: number;
  rareDouble: boolean;
}

export interface LevelDef {
  id: number;
  name: string;
  waves: number;
  enemySpeed: number;
  hpBase: number;
  hpGrowth: number;
  barriers: BarrierDef[];
  left: StaticLaneDef;
  right: StaticLaneDef;
  moving: MovingDemandDef;
}

export interface HudState {
  status: GameStatus;
  wave: number;
  totalWaves: number;
  baseHp: number;
  maxBaseHp: number;
  kills: number;
  chars: number;
  bullets: number;
  attack: number;
  critChance: number;
  pierce: number;
  fireInterval: number;
  timeSec: number;
  gold: number;
  speed: number;
}

export interface RunResult {
  won: boolean;
  levelId: number;
  kills: number;
  gold: number;
  timeSec: number;
  baseHp: number;
  wave: number;
  totalWaves: number;
}
