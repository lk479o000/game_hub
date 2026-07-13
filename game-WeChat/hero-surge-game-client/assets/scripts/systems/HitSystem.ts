import { MilestoneConfig, MilestoneEntry, MilestoneDrop } from '../../config/MilestoneConfig'
import { ItemConfig } from '../../config/ItemConfig'
import { HeroController } from './HeroController'
import { eventBus, GameEvent } from '../utils/EventBus'
import { SaveManager } from './SaveManager'
import { SceneManager } from '../core/SceneManager'
import { DIFFICULTY_CONFIG } from '../../config/GameConfig'

export class HitSystem {
  private currentHits = 0
  private totalStageHits = 0
  private appliedThresholds = new Set<number>()

  constructor(private heroController: HeroController) {}

  recordHit(count: number = 1) {
    const before = this.currentHits
    this.currentHits += count
    this.totalStageHits += count
    this.heroController.state.currentHits = this.currentHits

    for (const milestone of MilestoneConfig.MILESTONES) {
      if (before < milestone.threshold && this.currentHits >= milestone.threshold) {
        this.triggerMilestone(milestone)
      }
    }
    eventBus.emit(GameEvent.HitsUpdated, this.currentHits)
    eventBus.emit(GameEvent.ComboUpdated, this.currentHits)
  }

  private triggerMilestone(milestone: MilestoneEntry) {
    if (this.appliedThresholds.has(milestone.threshold)) return
    this.appliedThresholds.add(milestone.threshold)
    this.heroController.state.appliedMilestones.push(milestone.threshold)

    const diffW = DIFFICULTY_CONFIG[SceneManager.currentDifficulty]?.rewardMult ?? 1
    const stage = SceneManager.currentStage
    const drops = MilestoneConfig.rollMilestoneDrops(milestone.threshold, stage, diffW > 1.5 ? 2 : diffW > 1 ? 1 : 0)
    const emitted: string[] = []
    for (const drop of drops) {
      this.heroController.applyItem(drop.item)
      emitted.push(drop.item.type)
      eventBus.emit(GameEvent.ItemUnlocked, drop.item)
    }
    eventBus.emit(GameEvent.MilestoneReached, milestone.threshold, emitted)
    SaveManager.save()
  }

  getCurrentHits(): number {
    return this.currentHits
  }

  getTotalStageHits(): number {
    return this.totalStageHits
  }

  reset() {
    this.currentHits = 0
    this.totalStageHits = 0
    this.appliedThresholds.clear()
    this.heroController.state.currentHits = 0
    this.heroController.state.appliedMilestones = []
  }
}
