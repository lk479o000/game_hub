export type WeaponKey = 'basic_bow' | 'rapid_gun' | 'cannon' | 'spread_shotgun' | 'pierce_lance' | 'wand'

export interface WeaponDef {
  key: WeaponKey
  label: string
  description: string
  icon: string
  damage: number
  fireRate: number
  bulletCount: number
  pierceCount: number
  rangeMult: number
  element?: string
  special?: string
}

export class WeaponConfig {
  static readonly SLOT_COUNT = 2

  static readonly WEAPONS: Record<WeaponKey, WeaponDef> = {
    basic_bow: {
      key: 'basic_bow', label: '基础弓', description: '均衡型远程武器', icon: '🏹',
      damage: 1, fireRate: 1, bulletCount: 1, pierceCount: 0, rangeMult: 1,
    },
    rapid_gun: {
      key: 'rapid_gun', label: '速射枪', description: '高射速低伤害', icon: '🔫',
      damage: 0.6, fireRate: 0.4, bulletCount: 1, pierceCount: 0, rangeMult: 0.8,
    },
    cannon: {
      key: 'cannon', label: '火炮', description: '低射速范围爆炸', icon: '💥',
      damage: 2.5, fireRate: 2, bulletCount: 1, pierceCount: 0, rangeMult: 0.7,
      special: 'explode',
    },
    spread_shotgun: {
      key: 'spread_shotgun', label: '散弹枪', description: '散射多弹道', icon: '🔱',
      damage: 0.8, fireRate: 1.2, bulletCount: 3, pierceCount: 0, rangeMult: 0.6,
    },
    pierce_lance: {
      key: 'pierce_lance', label: '穿刺矛', description: '穿透所有敌人', icon: '🗡',
      damage: 1.3, fireRate: 1.5, bulletCount: 1, pierceCount: 99, rangeMult: 1.2,
    },
    wand: {
      key: 'wand', label: '元素法杖', description: '元素随动追踪弹', icon: '🪄',
      damage: 1.2, fireRate: 1.2, bulletCount: 1, pierceCount: 0, rangeMult: 1,
      special: 'homing',
    },
  }

  static getDefaultWeapon(): WeaponKey {
    return 'basic_bow'
  }
}
