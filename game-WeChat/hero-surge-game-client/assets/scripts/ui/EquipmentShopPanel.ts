import { _decorator, Component, Node, Label, Color, v3, tween, Button } from 'cc'
import { SaveManager } from '../systems/SaveManager'
import { eventBus, GameEvent } from '../utils/EventBus'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { createRandomEquipment } from '../../config/EquipmentConfig'
import { RARITY_CONFIG } from '../../config/GameConfig'
import { EquipmentItem } from '../../config/EquipmentConfig'

const { ccclass } = _decorator

const EQUIP_PRICE = 300

@ccclass('EquipmentShopPanel')
export class EquipmentShopPanel extends Component {
  private overlay: Node | null = null
  private panel: Node | null = null
  private stocks: { item: EquipmentItem; price: number }[] = []

  show() {
    if (this.overlay) return

    this.stocks = []
    for (let i = 0; i < 3; i++) {
      this.stocks.push({ item: createRandomEquipment(), price: EQUIP_PRICE })
    }

    const overlay = PlaceholderFactory.createColoredNode('equip_shop_overlay', 480, 700, new Color(0, 0, 0, 200))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 60))
    overlay.on(Node.EventType.TOUCH_END, (e) => { e.propagationStopped = true })
    this.overlay = overlay

    const panel = PlaceholderFactory.createColoredNode('equip_shop_panel', 340, 340, new Color(10, 10, 40, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 20, 1))
    this.panel = panel

    const titleN = new Node('Title')
    titleN.setParent(panel)
    titleN.setPosition(v3(0, 155, 1))
    const tl = titleN.addComponent(Label)
    tl.fontSize = 22
    tl.lineHeight = 30
    tl.horizontalAlign = 1
    tl.color = new Color(255, 215, 0, 255)
    tl.string = '装备商店'

    const subtitleN = new Node('Subtitle')
    subtitleN.setParent(panel)
    subtitleN.setPosition(v3(0, 130, 1))
    const sl = subtitleN.addComponent(Label)
    sl.fontSize = 11
    sl.lineHeight = 15
    sl.horizontalAlign = 1
    sl.color = new Color(160, 160, 200, 255)
    sl.string = '每次 3 件随机装备，购买后永久拥有'

    this.createItems()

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

  private createItems() {
    if (!this.panel) return
    let y = 90
    for (let i = 0; i < this.stocks.length; i++) {
      const { item, price } = this.stocks[i]
      const save = SaveManager.get()
      const canAfford = save ? save.gold >= price : false
      const rarityCfg = RARITY_CONFIG[item.rarity]

      const slotBg = PlaceholderFactory.createColoredNode(
        `es_slot_${i}`, 300, 58,
        canAfford ? new Color(25, 25, 55, 220) : new Color(20, 20, 35, 220),
      )
      slotBg.setParent(this.panel)
      slotBg.setPosition(v3(0, y, 1))
      y -= 66

      const rarityN = new Node('rarity')
      rarityN.setParent(slotBg)
      rarityN.setPosition(v3(-135, 18, 1))
      const rl = rarityN.addComponent(Label)
      rl.fontSize = 10
      rl.lineHeight = 14
      rl.horizontalAlign = 1
      rl.color = new Color(rarityCfg.color.r, rarityCfg.color.g, rarityCfg.color.b, 255)
      rl.string = rarityCfg.label

      const nameN = new Node('name')
      nameN.setParent(slotBg)
      nameN.setPosition(v3(-135, -2, 1))
      const nl = nameN.addComponent(Label)
      nl.fontSize = 12
      nl.lineHeight = 16
      nl.color = new Color(rarityCfg.color.r, rarityCfg.color.g, rarityCfg.color.b, 255)
      nl.string = item.label

      const slotTypeN = new Node('slot_type')
      slotTypeN.setParent(slotBg)
      slotTypeN.setPosition(v3(-135, -18, 1))
      const stl = slotTypeN.addComponent(Label)
      stl.fontSize = 9
      stl.lineHeight = 13
      stl.color = new Color(120, 120, 160, 255)
      const slotLabels: Record<string, string> = { weapon_1: '武器①', weapon_2: '武器②', armor: '护甲', accessory_1: '饰品①', accessory_2: '饰品②', special: '特殊' }
      stl.string = slotLabels[item.slot] ?? item.slot

      const statsN = new Node('stats')
      statsN.setParent(slotBg)
      statsN.setPosition(v3(5, 8, 1))
      const sttl = statsN.addComponent(Label)
      sttl.fontSize = 9
      sttl.lineHeight = 12
      sttl.color = new Color(180, 180, 210, 255)
      const statLabels: Record<string, string> = { attack: '攻击', hp: 'HP', critRate: '暴击%', critDamage: '暴伤%', fireRate: '加速%', moveSpeed: '移速%', lifeSteal: '吸血%', thorns: '荆棘%', shieldCap: '护盾', xpMult: '经验%', goldMult: '金币%' }
      const parts: string[] = []
      for (const [k, v] of Object.entries(item.stats)) {
        if (v > 0) parts.push(`${statLabels[k] ?? k}+${v}`)
      }
      sttl.string = parts.join(' ')

      const buyBg = PlaceholderFactory.createColoredNode(`es_buy_${i}`, 52, 24, new Color(canAfford ? 60 : 40, canAfford ? 130 : 80, canAfford ? 60 : 50, 230))
      buyBg.setParent(slotBg)
      buyBg.setPosition(v3(120, 6, 1))
      const bl = buyBg.addComponent(Label)
      bl.fontSize = 11
      bl.lineHeight = 15
      bl.horizontalAlign = 1
      bl.verticalAlign = 1
      bl.color = canAfford ? new Color(255, 215, 0, 255) : new Color(140, 80, 80, 255)
      bl.string = `${price}💰`
      if (canAfford) {
        buyBg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
          const save = SaveManager.get()
          if (!save || save.gold < price) return
          save.gold -= price
          save.equipmentInventory.push(item)
          SaveManager.save()
          eventBus.emit(GameEvent.GoldChanged, save.gold)
          this.stocks.splice(i, 1)
          this.refreshItems()
        })
      }
    }
  }

  private refreshItems() {
    const oldSlots = this.panel!.children.filter(c => c.name.startsWith('es_slot_'))
    for (const c of oldSlots) c.destroy()
    this.createItems()
  }

  close() {
    if (this.overlay) {
      this.overlay.destroy()
      this.overlay = null
      this.panel = null
    }
  }

  onDestroy() {
    this.overlay?.destroy()
    this.panel = null
    this.overlay = null
  }
}
