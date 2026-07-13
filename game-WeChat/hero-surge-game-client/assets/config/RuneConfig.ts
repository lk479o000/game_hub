export type RuneKey =
  | 'rune_crit_dmg' | 'rune_lifesteal' | 'rune_pierce' | 'rune_bullet'
  | 'rune_fire_rate' | 'rune_move_speed' | 'rune_gold' | 'rune_xp'
  | 'rune_start_shield' | 'rune_element_dmg'

export interface RuneDef {
  key: RuneKey
  label: string
  description: string
  icon: string
  maxLevel: number
  baseCost: number
  costPerLevel: number
  effect: {
    critDamage?: number
    lifeSteal?: number
    pierce?: number
    bullet?: number
    fireRate?: number
    moveSpeed?: number
    goldMult?: number
    xpMult?: number
    startShield?: number
    elementDmg?: number
  }
}

export function getRuneBonus(key: RuneKey, level: number): number {
  const base = RuneConfig.RUNES[key]?.effect
  if (!base) return 0
  const entry = Object.entries(base)[0]
  if (!entry) return 0
  return (entry[1] as number) * level
}

export class RuneConfig {
  static readonly MAX_LEVEL = 5

  static readonly RUNES: Record<RuneKey, RuneDef> = {
    rune_crit_dmg: {
      key: 'rune_crit_dmg', label: '暴伤符文', description: '暴击伤害 +15%/级', icon: '💥',
      maxLevel: 5, baseCost: 200, costPerLevel: 150,
      effect: { critDamage: 15 },
    },
    rune_lifesteal: {
      key: 'rune_lifesteal', label: '吸血符文', description: '生命偷取 +3%/级', icon: '🩸',
      maxLevel: 5, baseCost: 200, costPerLevel: 150,
      effect: { lifeSteal: 3 },
    },
    rune_pierce: {
      key: 'rune_pierce', label: '穿透符文', description: '穿透 +1/级', icon: '➡',
      maxLevel: 3, baseCost: 300, costPerLevel: 200,
      effect: { pierce: 1 },
    },
    rune_bullet: {
      key: 'rune_bullet', label: '弹道符文', description: '弹道 +1/级', icon: '🔱',
      maxLevel: 3, baseCost: 400, costPerLevel: 300,
      effect: { bullet: 1 },
    },
    rune_fire_rate: {
      key: 'rune_fire_rate', label: '射速符文', description: '射速 +8%/级', icon: '⚡',
      maxLevel: 5, baseCost: 200, costPerLevel: 150,
      effect: { fireRate: 8 },
    },
    rune_move_speed: {
      key: 'rune_move_speed', label: '移速符文', description: '移速 +6%/级', icon: '💨',
      maxLevel: 5, baseCost: 150, costPerLevel: 100,
      effect: { moveSpeed: 6 },
    },
    rune_gold: {
      key: 'rune_gold', label: '金币符文', description: '金币获得 +20%/级', icon: '💰',
      maxLevel: 5, baseCost: 150, costPerLevel: 100,
      effect: { goldMult: 20 },
    },
    rune_xp: {
      key: 'rune_xp', label: '经验符文', description: '经验获得 +15%/级', icon: '📖',
      maxLevel: 5, baseCost: 150, costPerLevel: 100,
      effect: { xpMult: 15 },
    },
    rune_start_shield: {
      key: 'rune_start_shield', label: '护盾符文', description: '开局护盾 +1/级', icon: '🛡',
      maxLevel: 3, baseCost: 300, costPerLevel: 200,
      effect: { startShield: 1 },
    },
    rune_element_dmg: {
      key: 'rune_element_dmg', label: '元素符文', description: '元素伤害 +10%/级', icon: '✨',
      maxLevel: 5, baseCost: 250, costPerLevel: 180,
      effect: { elementDmg: 10 },
    },
  }

  static getCost(runeKey: RuneKey, level: number): number {
    const def = RuneConfig.RUNES[runeKey]
    if (!def) return 99999
    return def.baseCost + def.costPerLevel * level
  }
}
