import { GAME_CONFIG, ElementType, ELEMENT_MULTIPLIERS } from '../../config/GameConfig'
import { HeroConfig } from '../../config/HeroConfig'

export interface DamageInput {
  baseAttack: number
  heroLevel: number
  bonusPercent: number
  critRate: number
  critDamage: number
  enemyDefense: number
  bulletElement: ElementType
  enemyElement: ElementType
}

export interface DamageOutput {
  damage: number
  isCrit: boolean
  elementMultiplier: number
}

export class DamageCalculator {
  static calculate(input: DamageInput): DamageOutput {
    const levelMultiplier = HeroConfig.LEVEL_MULTIPLIERS[input.heroLevel - 1] ?? 1
    const baseDamage = input.baseAttack * levelMultiplier * (1 + input.bonusPercent / 100)
    const isCrit = Math.random() < input.critRate
    const critMultiplier = isCrit ? input.critDamage : 1
    const rawDamage = baseDamage * critMultiplier
    const denominator = Math.max(1, input.enemyDefense + GAME_CONFIG.DEFENSE_CONSTANT)
    const effectiveReduction = input.enemyDefense / denominator
    const afterDefense = rawDamage * (1 - effectiveReduction)
    const elementMultiplier = ELEMENT_MULTIPLIERS[input.bulletElement]?.[input.enemyElement] ?? 1
    const finalDamage = Math.max(1, Math.round(afterDefense * elementMultiplier))
    return { damage: finalDamage, isCrit, elementMultiplier }
  }

  static applySoftCapAttack(value: number): number {
    return HeroConfig.applySoftCap(value, GAME_CONFIG.SOFT_CAP_ATTACK)
  }

  static applySoftCapDefense(value: number): number {
    return HeroConfig.applySoftCap(value, GAME_CONFIG.SOFT_CAP_DEFENSE)
  }
}
