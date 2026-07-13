import { _decorator, Component, Node, Label, Color, v3, tween, Button } from 'cc'
import { SaveManager } from '../systems/SaveManager'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { HeroTalentConfig, HeroTalent } from '../../config/HeroTalentConfig'

const { ccclass } = _decorator

@ccclass('HeroTalentPanel')
export class HeroTalentPanel extends Component {
  private overlay: Node | null = null

  show() {
    if (this.overlay) return
    const save = SaveManager.get()
    if (!save) return
    const heroType = save.selectedHero || 'warrior'
    const talents = HeroTalentConfig.TALENTS[heroType] ?? []

    const overlay = PlaceholderFactory.createColoredNode('hero_talent_overlay', 480, 700, new Color(0, 0, 0, 200))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 60))
    this.overlay = overlay

    const panel = PlaceholderFactory.createColoredNode('hero_talent_panel', 300, 300, new Color(10, 10, 40, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 20, 1))

    const titleN = new Node('Title')
    titleN.setParent(panel)
    titleN.setPosition(v3(0, 135, 1))
    const tl = titleN.addComponent(Label)
    tl.fontSize = 18
    tl.lineHeight = 26
    tl.horizontalAlign = 1
    tl.color = new Color(255, 215, 0, 255)
    tl.string = `${heroType} 专精天赋`

    let y = 90
    for (let i = 0; i < talents.length; i++) {
      const t = talents[i]
      const currentLv = save.heroTalents[t.key] ?? 0
      const maxed = currentLv >= t.maxLevel
      const points = save.talentPoints ?? 0
      const canUp = !maxed && points > 0

      const row = PlaceholderFactory.createColoredNode(`talent_${i}`, 260, 44, new Color(maxed ? 20 : 25, maxed ? 40 : 25, maxed ? 25 : 55, 220))
      row.setParent(panel)
      row.setPosition(v3(0, y, 1))
      y -= 52

      const iconN = new Node('icon')
      iconN.setParent(row)
      iconN.setPosition(v3(-115, 8, 1))
      const il = iconN.addComponent(Label)
      il.fontSize = 14
      il.lineHeight = 20
      il.string = t.icon

      const nameN = new Node('name')
      nameN.setParent(row)
      nameN.setPosition(v3(-95, 10, 1))
      const nl = nameN.addComponent(Label)
      nl.fontSize = 11
      nl.lineHeight = 15
      nl.color = maxed ? new Color(180, 255, 180, 255) : new Color(200, 200, 220, 255)
      nl.string = `${t.label} ${currentLv}/${t.maxLevel}`

      const descN = new Node('desc')
      descN.setParent(row)
      descN.setPosition(v3(-95, -6, 1))
      const dl = descN.addComponent(Label)
      dl.fontSize = 9
      dl.lineHeight = 13
      dl.color = new Color(150, 150, 180, 255)
      dl.string = t.description

      if (canUp) {
        const upBg = PlaceholderFactory.createColoredNode('up', 44, 20, new Color(60, 100, 60, 230))
        upBg.setParent(row)
        upBg.setPosition(v3(105, 6, 1))
        const ul = upBg.addComponent(Label)
        ul.fontSize = 10
        ul.lineHeight = 14
        ul.horizontalAlign = 1
        ul.verticalAlign = 1
        ul.color = new Color(255, 255, 255, 255)
        ul.string = '升级'
        upBg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
          save.heroTalents[t.key] = (save.heroTalents[t.key] ?? 0) + 1
          save.talentPoints! -= 1
          SaveManager.save()
          this.close()
          this.show()
        })
      } else if (maxed) {
        const maxN = new Node('max')
        maxN.setParent(row)
        maxN.setPosition(v3(105, 6, 1))
        const ml = maxN.addComponent(Label)
        ml.fontSize = 9
        ml.lineHeight = 13
        ml.horizontalAlign = 1
        ml.color = new Color(100, 180, 100, 255)
        ml.string = 'MAX'
      }
    }

    const closeBg = PlaceholderFactory.createColoredNode('close_btn', 140, 36, new Color(120, 60, 60, 230))
    closeBg.setParent(panel)
    closeBg.setPosition(v3(0, -135, 1))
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
