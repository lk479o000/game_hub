import { GameContext } from '../core/GameContext'
import { eventBus, GameEvent } from '../utils/EventBus'
import { SceneManager } from '../core/SceneManager'
import { Difficulty } from '../../config/GameConfig'
import { WeaponConfig, WeaponKey } from '../../config/WeaponConfig'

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
    // 直接选关（首页/快速开始）是全新构筑进第 N 关，补一点起步强度，
    // 否则 1 级裸装打第 6 关数值必死；续关走 continueStage，不会重复吃这份补偿
    if (stage > 1) {
      const h = this.ctx.hero.state
      const steps = stage - 1
      h.maxHp = Math.round(h.maxHp * (1 + steps * 0.15))
      h.hp = h.maxHp
      h.attackDamage = Math.round(h.attackDamage * (1 + steps * 0.1))
      // 再补一把随机武器（排除当前默认武器），让直选高关不至于只有单武器输出
      const currentKey = h.weaponSlots.find(w => w !== null)?.key
      const candidates = (Object.keys(WeaponConfig.WEAPONS) as WeaponKey[]).filter(k => k !== currentKey)
      if (candidates.length > 0) {
        const pick = candidates[Math.floor(Math.random() * candidates.length)]
        this.ctx.hero.handleWeaponAcquire(pick)
      }
    }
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

    if (this.ctx.spawn.isStageComplete()) {
      this.endStage('win')
    }
  }

  /** 由 GameEntry 在复活倒计时结束后调用，统一走失败结算（含安慰奖励） */
  failStage() {
    if (!this.isRunning) return
    this.endStage('lose')
  }

  /** 第 6 关通关后切入无尽模式，需要重新激活关卡循环 */
  enterEndless() {
    this.stageTimer = 0
    this.isRunning = true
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
