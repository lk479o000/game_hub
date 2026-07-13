import { ElementType, GAME_CONFIG } from './GameConfig'

export interface WaveConfig {
  wave: number
  enemies: { type: string; count: number }[]
  isBoss: boolean
}

export interface BossConfig {
  element: ElementType
  hpMultiplier: number
  damageMultiplier: number
  color: { r: number; g: number; b: number }
  name: string
  minionType: string
  minionCountPhase2: number
  minionCountPhase3: number
  style: 'balanced' | 'spiral' | 'fan' | 'ring'
  specialAbility: 'none' | 'root' | 'lava_pool' | 'freeze_breath' | 'shadow_veil' | 'lightning_storm'
  abilityCooldown: number
}

export interface StageConfig {
  stage: number
  name: string
  bgKey: string
  bgmKey: string
  totalWaves: number
  elementDistribution: Record<ElementType, number>
  waves: WaveConfig[]
  goldDropBase: number
  diamondDropBase: number
  baseSpeedBonusTime: number
  boss: BossConfig
}

type SpawnGroup = { type: string; count: number }[][]

const STAGE_WAVE_TEMPLATES: Record<number, SpawnGroup> = {
  1: [
    [{ type: 'normal', count: 3 }],
    [{ type: 'normal', count: 4 }],
    [{ type: 'normal', count: 3 }, { type: 'fast', count: 1 }],
    [{ type: 'normal', count: 5 }],
    [{ type: 'normal', count: 4 }, { type: 'fast', count: 2 }],
    [{ type: 'tank', count: 1 }, { type: 'normal', count: 3 }],
    [{ type: 'fast', count: 4 }, { type: 'normal', count: 2 }],
    [{ type: 'normal', count: 6 }],
    [{ type: 'tank', count: 2 }, { type: 'normal', count: 4 }],
    [{ type: 'boss' }],
  ],
  2: [
    [{ type: 'normal', count: 4 }, { type: 'fast', count: 2 }],
    [{ type: 'normal', count: 3 }, { type: 'shooter', count: 1 }],
    [{ type: 'fast', count: 5 }],
    [{ type: 'tank', count: 2 }, { type: 'normal', count: 3 }],
    [{ type: 'shooter', count: 2 }, { type: 'normal', count: 3 }],
    [{ type: 'fast', count: 4 }, { type: 'shooter', count: 1 }],
    [{ type: 'tank', count: 2 }, { type: 'shooter', count: 2 }],
    [{ type: 'elite', count: 1 }, { type: 'normal', count: 4 }],
    [{ type: 'fast', count: 4 }, { type: 'tank', count: 2 }, { type: 'shooter', count: 2 }],
    [{ type: 'normal', count: 6 }, { type: 'fast', count: 3 }],
    [{ type: 'elite', count: 2 }, { type: 'normal', count: 3 }],
    [{ type: 'boss' }],
  ],
  3: [
    [{ type: 'fast', count: 5 }],
    [{ type: 'normal', count: 4 }, { type: 'shooter', count: 2 }],
    [{ type: 'tank', count: 3 }],
    [{ type: 'fast', count: 5 }, { type: 'shooter', count: 1 }],
    [{ type: 'elite', count: 1 }, { type: 'fast', count: 3 }],
    [{ type: 'splitter', count: 2 }, { type: 'chaser', count: 2 }],
    [{ type: 'tank', count: 2 }, { type: 'shooter', count: 2 }],
    [{ type: 'fast', count: 6 }, { type: 'splitter', count: 1 }],
    [{ type: 'elite', count: 2 }, { type: 'tank', count: 2 }],
    [{ type: 'fast', count: 5 }, { type: 'chaser', count: 2 }],
    [{ type: 'elite', count: 2 }, { type: 'tank', count: 2 }, { type: 'shooter', count: 2 }],
    [{ type: 'splitter', count: 3 }, { type: 'healer', count: 1 }],
    [{ type: 'boss' }],
  ],
  4: [
    [{ type: 'chaser', count: 2 }],
    [{ type: 'fast', count: 5 }, { type: 'shooter', count: 2 }],
    [{ type: 'splitter', count: 2 }, { type: 'chaser', count: 2 }],
    [{ type: 'elite', count: 1 }, { type: 'shooter', count: 2 }],
    [{ type: 'tank', count: 3 }, { type: 'shooter', count: 2 }],
    [{ type: 'bomber', count: 1 }, { type: 'fast', count: 4 }],
    [{ type: 'fast', count: 5 }, { type: 'laser', count: 1 }],
    [{ type: 'shooter', count: 4 }, { type: 'tank', count: 2 }],
    [{ type: 'elite', count: 2 }, { type: 'fast', count: 4 }],
    [{ type: 'bomber', count: 2 }, { type: 'shooter', count: 2 }],
    [{ type: 'shooter', count: 3 }, { type: 'elite', count: 2 }],
    [{ type: 'fast', count: 5 }, { type: 'shooter', count: 3 }, { type: 'tank', count: 2 }],
    [{ type: 'elite', count: 3 }, { type: 'shooter', count: 2 }],
    [{ type: 'splitter', count: 3 }, { type: 'fast', count: 4 }],
    [{ type: 'fast', count: 7 }, { type: 'elite', count: 2 }],
    [{ type: 'tank', count: 4 }, { type: 'shooter', count: 3 }, { type: 'elite', count: 1 }],
    [{ type: 'boss' }],
  ],
  5: [
    [{ type: 'chaser', count: 3 }, { type: 'fast', count: 4 }],
    [{ type: 'elite', count: 2 }, { type: 'chaser', count: 3 }],
    [{ type: 'tank', count: 4 }, { type: 'shooter', count: 3 }],
    [{ type: 'bomber', count: 2 }, { type: 'fast', count: 4 }],
    [{ type: 'fast', count: 7 }, { type: 'elite', count: 2 }],
    [{ type: 'shooter', count: 3 }, { type: 'tank', count: 3 }, { type: 'healer', count: 1 }],
    [{ type: 'splitter', count: 3 }, { type: 'fast', count: 3 }],
    [{ type: 'elite', count: 3 }, { type: 'fast', count: 5 }],
    [{ type: 'normal', count: 8 }, { type: 'shooter', count: 4 }],
    [{ type: 'mine_layer', count: 1 }, { type: 'fast', count: 5 }],
    [{ type: 'tank', count: 4 }, { type: 'elite', count: 2 }],
    [{ type: 'fast', count: 5 }, { type: 'shooter', count: 4 }, { type: 'elite', count: 2 }],
    [{ type: 'bomber', count: 3 }, { type: 'fast', count: 4 }],
    [{ type: 'elite', count: 4 }, { type: 'tank', count: 3 }],
    [{ type: 'shooter', count: 5 }, { type: 'fast', count: 5 }],
    [{ type: 'fast', count: 8 }, { type: 'elite', count: 3 }, { type: 'shooter', count: 3 }],
    [{ type: 'boss' }],
  ],
  6: [
    [{ type: 'elite', count: 3 }, { type: 'chaser', count: 3 }],
    [{ type: 'fast', count: 8 }, { type: 'chaser', count: 2 }],
    [{ type: 'tank', count: 5 }, { type: 'shooter', count: 4 }],
    [{ type: 'splitter', count: 4 }, { type: 'fast', count: 3 }],
    [{ type: 'elite', count: 3 }, { type: 'fast', count: 4 }, { type: 'laser', count: 1 }],
    [{ type: 'bomber', count: 3 }, { type: 'shooter', count: 3 }],
    [{ type: 'shooter', count: 5 }, { type: 'tank', count: 3 }],
    [{ type: 'mine_layer', count: 2 }, { type: 'elite', count: 2 }],
    [{ type: 'elite', count: 3 }, { type: 'fast', count: 6 }],
    [{ type: 'tank', count: 4 }, { type: 'shooter', count: 4 }, { type: 'elite', count: 2 }],
    [{ type: 'fast', count: 8 }, { type: 'elite', count: 4 }],
    [{ type: 'shooter', count: 5 }, { type: 'elite', count: 3 }, { type: 'tank', count: 3 }],
    [{ type: 'splitter', count: 4 }, { type: 'bomber', count: 2 }],
    [{ type: 'elite', count: 5 }, { type: 'fast', count: 5 }],
    [{ type: 'tank', count: 5 }, { type: 'shooter', count: 4 }, { type: 'elite', count: 3 }],
    [{ type: 'mine_layer', count: 2 }, { type: 'bomber', count: 3 }],
    [{ type: 'fast', count: 10 }, { type: 'elite', count: 4 }],
    [{ type: 'shooter', count: 6 }, { type: 'tank', count: 4 }, { type: 'elite', count: 3 }],
    [{ type: 'boss' }],
  ],
}

