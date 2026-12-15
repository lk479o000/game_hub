import { sys } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'
import { EquipmentItem, EQUIP_SLOT_ORDER } from '../../config/EquipmentConfig'
import { ActiveMission } from '../../config/DailyMissionConfig'

export interface SaveData {
  saveVersion: number
  slotIndex: number
  maxStage: number
  gold: number
  diamond: number
  selectedHero: string
  dailyBestScore: number
  upgrades: {
    attackLevel: number
    critRate: number
    goldBoost: number
    diamondRate: number
    maxHp: number
    shieldCap: number
    moveSpeed: number
  }
  totalKills: number
  totalGoldEarned: number
  totalPlayTime: number
  bestCombo: number
  totalGames: number
  unlockedAchievements: string[]
  claimedAchievements: string[]
  bgmVolume: number
  sfxVolume: number
  bgmEnabled: boolean
  sfxEnabled: boolean
  tutorialShown: boolean
  talentLevels: Record<string, number>
  talentPoints: number
  equipmentSlots: (EquipmentItem | null)[]
  equipmentInventory: EquipmentItem[]
  dailyMissions?: ActiveMission[]
  missionDate?: string
  companionLevel: number
  companionType: string
  heroTalents: Record<string, number>
  runeLevels: Record<string, number>
}

const SAVE_VERSION = 15
const SAVE_KEY_PREFIX = 'hero_surge_save_'

export class SaveManager {
  private static currentSave: SaveData | null = null
  private static activeSlot: number = 0

  static initialize() {
    if (this.currentSave) return
    this.load(this.activeSlot)
  }

  static readonly MAX_SLOTS = 3

  static listSlots(): { index: number; exists: boolean; gold: number; maxStage: number; totalKills: number; totalPlayTime: number }[] {
    const result: ReturnType<typeof SaveManager.listSlots> = []
    for (let i = 0; i < this.MAX_SLOTS; i++) {
      const raw = sys.localStorage.getItem(`${SAVE_KEY_PREFIX}${i}`)
      if (raw) {
        try {
          const d = JSON.parse(raw) as SaveData
          result.push({ index: i, exists: true, gold: d.gold, maxStage: d.maxStage, totalKills: d.totalKills, totalPlayTime: d.totalPlayTime })
        } catch {
          result.push({ index: i, exists: false, gold: 0, maxStage: 0, totalKills: 0, totalPlayTime: 0 })
        }
      } else {
        result.push({ index: i, exists: false, gold: 0, maxStage: 0, totalKills: 0, totalPlayTime: 0 })
      }
    }
    return result
  }

  static getActiveSlot(): number {
    return this.activeSlot
  }

  static deleteSlot(slotIndex: number) {
    sys.localStorage.removeItem(`${SAVE_KEY_PREFIX}${slotIndex}`)
    if (this.activeSlot === slotIndex) {
      this.currentSave = null
    }
  }

  static load(slotIndex: number): SaveData {
    const raw = sys.localStorage.getItem(`${SAVE_KEY_PREFIX}${slotIndex}`)
    if (raw) {
      try {
        const data = JSON.parse(raw) as SaveData
        this.currentSave = this.migrate(data)
        this.activeSlot = slotIndex
        eventBus.emit(GameEvent.SaveLoaded, this.currentSave)
        return this.currentSave
      } catch (e) {
        console.warn('[SaveManager] 存档数据损坏，使用默认存档', e)
      }
    }
    this.currentSave = this.createDefault(slotIndex)
    this.activeSlot = slotIndex
    return this.currentSave
  }

  static save() {
    if (!this.currentSave) return
    this.currentSave.saveVersion = SAVE_VERSION
    sys.localStorage.setItem(
      `${SAVE_KEY_PREFIX}${this.activeSlot}`,
      JSON.stringify(this.currentSave),
    )
  }

  static get(): SaveData | null {
    return this.currentSave
  }

  static updateGold(amount: number) {
    if (!this.currentSave) return
    this.currentSave.gold += amount
    eventBus.emit(GameEvent.GoldChanged, this.currentSave.gold)
  }

  static updateDiamond(amount: number) {
    if (!this.currentSave) return
    this.currentSave.diamond += amount
    eventBus.emit(GameEvent.DiamondChanged, this.currentSave.diamond)
  }

  static updateBestCombo(combo: number) {
    if (!this.currentSave) return
    if (combo > this.currentSave.bestCombo) {
      this.currentSave.bestCombo = combo
    }
  }

  static addPlayTime(seconds: number) {
    if (!this.currentSave) return
    this.currentSave.totalPlayTime += Math.round(seconds)
  }

