import { _decorator, Component, Label, Node, Button, Color, v3, tween } from 'cc'
import { SceneManager } from '../core/SceneManager'
import { SaveManager } from '../systems/SaveManager'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { StageConfigManager } from '../../config/StageConfig'
import { ItemConfig } from '../../config/ItemConfig'
import { DIFFICULTY_CONFIG } from '../../config/GameConfig'
import { I18n } from '../utils/I18n'
import { PlatformManager } from '../platform/PlatformManager'
import { DailyChallengePanel } from './DailyChallengePanel'
import { getDailyScoreMultiplier } from '../utils/SeededRandom'

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

const { ccclass } = _decorator

@ccclass('ResultScene')
export class ResultScene extends Component {
  private resultTitle: Label | null = null
  private stageLabel: Label | null = null
  private goldLabel: Label | null = null
  private diamondLabel: Label | null = null
  private statsLabel: Label | null = null
  private rankLabel: Label | null = null
  private isGameComplete = false
  private isDaily = false
  private goldAdPending = false
  private originalGold = 0

  onLoad() {
    const data = SceneManager.lastResult
    if (data) this.originalGold = data.gold
    this.isDaily = SceneManager.isDailyChallenge
    this.showResult()
  }

  private calcScore(data: import('../core/SceneManager').StageResultData): number {
    const diffMult = data.difficulty === 'hell' ? 3 : data.difficulty === 'hard' ? 2 : 1
    const stageMult = data.stage
    const killScore = Math.min(data.kills * 10, 3000)
    const hitScore = Math.min(data.hits * 5, 1500)
    const timePenalty = data.elapsedTime ? Math.min(Math.floor(data.elapsedTime / 10) * 50, 1000) : 500
    const endlessBonus = (data.endlessWaves ?? 0) * 200
    return Math.max(0, (killScore + hitScore + stageMult * 500 + endlessBonus) * diffMult - timePenalty)
  }

  private getRank(score: number): { label: string; color: Color } {
    if (score >= 20000) return { label: I18n.t('rank_S'), color: new Color(255, 215, 0, 255) }
    if (score >= 12000) return { label: I18n.t('rank_A'), color: new Color(80, 220, 80, 255) }
    if (score >= 7000)  return { label: I18n.t('rank_B'), color: new Color(80, 180, 255, 255) }
    if (score >= 3500)  return { label: I18n.t('rank_C'), color: new Color(200, 150, 255, 255) }
    return { label: I18n.t('rank_D'), color: new Color(180, 180, 180, 255) }
  }