function generateWaves(stage: number, totalWaves: number): WaveConfig[] {
  const templates = STAGE_WAVE_TEMPLATES[stage] ?? STAGE_WAVE_TEMPLATES[1]
  const waves: WaveConfig[] = []
  for (let i = 0; i < totalWaves; i++) {
    const template = templates[i % templates.length]
    const scaled = template.map(e => ({
      type: e.type,
      count: Math.ceil(e.count * (1 + (stage - 1) * 0.2)),
    }))
    waves.push({
      wave: i + 1,
      enemies: scaled,
      isBoss: i === totalWaves - 1 && stage > 0,
    })
  }
  return waves
}

export const STAGE_COUNT = 6

export class StageConfigManager {
  static readonly STAGE_COUNT = STAGE_COUNT
  static readonly STAGES: StageConfig[] = [
    {
      stage: 1, name: '森林', bgKey: 'bg_forest', bgmKey: 'bgm_forest',
      totalWaves: 10, elementDistribution: { none: 100, fire: 0, ice: 0, shadow: 0, thunder: 0, water: 0, light: 0 },
      waves: generateWaves(1, 10), goldDropBase: 5, diamondDropBase: 0.5, baseSpeedBonusTime: 60,
      boss: { element: 'light', hpMultiplier: 1.0, damageMultiplier: 1.0, color: { r: 180, g: 200, b: 120 }, name: '森林守护者', minionType: 'normal', minionCountPhase2: 2, minionCountPhase3: 3, style: 'fan', specialAbility: 'root', abilityCooldown: 8 },
    },
    {
      stage: 2, name: '火山', bgKey: 'bg_volcano', bgmKey: 'bgm_volcano',
      totalWaves: 12, elementDistribution: { none: 40, fire: 60, ice: 0, shadow: 0, thunder: 0, water: 0, light: 0 },
      waves: generateWaves(2, 12), goldDropBase: 8, diamondDropBase: 0.8, baseSpeedBonusTime: 75,
      boss: { element: 'fire', hpMultiplier: 1.3, damageMultiplier: 1.2, color: { r: 255, g: 80, b: 40 }, name: '熔岩巨兽', minionType: 'fast', minionCountPhase2: 2, minionCountPhase3: 4, style: 'fan', specialAbility: 'lava_pool', abilityCooldown: 10 },
    },
    {
      stage: 3, name: '冰川', bgKey: 'bg_glacier', bgmKey: 'bgm_glacier',
      totalWaves: 12, elementDistribution: { none: 20, fire: 20, ice: 60, shadow: 0, thunder: 0, water: 0, light: 0 },
      waves: generateWaves(3, 12), goldDropBase: 12, diamondDropBase: 1.0, baseSpeedBonusTime: 75,
      boss: { element: 'ice', hpMultiplier: 1.6, damageMultiplier: 1.0, color: { r: 100, g: 200, b: 255 }, name: '冰霜巨龙', minionType: 'tank', minionCountPhase2: 1, minionCountPhase3: 2, style: 'spiral', specialAbility: 'freeze_breath', abilityCooldown: 7 },
    },
    {
      stage: 4, name: '暗影', bgKey: 'bg_shadow', bgmKey: 'bgm_shadow',
      totalWaves: 15, elementDistribution: { none: 30, fire: 0, ice: 0, shadow: 50, thunder: 0, water: 0, light: 20 },
      waves: generateWaves(4, 15), goldDropBase: 18, diamondDropBase: 1.5, baseSpeedBonusTime: 90,
      boss: { element: 'shadow', hpMultiplier: 1.4, damageMultiplier: 1.4, color: { r: 160, g: 100, b: 220 }, name: '暗影领主', minionType: 'shooter', minionCountPhase2: 2, minionCountPhase3: 3, style: 'ring', specialAbility: 'shadow_veil', abilityCooldown: 9 },
    },
    {
      stage: 5, name: '雷霆高原', bgKey: 'bg_thunder', bgmKey: 'bgm_thunder',
      totalWaves: 15, elementDistribution: { none: 30, fire: 0, ice: 0, shadow: 0, thunder: 50, water: 20, light: 0 },
      waves: generateWaves(5, 15), goldDropBase: 25, diamondDropBase: 2.0, baseSpeedBonusTime: 90,
      boss: { element: 'thunder', hpMultiplier: 1.5, damageMultiplier: 1.3, color: { r: 255, g: 230, b: 80 }, name: '雷神霸王', minionType: 'elite', minionCountPhase2: 1, minionCountPhase3: 2, style: 'spiral', specialAbility: 'lightning_storm', abilityCooldown: 10 },
    },
    {
      stage: 6, name: '海洋圣域', bgKey: 'bg_ocean', bgmKey: 'bgm_ocean',
      totalWaves: 18, elementDistribution: { none: 0, fire: 0, ice: 0, shadow: 0, thunder: 30, water: 40, light: 30 },
      waves: generateWaves(6, 18), goldDropBase: 35, diamondDropBase: 3.0, baseSpeedBonusTime: 110,
      boss: { element: 'water', hpMultiplier: 2.0, damageMultiplier: 1.5, color: { r: 100, g: 180, b: 255 }, name: '海神', minionType: 'elite', minionCountPhase2: 2, minionCountPhase3: 4, style: 'balanced', specialAbility: 'root', abilityCooldown: 8 },
    },
  ]

