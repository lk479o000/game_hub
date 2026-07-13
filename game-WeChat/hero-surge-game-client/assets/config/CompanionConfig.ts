export type CompanionId = 'drone' | 'turret' | 'shieldbot'

export interface CompanionLevelDef {
  atkMult: number
  hpMult: number
  fireRateMult: number
  costGold: number
  costDiamond: number
}

export interface CompanionEvolution {
  key: string
  label: string
  description: string
  requiredLevel: number
  bonusAtk: number
  bonusFireRate: number
  special: string
}

export class CompanionConfig {
  static readonly MAX_LEVEL = 10

  static readonly LEVELS: CompanionLevelDef[] = [
    { atkMult: 1, hpMult: 1, fireRateMult: 1, costGold: 0, costDiamond: 0 },
    { atkMult: 1.2, hpMult: 1.1, fireRateMult: 1.05, costGold: 200, costDiamond: 5 },
    { atkMult: 1.4, hpMult: 1.2, fireRateMult: 1.1, costGold: 400, costDiamond: 10 },
    { atkMult: 1.7, hpMult: 1.35, fireRateMult: 1.15, costGold: 600, costDiamond: 20 },
    { atkMult: 2, hpMult: 1.5, fireRateMult: 1.2, costGold: 900, costDiamond: 35 },
    { atkMult: 2.4, hpMult: 1.7, fireRateMult: 1.25, costGold: 1200, costDiamond: 50 },
    { atkMult: 2.8, hpMult: 1.9, fireRateMult: 1.3, costGold: 1600, costDiamond: 70 },
    { atkMult: 3.3, hpMult: 2.2, fireRateMult: 1.35, costGold: 2000, costDiamond: 100 },
    { atkMult: 3.8, hpMult: 2.5, fireRateMult: 1.4, costGold: 2500, costDiamond: 140 },
    { atkMult: 4.5, hpMult: 3, fireRateMult: 1.5, costGold: 3000, costDiamond: 200 },
  ]

  static readonly EVOLUTIONS: CompanionEvolution[] = [
    { key: 'drone_assault', label: '突击无人机', description: '攻击 +50%，攻速 +30%', requiredLevel: 5, bonusAtk: 50, bonusFireRate: 30, special: '暴击率 +10%' },
    { key: 'drone_guard', label: '守卫无人机', description: '降低英雄受伤 20%', requiredLevel: 5, bonusAtk: 20, bonusFireRate: 10, special: '减伤 20%' },
    { key: 'turret_barrage', label: '弹幕炮塔', description: '同时发射 3 颗子弹', requiredLevel: 5, bonusAtk: 30, bonusFireRate: 20, special: '三重射击' },
    { key: 'turret_siege', label: '攻城炮塔', description: '范围 +50%，伤害翻倍', requiredLevel: 5, bonusAtk: 100, bonusFireRate: -10, special: '大范围' },
    { key: 'shieldbot_heal', label: '治疗机器人', description: '每 5 秒恢复英雄 5% HP', requiredLevel: 5, bonusAtk: 0, bonusFireRate: 0, special: '自动治疗' },
    { key: 'shieldbot_barrier', label: '屏障机器人', description: '护盾上限 +3', requiredLevel: 5, bonusAtk: 0, bonusFireRate: 0, special: '护盾 +3' },
  ]

  static readonly COMPANION_LABELS: Record<CompanionId, string> = {
    drone: '无人机',
    turret: '榴弹炮塔',
    shieldbot: '护盾机器人',
  }

  static readonly COMPANION_DESCRIPTIONS: Record<CompanionId, string> = {
    drone: '自动攻击附近敌人',
    turret: '固定炮塔范围攻击',
    shieldbot: '拦截敌人子弹',
  }
}
