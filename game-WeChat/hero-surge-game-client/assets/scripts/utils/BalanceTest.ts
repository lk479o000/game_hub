import { StageConfigManager } from '../../config/StageConfig'
import { EnemyConfig } from '../../config/EnemyConfig'
import { HeroConfig } from '../../config/HeroConfig'
import { GAME_CONFIG } from '../../config/GameConfig'
import { DamageCalculator } from '../core/DamageCalculator'

export interface BalanceTestRow {
  stage: number
  wave: number
  enemyType: string
  enemyHp: number
  enemyDef: number
  enemyDmg: number
  heroDmg: number
  heroCritDmg: number
  hitsToKill: number
  goldDrop: number
  diamondDrop: number
  riskLevel: 'safe' | 'balanced' | 'danger' | 'impossible'
}

export class BalanceTestRunner {
  static runAllStages(stageCount: number, heroLevel: number): BalanceTestRow[] {
    const rows: BalanceTestRow[] = []
    for (let s = 1; s <= stageCount; s++) {
      const stage = StageConfigManager.get(s)
      if (!stage) continue
      for (const wave of stage.waves) {
        for (const entry of wave.enemies) {
          const template = EnemyConfig.TEMPLATES[entry.type]
          if (!template) continue
          const config = EnemyConfig.getStageEnemyConfig(s, template)
          const normalDmg = DamageCalculator.calculate({
            baseAttack: GAME_CONFIG.HERO_DEFAULT_ATTACK,
            heroLevel,
            bonusPercent: 0,
            critRate: 0,
            critDamage: 1.5,
            enemyDefense: config.defense,
            bulletElement: 'none',
            enemyElement: 'none',
          }).damage
          const critDmg = DamageCalculator.calculate({
            baseAttack: GAME_CONFIG.HERO_DEFAULT_ATTACK,
            heroLevel,
            bonusPercent: 0,
            critRate: 1,
            critDamage: GAME_CONFIG.CRIT_BASE_DAMAGE,
            enemyDefense: config.defense,
            bulletElement: 'none',
            enemyElement: 'none',
          }).damage
          const hitsToKill = Math.ceil(config.hp / Math.max(1, normalDmg))
          const goldDrop = StageConfigManager.getGoldDrop(s, wave.wave, 1)
          const diamondDrop = StageConfigManager.getDiamondDrop(s, wave.wave, 1)

          let riskLevel: BalanceTestRow['riskLevel'] = 'balanced'
          if (hitsToKill > 150) riskLevel = 'impossible'
          else if (hitsToKill > 80) riskLevel = 'danger'
          else if (hitsToKill < 5) riskLevel = 'safe'

          rows.push({
            stage: s,
            wave: wave.wave,
            enemyType: entry.type,
            enemyHp: config.hp,
            enemyDef: config.defense,
            enemyDmg: config.damage,
            heroDmg: normalDmg,
            heroCritDmg: critDmg,
            hitsToKill,
            goldDrop,
            diamondDrop,
            riskLevel,
          })
        }
      }
    }
    return rows
  }

  static exportCSV(rows: BalanceTestRow[]): string {
    const header = 'stage,wave,enemyType,enemyHp,enemyDef,enemyDmg,heroDmg,heroCritDmg,hitsToKill,goldDrop,diamondDrop,riskLevel'
    const lines = rows.map(r => [
      r.stage, r.wave, r.enemyType, r.enemyHp, r.enemyDef,
      r.enemyDmg, r.heroDmg, r.heroCritDmg, r.hitsToKill,
      r.goldDrop, r.diamondDrop, r.riskLevel,
    ].join(','))
    return header + '\n' + lines.join('\n')
  }
}