  static get(stage: number): StageConfig | undefined {
    return this.STAGES.find(s => s.stage === stage)
  }

  static getBossConfig(stage: number): BossConfig | undefined {
    return this.get(stage)?.boss
  }

  static getGoldDrop(stage: number, wave: number, goldMultiplier: number): number {
    const cfg = this.get(stage)
    if (!cfg) return 0
    const base = cfg.goldDropBase * (1 + (wave - 1) * 0.1)
    return Math.round(base * goldMultiplier)
  }

  static getDiamondDrop(stage: number, wave: number, diamondMultiplier: number): number {
    const cfg = this.get(stage)
    if (!cfg) return 0
    const base = cfg.diamondDropBase * (1 + (wave - 1) * 0.05)
    return Math.round(base * diamondMultiplier * 10) / 10
  }

  static readonly ENDLESS_ENEMY_POOL = ['normal', 'fast', 'tank', 'shooter', 'splitter', 'bomber', 'chaser', 'elite', 'laser', 'mine_layer', 'healer']
  static readonly ENDLESS_ELEMENT_CYCLE: Record<number, import('../../config/GameConfig').ElementType> = {
    0: 'none', 1: 'fire', 2: 'ice', 3: 'shadow', 4: 'thunder', 5: 'water', 6: 'light',
  }

