import { director } from 'cc'
import { Difficulty, ElementType } from '../../config/GameConfig'
import { clearDailySeed } from '../utils/SeededRandom'
import type { WeaponSlotData } from '../systems/HeroController'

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
  // 与 HeroController.saveRunState 对齐；缺这几项时续关会把构筑丢了且类型不兼容
  collectedItems: string[]
  runGold: number
  evolutions: string[]
  synergyBonuses: {
    elementDmgMult: number
    fireRateMult: number
    companionDmgMult: number
    extraShieldCap: number
    explosionRadiusMult: number
    freezePierceDmgMult: number
    chainExtraJumps: number
    companionElementShot: boolean
  }
  weaponSlots: (WeaponSlotData | null)[]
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
  /** 下一次进入 Game 场景时直接切无尽模式（结算页“再战无尽”用） */
  static pendingEndlessStart = false
  /** 无尽死亡时留下的构筑快照，避免玩家“再战无尽”从 1 级裸装打第 6 关数值 */
  static lastEndlessRunState: RunState | null = null

  // 场景资源是 2.x 迁移来的 Home.fire.scene / Game.fire.scene / Result.fire.scene，引擎按资源名注册，
  // 所以 loadScene 必须带 .fire：传 'Game' 只会打一条 Error 1209 然后原地不动
  static goHome() {
    clearDailySeed()
    SceneManager.isDailyChallenge = false
    SceneManager.lastResult = null
    SceneManager.runState = null
    SceneManager.isArenaMode = false
    SceneManager.pendingEndlessStart = false
    director.loadScene('Home.fire')
  }

  static goGame(stage?: number, difficulty?: Difficulty) {
    SceneManager.currentStage = stage ?? 1
    if (difficulty) SceneManager.currentDifficulty = difficulty
    SceneManager.lastResult = null
    SceneManager.isDailyChallenge = false
    SceneManager.isArenaMode = false
    // 只有 onStageComplete 续关时才会留 runState（那条路直接 loadScene，不经这里）；
    // 到这儿就是全新开局，留着上一局的 runState/endless 会被接着用
    SceneManager.runState = null
    SceneManager.isEndlessMode = false
    SceneManager.endlessWave = 0
    SceneManager.pendingEndlessStart = false
    director.loadScene('Game.fire')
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
    SceneManager.runState = null
    SceneManager.endlessWave = 0
    SceneManager.pendingEndlessStart = false
    director.loadScene('Game.fire')
  }

  static goArena() {
    SceneManager.isArenaMode = true
    SceneManager.lastResult = null
    SceneManager.runState = null
    SceneManager.isDailyChallenge = false
    SceneManager.isEndlessMode = false
    SceneManager.endlessWave = 0
    SceneManager.pendingEndlessStart = false
    director.loadScene('Game.fire')
  }

  /**
   * 结算页“再战无尽”：有上一局快照就带着构筑重开，否则从零开始。
   * 进入 Game 后由 GameEntry 读到 pendingEndlessStart 并切进无尽。
   */
  static goEndless(difficulty?: Difficulty) {
    SceneManager.currentStage = 6
    if (difficulty) SceneManager.currentDifficulty = difficulty
    SceneManager.lastResult = null
    SceneManager.isDailyChallenge = false
    SceneManager.isArenaMode = false
    SceneManager.isEndlessMode = false
    SceneManager.endlessWave = 0
    SceneManager.runState = SceneManager.lastEndlessRunState
    SceneManager.pendingEndlessStart = true
    director.loadScene('Game.fire')
  }

  static goResult() {
    clearDailySeed()
    SceneManager.runState = null
    SceneManager.isArenaMode = false
    // isDailyChallenge 不能在这里清：ResultScene.onLoad 靠它决定排行榜按钮和每日分数上报
    // Result.fire.scene 没挂任何脚本，结算页只能自己把 ResultScene 补到 Canvas 上；编辑器里挂好后这行会跳过
    director.loadScene('Result.fire', () => {
      const canvas = director.getScene()?.getChildByName('Canvas')
      if (canvas && !canvas.getComponent('ResultScene')) canvas.addComponent('ResultScene')
    })
  }
}
