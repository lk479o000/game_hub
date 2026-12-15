import { _decorator, Component, Label, Node, Button, Color, UITransform, v3, tween, Tween } from 'cc'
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
    this.bindStaticUi()
    this.showResult()
  }

  // resultTitle/stageLabel/goldLabel/diamondLabel 这些场景节点没被绑成组件字段（不是 @property），
  // 不主动找出来的话结算页会一直挂着 "第 X 关" 这类编辑器占位文案
  private bindStaticUi() {
    const panel = this.node.getChildByName('ResultPanel') || this.node
    const panelTransform = panel.getComponent(UITransform) ?? panel.addComponent(UITransform)
    panelTransform.setContentSize(750, 1334)

    this.resultTitle = this.ensureLabel(panel, 'resultTitle', 0, 430, 40, 50, new Color(255, 215, 0, 255))
    this.stageLabel = this.ensureLabel(panel, 'stageLabel', 0, 350, 20, 28, new Color(220, 225, 235, 255))
    this.rankLabel = this.ensureLabel(panel, 'rankLabel', 0, 295, 24, 32, new Color(255, 215, 0, 255))
    this.goldLabel = this.ensureLabel(panel, 'goldLabel', 0, 225, 24, 32, new Color(255, 210, 80, 255))
    this.diamondLabel = this.ensureLabel(panel, 'diamondLabel', 0, 185, 20, 26, new Color(150, 220, 255, 255))
    this.statsLabel = this.ensureLabel(panel, 'statsLabel', 0, 70, 17, 24, new Color(225, 228, 238, 255), 640)
    this.statsLabel.overflow = Label.Overflow.RESIZE_HEIGHT
    this.statsLabel.horizontalAlign = Label.HorizontalAlign.CENTER

    // 编辑器搭的这三颗静态按钮 clickEvents 是空数组，点了没反应；真按钮由 createButtons 现场生成，
    // 先把假按钮清掉，免得两套按钮叠在同一块位置上都长得像能点
    for (const dead of ['continueBtn', 'retryBtn', 'homeBtn']) {
      panel.getChildByName(dead)?.destroy()
    }
  }

  private ensureLabel(parent: Node, name: string, x: number, y: number, fontSize: number, lineHeight: number, color: Color, width = 660): Label {
    let node = parent.getChildByName(name)
    if (!node) {
      node = new Node(name)
      node.setParent(parent)
    }
    node.setPosition(v3(x, y, 1))
    const transform = node.getComponent(UITransform) ?? node.addComponent(UITransform)
    transform.setContentSize(width, lineHeight * 2)
    const label = node.getComponent(Label) ?? node.addComponent(Label)
    label.fontSize = fontSize
    label.lineHeight = lineHeight
    label.horizontalAlign = Label.HorizontalAlign.CENTER
    label.verticalAlign = Label.VerticalAlign.CENTER
    label.color = color
    return label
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

    const isEndlessRun = data.endlessWaves !== undefined
    this.isGameComplete = data.win && data.stage >= 6 && !isEndlessRun

    if (this.resultTitle) {
      this.resultTitle.string = this.isGameComplete
        ? '🎉 恭喜通关 🎉'
        : isEndlessRun
          ? '无尽挑战结束'
          : (data.win ? I18n.t('result_title_win') : I18n.t('result_title_lose'))
      this.resultTitle.color = this.isGameComplete ? new Color(255, 215, 0, 255) : (data.win ? new Color(255, 215, 0, 255) : new Color(255, 80, 80, 255))
      this.resultTitle.node.setScale(v3(0.5, 0.5, 1))
      Tween.stopAllByTarget(this.resultTitle.node)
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
        : data.endlessWaves !== undefined
          ? `无尽模式 · 第 ${data.endlessWaves} 波 [${diffCfg.label}]`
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
        const dailyRank = this.getRank(dailyScore)
        this.rankLabel.string = I18n.t('result_rank', dailyRank.label) + `  —  ${I18n.t('result_score', dailyScore)}`
        this.rankLabel.color = dailyRank.color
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
        `总击杀: ${save.totalKills}    最高解锁: ${Math.min(data.maxStageReached, 6)} 关${endlessLine}`
      if (this.isGameComplete && !data.endlessWaves) {
        this.statsLabel.string += '\n恭喜！你已通完全部 6 关！'
      }
      if (data.collectedItems && data.collectedItems.length > 0) {
        const labels = data.collectedItems.map(t => { const type = t.split('@')[0]; return ItemConfig.ITEMS[type]?.label ?? t })
        const perLine = 5
        const maxLines = 2
        const lines: string[] = []
        const maxCount = perLine * maxLines
        for (let i = 0; i < Math.min(labels.length, maxCount); i += perLine) {
          lines.push(labels.slice(i, i + perLine).join(' '))
        }
        const more = labels.length > maxCount ? ` 等 ${labels.length} 件` : ''
        this.statsLabel.string += '\n道具: ' + lines.join('\n      ') + more
      }
    }

    if (data.win && this.goldLabel && this.originalGold > 0) {
      const goldBtnBg = PlaceholderFactory.createColoredNode('btn_double_gold', 150, 36, new Color(200, 160, 40, 255))
      goldBtnBg.setParent(this.node)
      goldBtnBg.setPosition(v3(255, this.goldLabel.node.position.y, 10))
      PlaceholderFactory.addPressFeedback(goldBtnBg)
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
    const buttons: { label: string; action: () => void; color: Color }[] = []
    // 无尽死亡时 endlessWaves 可能是 0（刚切换就死），只要字段存在就按无尽结局处理
    const isEndless = data.endlessWaves !== undefined
    if (isEndless) {
      buttons.push({ label: '再战无尽', action: () => SceneManager.goEndless(data.difficulty), color: new Color(60, 140, 60, 255) })
    } else if (data.win && data.stage < 6) {
      buttons.push({ label: '下一关', action: () => SceneManager.goGame(data.stage + 1, data.difficulty), color: new Color(60, 140, 60, 255) })
    }
    if (!isEndless) {
      buttons.push({ label: '重新挑战', action: () => SceneManager.goGame(data.stage, data.difficulty), color: new Color(100, 100, 120, 255) })
    }
    if (this.isDaily) {
      buttons.push({ label: '排行榜', action: () => {
        const panel = this.getComponent(DailyChallengePanel) ?? this.addComponent(DailyChallengePanel)
        panel.show()
      }, color: new Color(80, 120, 180, 255) })
    }
    buttons.push({ label: I18n.t('result_home'), action: () => SceneManager.goHome(), color: new Color(120, 60, 60, 255) })

    // 从统计区下方开始均匀排布，避免不同结局下按钮悬空或被挤出屏幕
    let y = -300
    for (const btnDef of buttons) {
      const bg = PlaceholderFactory.createColoredNode(`btn_${btnDef.label}`, 220, 44, btnDef.color)
      bg.setParent(this.node)
      bg.setPosition(v3(0, y, 10))
      const btn = bg.addComponent(Button)
      const lbl = bg.addComponent(Label)
      lbl.fontSize = 19
      lbl.lineHeight = 26
      lbl.horizontalAlign = 1
      lbl.verticalAlign = 1
      lbl.color = new Color(255, 255, 255, 255)
      lbl.string = btnDef.label
      PlaceholderFactory.addPressFeedback(bg)
      btn.node.on(Button.EventType.CLICK, btnDef.action)
      y -= 64
    }
  }

  onDestroy() {
  }
}
