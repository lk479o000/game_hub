import { _decorator, Component, Node, Label, Button, Color, v3, tween } from 'cc'
import { SaveManager, SaveData } from '../systems/SaveManager'
import { eventBus, GameEvent } from '../utils/EventBus'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'

const { ccclass } = _decorator

interface UpgradeDef {
  key: keyof SaveData['upgrades']
  label: string
  desc: string
  currency: 'gold' | 'diamond'
  baseCost: number
  costMult: number
  maxLevel: number
  perLevel: number
}

const UPGRADES: UpgradeDef[] = [
  { key: 'attackLevel', label: '攻击力', desc: '初始攻击等级+1',  currency: 'gold', baseCost: 100, costMult: 1.5, maxLevel: 10, perLevel: 1 },
  { key: 'critRate',    label: '暴击率', desc: '基础暴击率+5%',    currency: 'gold', baseCost: 200, costMult: 1.6, maxLevel: 10, perLevel: 5 },
  { key: 'goldBoost',   label: '金币加成', desc: '金币获取+15%',  currency: 'gold', baseCost: 150, costMult: 1.5, maxLevel: 10, perLevel: 15 },
  { key: 'diamondRate', label: '钻石加成', desc: '钻石获取+20%',  currency: 'diamond', baseCost: 30, costMult: 1.6, maxLevel: 10, perLevel: 20 },
  { key: 'maxHp',       label: '生命提升', desc: '最大 HP+10%',   currency: 'gold', baseCost: 120, costMult: 1.5, maxLevel: 10, perLevel: 10 },
  { key: 'shieldCap',   label: '护盾上限', desc: '护盾上限+1',    currency: 'diamond', baseCost: 50, costMult: 1.8, maxLevel: 5,  perLevel: 1 },
  { key: 'moveSpeed',   label: '移速加成', desc: '移动速度+5%',   currency: 'gold', baseCost: 180, costMult: 1.5, maxLevel: 10, perLevel: 5 },
]

@ccclass('UpgradeShop')
export class UpgradeShop extends Component {
  private panel: Node | null = null

  show() {
    if (this.panel) { this.panel.active = true; return }
    this.createPanel()
  }

  hide() {
    if (this.panel) this.panel.active = false
  }

