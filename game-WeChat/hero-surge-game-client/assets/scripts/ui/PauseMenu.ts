import { _decorator, Component, Node, Label, Color, v3, tween, Button, input, Input, KeyCode } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'
import { SceneManager } from '../core/SceneManager'
import { GameContext } from '../core/GameContext'
import { StageConfigManager } from '../../config/StageConfig'
import { SaveManager } from '../systems/SaveManager'
import { DIFFICULTY_CONFIG } from '../../config/GameConfig'
import { ItemConfig } from '../../config/ItemConfig'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { I18n } from '../utils/I18n'

const { ccclass } = _decorator

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

@ccclass('PauseMenu')
export class PauseMenu extends Component {
  private panel: Node | null = null
  private visible = false

  onLoad() {
    input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this)
    eventBus.on(GameEvent.ResumeGame, this.onResumeEvent)
  }

  private onKeyDown = (event: any) => {
    if (event.keyCode === KeyCode.ESCAPE) {
      // 关闭暂停面板必须走 ResumeGame，否则画面会一直停在暂停状态
      if (this.visible) { eventBus.emit(GameEvent.ResumeGame) } else { this.show() }
    }
  }

  private onResumeEvent = () => { this.hide() }

  show() {
    if (this.visible) return
    this.visible = true
    eventBus.emit(GameEvent.PauseGame)
    this.createPanel()
  }

  hide() {
    if (!this.visible) return
    this.visible = false
    if (this.panel) { this.panel.destroy(); this.panel = null }
  }

  private createPanel() {
    // 全屏压暗层单独放在 panel 外面，避免面板缩放入场时遮罩跟着一起缩放
    const dimmer = PlaceholderFactory.createColoredNode('pause_overlay', 750, 1334, new Color(0, 0, 0, 150))
    dimmer.setParent(this.node)
    dimmer.setPosition(v3(0, 0, 90))
    this.panel = dimmer

    const panel = new Node('PausePanel')
    panel.setParent(dimmer)
    panel.setPosition(v3(0, 0, 1))

    // 道具/属性行数多时 360×440 会溢出，加高到 560×820 留出余量
    const bg = PlaceholderFactory.createColoredNode('pause_bg', 560, 820, new Color(10, 10, 30, 235))
    bg.setParent(panel)
    bg.setPosition(v3(0, 0, 0))

    const ctx = GameContext.get()
    const stage = ctx.stage.getCurrentStage()
    const bossCfg = StageConfigManager.getBossConfig(stage)
    const save = SaveManager.get()

    let y = 330

    const titleNode = new Node('Title')
    titleNode.setParent(panel)
    titleNode.setPosition(v3(0, y, 1))
    const title = titleNode.addComponent(Label)
    title.string = '暂 停'
    title.fontSize = 32
    title.lineHeight = 42
    title.horizontalAlign = 1
    title.color = new Color(255, 255, 255, 255)
    y -= 36

    const infoNode = new Node('Info')
    infoNode.setParent(panel)
    infoNode.setPosition(v3(0, y, 1))
    const info = infoNode.addComponent(Label)
    info.fontSize = 14
    info.lineHeight = 20
    info.horizontalAlign = 1
    info.color = new Color(180, 180, 180, 255)
    const diffCfg = DIFFICULTY_CONFIG[SceneManager.currentDifficulty]
    info.string = `第 ${stage} 关 · ${bossCfg?.name ?? ''} [${diffCfg.label}]\n用时 ${formatTime(ctx.stage.getElapsedTime())}`
    y -= 50

    const statsNode = new Node('Stats')
    statsNode.setParent(panel)
    statsNode.setPosition(v3(0, y, 1))
    const stats = statsNode.addComponent(Label)
    stats.fontSize = 13
    stats.lineHeight = 18
    stats.horizontalAlign = 1
    stats.color = new Color(150, 150, 150, 255)
    stats.string = `击杀: ${ctx.hero.state.stageKills}    连击: ${ctx.hit.getTotalStageHits()}`
    y -= 40

    if (save) {
      const curNode = new Node('Currency')
      curNode.setParent(panel)
      curNode.setPosition(v3(0, y, 1))
      const cur = curNode.addComponent(Label)
      cur.fontSize = 13
      cur.lineHeight = 18
      cur.horizontalAlign = 1
      cur.color = new Color(180, 180, 150, 255)
      cur.string = I18n.t('gold_diamond', save.gold, save.diamond)
      y -= 50
    }

    const items = ctx.hero.state.collectedItems
    if (items.length > 0) {
      const labels = items.map(t => { const type = t.split('@')[0]; return ItemConfig.ITEMS[type]?.label ?? t })
      const perLine = 4
      const lines: string[] = []
      for (let i = 0; i < labels.length; i += perLine) {
        lines.push(labels.slice(i, i + perLine).join('  '))
      }
      const itemStr = I18n.t('pause_items') + ':\n' + lines.map(l => '  ' + l).join('\n')
      const itemNode = new Node('Items')
      itemNode.setParent(panel)
      itemNode.setPosition(v3(0, y, 1))
      const itemLbl = itemNode.addComponent(Label)
      itemLbl.fontSize = 10
      itemLbl.lineHeight = 14
      itemLbl.horizontalAlign = 1
      itemLbl.color = new Color(130, 200, 130, 255)
      itemLbl.string = itemStr
      y -= 14 * lines.length + 20
    }

    const h = ctx.hero.state
    const elemNames: Record<string, string> = { fire: '火', ice: '冰', shadow: '暗', thunder: '雷', water: '水', light: '光' }
    const statsLines = [
      `攻击 ${h.attackDamage}  弹道 ${h.bulletCount}  穿透 ${h.pierceCount}`,
      `射速 ${h.fireRateMultiplier.toFixed(1)}x  暴击 ${Math.round(h.critRate * 100)}%  暴伤 ${Math.round(h.critDamage * 100)}%`,
    ]
    if (h.shieldCount > 0) statsLines[statsLines.length - 1] += `  盾 ${h.shieldCount}`
    const elemName = elemNames[h.bulletElement] ?? ''
    if (elemName) statsLines.push(`元素 ${elemName}  移速 ${h.moveSpeedMult.toFixed(1)}x  Lv.${h.runLevel}`)
    else statsLines[statsLines.length - 1] += `  Lv.${h.runLevel}`
    const runStatsNode = new Node('RunStats')
    runStatsNode.setParent(panel)
    runStatsNode.setPosition(v3(0, y, 1))
    const runStatsLbl = runStatsNode.addComponent(Label)
    runStatsLbl.fontSize = 10
    runStatsLbl.lineHeight = 14
    runStatsLbl.horizontalAlign = 1
    runStatsLbl.color = new Color(180, 200, 220, 255)
    runStatsLbl.string = statsLines.join('\n')
    y -= 14 * statsLines.length + 8

    const audio = ctx.audio
    const toggleBtn = (label: string, enabled: boolean, onClick: () => void, rowY: number) => {
      const bg = PlaceholderFactory.createColoredNode(`setting_${label}`, 72, 24, enabled ? new Color(40, 80, 60, 200) : new Color(60, 40, 40, 200))
      bg.setParent(panel)
      bg.setPosition(v3(-90 + (label === 'BGM' ? 0 : 85), rowY, 1))
      const btn = bg.addComponent(Button)
      const lbl = bg.addComponent(Label)
      lbl.fontSize = 11
      lbl.lineHeight = 16
      lbl.horizontalAlign = 1
      lbl.verticalAlign = 1
      lbl.color = new Color(200, 200, 200, 255)
      const nameMap: Record<string, string> = { BGM: I18n.t('bgm'), SFX: I18n.t('sfx') }
      lbl.string = `${nameMap[label] ?? label} ${enabled ? 'ON' : 'OFF'}`
      btn.node.on(Button.EventType.CLICK, onClick)
    }
    toggleBtn('BGM', audio.isBgmEnabled(), () => {
      audio.setBgmEnabled(!audio.isBgmEnabled())
      if (save) { save.bgmEnabled = audio.isBgmEnabled(); SaveManager.save() }
      this.hide(); this.show()
    }, y + 12)
    toggleBtn('SFX', audio.isSfxEnabled(), () => {
      audio.setSfxEnabled(!audio.isSfxEnabled())
      if (save) { save.sfxEnabled = audio.isSfxEnabled(); SaveManager.save() }
      this.hide(); this.show()
    }, y + 12)
    y -= 26

    const buttons: { label: string; y: number; action: () => void }[] = [
      { label: I18n.t('pause_continue'), y: y + 10, action: () => { eventBus.emit(GameEvent.ResumeGame) } },
      { label: '重新开始', y: y - 40, action: () => { this.hide(); SceneManager.goGame(stage, SceneManager.currentDifficulty) } },
      { label: I18n.t('result_home'), y: y - 90, action: () => { this.hide(); SceneManager.goHome() } },
    ]
    if (SceneManager.isEndlessMode) {
      buttons.push({ label: I18n.t('pause_end_run'), y: y - 140, action: () => {
        this.hide()
        SceneManager.runState = null
        ctx.stage.endEndlessRun()
      }})
    }

    for (const btnDef of buttons) {
      const btnBg = PlaceholderFactory.createColoredNode(`btn_${btnDef.label}`, 160, 40, new Color(50, 60, 90, 255))
      btnBg.setParent(panel)
      btnBg.setPosition(v3(0, btnDef.y, 1))
      const btn = btnBg.addComponent(Button)
      const lbl = btnBg.addComponent(Label)
      lbl.fontSize = 18
      lbl.lineHeight = 26
      lbl.horizontalAlign = 1
      lbl.verticalAlign = 1
      lbl.color = new Color(255, 255, 255, 255)
      lbl.string = btnDef.label
      btn.node.on(Button.EventType.CLICK, btnDef.action)
    }

    PlaceholderFactory.applyPressFeedback(panel)
    panel.setScale(v3(0.3, 0.3, 1))
    tween(panel).to(0.2, { scale: v3(1, 1, 1) }, { easing: 'backOut' }).start()
  }

  onDestroy() {
    input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this)
    eventBus.off(GameEvent.ResumeGame, this.onResumeEvent)
    this.hide()
  }
}
