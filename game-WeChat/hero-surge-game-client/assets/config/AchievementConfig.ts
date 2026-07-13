import { Color } from 'cc'

export interface AchievementDef {
  key: string
  label: string
  description: string
  color: Color
  icon: string
  rewardGold: number
  rewardDiamond: number
}

export class AchievementConfig {
  static readonly ACHIEVEMENTS: AchievementDef[] = [
    { key: 'first_kill',     label: '初出茅庐',   description: '击杀第一个敌人',       color: new Color(180, 180, 180, 255), icon: '⭐', rewardGold: 50,   rewardDiamond: 0 },
    { key: 'kill_100',       label: '小试牛刀',   description: '累计击杀 100 个敌人',   color: new Color(160, 220, 160, 255), icon: '⭐', rewardGold: 200,  rewardDiamond: 5 },
    { key: 'kill_1000',      label: '百人斩',     description: '累计击杀 1000 个敌人',  color: new Color(100, 200, 255, 255), icon: '⭐⭐', rewardGold: 800,  rewardDiamond: 20 },
    { key: 'kill_10000',     label: '万人敌',     description: '累计击杀 10000 个敌人', color: new Color(200, 150, 255, 255), icon: '⭐⭐⭐', rewardGold: 3000, rewardDiamond: 80 },
    { key: 'combo_50',       label: '连续打击',   description: '单局达到 50 连击',      color: new Color(160, 220, 160, 255), icon: '⭐', rewardGold: 100,  rewardDiamond: 3 },
    { key: 'combo_100',      label: '百连击',     description: '单局达到 100 连击',     color: new Color(100, 200, 255, 255), icon: '⭐⭐', rewardGold: 500,  rewardDiamond: 15 },
    { key: 'combo_200',      label: '极限连击',   description: '单局达到 200 连击',     color: new Color(200, 150, 255, 255), icon: '⭐⭐⭐', rewardGold: 1500, rewardDiamond: 40 },
    { key: 'clear_stage_1',  label: '森林之路',   description: '通关第 1 关',           color: new Color(160, 220, 160, 255), icon: '⭐', rewardGold: 100,  rewardDiamond: 5 },
    { key: 'clear_stage_3',  label: '冰川征服',   description: '通关第 3 关',           color: new Color(100, 200, 255, 255), icon: '⭐⭐', rewardGold: 500,  rewardDiamond: 20 },
    { key: 'clear_stage_6',  label: '海洋主宰',   description: '通关第 6 关',           color: new Color(255, 215, 0, 255), icon: '🏆', rewardGold: 2000, rewardDiamond: 60 },
    { key: 'clear_hard',     label: '困难挑战',   description: '以困难难度通关',         color: new Color(200, 150, 255, 255), icon: '⭐⭐⭐', rewardGold: 1000, rewardDiamond: 30 },
    { key: 'clear_hell',     label: '地狱之旅',   description: '以地狱难度通关',         color: new Color(255, 80, 80, 255), icon: '🔥', rewardGold: 3000, rewardDiamond: 100 },
    { key: 'gold_5000',      label: '小有积蓄',   description: '累计获得 5000 金币',    color: new Color(160, 220, 160, 255), icon: '⭐', rewardGold: 200,  rewardDiamond: 5 },
    { key: 'gold_50000',     label: '富甲一方',   description: '累计获得 50000 金币',   color: new Color(255, 215, 0, 255), icon: '💰', rewardGold: 1500, rewardDiamond: 30 },
    { key: 'all_skills',     label: '技能大师',   description: '解锁全部 3 个主动技能',  color: new Color(100, 200, 255, 255), icon: '⭐⭐', rewardGold: 500,  rewardDiamond: 15 },
    { key: 'continuous_run', label: '连续作战',   description: '一次通关连续 3 个关卡',  color: new Color(200, 150, 255, 255), icon: '⭐⭐⭐', rewardGold: 1000, rewardDiamond: 25 },
    { key: 'full_clear',     label: '完美通关',   description: '一次通关全部 6 个关卡',  color: new Color(255, 215, 0, 255), icon: '👑', rewardGold: 5000, rewardDiamond: 150 },
  ]
}
