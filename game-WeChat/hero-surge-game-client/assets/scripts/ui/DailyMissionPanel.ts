import { _decorator, Component, Node, Label, Color, v3, tween, Button } from 'cc'
import { SaveManager } from '../systems/SaveManager'
import { eventBus, GameEvent } from '../utils/EventBus'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { DailyMissionConfig, ActiveMission } from '../../config/DailyMissionConfig'

const { ccclass } = _decorator

@ccclass('DailyMissionPanel')
export class DailyMissionPanel extends Component {
  private overlay: Node | null = null

  show() {
    if (this.overlay) return
    const now = new Date()
    const dateStr = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`
    const save = SaveManager.get()
    if (!save) return
    if (save.missionDate !== dateStr) {
      save.dailyMissions = DailyMissionConfig.generateDaily(parseInt(dateStr))
      save.missionDate = dateStr
      SaveManager.save()
    }
    const missions = save.dailyMissions ?? []

    const overlay = PlaceholderFactory.createColoredNode('mission_overlay', 480, 700, new Color(0, 0, 0, 200))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 60))
    this.overlay = overlay

    const panel = PlaceholderFactory.createColoredNode('mission_panel', 320, 340, new Color(10, 10, 40, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 20, 1))

    const titleN = new Node('Title')
    titleN.setParent(panel)
    titleN.setPosition(v3(0, 150, 1))
    const tl = titleN.addComponent(Label)
    tl.fontSize = 20
    tl.lineHeight = 28
    tl.horizontalAlign = 1
    tl.color = new Color(255, 215, 0, 255)
    tl.string = '每日任务'

    let y = 80
    for (let i = 0; i < missions.length; i++) {
      const m = missions[i]
      const tmpl = DailyMissionConfig.TEMPLATES[m.type]
      const done = m.progress >= m.target
      const pct = Math.min(1, m.progress / m.target)

      const row = PlaceholderFactory.createColoredNode(`mission_${i}`, 280, 52, new Color(done ? 20 : 25, done ? 40 : 25, done ? 25 : 55, 220))
      row.setParent(panel)
      row.setPosition(v3(0, y, 1))
      y -= 60

      const iconN = new Node('icon')
      iconN.setParent(row)
      iconN.setPosition(v3(-125, 10, 1))
      const il = iconN.addComponent(Label)
      il.fontSize = 16
      il.lineHeight = 22
      il.string = tmpl.icon

      const descN = new Node('desc')
      descN.setParent(row)
      descN.setPosition(v3(-100, 12, 1))
      const dl = descN.addComponent(Label)
      dl.fontSize = 11
      dl.lineHeight = 15
      dl.color = done ? new Color(150, 255, 150, 255) : new Color(200, 200, 220, 255)
      dl.string = done ? `${tmpl.label} ✓` : `${tmpl.label} (${m.progress}/${m.target})`

      const rewardN = new Node('reward')
      rewardN.setParent(row)
      rewardN.setPosition(v3(-100, -6, 1))
      const rl = rewardN.addComponent(Label)
      rl.fontSize = 9
      rl.lineHeight = 13
      rl.color = new Color(180, 180, 200, 255)
      const parts: string[] = []
      if (tmpl.rewardGold > 0) parts.push(`${tmpl.rewardGold}💰`)
      if (tmpl.rewardDiamond > 0) parts.push(`${tmpl.rewardDiamond}💎`)
      rl.string = parts.join(' ')

      const barBg = PlaceholderFactory.createColoredNode('bar_bg', 80, 8, new Color(40, 40, 60, 255))
      barBg.setParent(row)
      barBg.setPosition(v3(-70, -18, 1))
      const barFill = PlaceholderFactory.createColoredNode('bar_fill', Math.round(76 * pct), 6, done ? new Color(80, 220, 80, 255) : new Color(100, 150, 255, 255))
      barFill.setParent(barBg)
      barFill.setPosition(v3(-38 + 38 * pct, 0, 1))

      if (done && !m.claimed) {
        const claimBg = PlaceholderFactory.createColoredNode('claim', 52, 22, new Color(60, 130, 60, 230))
        claimBg.setParent(row)
        claimBg.setPosition(v3(110, 6, 1))
        const cl = claimBg.addComponent(Label)
        cl.fontSize = 10
        cl.lineHeight = 14
        cl.horizontalAlign = 1
        cl.verticalAlign = 1
        cl.color = new Color(255, 255, 255, 255)
        cl.string = '领取'
        claimBg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
          m.claimed = true
          SaveManager.updateGold(tmpl.rewardGold)
          SaveManager.updateDiamond(tmpl.rewardDiamond)
          SaveManager.save()
          eventBus.emit(GameEvent.GoldChanged, save.gold)
          eventBus.emit(GameEvent.DiamondChanged, save.diamond)
          this.close()
          this.show()
        })
      } else if (m.claimed) {
        const doneN = new Node('done')
        doneN.setParent(row)
        doneN.setPosition(v3(110, 6, 1))
        const dn = doneN.addComponent(Label)
        dn.fontSize = 10
        dn.lineHeight = 14
        dn.horizontalAlign = 1
        dn.color = new Color(100, 150, 100, 255)
        dn.string = '已领取'
      }
    }

    const closeBg = PlaceholderFactory.createColoredNode('close_btn', 140, 36, new Color(120, 60, 60, 230))
    closeBg.setParent(panel)
    closeBg.setPosition(v3(0, -150, 1))
    const cl = closeBg.addComponent(Label)
    cl.fontSize = 16
    cl.lineHeight = 22
    cl.horizontalAlign = 1
    cl.verticalAlign = 1
    cl.color = new Color(255, 255, 255, 255)
    cl.string = '关闭'
    closeBg.addComponent(Button).node.on(Button.EventType.CLICK, () => this.close())

    panel.setScale(v3(0.3, 0.3, 1))
    tween(panel).to(0.25, { scale: v3(1, 1, 1) }, { easing: 'backOut' }).start()
  }

  close() {
    if (this.overlay) {
      this.overlay.destroy()
      this.overlay = null
    }
  }

  onDestroy() { this.close() }
}
