import { GAME_CONFIG } from './GameConfig'

export type HeroType = 'warrior' | 'tank' | 'mage' | 'ranger' | 'assassin'

export interface HeroDefinition {
  type: HeroType
  label: string
  description: string
  baseAttack: number
  baseHp: number
  baseCritRate: number
  baseCritDamage: number
  baseFireRate: number
  baseMoveSpeed: number
  passiveLabel: string
  passiveDesc: string
}

export const HERO_DEFINITIONS: Record<HeroType, HeroDefinition> = {
  warrior: {
    type: 'warrior',
    label: '战士',
    description: '均衡型，适应各种战斗',
    baseAttack: 18,
    baseHp: 110,
    baseCritRate: 0.05,
    baseCritDamage: 1.5,
    baseFireRate: 1,
    baseMoveSpeed: 1,
    passiveLabel: '嗜血',
    passiveDesc: '击杀敌人回复 2 HP',
  },
  tank: {
    type: 'tank',
    label: '坦克',
    description: '坚不可摧的堡垒',
    baseAttack: 12,
    baseHp: 180,
    baseCritRate: 0.03,
    baseCritDamage: 1.3,
    baseFireRate: 0.8,
    baseMoveSpeed: 0.85,
    passiveLabel: '反伤甲',
    passiveDesc: '受伤反弹 25% 伤害给敌人',
  },
  mage: {
    type: 'mage',
    label: '法师',
    description: '脆皮高伤，元素掌控者',
    baseAttack: 25,
    baseHp: 70,
    baseCritRate: 0.08,
    baseCritDamage: 1.8,
    baseFireRate: 0.7,
    baseMoveSpeed: 1,
    passiveLabel: '奥术脉冲',
    passiveDesc: '每 5 秒对全场敌人造成 50% 攻击力伤害',
  },
  ranger: {
    type: 'ranger',
    label: '游侠',
    description: '快速射击，暴击连击',
    baseAttack: 14,
    baseHp: 90,
    baseCritRate: 0.1,
    baseCritDamage: 1.6,
    baseFireRate: 1.6,
    baseMoveSpeed: 1.1,
    passiveLabel: '精准射击',
    passiveDesc: '暴击时额外发射 1 颗子弹',
  },
  assassin: {
    type: 'assassin',
    label: '刺客',
    description: '极致的爆发伤害',
    baseAttack: 20,
    baseHp: 85,
    baseCritRate: 0.15,
    baseCritDamage: 2.0,
    baseFireRate: 1,
    baseMoveSpeed: 1.2,
    passiveLabel: '暗影疾走',
    passiveDesc: '击杀敌人后移速 +80% 持续 3 秒',
  },
}

export class HeroConfig {
  static readonly LEVEL_MULTIPLIERS = [1, 1.3, 1.5, 1.8, 2.2, 2.7, 3.3, 4.0]

  static readonly BULLET_ANGLES: Record<number, number[]> = {
    1: [0],
    2: [-5, 5],
    3: [-15, 0, 15],
    4: [-12, -4, 4, 12],
    5: [-15, -7, 0, 7, 15],
    6: [-18, -10, -3, 3, 10, 18],
  }

  static getAngleSpread(bulletCount: number): number[] {
    if (this.BULLET_ANGLES[bulletCount]) return this.BULLET_ANGLES[bulletCount]
    const maxAngle = 30
    const step = bulletCount > 1 ? (maxAngle * 2) / (bulletCount - 1) : 0
    return Array.from({ length: bulletCount }, (_, i) => -maxAngle + step * i)
  }

  static applySoftCap(value: number, cap: number): number {
    if (value <= cap) return value
    return cap + Math.sqrt((value - cap) * 10)
  }
}