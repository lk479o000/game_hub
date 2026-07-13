import { eventBus, GameEvent } from '../utils/EventBus'
import { SaveManager } from './SaveManager'
import { DailyMissionConfig, MissionType } from '../../config/DailyMissionConfig'

export class MissionTracker {
  private subscribed = false

  start() {
    if (this.subscribed) return
    this.subscribed = true
    eventBus.on(GameEvent.EnemyKilled, this.onEnemyKilled)
    eventBus.on(GameEvent.ChestOpened, this.onChestOpened)
    eventBus.on(GameEvent.StageComplete, this.onStageComplete)
    eventBus.on(GameEvent.GoldChanged, this.onGoldChanged)
  }

  stop() {
    if (!this.subscribed) return
    this.subscribed = false
    eventBus.off(GameEvent.EnemyKilled, this.onEnemyKilled)
    eventBus.off(GameEvent.ChestOpened, this.onChestOpened)
    eventBus.off(GameEvent.StageComplete, this.onStageComplete)
    eventBus.off(GameEvent.GoldChanged, this.onGoldChanged)
  }

  private onEnemyKilled = (enemy: any) => {
    const missions = this.getActiveMissions()
    if (!missions) return
    let changed = false
    for (const m of missions) {
      if (m.claimed || m.progress >= m.target) continue
      if (m.type === 'kill' as MissionType) {
        m.progress = Math.min(m.target, m.progress + 1)
        changed = true
      }
      if (m.type === 'kill_boss' as MissionType && enemy?.isBoss) {
        m.progress = Math.min(m.target, m.progress + 1)
        changed = true
      }
    }
    if (changed) SaveManager.save()
  }

  private onChestOpened = () => {
    const missions = this.getActiveMissions()
    if (!missions) return
    for (const m of missions) {
      if (m.claimed || m.progress >= m.target || m.type !== 'chest_collect' as MissionType) continue
      m.progress = Math.min(m.target, m.progress + 1)
      SaveManager.save()
      return
    }
  }

  private onStageComplete = () => {
    const missions = this.getActiveMissions()
    if (!missions) return
    for (const m of missions) {
      if (m.claimed || m.progress >= m.target || m.type !== 'stage_clear' as MissionType) continue
      m.progress = Math.min(m.target, m.progress + 1)
      SaveManager.save()
      return
    }
  }

  private onGoldChanged = () => {
    const missions = this.getActiveMissions()
    if (!missions) return
    const save = SaveManager.get()
    if (!save) return
    for (const m of missions) {
      if (m.claimed || m.progress >= m.target || m.type !== 'gold' as MissionType) continue
      m.progress = Math.min(m.target, save.gold)
      // don't save spam — gold_changed fires frequently
    }
  }

  private getActiveMissions() {
    const save = SaveManager.get()
    if (!save) return null
    const now = new Date()
    const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
    if (save.missionDate !== dateStr) {
      save.dailyMissions = DailyMissionConfig.generateDaily(parseInt(dateStr))
      save.missionDate = dateStr
    }
    return save.dailyMissions ?? []
  }
}
