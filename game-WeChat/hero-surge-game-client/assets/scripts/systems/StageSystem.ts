import { GameContext } from '../core/GameContext'
import { eventBus, GameEvent } from '../utils/EventBus'
import { SceneManager } from '../core/SceneManager'
import { Difficulty } from '../../config/GameConfig'

export type StageResult = 'win' | 'lose'

export class StageSystem {
  private currentStage = 1
  private difficulty: Difficulty = 'normal'
  private isRunning = false
  private stageTimer = 0

  constructor(private ctx: GameContext) {}

  startStage(stage: number, difficulty?: Difficulty) {
    this.currentStage = stage
    this.difficulty = difficulty ?? 'normal'
    this.stageTimer = 0
    this.ctx.hero.reset()
    this.ctx.hit.reset()
    this.ctx.enemies.reset()
    this.ctx.bullets.reset()
    this.ctx.drop.reset()
    this.ctx.pickups.reset()
    this.ctx.skills.reset()
    this.ctx.spawn.startStage(stage, this.difficulty)
    this.ctx.bg.setStage(stage)
    this.isRunning = true
  }

  continueStage(stage: number, difficulty?: Difficulty) {
    this.currentStage = stage
    this.difficulty = difficulty ?? 'normal'
    this.stageTimer = 0
    this.ctx.hit.reset()
    this.ctx.enemies.reset()
    this.ctx.bullets.reset()
    this.ctx.drop.reset()
    this.ctx.pickups.reset()
    this.ctx.skills.reset()
    this.ctx.spawn.startStage(stage, this.difficulty)
    this.ctx.bg.setStage(stage)
    this.isRunning = true
  }

  update(dt: number) {
    if (!this.isRunning) return
    this.stageTimer += dt
    this.ctx.hero.update(dt)
    this.ctx.input.handle(dt)
    this.ctx.spawn.update(dt)
    this.ctx.bullets.update(dt)
    this.ctx.skills.update(dt)
    const enemyDt = dt * this.ctx.skills.timeScale
    this.ctx.enemies.update(enemyDt)
    this.ctx.pickups.update(dt)
    this.ctx.drop.update(dt)
    this.ctx.collision.check(dt)
    this.ctx.companion.update(dt)
    this.ctx.summons.update(dt)

    if (this.ctx.hero.state.hp <= 0 && !this.ctx.hero.isDying) {
      this.endStage('lose')
    } else if (this.ctx.spawn.isStageComplete()) {
      this.endStage('win')
    }
  }

  getElapsedTime(): number {
    return this.stageTimer
  }

  private endStage(result: StageResult) {
    this.isRunning = false
    const elapsed = this.stageTimer
    const rewards = this.ctx.rewards.calculateRewards(
      this.currentStage,
      this.ctx.hit.getTotalStageHits(),
      this.ctx.hero.state.goldMultiplier,
      this.ctx.hero.state.diamondMultiplier,
      elapsed,
      this.difficulty,
    )
    if (result === 'win') {
      eventBus.emit(GameEvent.StageComplete, this.currentStage, rewards)
    } else {
      eventBus.emit(GameEvent.StageFailed, this.currentStage, rewards.consolationRewards)
    }
  }

  getCurrentStage(): number {
    return this.currentStage
  }

  isActive(): boolean {
    return this.isRunning
  }

  endEndlessRun() {
    this.isRunning = false
    const elapsed = this.stageTimer
    const rewards = this.ctx.rewards.calculateRewards(
      this.currentStage,
      this.ctx.hit.getTotalStageHits(),
      this.ctx.hero.state.goldMultiplier,
      this.ctx.hero.state.diamondMultiplier,
      elapsed,
      this.difficulty,
    )
    eventBus.emit(GameEvent.StageComplete, this.currentStage, rewards)
  }

  reset() {
    this.currentStage = 1
    this.isRunning = false
  }
}
