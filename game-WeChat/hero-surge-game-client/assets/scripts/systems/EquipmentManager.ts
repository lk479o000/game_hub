import { EquipStatKey, EquipmentItem, EQUIP_SLOT_ORDER, createRandomEquipment, getEnhanceMult, getEnhanceCost, getEnhanceRate, MAX_ENHANCE_LEVEL } from '../../config/EquipmentConfig'
import { SaveManager } from './SaveManager'

export class EquipmentManager {
  static computeBonus(): Record<EquipStatKey, number> {
    const save = SaveManager.get()
    if (!save) {
      const empty: Record<string, number> = {}
      for (const k of ['attack', 'hp', 'critRate', 'critDamage', 'fireRate', 'moveSpeed', 'lifeSteal', 'thorns', 'shieldCap', 'xpMult', 'goldMult'] as EquipStatKey[]) empty[k] = 0
      return empty as Record<EquipStatKey, number>
    }
    const total: Record<EquipStatKey, number> = { attack: 0, hp: 0, critRate: 0, critDamage: 0, fireRate: 0, moveSpeed: 0, lifeSteal: 0, thorns: 0, shieldCap: 0, xpMult: 0, goldMult: 0 }
    for (const item of save.equipmentSlots) {
      if (!item) continue
      const mult = getEnhanceMult(item.enhanceLevel)
      for (const key of Object.keys(item.stats) as EquipStatKey[]) {
        total[key] += Math.round(item.stats[key] * mult)
      }
    }
    return total
  }

  static canEnhance(item: EquipmentItem): boolean {
    if (item.enhanceLevel >= MAX_ENHANCE_LEVEL) return false
    const save = SaveManager.get()
    if (!save) return false
    return save.gold >= getEnhanceCost(item.enhanceLevel)
  }

  static enhanceEquipment(item: EquipmentItem): boolean {
    const save = SaveManager.get()
    if (!save) return false
    if (item.enhanceLevel >= MAX_ENHANCE_LEVEL) return false
    const cost = getEnhanceCost(item.enhanceLevel)
    if (save.gold < cost) return false
    const rate = getEnhanceRate(item.enhanceLevel)
    const success = Math.random() < rate
    save.gold -= cost
    if (success) {
      item.enhanceLevel++
    }
    SaveManager.save()
    return success
  }

  static canCraft(rarity: string): boolean {
    const save = SaveManager.get()
    if (!save) return false
    const matching = save.equipmentInventory.filter(e => e.rarity === rarity && rarity !== 'legendary')
    return matching.length >= 3
  }

  static craft(rarity: string): EquipmentItem | null {
    const save = SaveManager.get()
    if (!save) return null
    const rarities = ['common', 'uncommon', 'rare', 'epic', 'legendary']
    const curIdx = rarities.indexOf(rarity)
    if (curIdx < 0 || curIdx >= rarities.length - 1) return null
    const nextRarity = rarities[curIdx + 1] as EquipmentItem['rarity']
    const matching = save.equipmentInventory.filter(e => e.rarity === rarity)
    if (matching.length < 3) return null

    for (let i = 0; i < 3; i++) {
      const idx = save.equipmentInventory.indexOf(matching[i])
      if (idx >= 0) save.equipmentInventory.splice(idx, 1)
    }

    const result = createRandomEquipment(nextRarity)
    save.equipmentInventory.push(result)
    SaveManager.save()
    return result
  }
}