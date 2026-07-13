import { _decorator, Component, Node, Label, Color, v3, tween, Button } from 'cc'
import { SaveManager } from '../systems/SaveManager'
import { eventBus, GameEvent } from '../utils/EventBus'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { CompanionConfig, CompanionId } from '../../config/CompanionConfig'

const { ccclass } = _decorator

@ccclass('CompanionPanel')
export class CompanionPanel extends Component {
  private overlay: Node | null = null

  show() {
    if (this.overlay) return
    const save = SaveManager.get()
    if (!save) return

    const overlay = PlaceholderFactory.createColoredNode('companion_overlay', 480, 700, new Color(0, 0, 0, 200))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 60))
    this.overlay = overlay

    const panel = PlaceholderFactory.createColoredNode('companion_panel', 320, 360, new Color(10, 10, 40, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 20, 1))

    const titleN = new Node('Title')
    titleN.setParent(panel)
    titleN.setPosition(v3(0, 165, 1))
    const tl = titleN.addComponent(Label)
    tl.fontSize = 20
    tl.lineHeight = 28
    tl.horizontalAlign = 1
    tl.color = new Color(255, 215, 0, 255)
    tl.string = '宠物进化'

    const curType = (save.companionType || 'drone') as CompanionId
    const lv = save.companionLevel || 1
    const lvDef = CompanionConfig.LEVELS[lv - 1] ?? CompanionConfig.LEVELS[0]

    const infoN = new Node('info')
    infoN.setParent(panel)
    infoN.setPosition(v3(0, 120, 1))
    const infol = infoN.addComponent(Label)
    infol.fontSize = 13
    infol.lineHeight = 20
    infol.horizontalAlign = 1
    infol.color = new Color(200, 200, 220, 255)
    infol.string = `${CompanionConfig.COMPANION_LABELS[curType]} · Lv.${lv}\n攻击 ×${lvDef.atkMult} HP ×${lvDef.hpMult}`

    let y = 60
    const ids: CompanionId[] = ['drone', 'turret', 'shieldbot']
    for (const id of ids) {
      const bg = PlaceholderFactory.createColoredNode(`type_${id}`, 280, 32, new Color(id === curType ? 40 : 25, id === curType ? 60 : 25, id === curType ? 80 : 55, 220))
      bg.setParent(panel)
      bg.setPosition(v3(0, y, 1))
      y -= 38

      const lbl = bg.addComponent(Label)
      lbl.fontSize = 11
      lbl.lineHeight = 15
      lbl.string = `${id === curType ? '▶ ' : ''}${CompanionConfig.COMPANION_LABELS[id]} — ${CompanionConfig.COMPANION_DESCRIPTIONS[id]}`
      lbl.color = id === curType ? new Color(200, 220, 255, 255) : new Color(140, 140, 180, 255)

      if (id !== curType) {
        bg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
          save.companionType = id
          SaveManager.save()
          this.close()
          this.show()
        })
      }
    }

    if (lv < CompanionConfig.MAX_LEVEL) {
      const nextLv = CompanionConfig.LEVELS[lv]
      const canAfford = save.gold >= nextLv.costGold && save.diamond >= nextLv.costDiamond
      const lvBg = PlaceholderFactory.createColoredNode('level_up', 200, 30, new Color(canAfford ? 60 : 40, canAfford ? 100 : 60, canAfford ? 60 : 50, 230))
      lvBg.setParent(panel)
      lvBg.setPosition(v3(0, -70, 1))
      const ll = lvBg.addComponent(Label)
      ll.fontSize = 11
      ll.lineHeight = 15
      ll.horizontalAlign = 1
      ll.verticalAlign = 1
      ll.color = canAfford ? new Color(200, 255, 200, 255) : new Color(140, 100, 100, 255)
      ll.string = canAfford ? `升级 Lv.${lv}→${lv + 1} (${nextLv.costGold}💰 ${nextLv.costDiamond}💎)` : `金币不足`
      if (canAfford) {
        lvBg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
          save.gold -= nextLv.costGold
          save.diamond -= nextLv.costDiamond
          save.companionLevel = lv + 1
          SaveManager.save()
          eventBus.emit(GameEvent.GoldChanged, save.gold)
          eventBus.emit(GameEvent.DiamondChanged, save.diamond)
          this.close()
          this.show()
        })
      }
    }

    const closeBg = PlaceholderFactory.createColoredNode('close_btn', 140, 36, new Color(120, 60, 60, 230))
    closeBg.setParent(panel)
    closeBg.setPosition(v3(0, -160, 1))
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
