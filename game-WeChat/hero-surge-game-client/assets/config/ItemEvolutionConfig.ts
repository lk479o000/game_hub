export interface EvolutionRecipe {
  key: string
  label: string
  description: string
  icon: string
  required: string[]
  bonus: Partial<EvolutionBonus>
  color: { r: number; g: number; b: number }
}

export interface EvolutionBonus {
  explosionRadiusMult: number
  fireDotSpread: boolean
  iceSplitFreeze: boolean
  chainAllScreen: boolean
  voidPierceDmg: number
  holyHealOnHit: number
  summonFireRateMult: number
  bloodArmorHealPct: number
  minigunExtraBullets: number
  minigunFireRate: number
}

export interface SynergyRule {
  key: string
  label: string
  condition: { tags: string[]; min: number }[]
  bonus: Partial<SynergyBonus>
}

export interface SynergyBonus {
  elementDmgMult: number
  fireRateMult: number
  companionDmgMult: number
  extraShieldCap: number
  explosionRadiusMult: number
  freezePierceDmgMult: number
  chainExtraJumps: number
  companionElementShot: boolean
}

export class ItemEvolutionConfig {
  static readonly EVOLUTIONS: EvolutionRecipe[] = [
    {
      key: 'inferno_shot', label: '核爆弹', description: '子弹爆炸 + 火焰 DOT 扩散', icon: 'item_explode_shot',
      required: ['fire_shot', 'explode_shot'],
      bonus: { explosionRadiusMult: 1.5, fireDotSpread: true },
      color: { r: 255, g: 100, b: 50 },
    },
    {
      key: 'blizzard', label: '暴风雪', description: '分裂冰锥，每颗冻结 1 秒', icon: 'item_split_shot',
      required: ['ice_shot', 'split_shot'],
      bonus: { iceSplitFreeze: true },
      color: { r: 150, g: 220, b: 255 },
    },
    {
      key: 'thunderstorm', label: '雷暴', description: '连锁全屏，眩晕 0.5 秒', icon: 'item_chain_lightning',
      required: ['thunder_shot', 'chain_lightning'],
      bonus: { chainAllScreen: true },
      color: { r: 255, g: 255, b: 150 },
    },
    {
      key: 'void_pierce', label: '虚空穿透', description: '穿透所有敌人 +50% 伤害', icon: 'item_pierce_add',
      required: ['shadow_shot', 'pierce_add'],
      bonus: { voidPierceDmg: 50 },
      color: { r: 180, g: 100, b: 255 },
    },
    {
      key: 'holy_light', label: '圣光', description: '追踪弹命中回 1 HP', icon: 'item_homing',
      required: ['light_shot', 'homing'],
      bonus: { holyHealOnHit: 1 },
      color: { r: 255, g: 255, b: 200 },
    },
    {
      key: 'arsenal', label: '军火库', description: '无人机+炮塔攻速翻倍', icon: 'item_summon_drone',
      required: ['summon_drone', 'summon_turret'],
      bonus: { summonFireRateMult: 2 },
      color: { r: 200, g: 150, b: 80 },
    },
    {
      key: 'blood_armor', label: '血甲', description: '30% 受伤 → HP 回复', icon: 'item_heal',
      required: ['life_steal', 'thorns'],
      bonus: { bloodArmorHealPct: 30 },
      color: { r: 200, g: 80, b: 80 },
    },
    {
      key: 'minigun', label: '速射', description: '+3 弹道，射速 +30%', icon: 'item_bullet_add',
      required: ['bullet_add', 'fire_rate_up'],
      bonus: { minigunExtraBullets: 3, minigunFireRate: 0.3 },
      color: { r: 255, g: 215, b: 0 },
    },
  ]

  static readonly ITEM_TAGS: Record<string, string[]> = {
    fire_shot: ['element', 'fire'],
    ice_shot: ['element', 'ice'],
    shadow_shot: ['element', 'shadow'],
    thunder_shot: ['element', 'thunder'],
    water_shot: ['element', 'water'],
    light_shot: ['element', 'light'],
    explode_shot: ['element', 'explosive'],
    split_shot: ['bullet'],
    chain_lightning: ['element', 'chain'],
    bullet_add: ['bullet'],
    pierce_add: ['bullet'],
    fire_rate_up: ['bullet'],
    homing: ['bullet'],
    summon_drone: ['summon'],
    summon_turret: ['summon'],
    summon_shieldbot: ['summon'],
    life_steal: ['defense'],
    thorns: ['defense'],
    shield_add: ['defense'],
    gold_boost: ['economy'],
    diamond_rate_up: ['economy'],
  }

  static readonly SYNERGIES: SynergyRule[] = [
    {
      key: 'element_mastery', label: '元素精通',
      condition: [{ tags: ['element'], min: 2 }],
      bonus: { elementDmgMult: 1.2 },
    },
    {
      key: 'ballistics', label: '弹道学',
      condition: [{ tags: ['bullet'], min: 3 }],
      bonus: { fireRateMult: 0.85 },
    },
    {
      key: 'summoning_circle', label: '召唤阵',
      condition: [{ tags: ['summon'], min: 2 }],
      bonus: { companionDmgMult: 1.3 },
    },
    {
      key: 'fortress', label: '堡垒',
      condition: [{ tags: ['defense'], min: 2 }],
      bonus: { extraShieldCap: 2 },
    },
    {
      key: 'firestorm', label: '烈焰风暴',
      condition: [{ tags: ['fire'], min: 1 }, { tags: ['explosive'], min: 1 }],
      bonus: { explosionRadiusMult: 1.5 },
    },
    {
      key: 'shatter', label: '碎冰',
      condition: [{ tags: ['ice'], min: 1 }, { tags: ['bullet'], min: 2 }],
      bonus: { freezePierceDmgMult: 2 },
    },
    {
      key: 'chain_reaction', label: '连锁反应',
      condition: [{ tags: ['chain'], min: 1 }, { tags: ['element'], min: 2 }],
      bonus: { chainExtraJumps: 2 },
    },
  ]

  static checkEvolutions(collectedKeys: string[]): EvolutionRecipe[] {
    const activated: EvolutionRecipe[] = []
    for (const evo of ItemEvolutionConfig.EVOLUTIONS) {
      if (evo.required.every(r => collectedKeys.some(k => k.startsWith(r)))) {
        activated.push(evo)
      }
    }
    return activated
  }

  static computeSynergies(collectedKeys: string[]): Record<string, SynergyBonus> {
    const tagCounts: Record<string, number> = {}
    for (const key of collectedKeys) {
      const bareKey = key.split('@')[0]
      const tags = ItemEvolutionConfig.ITEM_TAGS[bareKey] ?? []
      for (const t of tags) {
        tagCounts[t] = (tagCounts[t] ?? 0) + 1
      }
    }
    const result: Record<string, SynergyBonus> = {}
    for (const rule of ItemEvolutionConfig.SYNERGIES) {
      const met = rule.condition.every(c => (tagCounts[c.tags[0]] ?? 0) >= c.min)
      if (met) {
        const merged: SynergyBonus = {
          elementDmgMult: 1, fireRateMult: 1, companionDmgMult: 1,
          extraShieldCap: 0, explosionRadiusMult: 1, freezePierceDmgMult: 1,
          chainExtraJumps: 0, companionElementShot: false,
        }
        Object.assign(merged, rule.bonus)
        result[rule.key] = merged
      }
    }
    return result
  }
}
