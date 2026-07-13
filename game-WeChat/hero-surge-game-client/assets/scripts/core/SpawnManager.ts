import { v3 } from 'cc'
import { GAME_CONFIG, DIFFICULTY_CONFIG, Difficulty } from '../../config/GameConfig'
import { EnemyConfig, EnemyTemplate } from '../../config/EnemyConfig'
import { StageConfig, StageConfigManager, WaveConfig } from '../../config/StageConfig'
import { EnemyManager } from './EnemyManager'
import { eventBus, GameEvent } from '../utils/EventBus'
import { SceneManager } from './SceneManager'

interface SpawnQueue {
  type: string
  count: number
  spawned: number
  delayBetween: number
  timer: number
}

export class SpawnManager {
  private queue: SpawnQueue[] = []
  private currentWave = 0
  private waveTimer = 0
  private waveDelay = 2
  private waveInProgress = false
  private stageConfig: StageConfig | null = null
  private difficulty: Difficulty = 'normal'
  private isEndless = false
  private endlessElementDist: Record<import('../../config/GameConfig').ElementType, number> = { none: 100, fire: 0, ice: 0, shadow: 0, thunder: 0, water: 0, light: 0 }

  constructor(private enemyManager: EnemyManager) {}

  startStage(stage: number, difficulty?: Difficulty) {
    this.difficulty = difficulty ?? 'normal'
    this.stageConfig = StageConfigManager.get(stage) ?? null
    this.currentWave = 0
    this.waveTimer = 0
    this.queue = []
    this.waveInProgress = false
    this.isEndless = false
    this.enemyManager.setStage(stage)
    const bossCfg = this.stageConfig ? StageConfigManager.getBossConfig(stage) : undefined
    this.enemyManager.setBossConfig(bossCfg ?? null)
    if (this.stageConfig) {
      this.startNextWave()
    }
  }

  enterEndlessMode() {
    this.isEndless = true
    this.endlessElementDist = StageConfigManager.generateEndlessElementDistribution(0)
  }

  update(dt: number) {
    if (!this.stageConfig && !this.isEndless) return
    if (!this.waveInProgress) {
      this.waveTimer += dt
      if (this.waveTimer >= this.waveDelay) {
        this.startNextWave()
      }
      return
    }
    this.processQueue(dt)
  }

  private startNextWave() {
    if (!this.isEndless && this.stageConfig && this.currentWave >= this.stageConfig.totalWaves) return
    const diffCfg = DIFFICULTY_CONFIG[this.difficulty]
    let wave: WaveConfig
    if (this.isEndless) {
      wave = StageConfigManager.generateEndlessWave(this.currentWave)
      this.endlessElementDist = StageConfigManager.generateEndlessElementDistribution(this.currentWave)
      this.currentWave++
      SceneManager.endlessWave = this.currentWave
      eventBus.emit(GameEvent.EndlessWaveUpdated, this.currentWave)
    } else if (this.stageConfig) {
      if (this.currentWave >= this.stageConfig.totalWaves) return
      wave = this.stageConfig.waves[this.currentWave]
      this.currentWave++
    } else {
      return
    }
    this.queue = wave.enemies.map(e => ({
      type: e.type,
      count: Math.ceil(e.count * diffCfg.waveCountMult),
      spawned: 0,
      delayBetween: 0.5,
      timer: 0,
    }))
    this.waveInProgress = true
    this.waveTimer = 0
    const totalRef = this.stageConfig ? this.stageConfig.totalWaves : 0
    eventBus.emit(GameEvent.WaveStart, this.currentWave, totalRef)
  }

  private processQueue(dt: number) {
    if (this.queue.length === 0) return
    const entry = this.queue[0]
    entry.timer += dt
    if (entry.timer >= entry.delayBetween && entry.spawned < entry.count) {
      this.spawnEnemy(entry.type)
      entry.spawned++
      entry.timer = 0
    }
    if (entry.spawned >= entry.count) {
      this.queue.shift()
    }
    if (this.queue.length === 0) {
      this.waveInProgress = false
      eventBus.emit(GameEvent.WaveEnd, this.currentWave)
    }
  }

  private spawnEnemy(type: string) {
    const template = EnemyConfig.TEMPLATES[type]
    if (!template || !this.stageConfig) return
    const diffCfg = DIFFICULTY_CONFIG[this.difficulty]
    const config = EnemyConfig.getStageEnemyConfig(this.stageConfig.stage, template, diffCfg.enemyHpMult, diffCfg.enemyDmgMult, diffCfg.enemySpeedMult)
    const element = this.pickElement()
    const x = (Math.random() - 0.5) * (GAME_CONFIG.DESIGN_WIDTH - 100)
    const halfH = GAME_CONFIG.DESIGN_HEIGHT / 2
    const pos = v3(x, halfH + 50, 0)
    this.enemyManager.spawn(config, pos, element)
  }

  private pickElement(): import('../../config/GameConfig').ElementType {
    const dist = this.isEndless ? this.endlessElementDist : (this.stageConfig?.elementDistribution ?? { none: 100 })
    const roll = Math.random() * 100
    let cumulative = 0
    for (const [element, chance] of Object.entries(dist)) {
      cumulative += chance
      if (roll < cumulative) return element as import('../../config/GameConfig').ElementType
    }
    return 'none'
  }

  isWaveInProgress(): boolean {
    return this.waveInProgress
  }

  isStageComplete(): boolean {
    if (this.isEndless) return false
    if (!this.stageConfig) return false
    return this.currentWave >= this.stageConfig.totalWaves
      && !this.waveInProgress
      && this.enemyManager.getAliveCount() === 0
  }

  reset() {
    this.queue = []
    this.currentWave = 0
    this.waveTimer = 0
    this.waveInProgress = false
    this.stageConfig = null
    this.isEndless = false
  }
}
