import { _decorator, Component, Node, Label, Color, v3, tween, Button } from 'cc'
import { TalentConfig, TalentNode } from '../../config/TalentConfig'
import { TalentManager } from '../systems/TalentManager'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'

const { ccclass } = _decorator

const BRANCH_COLORS: Record<string, Color> = {
  offense: new Color(220, 120, 60, 255),
  defense: new Color(80, 180, 220, 255),
  utility: new Color(180, 200, 80, 255),
}

@ccclass('TalentPanel')
export class TalentPanel extends Component {
  private overlay: Node | null = null
  private manager = new TalentManager()

  show() {
    if (this.overlay) return
    this.manager.initialize()

    const overlay = PlaceholderFactory.createColoredNode('talent_overlay', 450, 700, new Color(0, 0, 0, 180))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 50))
    this.overlay = overlay

    const panel = PlaceholderFactory.createColoredNode('talent_panel', 340, 440, new Color(10, 10, 35, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 20, 1))

    let titleY = 190
    const titleN = new Node('Title')
    titleN.setParent(panel)
    titleN.setPosition(v3(0, titleY, 1))
    const titleL = titleN.addComponent(Label)
    titleL.fontSize = 22
    titleL.lineHeight = 30
    titleL.horizontalAlign = 1
    titleL.color = new Color(255, 215, 0, 255)
    titleL.string = `天赋树  (${this.manager.getPoints()} 点)`

    const pointsN = new Node('Points')
    pointsN.setParent(panel)
    pointsN.setPosition(v3(0, titleY - 24, 1))
    const pointsL = pointsN.addComponent(Label)
    pointsL.fontSize = 12
    pointsL.lineHeight = 16
    pointsL.horizontalAlign = 1
    pointsL.color = new Color(180, 180, 180, 255)

    const branchLabels: Record<string, string> = { offense: '攻击', defense: '防御', utility: '通用' }
    const branches: string[] = ['offense', 'defense', 'utility']
    let branchStartY = 150

    const rebuild = () => {
      pointsL.string = `剩余 ${this.manager.getPoints()} 点`
      for (const c of panel.children.filter(c => c.name.startsWith('branch_') || c.name.startsWith('row_'))) c.destroy()

      for (const branch of branches) {
        const nodes = TalentConfig.NODES.filter(n => n.branch === branch)
        if (nodes.length === 0) continue
        const bY = branchStartY
        branchStartY -= nodes.length * 38 + 30

        const bLabelN = new Node(`branch_${branch}`)
        bLabelN.setParent(panel)
        bLabelN.setPosition(v3(0, bY, 1))
        const bL = bLabelN.addComponent(Label)
        bL.fontSize = 14
        bL.lineHeight = 18
        bL.horizontalAlign = 1
        bL.color = BRANCH_COLORS[branch] ?? new Color(200, 200, 200, 255)
        bL.string = `── ${branchLabels[branch] ?? branch} ──`

        let ny = bY - 24
        for (const node of nodes) {
          const level = this.manager.getLevel(node.key)
          const canUnlock = this.manager.canUnlock(node)
          const isMaxed = level >= node.maxLevel
          const rowBg = PlaceholderFactory.createColoredNode(
            `row_${node.key}`, 300, 30,
            isMaxed ? new Color(30, 50, 30, 200) : canUnlock ? new Color(40, 40, 60, 200) : new Color(25, 25, 35, 200),
          )
          rowBg.setParent(panel)
          rowBg.setPosition(v3(0, ny, 1))
          ny -= 34

          const iconN = new Node('icon')
          iconN.setParent(rowBg)
          iconN.setPosition(v3(-130, 2, 1))
          const iconL = iconN.addComponent(Label)
          iconL.fontSize = 14
          iconL.lineHeight = 18
          iconL.horizontalAlign = 1
          iconL.verticalAlign = 1
          iconL.string = node.icon

          const labelN = new Node('label')
          labelN.setParent(rowBg)
          labelN.setPosition(v3(-110, 6, 1))
          const labelL = labelN.addComponent(Label)
          labelL.fontSize = 12
          labelL.lineHeight = 16
          labelL.color = isMaxed ? new Color(150, 200, 150, 255) : new Color(200, 200, 220, 255)
          labelL.string = `${node.label}  Lv.${level}/${node.maxLevel}`

          const descN = new Node('desc')
          descN.setParent(rowBg)
          descN.setPosition(v3(-110, -10, 1))
          const descL = descN.addComponent(Label)
          descL.fontSize = 9
          descL.lineHeight = 12
          descL.color = new Color(140, 140, 140, 255)
          descL.string = node.description

          if (!isMaxed) {
            const btnBg = PlaceholderFactory.createColoredNode(
              `btn_${node.key}`, 52, 22,
              canUnlock ? new Color(60, 130, 60, 230) : new Color(50, 50, 60, 200),
            )
            btnBg.setParent(rowBg)
            btnBg.setPosition(v3(120, 0, 1))
            const btn = btnBg.addComponent(Button)
            const btnL = btnBg.addComponent(Label)
            btnL.fontSize = 11
            btnL.lineHeight = 15
            btnL.horizontalAlign = 1
            btnL.verticalAlign = 1
            btnL.color = canUnlock ? new Color(255, 255, 255, 255) : new Color(100, 100, 100, 200)
            btnL.string = canUnlock ? '升级' : '锁定'
            if (canUnlock) {
              btn.node.on(Button.EventType.CLICK, () => {
                this.manager.unlock(node)
                overlay.destroy()
                this.overlay = null
                this.show()
              })
            }
          } else {
            const maxN = new Node('maxed')
            maxN.setParent(rowBg)
            maxN.setPosition(v3(120, 0, 1))
            const maxL = maxN.addComponent(Label)
            maxL.fontSize = 11
            maxL.lineHeight = 15
            maxL.horizontalAlign = 1
            maxL.verticalAlign = 1
            maxL.color = new Color(100, 200, 100, 255)
            maxL.string = 'MAX'
          }
        }
      }
    }

    rebuild()

    const closeBg = PlaceholderFactory.createColoredNode('close_btn', 80, 32, new Color(120, 60, 60, 230))
    closeBg.setParent(panel)
    closeBg.setPosition(v3(0, -200, 1))
    const closeBtn = closeBg.addComponent(Button)
    const closeLbl = closeBg.addComponent(Label)
    closeLbl.fontSize = 15
    closeLbl.lineHeight = 20
    closeLbl.horizontalAlign = 1
    closeLbl.verticalAlign = 1
    closeLbl.color = new Color(255, 255, 255, 255)
    closeLbl.string = '关闭'
    closeBtn.node.on(Button.EventType.CLICK, () => { overlay.destroy(); this.overlay = null })

    panel.setScale(v3(0.3, 0.3, 1))
    tween(panel).to(0.25, { scale: v3(1, 1, 1) }, { easing: 'backOut' }).start()
  }
}