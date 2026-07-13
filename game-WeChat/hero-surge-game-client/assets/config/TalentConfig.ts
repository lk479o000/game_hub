export type TalentBranch = 'offense' | 'defense' | 'utility'

export interface TalentNode {
  key: string
  branch: TalentBranch
  label: string
  description: string
  maxLevel: number
  icon: string
  effect: (level: number) => Record<string, number>
  requires: { key: string; level: number }[]
  x: number
  y: number
}

export class TalentConfig {
  static readonly BRANCH_LABELS: Record<TalentBranch, string> = {
    offense: '攻击',
    defense: '防御',
    utility: '通用',
  }

  static readonly NODES: TalentNode[] = [
    {
      key: 'atk_base', branch: 'offense', label: '基础攻击',
      description: '英雄基础攻击力提升',
      maxLevel: 5, icon: '🗡',
      effect: lvl => ({ baseAtkBonus: 2 * lvl }),
      requires: [], x: 0, y: 0,
    },
    {
      key: 'crit_mastery', branch: 'offense', label: '暴击精通',
      description: '暴击率 +2%/级',
      maxLevel: 5, icon: '💥',
      effect: lvl => ({ critRate: 0.02 * lvl }),
      requires: [{ key: 'atk_base', level: 2 }], x: 1, y: 1,
    },
    {
      key: 'crit_dmg_up', branch: 'offense', label: '暴击伤害',
      description: '暴击伤害 +10%/级',
      maxLevel: 5, icon: '⚡',
      effect: lvl => ({ critDmg: 0.1 * lvl }),
      requires: [{ key: 'crit_mastery', level: 2 }], x: 2, y: 1,
    },
    {
      key: 'bullet_spread', branch: 'offense', label: '弹道扩散',
      description: '弹道 +1/级',
      maxLevel: 3, icon: '🔫',
      effect: lvl => ({ bulletCount: lvl }),
      requires: [{ key: 'atk_base', level: 3 }], x: 1, y: -1,
    },
    {
      key: 'fire_rate', branch: 'offense', label: '射速提升',
      description: '射击间隔 -5%/级',
      maxLevel: 5, icon: '🏹',
      effect: lvl => ({ fireRate: 0.05 * lvl }),
      requires: [{ key: 'bullet_spread', level: 2 }], x: 2, y: -1,
    },
    {
      key: 'hp_up', branch: 'defense', label: '生命强化',
      description: '最大生命 +15%/级',
      maxLevel: 5, icon: '❤',
      effect: lvl => ({ maxHpPct: 0.15 * lvl }),
      requires: [], x: 0, y: 0,
    },
    {
      key: 'shield_mastery', branch: 'defense', label: '护盾掌握',
      description: '护盾上限 +1/级',
      maxLevel: 3, icon: '🛡',
      effect: lvl => ({ shieldCap: lvl }),
      requires: [{ key: 'hp_up', level: 2 }], x: 1, y: 1,
    },
    {
      key: 'regen_speed', branch: 'defense', label: '生命再生',
      description: '每5秒多恢复 1 HP/级',
      maxLevel: 3, icon: '💚',
      effect: lvl => ({ regenAmt: lvl }),
      requires: [{ key: 'shield_mastery', level: 2 }], x: 2, y: 1,
    },
    {
      key: 'armor', branch: 'defense', label: '护甲',
      description: '受到伤害 -5%/级',
      maxLevel: 5, icon: '🛡',
      effect: lvl => ({ dmgReduction: 0.05 * lvl }),
      requires: [{ key: 'hp_up', level: 3 }], x: 1, y: -1,
    },
    {
      key: 'thorns_up', branch: 'defense', label: '荆棘反弹',
      description: '反弹 +5%/级',
      maxLevel: 3, icon: '🌵',
      effect: lvl => ({ thorns: 0.05 * lvl }),
      requires: [{ key: 'armor', level: 2 }], x: 2, y: -1,
    },
    {
      key: 'gold_bonus', branch: 'utility', label: '金币加成',
      description: '金币获取 +20%/级',
      maxLevel: 5, icon: '💰',
      effect: lvl => ({ goldMult: 0.2 * lvl }),
      requires: [], x: 0, y: 0,
    },
    {
      key: 'xp_bonus', branch: 'utility', label: '经验加成',
      description: '经验获取 +15%/级',
      maxLevel: 5, icon: '📖',
      effect: lvl => ({ xpMult: 0.15 * lvl }),
      requires: [{ key: 'gold_bonus', level: 2 }], x: 1, y: 1,
    },
    {
      key: 'move_speed', branch: 'utility', label: '移动速度',
      description: '移速 +5%/级',
      maxLevel: 5, icon: '💨',
      effect: lvl => ({ moveSpeed: 0.05 * lvl }),
      requires: [{ key: 'gold_bonus', level: 3 }], x: 1, y: -1,
    },
    {
      key: 'pickup_range', branch: 'utility', label: '拾取范围',
      description: '磁铁范围 +20%/级',
      maxLevel: 3, icon: '🧲',
      effect: lvl => ({ magnet: 0.2 * lvl }),
      requires: [{ key: 'move_speed', level: 2 }], x: 2, y: -1,
    },
  ]
}