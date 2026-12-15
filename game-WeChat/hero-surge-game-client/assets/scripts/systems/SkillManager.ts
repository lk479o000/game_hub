import { eventBus, GameEvent } from '../utils/EventBus'
import { EnemyManager } from '../core/EnemyManager'
import { HeroController } from './HeroController'

export interface SkillData {
  key: string
  name: string
  description: string
  cooldown: number
  currentCooldown: number
  unlocked: boolean
}

export class SkillManager {
  skills: SkillData[] = [
    { key: 'ultimate', name: '全屏大招', description: '对场上所有敌人造成其最大生命50%的伤害', cooldown: 30, currentCooldown: 0, unlocked: false },
    { key: 'shield', name: '护盾', description: '3秒内无敌', cooldown: 15, currentCooldown: 0, unlocked: false },
    { key: 'time_slow', name: '时间减慢', description: '5秒内敌人减速50%', cooldown: 20, currentCooldown: 0, unlocked: false },
  ]

  timeScale = 1
  timeSlowTimer = 0
  cdrMult = 1
  private enemyManager: EnemyManager | null = null
  private heroController: HeroController | null = null

  setEnemyManager(em: EnemyManager) {
    this.enemyManager = em
  }

  setHeroController(hc: HeroController) {
    this.heroController = hc
  }

  isUnlocked(key: string): boolean {
    return this.skills.find(s => s.key === key)?.unlocked ?? false
  }

  unlock(key: string) {
    const skill = this.skills.find(s => s.key === key)
    if (skill) skill.unlocked = true
    this.emitCooldownState()
  }

  private emitCooldownState() {
    eventBus.emit(GameEvent.SkillCooldownUpdated, this.skills.map(s => ({ key: s.key, cd: s.currentCooldown, max: s.cooldown })))
  }

  useSkill(key: string) {
    const skill = this.skills.find(s => s.key === key)
    if (!skill || !skill.unlocked || skill.currentCooldown > 0) return
    skill.currentCooldown = skill.cooldown * this.cdrMult
    eventBus.emit(GameEvent.SkillUsed, skill.key)
    this.emitCooldownState()

    if (key === 'ultimate') {
      this.triggerUltimate()
    } else if (key === 'shield') {
      this.triggerShield()
    } else if (key === 'time_slow') {
      this.triggerTimeSlow()
    }
  }

  private triggerUltimate() {
    if (!this.enemyManager) return
    const enemies = this.enemyManager.getActiveEnemies()
    for (const e of enemies) {
      if (!e.alive) continue
      const dmg = Math.round(e.maxHp * 0.5)
      this.enemyManager.takeDamage(e, dmg)
      eventBus.emit(GameEvent.DamageNumber, dmg, { x: e.node.position.x, y: e.node.position.y })
    }
    eventBus.emit(GameEvent.ScreenShake, 12)
  }

  private triggerShield() {
    if (this.heroController) {
      this.heroController.activateSkillShield()
    }
  }

  private triggerTimeSlow() {
    this.timeScale = 0.5
    this.timeSlowTimer = 5
    eventBus.emit(GameEvent.TimeSlowChanged, true)
  }

  update(dt: number) {
    let cdChanged = false
    for (const skill of this.skills) {
      if (skill.currentCooldown > 0) {
        const prev = skill.currentCooldown
        skill.currentCooldown = Math.max(0, skill.currentCooldown - dt)
        if (Math.floor(skill.currentCooldown) !== Math.floor(prev)) {
          cdChanged = true
        }
      }
    }
    if (cdChanged) {
      eventBus.emit(GameEvent.SkillCooldownUpdated, this.skills.map(s => ({ key: s.key, cd: s.currentCooldown, max: s.cooldown })))
    }

    if (this.timeSlowTimer > 0) {
      this.timeSlowTimer -= dt
      if (this.timeSlowTimer <= 0) {
        this.timeScale = 1
        eventBus.emit(GameEvent.TimeSlowChanged, false)
      }
    }
  }

  reset() {
    this.timeScale = 1
    this.timeSlowTimer = 0
    for (const skill of this.skills) {
      skill.currentCooldown = 0
    }
    this.emitCooldownState()
  }

  getUnlockedKeys(): string[] {
    return this.skills.filter(s => s.unlocked).map(s => s.key)
  }

  loadUnlockedKeys(keys: string[]) {
    for (const s of this.skills) {
      s.unlocked = keys.includes(s.key)
    }
    this.emitCooldownState()
  }
}
