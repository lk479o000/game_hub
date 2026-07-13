export type MissionType = 'kill_enemies' | 'clear_stages' | 'collect_gold' | 'open_chests' | 'use_skills' | 'survive_waves'

export interface MissionTemplate {
  type: MissionType
  label: string
  icon: string
  baseTarget: number
  rewardGold: number
  rewardDiamond: number
  targetPerStage?: number
}

export interface ActiveMission {
  type: MissionType
  target: number
  progress: number
  claimed: boolean
}

export class DailyMissionConfig {
  static readonly TEMPLATES: Record<MissionType, MissionTemplate> = {
    kill_enemies: { type: 'kill_enemies', label: '击杀敌人', icon: '⭐', baseTarget: 100, rewardGold: 200, rewardDiamond: 5, targetPerStage: 20 },
    clear_stages: { type: 'clear_stages', label: '通关关卡', icon: '🏆', baseTarget: 2, rewardGold: 150, rewardDiamond: 3 },
    collect_gold: { type: 'collect_gold', label: '收集金币', icon: '💰', baseTarget: 500, rewardGold: 250, rewardDiamond: 8, targetPerStage: 100 },
    open_chests: { type: 'open_chests', label: '开启宝箱', icon: '📦', baseTarget: 3, rewardGold: 100, rewardDiamond: 2 },
    use_skills: { type: 'use_skills', label: '使用技能', icon: '⚡', baseTarget: 5, rewardGold: 100, rewardDiamond: 2 },
    survive_waves: { type: 'survive_waves', label: '生存波次', icon: '🛡', baseTarget: 10, rewardGold: 200, rewardDiamond: 6, targetPerStage: 2 },
  }

  static generateDaily(seed: number): ActiveMission[] {
    const types = Object.keys(DailyMissionConfig.TEMPLATES) as MissionType[]
    const rng = (max: number) => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff
      return seed % max
    }
    const selected = new Set<MissionType>()
    while (selected.size < 3) {
      selected.add(types[rng(types.length)])
    }
    return Array.from(selected).map(t => {
      const tmpl = DailyMissionConfig.TEMPLATES[t]
      const diff = rng(3) + 1
      return {
        type: t,
        target: tmpl.baseTarget * diff,
        progress: 0,
        claimed: false,
      }
    })
  }
}