  static generateEndlessWave(waveIndex: number): WaveConfig {
    const wave = waveIndex + 1
    const isBoss = wave % 10 === 0
    const scaling = 1 + Math.floor(wave / 10) * 0.3
    const enemies: { type: string; count: number }[] = []

    if (isBoss) {
      enemies.push({ type: 'boss', count: 1 })
      const minionCount = Math.ceil(2 * scaling)
      const minionType = this.ENDLESS_ENEMY_POOL[Math.floor(Math.random() * this.ENDLESS_ENEMY_POOL.length)]
      enemies.push({ type: minionType, count: Math.min(minionCount, 6) })
    } else {
      const groupCount = Math.min(2 + Math.floor(wave / 5), 4)
      const types = new Set<string>()
      for (let i = 0; i < groupCount; i++) {
        const type = this.ENDLESS_ENEMY_POOL[Math.floor(Math.random() * this.ENDLESS_ENEMY_POOL.length)]
        if (types.has(type) || (type === 'healer' && types.size > 0 && Math.random() > 0.3)) continue
        types.add(type)
        const count = Math.ceil((2 + Math.floor(wave / 3)) * scaling)
        enemies.push({ type, count: Math.min(count, 10) })
      }
    }

    return { wave, enemies, isBoss }
  }

  static generateEndlessElementDistribution(waveIndex: number): Record<import('../../config/GameConfig').ElementType, number> {
    const primaryIdx = waveIndex % 7
    const primary = this.ENDLESS_ELEMENT_CYCLE[primaryIdx]
    const dist: Record<string, number> = { none: 0, fire: 0, ice: 0, shadow: 0, thunder: 0, water: 0, light: 0 }
    dist.none = 20
    dist[primary] = 60
    const remaining = 20
    const others = Object.keys(dist).filter(k => k !== 'none' && k !== primary)
    dist[others[Math.floor(Math.random() * others.length)]] = remaining
    return dist as Record<import('../../config/GameConfig').ElementType, number>
  }
}