  private showResult() {
    const data = SceneManager.lastResult
    if (!data) return

    this.isGameComplete = data.win && data.stage >= 6

    if (this.resultTitle) {
      this.resultTitle.string = this.isGameComplete ? '🎉 恭喜通关 🎉' : (data.win ? I18n.t('result_title_win') : I18n.t('result_title_lose'))
      this.resultTitle.color = this.isGameComplete ? new Color(255, 215, 0, 255) : (data.win ? new Color(255, 215, 0, 255) : new Color(255, 80, 80, 255))
      this.resultTitle.node.setScale(v3(0.5, 0.5, 1))
      tween(this.resultTitle.node)
        .delay(0.1)
        .to(0.35, { scale: v3(1.1, 1.1, 1) }, { easing: 'backOut' })
        .to(0.1, { scale: v3(1, 1, 1) })
        .start()
    }

    const bossCfg = StageConfigManager.getBossConfig(data.stage)
    if (this.stageLabel) {
      const diffCfg = DIFFICULTY_CONFIG[data.difficulty ?? 'normal']
      this.stageLabel.string = this.isDaily
        ? '每日挑战'
        : this.isGameComplete
          ? I18n.t('result_stage_cleared', diffCfg.label)
          : `${I18n.t('stage', data.stage)} ${bossCfg?.name ? '- ' + bossCfg.name : ''} [${diffCfg.label}]`
    }
    if (this.goldLabel) this.goldLabel.string = I18n.t('result_gold', data.gold)
    if (this.diamondLabel) this.diamondLabel.string = I18n.t('result_diamond', data.diamond)

    const score = data.win ? this.calcScore(data) : 0
    if (this.isDaily && data.win) {
      const dailyMult = getDailyScoreMultiplier()
      const dailyScore = Math.round(score * dailyMult)
      if (this.rankLabel) {
        this.rankLabel.string = I18n.t('result_rank', this.getRank(score).label) + `  —  ${I18n.t('result_score', dailyScore)}`
        this.rankLabel.color = this.getRank(score).color
      }
      const save = SaveManager.get()
      if (save && dailyScore > (save.dailyBestScore ?? 0)) {
        save.dailyBestScore = dailyScore
        SaveManager.save()
      }
      PlatformManager.getAdapter().submitDailyScore(dailyScore).catch(() => {})
    } else {
      const rank = this.getRank(score)
      if (this.rankLabel && data.win) {
        this.rankLabel.string = I18n.t('result_rank', rank.label) + `  —  ${I18n.t('result_score', score)}`
        this.rankLabel.color = rank.color
      } else if (this.rankLabel) {
        this.rankLabel.string = ''
      }
    }

    const save = SaveManager.get()
    if (this.statsLabel && save) {
      const timeStr = data.elapsedTime ? formatTime(data.elapsedTime) : '--:--'
      let endlessLine = ''
      if (data.endlessWaves && data.endlessWaves > 0) {
        endlessLine = `\n${I18n.t('result_endless_waves', data.endlessWaves)}`
      }
      this.statsLabel.string =
        `击杀: ${data.kills}    连击: ${data.hits}    用时: ${timeStr}\n` +
        `总击杀: ${save.totalKills}    已通关: ${data.maxStageReached} 关${endlessLine}`
      if (this.isGameComplete && !data.endlessWaves) {
        this.statsLabel.string += '\n恭喜！你已通完全部 6 关！'
      }
      if (data.collectedItems && data.collectedItems.length > 0) {
        const labels = data.collectedItems.map(t => { const type = t.split('@')[0]; return ItemConfig.ITEMS[type]?.label ?? t })
        const perLine = 5
        const lines: string[] = []
        for (let i = 0; i < labels.length; i += perLine) {
          lines.push(labels.slice(i, i + perLine).join(' '))
        }
        this.statsLabel.string += '\n道具: ' + lines.join('\n      ')
      }
    }

    if (data.win && this.goldLabel && this.originalGold > 0) {
      const goldBtnBg = PlaceholderFactory.createColoredNode('btn_double_gold', 140, 32, new Color(200, 160, 40, 255))
      goldBtnBg.setParent(this.node)
      goldBtnBg.setPosition(v3(280, this.goldLabel.node.position.y, 10))
      const goldBtn = goldBtnBg.addComponent(Button)
      const goldLbl = goldBtnBg.addComponent(Label)
      goldLbl.fontSize = 16
      goldLbl.lineHeight = 22
      goldLbl.horizontalAlign = 1
      goldLbl.verticalAlign = 1
      goldLbl.color = new Color(255, 255, 255, 255)
      goldLbl.string = '双倍领取'
      goldBtn.node.on(Button.EventType.CLICK, () => {
        if (this.goldAdPending) return
        this.goldAdPending = true
        goldLbl.string = '广告加载中...'
        PlatformManager.getAdapter().showRewardAd((rewarded) => {
          this.goldAdPending = false
          if (rewarded) {
            const extra = this.originalGold
            const save = SaveManager.get()
            if (save) {
              SaveManager.updateGold(extra)
              save.totalGoldEarned += extra
              SaveManager.save()
            }
            this.goldLabel!.string = I18n.t('result_gold', this.originalGold * 2)
            goldLbl.string = '✓ 已领取'
            goldBtnBg.destroy()
          } else {
            goldLbl.string = '广告未完成'
            this.scheduleOnce(() => { goldLbl.string = '双倍领取' }, 1.5)
          }
        })
      })
    }

    this.createButtons(data)
  }

  private createButtons(data: import('../core/SceneManager').StageResultData) {
    const buttons: { label: string; action: () => void; y: number; color: Color }[] = []
    if (data.endlessWaves && data.endlessWaves > 0) {
      buttons.push({ label: '再来一局', action: () => SceneManager.goGame(1, data.difficulty), y: -100, color: new Color(60, 140, 60, 255) })
    } else if (data.win && data.stage < 6) {
      buttons.push({ label: '下一关', action: () => SceneManager.goGame(data.stage + 1, data.difficulty), y: -100, color: new Color(60, 140, 60, 255) })
    }
    buttons.push({ label: '重新挑战', action: () => SceneManager.goGame(data.stage, data.difficulty), y: -160, color: new Color(100, 100, 120, 255) })
    if (this.isDaily) {
      buttons.push({ label: '排行榜', action: () => {
        const panel = this.getComponent(DailyChallengePanel) ?? this.addComponent(DailyChallengePanel)
        panel.show()
      }, y: -220, color: new Color(80, 120, 180, 255) })
    }
    buttons.push({ label: I18n.t('result_home'), action: () => SceneManager.goHome(), y: this.isDaily ? -280 : -220, color: new Color(120, 60, 60, 255) })

    for (const btnDef of buttons) {
      const bg = PlaceholderFactory.createColoredNode(`btn_${btnDef.label}`, 160, 40, btnDef.color)
      bg.setParent(this.node)
      bg.setPosition(v3(0, btnDef.y, 10))
      const btn = bg.addComponent(Button)
      const lbl = bg.addComponent(Label)
      lbl.fontSize = 18
      lbl.lineHeight = 26
      lbl.horizontalAlign = 1
      lbl.verticalAlign = 1
      lbl.color = new Color(255, 255, 255, 255)
      lbl.string = btnDef.label
      btn.node.on(Button.EventType.CLICK, btnDef.action)
    }
  }

  onDestroy() {
  }
}