  private static createDefault(slotIndex: number): SaveData {
    return {
      saveVersion: SAVE_VERSION,
      slotIndex,
      maxStage: 1,
      gold: 0,
      diamond: 0,
      selectedHero: 'warrior',
      dailyBestScore: 0,
      upgrades: { attackLevel: 1, critRate: 0, goldBoost: 0, diamondRate: 0, maxHp: 0, shieldCap: 0, moveSpeed: 0 },
      totalKills: 0,
      totalGoldEarned: 0,
      totalPlayTime: 0,
      bestCombo: 0,
      totalGames: 0,
      unlockedAchievements: [],
      claimedAchievements: [],
      tutorialShown: false,
      talentLevels: {},
      talentPoints: 0,
      equipmentSlots: new Array(EQUIP_SLOT_ORDER.length).fill(null),
      equipmentInventory: [],
      dailyMissions: [],
      missionDate: '',
      companionLevel: 1,
      companionType: 'drone',
      heroTalents: {},
      runeLevels: {},
      bgmVolume: 0.5,
      sfxVolume: 0.8,
      bgmEnabled: true,
      sfxEnabled: true,
    }
  }

  private static migrate(data: SaveData): SaveData {
    if (data.saveVersion < 2) {
      data.upgrades = data.upgrades ?? { attackLevel: 1, critRate: 0, goldBoost: 0, diamondRate: 0, maxHp: 0, shieldCap: 0, moveSpeed: 0 }
      data.totalKills = data.totalKills ?? 0
      data.totalPlayTime = data.totalPlayTime ?? 0
      data.bestCombo = data.bestCombo ?? 0
      data.totalGames = data.totalGames ?? 0
      data.saveVersion = 2
    }
    if (data.saveVersion < 3) {
      data.upgrades.maxHp = data.upgrades.maxHp ?? 0
      data.upgrades.shieldCap = data.upgrades.shieldCap ?? 0
      data.upgrades.moveSpeed = data.upgrades.moveSpeed ?? 0
      data.saveVersion = 3
    }
    if (data.saveVersion < 4) {
      data.unlockedAchievements = data.unlockedAchievements ?? []
      data.saveVersion = 4
    }
    if (data.saveVersion < 5) {
      data.bgmVolume = data.bgmVolume ?? 0.5
      data.sfxVolume = data.sfxVolume ?? 0.8
      data.bgmEnabled = data.bgmEnabled ?? true
      data.sfxEnabled = data.sfxEnabled ?? true
      data.saveVersion = 5
    }
    if (data.saveVersion < 6) {
      data.claimedAchievements = data.claimedAchievements ?? []
      data.saveVersion = 6
    }
    if (data.saveVersion < 7) {
      data.tutorialShown = data.tutorialShown ?? false
      data.saveVersion = 7
    }
    if (data.saveVersion < 8) {
      data.talentLevels = data.talentLevels ?? {}
      data.talentPoints = data.talentPoints ?? 0
      data.saveVersion = 8
    }
    if (data.saveVersion < 9) {
      data.equipmentSlots = data.equipmentSlots ?? new Array(EQUIP_SLOT_ORDER.length).fill(null)
      data.equipmentInventory = data.equipmentInventory ?? []
      data.saveVersion = 9
    }
    if (data.saveVersion < 10) {
      data.selectedHero = data.selectedHero ?? 'warrior'
      data.saveVersion = 10
    }
    if (data.saveVersion < 11) {
      data.dailyBestScore = data.dailyBestScore ?? 0
      data.saveVersion = 11
    }
    if (data.saveVersion < 12) {
      for (const item of (data.equipmentSlots ?? [])) {
        if (item && (item as any).enhanceLevel === undefined) (item as any).enhanceLevel = 0
      }
      for (const item of (data.equipmentInventory ?? [])) {
        if (item && (item as any).enhanceLevel === undefined) (item as any).enhanceLevel = 0
      }
      data.saveVersion = 12
    }
    if (data.saveVersion < 13) {
      data.dailyMissions = data.dailyMissions ?? []
      data.missionDate = data.missionDate ?? ''
      data.companionLevel = data.companionLevel ?? 1
      data.companionType = data.companionType ?? 'drone'
      data.heroTalents = data.heroTalents ?? {}
      data.saveVersion = 13
    }
    if (data.saveVersion < 14) {
      data.runeLevels = data.runeLevels ?? {}
      data.saveVersion = 14
    }
    if (data.saveVersion < 15) {
      data.totalGoldEarned = data.totalGoldEarned ?? 0
      data.saveVersion = 15
    }
    return data
  }
}
