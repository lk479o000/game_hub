import { ItemType, rollRarity } from './GameConfig'
import { createItemWithRarity, RarityItem } from './ItemConfig'

export interface MilestoneEntry {
  threshold: number
  items: ItemType[]
}

export interface MilestoneDrop {
  item: RarityItem
  threshold: number
}

export class MilestoneConfig {
  static readonly MILESTONES: MilestoneEntry[] = ([
    { threshold: 10,    items: ['bullet_add'] },
    { threshold: 50,    items: ['hero_upgrade'] },
    { threshold: 100,   items: ['pierce_add'] },
    { threshold: 200,   items: ['bullet_add'] },
    { threshold: 350,   items: ['shield_add'] },
    { threshold: 500,   items: ['hero_upgrade'] },
    { threshold: 800,   items: ['bullet_add', 'bullet_add'] },
    { threshold: 1200,  items: ['heal'] },
    { threshold: 2000,  items: ['summon_swordsman'] },
    { threshold: 2500,  items: ['gold_boost'] },
    { threshold: 3000,  items: ['bullet_add', 'bullet_add'] },
    // 同一阈值只能触发一次，4000 击的武器奖励必须并进同一条，否则第二个条目会被吞掉
    { threshold: 4000,  items: ['crit_rate_up', 'weapon_shotgun'] },
    { threshold: 5000,  items: ['hero_upgrade'] },
    { threshold: 6000,  items: ['range_expand'] },
    { threshold: 8000,  items: ['summon_archer'] },
    { threshold: 10000, items: ['fire_shot'] },
    { threshold: 12000, items: ['fire_rate_up'] },
    { threshold: 14000, items: ['ice_shot'] },
    { threshold: 15000, items: ['summon_drone'] },
    { threshold: 16000, items: ['skill_shield'] },
    { threshold: 18000, items: ['summon_mage'] },
    { threshold: 20000, items: ['thunder_shot'] },
    { threshold: 22000, items: ['summon_turret'] },
    { threshold: 25000, items: ['hero_upgrade'] },
    { threshold: 28000, items: ['shadow_shot'] },
    { threshold: 30000, items: ['skill_time_slow'] },
    { threshold: 35000, items: ['explode_shot'] },
    { threshold: 40000, items: ['water_shot'] },
    { threshold: 45000, items: ['skill_ultimate'] },
    { threshold: 50000, items: ['chain_lightning'] },
    { threshold: 55000, items: ['homing'] },
    { threshold: 60000, items: ['light_shot'] },
    { threshold: 65000, items: ['regen'] },
    { threshold: 70000, items: ['summon_shieldbot'] },
    { threshold: 75000, items: ['magnet_up'] },
    { threshold: 80000, items: ['xp_boost'] },
    { threshold: 1000,  items: ['weapon_rapid_gun'] },
    { threshold: 13000, items: ['weapon_cannon'] },
    { threshold: 21000, items: ['weapon_lance'] },
    { threshold: 42000, items: ['weapon_wand'] },
  ] as MilestoneEntry[]).sort((a, b) => a.threshold - b.threshold)

  static getMilestoneAt(hits: number): MilestoneEntry | null {
    for (const m of this.MILESTONES) {
      if (m.threshold === hits) return m
    }
    return null
  }

  static findNextMilestone(currentHits: number): MilestoneEntry | null {
    for (const m of this.MILESTONES) {
      if (m.threshold > currentHits) return m
    }
    return null
  }

  static rollMilestoneDrops(hits: number, stage: number, difficultyWeight: number): MilestoneDrop[] {
    const entry = this.getMilestoneAt(hits)
    if (!entry) return []
    const rarityBoost = Math.min(stage - 1, 2)
    const diffBoost = difficultyWeight
    const totalBoost = rarityBoost + diffBoost
    return entry.items.map(type => {
      let rarity = rollRarity()
      for (let i = 0; i < totalBoost; i++) {
        if (rarity === 'legendary') break
        const tiers: import('./GameConfig').ItemRarity[] = ['common', 'uncommon', 'rare', 'epic', 'legendary']
        const idx = tiers.indexOf(rarity)
        if (idx < tiers.length - 1 && Math.random() < 0.3) rarity = tiers[idx + 1]
      }
      return { item: createItemWithRarity(type, rarity), threshold: entry.threshold }
    })
  }
}
