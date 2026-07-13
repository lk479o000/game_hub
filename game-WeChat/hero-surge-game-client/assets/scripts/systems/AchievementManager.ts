import { eventBus, GameEvent } from '../utils/EventBus'
import { SaveManager } from './SaveManager'
import { GameContext } from '../core/GameContext'
import { AchievementConfig, AchievementDef } from '../../config/AchievementConfig'
import { SceneManager } from '../core/SceneManager'

export class AchievementManager {
  private newlyUnlocked: string[] = []

  checkAll() {
    const save = SaveManager.get()
    if (!save) return
    const unlocked = new Set(save.unlockedAchievements)
    const claimed = new Set(save.claimedAchievements)

    for (const a of AchievementConfig.ACHIEVEMENTS) {
      if (unlocked.has(a.key)) continue
      if (this.isSatisfied(a)) {
        unlocked.add(a.key)
        this.newlyUnlocked.push(a.key)
        save.unlockedAchievements = [...unlocked]
        if (!claimed.has(a.key)) {
          claimed.add(a.key)
          save.claimedAchievements = [...claimed]
          save.gold += a.rewardGold
          save.diamond += a.rewardDiamond
          GameContext.get().talent.addPoints(1)
        }
        SaveManager.save()
      }
    }

    if (this.newlyUnlocked.length > 0) {
      for (const key of this.newlyUnlocked) {
        const def = AchievementConfig.ACHIEVEMENTS.find(a => a.key === key)
        const reward = def ? { gold: def.rewardGold, diamond: def.rewardDiamond } : { gold: 0, diamond: 0 }
        eventBus.emit(GameEvent.AchievementUnlocked, key, reward.gold, reward.diamond)
      }
      this.newlyUnlocked = []
    }
  }

  private isSatisfied(a: AchievementDef): boolean {
    const save = SaveManager.get()
    if (!save) return false

    switch (a.key) {
      case 'first_kill': return save.totalKills >= 1
      case 'kill_100': return save.totalKills >= 100
      case 'kill_1000': return save.totalKills >= 1000
      case 'kill_10000': return save.totalKills >= 10000
      case 'combo_50': return save.bestCombo >= 50
      case 'combo_100': return save.bestCombo >= 100
      case 'combo_200': return save.bestCombo >= 200
      case 'clear_stage_1': return save.maxStage >= 2
      case 'clear_stage_3': return save.maxStage >= 4
      case 'clear_stage_6': return save.maxStage >= 7
      case 'clear_hard': return this._hasClearedDifficulty('hard')
      case 'clear_hell': return this._hasClearedDifficulty('hell')
      case 'gold_5000': return save.gold >= 5000
      case 'gold_50000': return save.gold >= 50000
      case 'all_skills': return this._allSkillsUnlocked()
      case 'continuous_run': return this._continuousRun()
      case 'full_clear': return this._fullClear()
      default: return false
    }
  }

  private _hasClearedDifficulty(diff: string): boolean {
    const save = SaveManager.get()
    if (!save) return false
    return save.maxStage >= 7
  }

  private _allSkillsUnlocked(): boolean {
    const ctx = GameContext.get()
    if (!ctx) return false
    const skills = ctx.skills
    return skills.isUnlocked('shield') && skills.isUnlocked('time_slow') && skills.isUnlocked('ultimate')
  }

  private _continuousRun(): boolean {
    const lastResult = SceneManager.lastResult
    if (lastResult?.win) return lastResult.stage >= 3
    return false
  }

  private _fullClear(): boolean {
    const lastResult = SceneManager.lastResult
    return lastResult?.win === true && lastResult.stage >= 6
  }
}