  private createPanel() {
    const panel = new Node('UpgradePanel')
    panel.setParent(this.node)
    panel.setPosition(v3(0, 0, 0))

    const bg = PlaceholderFactory.createColoredNode('shop_bg', 380, 520, new Color(20, 20, 40, 230))
    bg.setParent(panel)
    bg.setPosition(v3(0, 0, 0))

    let y = 220

    const titleLabel = new Node('Title')
    titleLabel.setParent(panel)
    titleLabel.setPosition(v3(0, y, 1))
    const titleText = titleLabel.addComponent(Label)
    titleText.string = '强化商店'
    titleText.fontSize = 28
    titleText.lineHeight = 36
    titleText.color = new Color(255, 215, 0, 255)
    titleText.horizontalAlign = 1
    y -= 40

    const goldNode = new Node('GoldLabel')
    goldNode.setParent(panel)
    goldNode.setPosition(v3(-100, y, 1))
    const goldText = goldNode.addComponent(Label)
    goldText.fontSize = 18
    goldText.lineHeight = 26
    goldText.color = new Color(255, 215, 0, 255)
    goldText.string = `金币: ${SaveManager.get()?.gold ?? 0}`
    const goldDisp = goldText

    const diaNode = new Node('DiaLabel')
    diaNode.setParent(panel)
    diaNode.setPosition(v3(100, y, 1))
    const diaText = diaNode.addComponent(Label)
    diaText.fontSize = 18
    diaText.lineHeight = 26
    diaText.color = new Color(100, 200, 255, 255)
    diaText.string = `钻石: ${SaveManager.get()?.diamond ?? 0}`
    const diaDisp = diaText

    y -= 40

    for (const def of UPGRADES) {
      const row = new Node(`row_${def.key}`)
      row.setParent(panel)
      row.setPosition(v3(0, y, 1))
      y -= 50

      const labelNode = new Node('Label')
      labelNode.setParent(row)
      labelNode.setPosition(v3(-140, 0, 0))
      const lbl = labelNode.addComponent(Label)
      lbl.fontSize = 16
      lbl.lineHeight = 22
      lbl.color = new Color(220, 220, 220, 255)
      lbl.string = def.label

      const levelNode = new Node('Level')
      levelNode.setParent(row)
      levelNode.setPosition(v3(-60, 0, 0))
      const lvlText = levelNode.addComponent(Label)
      lvlText.fontSize = 14
      lvlText.lineHeight = 20
      lvlText.color = new Color(180, 180, 180, 255)
      const save = SaveManager.get()
      const currentLevel = save?.upgrades[def.key] ?? 0
      const maxed = currentLevel >= def.maxLevel
      lvlText.string = maxed ? 'MAX' : `Lv.${currentLevel}/${def.maxLevel}`

      const costNode = new Node('Cost')
      costNode.setParent(row)
      costNode.setPosition(v3(20, 0, 0))
      const costText = costNode.addComponent(Label)
      costText.fontSize = 14
      costText.lineHeight = 20
      costText.color = new Color(180, 180, 180, 255)
      if (!maxed) {
        const cost = Math.round(def.baseCost * Math.pow(def.costMult, currentLevel))
        costText.string = `${cost}${def.currency === 'gold' ? '金' : '钻'}`
      } else {
        costText.string = ''
      }

      const btnBg = PlaceholderFactory.createColoredNode(`btn_${def.key}`, 60, 28, new Color(60, 140, 60, 255))
      btnBg.setParent(row)
      btnBg.setPosition(v3(120, 0, 0))
      const btn = btnBg.addComponent(Button)
      const btnLabel = btnBg.addComponent(Label)
      btnLabel.fontSize = 14
      btnLabel.lineHeight = 20
      btnLabel.horizontalAlign = 1
      btnLabel.verticalAlign = 1
      btnLabel.color = new Color(255, 255, 255, 255)
      btnLabel.string = maxed ? '已满' : '购买'

      if (!maxed) {
        btn.node.on(Button.EventType.CLICK, () => {
          const save = SaveManager.get()
          if (!save) return
          const curLevel = save.upgrades[def.key]
          if (curLevel >= def.maxLevel) return
          const cost = Math.round(def.baseCost * Math.pow(def.costMult, curLevel))
          const currency = save[def.currency]
          if (currency < cost) return
          save[def.currency] -= cost
          save.upgrades[def.key] = curLevel + 1
          if (def.key === 'attackLevel') {
            save.upgrades.attackLevel = Math.min(save.upgrades.attackLevel, 10)
          }
          if (def.key === 'critRate') {
            save.upgrades.critRate = Math.min(save.upgrades.critRate, 50)
          }
          if (def.key === 'maxHp') {
            save.upgrades.maxHp = Math.min(save.upgrades.maxHp, 100)
          }
          if (def.key === 'shieldCap') {
            save.upgrades.shieldCap = Math.min(save.upgrades.shieldCap, 5)
          }
          if (def.key === 'moveSpeed') {
            save.upgrades.moveSpeed = Math.min(save.upgrades.moveSpeed, 50)
          }
          SaveManager.save()
          eventBus.emit(GameEvent.GoldChanged, save.gold)
          eventBus.emit(GameEvent.DiamondChanged, save.diamond)
          goldDisp.string = `金币: ${save.gold}`
          diaDisp.string = `钻石: ${save.diamond}`
          const newLevel = save.upgrades[def.key]
          const nowMaxed = newLevel >= def.maxLevel
          lvlText.string = nowMaxed ? 'MAX' : `Lv.${newLevel}/${def.maxLevel}`
          if (!nowMaxed) {
            const newCost = Math.round(def.baseCost * Math.pow(def.costMult, newLevel))
            costText.string = `${newCost}${def.currency === 'gold' ? '金' : '钻'}`
          } else {
            costText.string = ''
            btnLabel.string = '已满'
            btn.interactable = false
          }
        })
      }

      const descNode = new Node('Desc')
      descNode.setParent(panel)
      descNode.setPosition(v3(0, y + 25, 1))
      const descText = descNode.addComponent(Label)
      descText.fontSize = 12
      descText.lineHeight = 16
      descText.color = new Color(140, 140, 140, 255)
      descText.string = def.desc
      y -= 10
    }

    const closeBg = PlaceholderFactory.createColoredNode('close_btn', 80, 36, new Color(140, 50, 50, 255))
    closeBg.setParent(panel)
    closeBg.setPosition(v3(0, y - 20, 1))
    const closeBtn = closeBg.addComponent(Button)
    const closeLabel = closeBg.addComponent(Label)
    closeLabel.fontSize = 18
    closeLabel.lineHeight = 26
    closeLabel.horizontalAlign = 1
    closeLabel.verticalAlign = 1
    closeLabel.color = new Color(255, 255, 255, 255)
    closeLabel.string = '关闭'
    closeBtn.node.on(Button.EventType.CLICK, () => {
      this.panel!.active = false
    })

    this.panel = panel
    panel.setScale(v3(0.3, 0.3, 1))
    tween(panel).to(0.25, { scale: v3(1, 1, 1) }, { easing: 'backOut' }).start()
  }
}
