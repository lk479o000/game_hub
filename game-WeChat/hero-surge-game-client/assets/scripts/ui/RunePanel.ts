import { _decorator, Component, Node, Label, Color, v3, tween, Button } from 'cc'
import { SaveManager } from '../systems/SaveManager'
import { eventBus, GameEvent } from '../utils/EventBus'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { RuneConfig, RuneKey } from '../../config/RuneConfig'
import { RuneManager } from '../systems/RuneManager'

const { ccclass } = _decorator

const RUNE_ORDER: RuneKey[] = [
  'rune_crit_dmg', 'rune_lifesteal', 'rune_pierce', 'rune_bullet',
  'rune_fire_rate', 'rune_move_speed', 'rune_gold', 'rune_xp',
  'rune_start_shield', 'rune_element_dmg',
]

@ccclass('RunePanel')
export class RunePanel extends Component {
  private overlay: Node | null = null

  show() {
    if (this.overlay) return
    const save = SaveManager.get()
    if (!save) return

    const overlay = PlaceholderFactory.createColoredNode('rune_overlay', 480, 700, new Color(0, 0, 0, 200))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 60))
    this.overlay = overlay

    const panel = PlaceholderFactory.createColoredNode('rune_panel', 340, 440, new Color(10, 10, 40, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 10, 1))

    const titleN = new Node('Title')
    titleN.setParent(panel)
    titleN.setPosition(v3(0, 205, 1))
    const tl = titleN.addComponent(Label)
    tl.fontSize = 20
    tl.lineHeight = 28
    tl.horizontalAlign = 1
    tl.color = new Color(255, 215, 0, 255)
    tl.string = `符文系统   💎 ${save.diamond}`

    let y = 170
    for (const runeKey of RUNE_ORDER) {
      const def = RuneConfig.RUNES[runeKey]
      if (!def) continue
      const level = save.runeLevels[runeKey] ?? 0
      const maxed = level >= def.maxLevel
      const canUp = !maxed && RuneManager.canUpgrade(runeKey)

      const row = PlaceholderFactory.createColoredNode(`rune_${runeKey}`, 310, 32, new Color(maxed ? 20 : 25, maxed ? 40 : 25, maxed ? 25 : 55, 220))
      row.setParent(panel)
      row.setPosition(v3(0, y, 1))
      y -= 36

      const iconN = new Node('icon')
      iconN.setParent(row)
      iconN.setPosition(v3(-145, 6, 1))
      const il = iconN.addComponent(Label)
      il.fontSize = 12
      il.lineHeight = 16
      il.string = def.icon

      const nameN = new Node('name')
      nameN.setParent(row)
      nameN.setPosition(v3(-128, 8, 1))
      const nl = nameN.addComponent(Label)
      nl.fontSize = 10
      nl.lineHeight = 14
      nl.color = new Color(200, 200, 220, 255)
      nl.string = `${def.label} Lv.${level}/${def.maxLevel}`

      const descN = new Node('desc')
      descN.setParent(row)
      descN.setPosition(v3(-128, -6, 1))
      const dl = descN.addComponent(Label)
      dl.fontSize = 8
      dl.lineHeight = 12
      dl.color = new Color(150, 150, 180, 255)
      dl.string = def.description

      if (canUp) {
        const cost = RuneConfig.getCost(runeKey, level)
        const upBg = PlaceholderFactory.createColoredNode('up', 56, 20, new Color(60, 100, 60, 230))
        upBg.setParent(row)
        upBg.setPosition(v3(115, 6, 1))
        const ul = upBg.addComponent(Label)
        ul.fontSize = 9
        ul.lineHeight = 13
        ul.horizontalAlign = 1
        ul.verticalAlign = 1
        ul.color = new Color(255, 255, 255, 255)
        ul.string = `升级 ${cost}💎`
        upBg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
          if (RuneManager.upgrade(runeKey)) {
            SaveManager.save()
            eventBus.emit(GameEvent.DiamondChanged, save.diamond)
            this.close()
            this.show()
          }
        })
      } else if (maxed) {
        const maxN = new Node('max')
        maxN.setParent(row)
        maxN.setPosition(v3(115, 6, 1))
        const ml = maxN.addComponent(Label)
        ml.fontSize = 8
        ml.lineHeight = 12
        ml.horizontalAlign = 1
        ml.color = new Color(100, 180, 100, 255)
        ml.string = 'MAX'
      } else {
        const lockedN = new Node('locked')
        lockedN.setParent(row)
        lockedN.setPosition(v3(115, 6, 1))
        const ll = lockedN.addComponent(Label)
        ll.fontSize = 8
        ll.lineHeight = 12
        ll.horizontalAlign = 1
        ll.color = new Color(140, 80, 80, 255)
        const cost = RuneConfig.getCost(runeKey, level)
        ll.string = `${cost}💎`
      }
    }

    const closeBg = PlaceholderFactory.createColoredNode('close_btn', 140, 36, new Color(120, 60, 60, 230))
    closeBg.setParent(panel)
    closeBg.setPosition(v3(0, -195, 1))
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
