// ============================================
// Roguelike 射击生存游戏 - 类型定义
// ============================================

// ========== 基础类型 ==========

export interface Point {
  x: number;
  y: number;
}

export type GameStatus = 'idle' | 'preparing' | 'countdown' | 'playing' | 'paused' | 'levelup' | 'pickup' | 'won' | 'lost';

// ========== 角色相关 ==========

export interface CharacterStats {
  maxHp: number;
  moveSpeed: number;
  attackDamage: number;
  attackSpeed: number;
  critRate: number;
  critDamage: number;
  bulletCount: number;
  bulletSpeed: number;
  armor: number;
}

export interface Player {
  id: string;
  position: Point;
  velocity: Point;
  health: number;
  maxHealth: number;
  stats: CharacterStats;
  exp: number;
  level: number;
  expToNext: number;
  skills: ActiveSkill[];
  shield: number;
  skinId: string;
  effects: StatusEffect[];
  // Weapons
  weapons: Weapon[];
  currentWeaponIndex: number;
}

// ========== 敌人相关 ==========

export type EnemyType = 'normal' | 'fast' | 'tank' | 'ranged' | 'exploder' | 'summoner' | 'splitter' | 'boss';

export interface EnemyConfig {
  id: string;
  name: string;
  type: EnemyType;
  health: number;
  speed: number;
  damage: number;
  reward: number;
  sprite: string;
  description?: string;
  attackRange?: number;
  attackSpeed?: number;
  bulletType?: string;
  explosionRadius?: number;
  explosionDamage?: number;
  summonType?: string;
  summonInterval?: number;
  splitType?: string;
  splitCount?: number;
  phases?: BossPhase[];
}

export interface Enemy {
  id: string;
  configId: string;
  type: EnemyType;
  position: Point;
  velocity: Point;
  health: number;
  maxHealth: number;
  speed: number;
  damage: number;
  reward: number;
  alive: boolean;
  effects: StatusEffect[];
  // AI 状态
  aiState: 'chase' | 'wander' | 'attack' | 'flee';
  aiTimer: number;
  targetPos: Point | null;
}

export interface BossPhase {
  hpThreshold: number;
  pattern: string;
  duration: number;
  summonWave?: string;
}

// ========== 弹幕相关 ==========

export interface Bullet {
  id: string;
  ownerId: string;
  position: Point;
  velocity: Point;
  damage: number;
  pierce: number;
  bounces: number;
  effects: BulletEffect[];
  alive: boolean;
  radius: number;
  hitEnemyIds: string[];
}

export interface BulletEffect {
  type: 'slow' | 'poison' | 'freeze' | 'burn' | 'chain' | 'split';
  value: number;
  duration: number;
}

// ========== 状态效果 ==========

export interface StatusEffect {
  type: 'slow' | 'poison' | 'freeze' | 'burn' | 'stun';
  value: number;
  duration: number;
  startTime: number;
}

// ========== 技能相关 ==========

export interface SkillLevelDesc {
  level: number;
  description: string;
  value: number;
}

export interface SkillConfig {
  id: string;
  name: string;
  description: string;
  icon: string;
  type: 'stat_add' | 'stat_pct' | 'skill' | 'passive';
  stat?: keyof CharacterStats;
  value: number;
  weight: number;
  maxLevel: number;
  levelDescs?: SkillLevelDesc[];
  requires?: string[];
  tags?: string[]; // for synergy detection
}

export interface ActiveSkill {
  skillId: string;
  level: number;
}

// ========== 武器相关 ==========

export interface Weapon {
  configId: string;
  level: number;
  // Override stats from config (modified by skills/upgrades)
  damage: number;
  attackSpeed: number;
  bulletSpeed: number;
  bulletCount: number;
  pierce: number;
  spread: number;
}

// ========== 弹幕效果 ==========

export interface BulletEffect {
  type: 'slow' | 'poison' | 'freeze' | 'burn' | 'chain' | 'split';
  value: number;
  duration: number;
}

// ========== 道具箱相关 ==========

export interface LootBox {
  id: string;
  position: Point;
  type: 'normal' | 'rare' | 'epic' | 'weapon';
  shieldLayers: number;
  shieldHp: number;
  currentShieldHp: number;
  currentLayer: number;
  item: PowerUpConfig;
  weaponDrop?: string; // weapon config ID if type is 'weapon'
  alive: boolean;
}

export interface PowerUpConfig {
  id: string;
  name: string;
  description: string;
  type: 'stat_buff' | 'instant' | 'skill' | 'summon';
  rarity: 'N' | 'R' | 'E' | 'L';
  icon: string;
  statEffect?: {
    stat: keyof CharacterStats;
    value: number;
    isPercentage: boolean;
  };
  instantEffect?: {
    type: string;
    value: number;
  };
  skillEffect?: {
    type: string;
    params: Record<string, number>;
  };
}

// ========== 关卡相关 ==========

export interface StageConfig {
  stageId: string;
  chapterId: number;
  stageIndex: number;
  name: string;
  mapTheme: string;
  mapSize: { width: number; height: number };
  obstacles: Obstacle[];
  waves: WaveConfig[];
  rewards: {
    firstClear: RewardItem[];
    normalDrop: RewardItem[];
  };
  difficulty: number;
  recommendedPower: number;
}

export interface WaveConfig {
  waveIndex: number;
  duration: number;
  spawns: SpawnConfig[];
  isBossWave: boolean;
  bossId?: string;
}

export interface SpawnConfig {
  enemyType: string;
  count: number;
  spawnInterval: number;
  spawnDelay: number;
  spawnArea: 'all' | 'left' | 'right' | 'top' | 'bottom';
}

export interface Obstacle {
  position: Point;
  size: { width: number; height: number };
  type: 'block' | 'breakable';
  health?: number;
}

export interface RewardItem {
  itemId: string;
  quantity: number;
  probability: number;
}

// ========== 皮肤相关 ==========

export type SkinQuality = 'N' | 'R' | 'E' | 'L';

export interface SkinConfig {
  id: string;
  name: string;
  species: 'human' | 'animal' | 'robot' | 'alien' | 'fantasy';
  quality: SkinQuality;
  description: string;
  sprite: string;
  bulletSprite: string;
  deathEffect: string;
  statBonus: Partial<CharacterStats>;
  passive?: {
    type: string;
    value: number;
  };
  source: 'default' | 'drop' | 'shop' | 'event' | 'achievement';
  sourceParam?: any;
}

// ========== 游戏状态 ==========

export interface GameState {
  status: GameStatus;
  currentStage: string;
  currentWave: number;
  totalWaves: number;
  gameTime: number;
  score: number;
  kills: number;
  totalDamage: number;
  speed: number;
  isPaused: boolean;
}
