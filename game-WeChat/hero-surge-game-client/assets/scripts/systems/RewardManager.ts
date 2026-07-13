import { StageConfigManager } from '../../config/StageConfig'
import { DIFFICULTY_CONFIG, Difficulty } from '../../config/GameConfig'

export interface StageRewards {
  gold: number
  diamond: number
  consolationRewards: { gold: number; diamond: number }
}

export class RewardManager {
  calculateRewards(
    stage: number,
    totalHits: number,
    goldMultiplier: number,
    diamondMultiplier: number,
    elapsedTime?: number,
    difficulty?: Difficulty,
  ): StageRewards {
    const cfg = StageConfigManager.get(stage)
    if (!cfg) return { gold: 0, diamond: 0, consolationRewards: { gold: 0, diamond: 0 } }

    const diffCfg = difficulty ? DIFFICULTY_CONFIG[difficulty] : DIFFICULTY_CONFIG.normal
    const baseGold = StageConfigManager.getGoldDrop(stage, cfg.totalWaves, goldMultiplier)
    const baseDiamond = StageConfigManager.getDiamondDrop(stage, cfg.totalWaves, diamondMultiplier)
    const hitBonus = Math.floor(totalHits / 10)

    let speedBonus = 0
    const speedTime = cfg.baseSpeedBonusTime * diffCfg.speedBonusTimeMult
    if (elapsedTime && speedTime) {
      const ratio = elapsedTime / speedTime
      if (ratio < 1) {
        speedBonus = Math.round(baseGold * (1 - ratio) * 0.5)
      }
    }

    return {
      gold: Math.round((baseGold + hitBonus + speedBonus) * diffCfg.rewardMult),
      diamond: Math.round(baseDiamond * diffCfg.rewardMult * 10) / 10,
      consolationRewards: {
        gold: Math.floor(baseGold * 0.3 * diffCfg.rewardMult),
        diamond: Math.floor(baseDiamond * 0.2 * diffCfg.rewardMult * 10) / 10,
      },
    }
  }
}
