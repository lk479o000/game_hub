import { SaveManager } from './SaveManager'
import { RuneConfig, RuneKey, getRuneBonus } from '../../config/RuneConfig'

export interface RuneBonuses {
  critDamage: number
  lifeSteal: number
  pierce: number
  bullet: number
  fireRate: number
  moveSpeed: number
  goldMult: number
  xpMult: number
  startShield: number
  elementDmg: number
}

export class RuneManager {
  static computeBonuses(): RuneBonuses {
    const save = SaveManager.get()
    const result: RuneBonuses = {
      critDamage: 0, lifeSteal: 0, pierce: 0, bullet: 0,
      fireRate: 0, moveSpeed: 0, goldMult: 0, xpMult: 0,
      startShield: 0, elementDmg: 0,
    }
    if (!save) return result
    const levels = save.runeLevels ?? {}
    for (const [key, level] of Object.entries(levels)) {
      if (level <= 0) continue
      const def = RuneConfig.RUNES[key as RuneKey]
      if (!def) continue
      const e = def.effect
      result.critDamage += (e.critDamage ?? 0) * level
      result.lifeSteal += (e.lifeSteal ?? 0) * level
      result.pierce += (e.pierce ?? 0) * level
      result.bullet += (e.bullet ?? 0) * level
      result.fireRate += (e.fireRate ?? 0) * level
      result.moveSpeed += (e.moveSpeed ?? 0) * level
      result.goldMult += (e.goldMult ?? 0) * level
      result.xpMult += (e.xpMult ?? 0) * level
      result.startShield += (e.startShield ?? 0) * level
      result.elementDmg += (e.elementDmg ?? 0) * level
    }
    return result
  }

  static getLevel(key: RuneKey): number {
    const save = SaveManager.get()
    return save?.runeLevels[key] ?? 0
  }

  static canUpgrade(key: RuneKey): boolean {
    const save = SaveManager.get()
    if (!save) return false
    const level = save.runeLevels[key] ?? 0
    const def = RuneConfig.RUNES[key]
    if (!def) return false
    if (level >= def.maxLevel) return false
    const cost = RuneConfig.getCost(key, level)
    return save.diamond >= cost
  }

  static upgrade(key: RuneKey): boolean {
    const save = SaveManager.get()
    if (!save) return false
    if (!RuneManager.canUpgrade(key)) return false
    const level = save.runeLevels[key] ?? 0
    const cost = RuneConfig.getCost(key, level)
    save.diamond -= cost
    save.runeLevels[key] = level + 1
    return true
  }
}
