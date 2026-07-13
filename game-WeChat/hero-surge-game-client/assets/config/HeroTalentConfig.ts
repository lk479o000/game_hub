export interface HeroTalent {
  key: string
  label: string
  description: string
  maxLevel: number
  icon: string
  effect: {
    hpBonus?: number
    atkBonus?: number
    critBonus?: number
    fireRateBonus?: number
    moveSpeedBonus?: number
    special?: string
  }
}

export class HeroTalentConfig {
  static readonly TALENTS: Record<string, HeroTalent[]> = {
    warrior: [
      { key: 'warrior_str', label: '力量', description: '攻击力 +2/级', maxLevel: 5, icon: '⚔', effect: { atkBonus: 2 } },
      { key: 'warrior_vit', label: '体魄', description: 'HP +10/级', maxLevel: 5, icon: '❤', effect: { hpBonus: 10 } },
      { key: 'warrior_rage', label: '狂暴', description: '击杀 +10% 攻速 3 秒', maxLevel: 3, icon: '🔥', effect: { special: 'rage' } },
    ],
    tank: [
      { key: 'tank_armor', label: '护甲', description: 'HP +20/级', maxLevel: 5, icon: '🛡', effect: { hpBonus: 20 } },
      { key: 'tank_thorns', label: '荆棘', description: '反伤 +5%/级', maxLevel: 5, icon: '🌵', effect: { special: 'thorns' } },
      { key: 'tank_guard', label: '守护', description: '受伤 -5%/级', maxLevel: 3, icon: '🔰', effect: { special: 'guard' } },
    ],
    mage: [
      { key: 'mage_power', label: '魔力', description: '攻击力 +4/级', maxLevel: 5, icon: '✨', effect: { atkBonus: 4 } },
      { key: 'mage_pulse', label: '脉冲', description: '奥术脉冲伤害 +20%/级', maxLevel: 5, icon: '💫', effect: { special: 'pulse' } },
      { key: 'mage_mana', label: '法力', description: '技能 CD -10%/级', maxLevel: 3, icon: '🔮', effect: { special: 'cdr' } },
    ],
    ranger: [
      { key: 'ranger_dex', label: '灵巧', description: '暴击率 +2%/级', maxLevel: 5, icon: '🎯', effect: { critBonus: 2 } },
      { key: 'ranger_rapid', label: '速射', description: '射速 +5%/级', maxLevel: 5, icon: '🏹', effect: { fireRateBonus: 5 } },
      { key: 'ranger_crit', label: '致命', description: '暴击伤害 +20%/级', maxLevel: 3, icon: '💀', effect: { special: 'crit_dmg' } },
    ],
    assassin: [
      { key: 'assassin_atk', label: '暗杀', description: '攻击力 +3/级', maxLevel: 5, icon: '🗡', effect: { atkBonus: 3 } },
      { key: 'assassin_speed', label: '疾风', description: '移速 +8%/级', maxLevel: 5, icon: '💨', effect: { moveSpeedBonus: 8 } },
      { key: 'assassin_shadow', label: '暗影', description: '击杀后无敌 0.5 秒', maxLevel: 3, icon: '🌑', effect: { special: 'shadow' } },
    ],
  }
}
