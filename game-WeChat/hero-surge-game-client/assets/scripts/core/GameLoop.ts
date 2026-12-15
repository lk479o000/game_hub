import { GameContext } from './GameContext'
import { eventBus, GameEvent } from '../utils/EventBus'
import { Difficulty } from '../../config/GameConfig'

export class GameLoop {
  private ctx: GameContext
  private started = false
  private hitstopTimer = 0
  private paused = false

  constructor(ctx?: GameContext) {
    this.ctx = ctx ?? GameContext.get()
    eventBus.on(GameEvent.Hitstop, this.onHitstop)
    eventBus.on(GameEvent.PauseGame, this.onPause)
    eventBus.on(GameEvent.ResumeGame, this.onResume)
  }

  private onHitstop = (duration: number) => {
    this.hitstopTimer = Math.max(this.hitstopTimer, duration)
  }

  private onPause = () => {
    this.paused = true
  }

  private onResume = () => {
    this.paused = false
  }

  isPaused(): boolean {
    return this.paused
  }

  startStage(stage: number = 1, difficulty?: Difficulty) {
    this.ctx.stage.startStage(stage, difficulty)
    this.started = true
  }

  continueStage(stage: number, difficulty?: Difficulty) {
    this.ctx.stage.continueStage(stage, difficulty)
    this.started = true
  }

  update(dt: number) {
    if (this.paused) return
    // 切后台/看广告回来时 dt 可能是几秒，直接喂给逻辑会让敌人瞬移、碰撞穿透、扣血暴涨
    const step = Math.min(dt, 0.05)
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= step
      return
    }
    if (this.started) {
      this.ctx.stage.update(step)
      return
    }
  }

  destroy() {
    this.started = false
    this.paused = false
    eventBus.off(GameEvent.Hitstop, this.onHitstop)
    eventBus.off(GameEvent.PauseGame, this.onPause)
    eventBus.off(GameEvent.ResumeGame, this.onResume)
    this.ctx.destroy()
  }
}
