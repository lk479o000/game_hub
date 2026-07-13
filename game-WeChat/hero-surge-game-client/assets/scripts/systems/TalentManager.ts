import { TalentConfig, TalentNode } from '../../config/TalentConfig'
import { SaveManager } from './SaveManager'

export type TalentState = Record<string, number>

export class TalentManager {
  private state: TalentState = {}
  private talentPoints = 0

  initialize() {
    const save = SaveManager.get()
    this.state = save?.talentLevels ?? {}
    this.talentPoints = save?.talentPoints ?? 0
  }

  getPoints(): number { return this.talentPoints }
  getState(): TalentState { return { ...this.state } }

  getLevel(key: string): number { return this.state[key] ?? 0 }

  canUnlock(node: TalentNode): boolean {
    if (this.getLevel(node.key) >= node.maxLevel) return false
    for (const req of node.requires) {
      if ((this.state[req.key] ?? 0) < req.level) return false
    }
    return this.talentPoints > 0
  }

  unlock(node: TalentNode): boolean {
    if (!this.canUnlock(node)) return false
    this.state[node.key] = (this.state[node.key] ?? 0) + 1
    this.talentPoints--
    this.save()
    return true
  }

  applyEffects(heroState: any) {
    for (const node of TalentConfig.NODES) {
      const level = this.state[node.key] ?? 0
      if (level === 0) continue
      const effects = node.effect(level)
      for (const [key, val] of Object.entries(effects)) {
        switch (key) {
          case 'baseAtkBonus':
            heroState.attackDamage += val
            break
          case 'critRate':
            heroState.critRate = Math.min(heroState.critRate + val, 0.6)
            break
          case 'critDmg':
            heroState.critDamage += val
            break
          case 'bulletCount':
            heroState.bulletCount += val
            break
          case 'fireRate':
            heroState.fireRateMultiplier *= (1 - val)
            break
          case 'maxHpPct':
            heroState.maxHp = Math.round(heroState.maxHp * (1 + val))
            heroState.hp = Math.round(heroState.hp * (1 + val))
            break
          case 'shieldCap':
            heroState.maxShieldCount += val
            break
          case 'regenAmt':
            heroState.regenAmt = (heroState.regenAmt ?? 0) + val
            break
          case 'dmgReduction':
            heroState.dmgReduction = (heroState.dmgReduction ?? 0) + val
            break
          case 'thorns':
            heroState.thornsPercent = Math.min(100, heroState.thornsPercent + Math.round(val * 100))
            break
          case 'goldMult':
            heroState.goldMultiplier *= (1 + val)
            break
          case 'xpMult':
            heroState.xpMult *= (1 + val)
            break
          case 'moveSpeed':
            heroState.moveSpeedMult *= (1 + val)
            break
          case 'magnet':
            heroState.magnetRangeMult *= (1 + val)
            break
        }
      }
    }
  }

  addPoints(amount: number) {
    this.talentPoints += amount
    this.save()
  }

  private save() {
    const save = SaveManager.get()
    if (!save) return
    save.talentLevels = { ...this.state }
    save.talentPoints = this.talentPoints
    SaveManager.save()
  }
}