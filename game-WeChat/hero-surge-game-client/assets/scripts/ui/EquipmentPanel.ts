import { _decorator, Component, Node, Label, Color, v3, tween, Button, Sprite, SpriteFrame, resources } from 'cc'
import { SaveManager } from '../systems/SaveManager'
import { eventBus, GameEvent } from '../utils/EventBus'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { EQUIP_SLOT_LABELS, EQUIP_SLOT_ORDER, EquipSlot, EquipmentItem, EquipmentConfig, createRandomEquipment, MAX_ENHANCE_LEVEL, getEnhanceCost, getEnhanceRate } from '../../config/EquipmentConfig'
import { RARITY_CONFIG } from '../../config/GameConfig'
import { EquipmentManager } from '../systems/EquipmentManager'
import { I18n } from '../utils/I18n'

const { ccclass } = _decorator

@ccclass('EquipmentPanel')
export class EquipmentPanel extends Component {
  private overlay: Node | null = null
  private panel: Node | null = null
  private tab: 'equip' | 'craft' = 'equip'

  show() {
    if (this.overlay) return

    const overlay = PlaceholderFactory.createColoredNode('equip_overlay', 500, 800, new Color(0, 0, 0, 200))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 50))
    this.overlay = overlay

    const panel = PlaceholderFactory.createColoredNode('equip_panel', 360, 480, new Color(10, 10, 35, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 0, 1))
    this.panel = panel

    const titleN = new Node('Title')
    titleN.setParent(panel)
    titleN.setPosition(v3(0, 220, 1))
    const tl = titleN.addComponent(Label)
    tl.fontSize = 24
    tl.lineHeight = 32
    tl.horizontalAlign = 1
    tl.color = new Color(255, 215, 0, 255)
    tl.string = '装备'

    this.createTabButtons()
    this.createEquipContent()
    this.createCloseButton()
  }

  private createTabButtons() {
    if (!this.panel) return
    const tabs = ['equip', 'craft'] as const
    for (let i = 0; i < tabs.length; i++) {
      const bg = PlaceholderFactory.createColoredNode(`tab_${tabs[i]}`, 100, 30, new Color(40, 50, 80, 230))
      bg.setParent(this.panel)
      bg.setPosition(v3(-60 + i * 120, 185, 1))
      const lbl = bg.addComponent(Label)
      lbl.fontSize = 14
      lbl.lineHeight = 20
      lbl.horizontalAlign = 1
      lbl.verticalAlign = 1
      lbl.color = new Color(255, 255, 255, 255)
      lbl.string = tabs[i] === 'equip' ? '装备栏' : '合成'
      bg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
        this.tab = tabs[i]
        this.refreshContent()
      })
    }
  }

  private refreshContent() {
    if (!this.panel) return
    const oldContent = this.panel.children.filter(c => c.name.startsWith('content_'))
    for (const c of oldContent) c.destroy()
    if (this.tab === 'equip') this.createEquipContent()
    else this.createCraftContent()
  }

  private createEquipContent() {
    if (!this.panel) return
    const save = SaveManager.get()
    if (!save) return

    const contentBg = PlaceholderFactory.createColoredNode('content_equip', 280, 290, new Color(20, 20, 45, 200))
    contentBg.setParent(this.panel)
    contentBg.setPosition(v3(0, 50, 1))

    let y = 130
    for (let i = 0; i < EQUIP_SLOT_ORDER.length; i++) {
      const slot = EQUIP_SLOT_ORDER[i]
      const item = save.equipmentSlots[i]
      this.createSlotRow(contentBg, slot, item, y)
      y -= 44
    }

    const stats = EquipmentManager.computeBonus()
    const bonusN = new Node('content_bonus')
    bonusN.setParent(this.panel)
    bonusN.setPosition(v3(0, -170, 1))
    const bonusL = bonusN.addComponent(Label)
    bonusL.fontSize = 10
    bonusL.lineHeight = 14
    bonusL.horizontalAlign = 1
    bonusL.color = new Color(180, 180, 200, 255)
    const parts: string[] = []
    const labels: Record<string, string> = { attack: '攻击', hp: 'HP', critRate: '暴击', critDamage: '暴伤', fireRate: '射速', moveSpeed: '移速', lifeSteal: '吸血', thorns: '荆棘', shieldCap: '护盾', xpMult: '经验', goldMult: '金币' }
    for (const [k, v] of Object.entries(stats)) {
      if (v > 0) parts.push(`${labels[k] ?? k} +${v}`)
    }
    bonusL.string = parts.length > 0 ? '装备加成：' + parts.join('  ') : '（未装备任何装备）'

    const buyBg = PlaceholderFactory.createColoredNode('buy_equip', 160, 30, new Color(60, 100, 60, 230))
    buyBg.setParent(this.panel)
    buyBg.setPosition(v3(0, -205, 1))
    const buyL = buyBg.addComponent(Label)
    buyL.fontSize = 12
    buyL.lineHeight = 16
    buyL.horizontalAlign = 1
    buyL.verticalAlign = 1
    buyL.color = new Color(255, 255, 255, 255)
    buyL.string = '购买装备 (300金币)'
    buyBg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
      const save = SaveManager.get()
      if (!save || save.gold < 300) return
      save.gold -= 300
      const eq = createRandomEquipment()
      save.equipmentInventory.push(eq)
      SaveManager.save()
      eventBus.emit(GameEvent.GoldChanged, save.gold)
      this.refreshContent()
    })
  }

  private createSlotRow(parent: Node, slot: EquipSlot, item: EquipmentItem | null, y: number) {
    const bg = PlaceholderFactory.createColoredNode(`slot_${slot}`, 260, 38, new Color(30, 30, 55, 220))
    bg.setParent(parent)
    bg.setPosition(v3(0, y, 1))

    const slotL = new Node('slot_label')
    slotL.setParent(bg)
    slotL.setPosition(v3(-115, 0, 1))
    const sl = slotL.addComponent(Label)
    sl.fontSize = 11
    sl.lineHeight = 15
    sl.color = new Color(140, 140, 180, 255)
    sl.string = EQUIP_SLOT_LABELS[slot]

    if (item) {
      const rarityCfg = RARITY_CONFIG[item.rarity]

      const iconNode = new Node('icon')
      iconNode.setParent(bg)
      iconNode.setPosition(v3(-100, 0, 1))
      const iconSprite = iconNode.addComponent(Sprite)
      const iconPath = `sprites/atlas/ui/${item.icon}`
      resources.load(iconPath, SpriteFrame, (err, frame) => {
        if (!err && frame) {
          iconSprite.spriteFrame = frame
        } else {
          const fallback = PlaceholderFactory.createColoredNode('icon_fb', 22, 22, new Color(rarityCfg.color.r, rarityCfg.color.g, rarityCfg.color.b, 200))
          fallback.setParent(iconNode)
        }
      })

      const nameN = new Node('name')
      nameN.setParent(bg)
      nameN.setPosition(v3(-25, 6, 1))
      const nl = nameN.addComponent(Label)
      nl.fontSize = 12
      nl.lineHeight = 16
      nl.color = new Color(rarityCfg.color.r, rarityCfg.color.g, rarityCfg.color.b, 255)
      nl.string = item.label

      const enhanceN = new Node('enhance_lv')
      enhanceN.setParent(bg)
      enhanceN.setPosition(v3(25, 6, 1))
      const el = enhanceN.addComponent(Label)
      el.fontSize = 9
      el.lineHeight = 13
      const enhanceColor = item.enhanceLevel >= 10 ? new Color(255, 80, 80, 255) : item.enhanceLevel >= 7 ? new Color(255, 200, 50, 255) : item.enhanceLevel >= 4 ? new Color(180, 180, 255, 255) : new Color(180, 180, 180, 255)
      el.color = enhanceColor
      el.string = `+${item.enhanceLevel}`

      const statN = new Node('stat')
      statN.setParent(bg)
      statN.setPosition(v3(-25, -8, 1))
      const sl2 = statN.addComponent(Label)
      sl2.fontSize = 9
      sl2.lineHeight = 13
      sl2.color = new Color(160, 160, 180, 255)
      const parts: string[] = []
      const labels: Record<string, string> = { attack: '攻击', hp: 'HP', critRate: '暴击%', critDamage: '暴伤%', fireRate: '加速%', moveSpeed: '移速%', lifeSteal: '吸血%', thorns: '荆棘%', shieldCap: '护盾', xpMult: '经验%', goldMult: '金币%' }
      for (const [k, v] of Object.entries(item.stats)) {
        if (v > 0) parts.push(`${labels[k] ?? k}+${v}`)
      }
      sl2.string = parts.join(' ')

      const unequipBg = PlaceholderFactory.createColoredNode('unequip', 40, 18, new Color(120, 50, 50, 220))
      unequipBg.setParent(bg)
      unequipBg.setPosition(v3(105, 0, 1))
      const ul = unequipBg.addComponent(Label)
      ul.fontSize = 9
      ul.lineHeight = 13
      ul.horizontalAlign = 1
      ul.verticalAlign = 1
      ul.color = new Color(255, 255, 255, 255)
      ul.string = '卸下'
      unequipBg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
        const save = SaveManager.get()
        if (!save) return
        const idx = EQUIP_SLOT_ORDER.indexOf(slot)
        if (idx < 0) return
        save.equipmentInventory.push(save.equipmentSlots[idx]!)
        save.equipmentSlots[idx] = null
        SaveManager.save()
        this.refreshContent()
      })

      if (item.enhanceLevel < MAX_ENHANCE_LEVEL) {
        const cost = getEnhanceCost(item.enhanceLevel)
        const rate = Math.round(getEnhanceRate(item.enhanceLevel) * 100)
        const canAfford = (SaveManager.get()?.gold ?? 0) >= cost
        const enhBg = PlaceholderFactory.createColoredNode('enhance', 36, 18, new Color(canAfford ? 60 : 40, canAfford ? 100 : 60, canAfford ? 130 : 60, 230))
        enhBg.setParent(bg)
        enhBg.setPosition(v3(143, 0, 1))
        const ehl = enhBg.addComponent(Label)
        ehl.fontSize = 8
        ehl.lineHeight = 11
        ehl.horizontalAlign = 1
        ehl.verticalAlign = 1
        ehl.color = canAfford ? new Color(200, 220, 255, 255) : new Color(120, 100, 100, 255)
        ehl.string = `↑${cost}`
        if (canAfford) {
          enhBg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
            const save = SaveManager.get()
            if (!save) return
            const idx = EQUIP_SLOT_ORDER.indexOf(slot)
            if (idx < 0) return
            const equippedItem = save.equipmentSlots[idx]
            if (!equippedItem) return
            const success = EquipmentManager.enhanceEquipment(equippedItem)
            eventBus.emit(GameEvent.GoldChanged, save.gold)
            const flashN = new Node('enhance_flash')
            flashN.setParent(bg)
            flashN.setPosition(v3(25, 0, 2))
            const fl = flashN.addComponent(Label)
            fl.fontSize = 10
            fl.lineHeight = 14
            fl.horizontalAlign = 1
            fl.verticalAlign = 1
            fl.color = success ? new Color(80, 255, 80, 255) : new Color(255, 80, 80, 255)
            fl.string = success ? '✓' : '✗'
            tween(flashN).delay(0.6).to(0.3, { scale: v3(2, 2, 1) }).call(() => flashN.destroy()).start()
            this.refreshContent()
          })
        }
      }
    } else {
      const emptyN = new Node('empty')
      emptyN.setParent(bg)
      emptyN.setPosition(v3(-25, 0, 1))
      const el = emptyN.addComponent(Label)
      el.fontSize = 10
      el.lineHeight = 14
      el.color = new Color(100, 100, 120, 255)
      el.string = '（空）'
    }
  }

  private createCraftContent() {
    if (!this.panel) return
    const save = SaveManager.get()
    if (!save) return

    const contentBg = PlaceholderFactory.createColoredNode('content_craft', 280, 320, new Color(20, 20, 45, 200))
    contentBg.setParent(this.panel)
    contentBg.setPosition(v3(0, -50, 1))

    let y = -14

    const craftL = new Node('craft_label')
    craftL.setParent(contentBg)
    craftL.setPosition(v3(0, 155, 1))
    const cl = craftL.addComponent(Label)
    cl.fontSize = 13
    cl.horizontalAlign = 1
    cl.color = new Color(200, 200, 220, 255)
    cl.string = '3 件同品质 → 随机更高品质'

    const rarities = ['common', 'uncommon', 'rare', 'epic'] as const
    for (const rarity of rarities) {
      const cfg = RARITY_CONFIG[rarity]
      const matching = save.equipmentInventory.filter(e => e.rarity === rarity)
      const canCraft = matching.length >= 3

      const rowBg = PlaceholderFactory.createColoredNode(`craft_row_${rarity}`, 250, 36, new Color(30, 30, 55, 220))
      rowBg.setParent(contentBg)
      rowBg.setPosition(v3(0, 125 - rarities.indexOf(rarity) * 40, 1))

      const rarityN = new Node('rarity')
      rarityN.setParent(rowBg)
      rarityN.setPosition(v3(-105, 0, 1))
      const rl = rarityN.addComponent(Label)
      rl.fontSize = 11
      rl.lineHeight = 15
      rl.color = new Color(cfg.color.r, cfg.color.g, cfg.color.b, 255)
      rl.string = `${cfg.label} (${matching.length})`

      if (canCraft) {
        const craftBg = PlaceholderFactory.createColoredNode('craft_btn', 60, 22, new Color(60, 100, 60, 230))
        craftBg.setParent(rowBg)
        craftBg.setPosition(v3(90, 0, 1))
        const cl2 = craftBg.addComponent(Label)
        cl2.fontSize = 11
        cl2.lineHeight = 15
        cl2.horizontalAlign = 1
        cl2.verticalAlign = 1
        cl2.color = new Color(255, 255, 255, 255)
        cl2.string = '合成'
        craftBg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
          EquipmentManager.craft(rarity)
          this.refreshContent()
        })
      }
    }

    const invL = new Node('inv_label')
    invL.setParent(contentBg)
    invL.setPosition(v3(0, -60, 1))
    const il = invL.addComponent(Label)
    il.fontSize = 11
    il.horizontalAlign = 1
    il.color = new Color(180, 180, 200, 255)
    il.string = `背包: ${save.equipmentInventory.length} 件`

    let iy = -85
    const maxShow = 5
    for (let i = 0; i < Math.min(save.equipmentInventory.length, maxShow); i++) {
      const eq = save.equipmentInventory[i]
      const cfg = RARITY_CONFIG[eq.rarity]
      const slotLabel = EQUIP_SLOT_LABELS[eq.slot]
      const itemN = new Node(`inv_${i}`)
      itemN.setParent(contentBg)
      itemN.setPosition(v3(0, iy, 1))
      iy -= 24

      const iconNode = new Node('inv_icon')
      iconNode.setParent(itemN)
      iconNode.setPosition(v3(-120, 0, 1))
      const iconSprite = iconNode.addComponent(Sprite)
      const iconPath = `sprites/atlas/ui/${eq.icon}`
      resources.load(iconPath, SpriteFrame, (err, frame) => {
        if (!err && frame) {
          iconSprite.spriteFrame = frame
        } else {
          const fallback = PlaceholderFactory.createColoredNode('inv_icon_fb', 14, 14, new Color(cfg.color.r, cfg.color.g, cfg.color.b, 200))
          fallback.setParent(iconNode)
        }
      })

      const ii = itemN.addComponent(Label)
      ii.fontSize = 10
      ii.lineHeight = 14
      ii.color = new Color(cfg.color.r, cfg.color.g, cfg.color.b, 255)
      const enhanceStr = eq.enhanceLevel > 0 ? `+${eq.enhanceLevel}` : ''
      ii.string = `[${cfg.label}]${enhanceStr} ${slotLabel} · ${eq.label}`

      const equipBg = PlaceholderFactory.createColoredNode(`equip_${i}`, 36, 18, new Color(50, 90, 50, 220))
      equipBg.setParent(itemN)
      equipBg.setPosition(v3(120, 0, 1))
      const el2 = equipBg.addComponent(Label)
      el2.fontSize = 9
      el2.lineHeight = 13
      el2.color = new Color(255, 255, 255, 255)
      el2.horizontalAlign = 1
      el2.verticalAlign = 1
      el2.string = '装备'
      equipBg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
        this.equipItem(save.equipmentInventory[i])
      })
    }

    if (save.equipmentInventory.length > maxShow) {
      const moreN = new Node('more')
      moreN.setParent(contentBg)
      moreN.setPosition(v3(0, iy, 1))
      const ml = moreN.addComponent(Label)
      ml.fontSize = 10
      ml.horizontalAlign = 1
      ml.color = new Color(120, 120, 140, 255)
      ml.string = `... 还有 ${save.equipmentInventory.length - maxShow} 件`
    }
  }

  private equipItem(item: EquipmentItem) {
    const save = SaveManager.get()
    if (!save) return
    const slotIdx = EQUIP_SLOT_ORDER.indexOf(item.slot)
    if (slotIdx < 0) return
    const existing = save.equipmentSlots[slotIdx]
    if (existing) {
      save.equipmentInventory.push(existing)
    }
    save.equipmentSlots[slotIdx] = item
    const invIdx = save.equipmentInventory.indexOf(item)
    if (invIdx >= 0) save.equipmentInventory.splice(invIdx, 1)
    SaveManager.save()
    this.refreshContent()
  }

  private createCloseButton() {
    if (!this.panel) return
    const backBg = PlaceholderFactory.createColoredNode('back_btn', 140, 36, new Color(120, 60, 60, 230))
    backBg.setParent(this.panel)
    backBg.setPosition(v3(0, -230, 1))
    const bl = backBg.addComponent(Label)
    bl.fontSize = 16
    bl.lineHeight = 22
    bl.horizontalAlign = 1
    bl.verticalAlign = 1
    bl.color = new Color(255, 255, 255, 255)
    bl.string = '返回'
    backBg.addComponent(Button).node.on(Button.EventType.CLICK, () => this.close())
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