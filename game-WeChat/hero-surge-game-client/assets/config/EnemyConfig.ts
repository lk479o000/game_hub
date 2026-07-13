import { ElementType, GAME_CONFIG } from './GameConfig'

export interface EnemyTemplate {
  type: 'normal' | 'fast' | 'tank' | 'shooter' | 'elite' | 'splitter' | 'bomber' | 'mine_layer' | 'healer' | 'laser' | 'chaser' | 'boss'
  hp: number
  defense: number
  speed: number
  damage: number
  attackInterval: number
  attackRange: number
  score: number
  element: ElementType
}

export class EnemyConfig {
  static readonly TEMPLATES: Record<string, EnemyTemplate> = {
    normal:  { type: 'normal',  hp: 30, defense: 0,   speed: 80,  damage: 5,  attackInterval: 1.5, attackRange: 40,  score: 1,  element: 'none' },
    fast:    { type: 'fast',    hp: 15, defense: 0,   speed: 160, damage: 3,  attackInterval: 1.0, attackRange: 30,  score: 1,  element: 'none' },
    tank:    { type: 'tank',    hp: 120, defense: 30, speed: 40,  damage: 10, attackInterval: 2.0, attackRange: 50,  score: 3,  element: 'none' },
    shooter: { type: 'shooter', hp: 20, defense: 10, speed: 40,  damage: 8,  attackInterval: 2.0, attackRange: 300, score: 2,  element: 'none' },
    elite:   { type: 'elite',   hp: 200, defense: 50, speed: 60,  damage: 15, attackInterval: 1.2, attackRange: 60,  score: 5,  element: 'none' },
    boss:       { type: 'boss',       hp: 500, defense: 60, speed: 25,  damage: 25, attackInterval: 1.5, attackRange: 120, score: 20, element: 'none' },
    splitter:   { type: 'splitter',   hp: 25,  defense: 5,  speed: 100, damage: 4,  attackInterval: 1.5, attackRange: 40,  score: 2,  element: 'none' },
    bomber:     { type: 'bomber',     hp: 35,  defense: 0,  speed: 80,  damage: 20, attackInterval: 2.0, attackRange: 300, score: 3,  element: 'none' },
    mine_layer: { type: 'mine_layer', hp: 50,  defense: 15, speed: 40,  damage: 6,  attackInterval: 3.0, attackRange: 50,  score: 3,  element: 'none' },
    healer:     { type: 'healer',    hp: 30,  defense: 5,  speed: 50,  damage: 2,  attackInterval: 3.0, attackRange: 120, score: 3,  element: 'none' },
    laser:      { type: 'laser',     hp: 25,  defense: 8,  speed: 30,  damage: 7,  attackInterval: 2.0, attackRange: 350, score: 3,  element: 'none' },
    chaser:     { type: 'chaser',    hp: 40,  defense: 5,  speed: 100, damage: 8,  attackInterval: 0,   attackRange: 0,   score: 2,  element: 'none' },
  }

  static getStageEnemyConfig(stage: number, template: EnemyTemplate, difficultyMult = 1, dmgMult = 1, speedMult = 1): EnemyTemplate {
    const stageMultiplier = 1 + (stage - 1) * 0.2
    return {
      ...template,
      hp: Math.round(template.hp * stageMultiplier * difficultyMult),
      defense: Math.round(template.defense + (stage - 1) * 3),
      damage: Math.round(template.damage * stageMultiplier * dmgMult),
      speed: Math.round(template.speed * speedMult),
    }
  }
}
