import { director } from 'cc'
import { Difficulty, ElementType } from '../../config/GameConfig'
import { clearDailySeed } from '../utils/SeededRandom'

export interface StageResultData {
  win: boolean
  stage: number
  gold: number
  diamond: number
  kills: number
  hits: number
  maxStageReached: number
  elapsedTime?: number
  difficulty: Difficulty
  endlessWaves?: number
  collectedItems?: string[]
}

export interface RunState {
  hp: number
  maxHp: number
  attackDamage: number
  attackLevel: number
  bulletCount: number
  pierceCount: number
  fireRateMultiplier: number
  shieldCount: number
  maxShieldCount: number
  critRate: number
  critDamage: number
  rangeMultiplier: number
  goldMultiplier: number
  diamondMultiplier: number
  bulletElement: ElementType
  appliedMilestones: number[]
  totalKills: number
  hasSplitShot: boolean
  hasExplodeShot: boolean
  hasChainLightning: boolean
  chainLightningCount: number
  splitShotCount: number
  moveSpeedMult: number
  lifeStealPercent: number
  thornsPercent: number
  runLevel: number
  runXp: number
  runXpToNext: number
  hasHoming: boolean
  hasRegen: boolean
  magnetRangeMult: number
  xpMult: number
  unlockedSkills: string[]
  accumulatedGold: number
  accumulatedDiamond: number
  stagesCleared: number
}

export class SceneManager {
  static currentStage = 1
  static currentDifficulty: Difficulty = 'normal'
  static lastResult: StageResultData | null = null
  static runState: RunState | null = null
  static isEndlessMode = false
  static endlessWave = 0
  static isDailyChallenge = false
  static dailySeed = 0
  static isArenaMode = false
  static arenaOpponent: any = null

  static goHome() {
    clearDailySeed()
    SceneManager.isDailyChallenge = false
    SceneManager.lastResult = null
    SceneManager.runState = null
    SceneManager.isArenaMode = false
    director.loadScene('Home')
  }

  static goGame(stage?: number, difficulty?: Difficulty) {
    SceneManager.currentStage = stage ?? 1
    if (difficulty) SceneManager.currentDifficulty = difficulty
    SceneManager.lastResult = null
    SceneManager.isDailyChallenge = false
    SceneManager.isArenaMode = false
    director.loadScene('Game')
  }

  static goDailyChallenge() {
    const today = new Date()
    SceneManager.dailySeed = today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate()
    SceneManager.currentStage = 1
    SceneManager.currentDifficulty = 'normal'
    SceneManager.lastResult = null
    SceneManager.isDailyChallenge = true
    SceneManager.isEndlessMode = false
    SceneManager.isArenaMode = false
    director.loadScene('Game')
  }

  static goArena() {
    SceneManager.isArenaMode = true
    SceneManager.lastResult = null
    SceneManager.runState = null
    SceneManager.isDailyChallenge = false
    SceneManager.isEndlessMode = false
    director.loadScene('Game')
  }

  static goResult() {
    clearDailySeed()
    SceneManager.isDailyChallenge = false
    SceneManager.runState = null
    SceneManager.isArenaMode = false
    director.loadScene('Result')
  }
}
