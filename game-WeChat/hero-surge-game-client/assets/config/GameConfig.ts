export const GAME_CONFIG = {
  DESIGN_WIDTH: 750,
  DESIGN_HEIGHT: 1334,
  FIT_HEIGHT: true,
  HERO_Y_RATIO: 0.1, // 距底部 ≈ 1334 × 0.1 = 133px
  HERO_BOUNDARY_PADDING: 20,

  HERO_DEFAULT_ATTACK: 15,
  HERO_DEFAULT_HP: 100,
  HERO_MOVE_SPEED: 400,
  HERO_SHOOT_INTERVAL: 0.3,
  HERO_SIZE: { width: 80, height: 80 },

  BULLET_SPEED: 800,
  BULLET_SIZE: { width: 20, height: 20 },

  ENEMY_BASE_SPEED: 80,
  ENEMY_SPAWN_MARGIN: 50,

  HIT_TIER_COUNT: 15,
  DEFENSE_CONSTANT: 100,
  BOSS_HIT_MULTIPLIER: 3,

  CRIT_BASE_RATE: 0.05,
  CRIT_BASE_DAMAGE: 1.5,
  CRIT_RATE_CAP: 0.6,

  SOFT_CAP_ATTACK: 200,
  SOFT_CAP_DEFENSE: 100,
  SOFT_CAP_CRIT: 30,

  GOLD_BASE_DROP: 5,
  DIAMOND_BASE_DROP: 0.5,

  MAX_SHIELD: 3,
  SHIELD_REGEN_COOLDOWN: 5,
  HEAL_PERCENT: 0.25,

  COMPANION_LIMIT: 1,
  MAX_BULLET_COUNT: 20,
  MAX_ACTIVE_BULLETS: 200,
  MAX_ENEMIES: 50,

  ENEMY_DAMAGE_INTERVAL: 0.5,
  HERO_INVINCIBLE_DURATION: 0.5,
  HERO_DAMAGE_RANGE: 50,

  DROP_CHANCE: 0.3,
  GOLD_DROP_AMOUNT: 3,
  HEAL_DROP_AMOUNT: 0.1,
  CHEST_DROP_CHANCE: 0.05,
  CHEST_SPAWN_INTERVAL: 30,
  PICKUP_SPEED: 120,
  PICKUP_MAGNET_RANGE: 80,
  PICKUP_MAGNET_SPEED: 400,
  PICKUP_LIFETIME: 8,
}

export type Difficulty = 'normal' | 'hard' | 'hell'

export const DIFFICULTY_CONFIG: Record<Difficulty, {
  label: string; enemyHpMult: number; enemyDmgMult: number; enemySpeedMult: number;
  waveCountMult: number; rewardMult: number; speedBonusTimeMult: number;
  color: { r: number; g: number; b: number }
}> = {
  normal: { label: '普通', enemyHpMult: 1, enemyDmgMult: 1, enemySpeedMult: 1, waveCountMult: 1, rewardMult: 1, speedBonusTimeMult: 1, color: { r: 100, g: 200, b: 100 } },
  hard:   { label: '困难', enemyHpMult: 1.4, enemyDmgMult: 1.3, enemySpeedMult: 1.2, waveCountMult: 1.2, rewardMult: 1.5, speedBonusTimeMult: 0.85, color: { r: 255, g: 180, b: 80 } },
  hell:   { label: '地狱', enemyHpMult: 2, enemyDmgMult: 1.8, enemySpeedMult: 1.4, waveCountMult: 1.4, rewardMult: 2.5, speedBonusTimeMult: 0.7, color: { r: 255, g: 60, b: 60 } },
}

export type ElementType = 'none' | 'fire' | 'ice' | 'shadow' | 'thunder' | 'water' | 'light'

export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary'

export const RARITY_CONFIG: Record<ItemRarity, {
  label: string; mult: number; weight: number; color: { r: number; g: number; b: number }
}> = {
  common:    { label: '普通', color: { r: 200, g: 200, b: 200 }, mult: 1.0, weight: 50 },
  uncommon:  { label: '优秀', color: { r: 80, g: 220, b: 80 },  mult: 1.5, weight: 25 },
  rare:      { label: '稀有', color: { r: 80, g: 180, b: 255 }, mult: 2.0, weight: 14 },
  epic:      { label: '史诗', color: { r: 200, g: 130, b: 255 }, mult: 2.8, weight: 8 },
  legendary: { label: '传说', color: { r: 255, g: 215, b: 0 },   mult: 4.0, weight: 3 },
}

export function rollRarity(): ItemRarity {
  const totalWeight = Object.values(RARITY_CONFIG).reduce((s, c) => s + c.weight, 0)
  let roll = Math.random() * totalWeight
  for (const [key, cfg] of Object.entries(RARITY_CONFIG)) {
    roll -= cfg.weight
    if (roll <= 0) return key as ItemRarity
  }
  return 'common'
}

export type ItemType =
  | 'bullet_add' | 'hero_upgrade' | 'pierce_add' | 'shield_add'
  | 'heal' | 'fire_rate_up' | 'range_expand'
  | 'split_shot' | 'explode_shot' | 'chain_lightning'
  | 'crit_rate_up' | 'gold_boost' | 'diamond_rate_up'
  | 'corrosion' | 'slow_debuff'
  | 'fire_shot' | 'ice_shot' | 'shadow_shot'
  | 'thunder_shot' | 'water_shot' | 'light_shot'
  | 'summon_drone' | 'summon_turret' | 'summon_shieldbot'
  | 'summon_swordsman' | 'summon_archer' | 'summon_mage'
  | 'skill_ultimate' | 'skill_shield' | 'skill_time_slow'
  | 'life_steal' | 'thorns'
  | 'homing' | 'regen' | 'magnet_up' | 'xp_boost'
  | 'weapon_rapid_gun' | 'weapon_cannon' | 'weapon_shotgun'
  | 'weapon_lance' | 'weapon_wand'

export const ELEMENT_MULTIPLIERS: Record<ElementType, Record<ElementType, number>> = {
  none:     { none: 1, fire: 1, ice: 1, shadow: 1, thunder: 1, water: 1, light: 1 },
  fire:     { none: 1, fire: 1, ice: 1.5, shadow: 1, thunder: 1, water: 0.5, light: 1 },
  ice:      { none: 1, fire: 1.5, ice: 1, shadow: 1, thunder: 1, water: 1, light: 1 },
  shadow:   { none: 1, fire: 1, ice: 1, shadow: 0.5, thunder: 1, water: 1, light: 1.5 },
  thunder:  { none: 0.5, fire: 1, ice: 1, shadow: 1, thunder: 1, water: 1.5, light: 1 },
  water:    { none: 1, fire: 1.5, ice: 1, shadow: 1, thunder: 0.5, water: 1, light: 1 },
  light:    { none: 1, fire: 1, ice: 1, shadow: 1.5, thunder: 1, water: 1, light: 1 },
}
