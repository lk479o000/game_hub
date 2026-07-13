import { ItemRarity, RARITY_CONFIG, rollRarity } from './GameConfig'

export type EquipSlot = 'weapon_1' | 'weapon_2' | 'armor' | 'accessory_1' | 'accessory_2' | 'special'

export type EquipStatKey = 'attack' | 'hp' | 'critRate' | 'critDamage' | 'fireRate' | 'moveSpeed' | 'lifeSteal' | 'thorns' | 'shieldCap' | 'xpMult' | 'goldMult'

export interface EquipmentDefinition {
  type: string
  label: string
  slot: EquipSlot
  stats: Record<EquipStatKey, number>
  icon: string
}

export interface EquipmentItem extends EquipmentDefinition {
  rarity: ItemRarity
  enhanceLevel: number
}

export const EQUIP_SLOT_LABELS: Record<EquipSlot, string> = {
  weapon_1: '武器①',
  weapon_2: '武器②',
  armor: '护甲',
  accessory_1: '饰品①',
  accessory_2: '饰品②',
  special: '特殊',
}

export const EQUIP_SLOT_ORDER: EquipSlot[] = ['weapon_1', 'weapon_2', 'armor', 'accessory_1', 'accessory_2', 'special']

const RARITY_STAT_MULT: Record<ItemRarity, number> = {
  common: 1,
  uncommon: 1.5,
  rare: 2.2,
  epic: 3.2,
  legendary: 5,
}

export const MAX_ENHANCE_LEVEL = 10
export const ENHANCE_STAT_PER_LEVEL = 0.1

export function getEnhanceMult(level: number): number {
  return 1 + level * ENHANCE_STAT_PER_LEVEL
}

export function getEnhanceCost(level: number): number {
  if (level < 2) return 200
  if (level < 4) return 400
  if (level < 6) return 800
  if (level < 8) return 1500
  if (level < 10) return 3000
  return 5000
}

const ENHANCE_RATES = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1]

export function getEnhanceRate(level: number): number {
  return ENHANCE_RATES[Math.min(level, ENHANCE_RATES.length - 1)]
}

export function createRandomEquipment(targetRarity?: ItemRarity): EquipmentItem {
  const rarity = targetRarity ?? rollRarity()
  const defs = Object.values(EquipmentConfig.EQUIPMENT)
  const def = defs[Math.floor(Math.random() * defs.length)]
  const mult = RARITY_STAT_MULT[rarity]
  const stats = {} as Record<EquipStatKey, number>
  for (const key of Object.keys(def.stats) as EquipStatKey[]) {
    stats[key] = Math.round(def.stats[key] * mult)
  }
  return { ...def, stats, rarity, enhanceLevel: 0 }
}

function eq(k: string, lbl: string, slot: EquipSlot, partialStats: Partial<Record<EquipStatKey, number>>, icon: string): EquipmentDefinition {
  const allKeys: EquipStatKey[] = ['attack', 'hp', 'critRate', 'critDamage', 'fireRate', 'moveSpeed', 'lifeSteal', 'thorns', 'shieldCap', 'xpMult', 'goldMult']
  const stats = {} as Record<EquipStatKey, number>
  for (const key of allKeys) stats[key] = partialStats[key] ?? 0
  return { type: k, label: lbl, slot, stats, icon }
}

export class EquipmentConfig {
  static readonly EQUIPMENT: Record<string, EquipmentDefinition> = {
    iron_sword:      eq('iron_sword', '铁剑', 'weapon_1', { attack: 10 }, 'equip_sword'),
    silver_blade:    eq('silver_blade', '银刃', 'weapon_1', { attack: 8, critRate: 3 }, 'equip_blade'),
    flame_saber:     eq('flame_saber', '焰刃', 'weapon_1', { attack: 12, lifeSteal: 2 }, 'equip_saber'),
    shadow_dagger:   eq('shadow_dagger', '影匕', 'weapon_2', { attack: 6, critRate: 5, critDamage: 10 }, 'equip_dagger'),
    frost_bow:       eq('frost_bow', '霜弓', 'weapon_2', { attack: 7, fireRate: 5 }, 'equip_bow'),
    rune_staff:      eq('rune_staff', '符文杖', 'weapon_2', { attack: 5, xpMult: 8 }, 'equip_staff'),
    leather_armor:   eq('leather_armor', '皮甲', 'armor', { hp: 30 }, 'equip_leather'),
    chain_mail:      eq('chain_mail', '锁子甲', 'armor', { hp: 50, thorns: 5 }, 'equip_chain'),
    plate_armor:     eq('plate_armor', '板甲', 'armor', { hp: 80 }, 'equip_plate'),
    ring_power:      eq('ring_power', '力量戒', 'accessory_1', { attack: 5, critDamage: 5 }, 'equip_ring_power'),
    ring_defense:    eq('ring_defense', '守护戒', 'accessory_1', { hp: 20, shieldCap: 1 }, 'equip_ring_defense'),
    amulet_speed:    eq('amulet_speed', '疾风坠', 'accessory_2', { moveSpeed: 5 }, 'equip_amulet_speed'),
    amulet_fortune:  eq('amulet_fortune', '幸运坠', 'accessory_2', { goldMult: 10, xpMult: 5 }, 'equip_amulet_fortune'),
    cape_shadow:     eq('cape_shadow', '暗影披风', 'special', { lifeSteal: 4, thorns: 8 }, 'equip_cape'),
    crown_king:      eq('crown_king', '王者冠', 'special', { attack: 8, hp: 25 }, 'equip_crown'),
  }
}

export const EQUIP_SLOT_TYPES: Record<EquipSlot, string[]> = {
  weapon_1: ['iron_sword', 'silver_blade', 'flame_saber'],
  weapon_2: ['shadow_dagger', 'frost_bow', 'rune_staff'],
  armor: ['leather_armor', 'chain_mail', 'plate_armor'],
  accessory_1: ['ring_power', 'ring_defense'],
  accessory_2: ['amulet_speed', 'amulet_fortune'],
  special: ['cape_shadow', 'crown_king'],
}