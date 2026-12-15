import { _decorator, Component, Node, Label, Color, v3, tween, Button } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'
import { GameContext } from '../core/GameContext'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { createItemWithRarity, RarityItem } from '../../config/ItemConfig'
import { ItemType, RARITY_CONFIG } from '../../config/GameConfig'

const SHOP_SLOT_COUNT = 3
const REFRESH_COST = 50

const BASE_PRICES: Record<string, number> = {
  common: 0,
  uncommon: 50,
  rare: 120,
  epic: 300,
  legendary: 800,
}

const SHOP_POOL: ItemType[] = [
  'bullet_add', 'pierce_add', 'shield_add', 'heal', 'fire_rate_up', 'range_expand',
  'crit_rate_up', 'gold_boost', 'diamond_rate_up', 'corrosion', 'slow_debuff',
  'life_steal', 'thorns', 'homing', 'magnet_up', 'xp_boost', 'regen',
  'split_shot', 'explode_shot', 'chain_lightning',
  'fire_shot', 'ice_shot', 'shadow_shot', 'thunder_shot', 'water_shot',
  'weapon_rapid_gun', 'weapon_cannon', 'weapon_shotgun',
  'weapon_lance', 'weapon_wand',
]

const { ccclass } = _decorator

@ccclass('WaveShop')
export class WaveShop extends Component {
  private overlay: Node | null = null
  private panel: Node | null = null
  private stocks: { item: RarityItem; price: number }[] = []
  private goldLabel: Label | null = null
  private slotNodes: Node[] = []
  private awaitingClear = false

  onLoad() {
    eventBus.on(GameEvent.WaveEnd, this.onWaveEnd)
    eventBus.on(GameEvent.EnemyKilled, this.onEnemyKilled)
  }

  /**
   * 商店节奏：普通关每关固定 2 次（1/3、2/3 处），末波直接进结算不再弹；
   * 无尽模式每 3 波一次。原来每波都弹，单关要停 10~18 次，太碎
   */
  private shouldOpenShop(wave: number): boolean {
    if (wave <= 0) return false
    const total = GameContext.get().spawn.getTotalWaves()
    if (total <= 0) return wave % 3 === 0
    if (wave >= total) return false
    const first = Math.max(1, Math.round(total / 3))
    const second = Math.max(first + 1, Math.round((total * 2) / 3))
    return wave === first || wave === second
  }

  private onWaveEnd = () => {
    const ctx = GameContext.get()
    const wave = ctx.spawn.getCurrentWave()
    if (!this.shouldOpenShop(wave)) return
    // 场上已清空当场结算；否则等击杀事件清场
    if (ctx.enemies.getAliveCount() === 0) {
      this.openShop()
      return
    }
    this.awaitingClear = true
    // 下一波 2s 后就会开始刷怪：最多等 2.2s，等不到清场也按节奏弹出，
    // 保证每关固定 2 次的成长选择不会因为残怪跨波而丢失
    this.scheduleOnce(this.onShopDeadline, 2.2)
  }

  private onShopDeadline = () => {
    if (!this.awaitingClear) return
    this.openShop()
  }

  private onEnemyKilled = () => {
    if (!this.awaitingClear) return
    const ctx = GameContext.get()
    if (ctx.enemies.getAliveCount() === 0) {
      this.openShop()
    }
  }

  private openShop() {
    this.awaitingClear = false
    this.pendingShopWave = 0
    if (this.overlay) return
    // 死亡倒计时期间别弹商店，否则 PauseGame 会冻结复活倒计时
    if (GameContext.get().hero.state.hp <= 0) return
    eventBus.emit(GameEvent.PauseGame)
    this.showShop()
  }

  private generateStock(): { item: RarityItem; price: number }[] {
    const stocks: { item: RarityItem; price: number }[] = []
    for (let i = 0; i < SHOP_SLOT_COUNT; i++) {
      const type = SHOP_POOL[Math.floor(Math.random() * SHOP_POOL.length)]
      const item = createItemWithRarity(type)
      const price = Math.round(BASE_PRICES[item.rarity] * (1 + Math.random() * 0.4))
      stocks.push({ item, price })
    }
    return stocks
  }

  private showShop() {
    if (this.overlay) return
    const ctx = GameContext.get()

    this.stocks = this.generateStock()
    this.slotNodes = []

    const overlay = PlaceholderFactory.createColoredNode('shop_overlay', 750, 1334, new Color(0, 0, 0, 160))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 50))
    this.overlay = overlay

    const panel = PlaceholderFactory.createColoredNode('shop_panel', 520, 520, new Color(10, 10, 35, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 0, 1))
    this.panel = panel

    const titleN = new Node('Title')
    titleN.setParent(panel)
    titleN.setPosition(v3(0, 230, 1))
    const titleL = titleN.addComponent(Label)
    titleL.fontSize = 22
    titleL.lineHeight = 30
    titleL.horizontalAlign = 1
    titleL.color = new Color(255, 215, 0, 255)
    titleL.string = '波次商店'

    const goldN = new Node('Gold')
    goldN.setParent(panel)
    goldN.setPosition(v3(0, 200, 1))
    const goldL = goldN.addComponent(Label)
    goldL.fontSize = 14
    goldL.lineHeight = 18
    goldL.horizontalAlign = 1
    goldL.color = new Color(255, 215, 0, 255)
    this.goldLabel = goldL
    this.updateGoldLabel()

    this.createSlots()

    const refreshBg = PlaceholderFactory.createColoredNode('refresh_btn', 130, 30, new Color(60, 80, 60, 230))
    refreshBg.setParent(panel)
    refreshBg.setPosition(v3(160, 230, 1))
    const refreshBtn = refreshBg.addComponent(Button)
    const refreshLbl = refreshBg.addComponent(Label)
    refreshLbl.fontSize = 12
    refreshLbl.lineHeight = 16
    refreshLbl.horizontalAlign = 1
    refreshLbl.verticalAlign = 1
    refreshLbl.color = new Color(255, 255, 255, 255)
    refreshLbl.string = `刷新(${REFRESH_COST}💰)`
    refreshBtn.node.on(Button.EventType.CLICK, () => {
      this.onRefresh()
    })
    PlaceholderFactory.addPressFeedback(refreshBg)

    const continueBg = PlaceholderFactory.createColoredNode('continue_btn', 160, 40, new Color(40, 60, 100, 230))
    continueBg.setParent(panel)
    continueBg.setPosition(v3(0, -210, 1))
    const continueBtn = continueBg.addComponent(Button)
    const continueLbl = continueBg.addComponent(Label)
    continueLbl.fontSize = 18
    continueLbl.lineHeight = 26
    continueLbl.horizontalAlign = 1
    continueLbl.verticalAlign = 1
    continueLbl.color = new Color(255, 255, 255, 255)
    continueLbl.string = '继续战斗'
    continueBtn.node.on(Button.EventType.CLICK, () => {
      this.closeShop()
    })
    PlaceholderFactory.addPressFeedback(continueBg)

    panel.setScale(v3(0.3, 0.3, 1))
    tween(panel).to(0.25, { scale: v3(1, 1, 1) }, { easing: 'backOut' }).start()
  }

  private createSlots() {
    if (!this.panel) return
    const ctx = GameContext.get()

    this.slotNodes.forEach(n => n.destroy())
    this.slotNodes = []

    let slotY = 120
    for (let i = 0; i < this.stocks.length; i++) {
      const { item, price } = this.stocks[i]
      const rarityCfg = RARITY_CONFIG[item.rarity]
      const canAfford = ctx.hero.state.runGold >= price

      const slotBg = PlaceholderFactory.createColoredNode(
        `slot_${i}`, 460, 62,
        canAfford ? new Color(30, 30, 50, 200) : new Color(20, 20, 30, 200),
      )
      slotBg.setParent(this.panel)
      slotBg.setPosition(v3(0, slotY, 1))
      this.slotNodes.push(slotBg)
      slotY -= 72

      const rlbl = new Node('rarity')
      rlbl.setParent(slotBg)
      rlbl.setPosition(v3(-200, 18, 1))
      const rl = rlbl.addComponent(Label)
      rl.fontSize = 10
      rl.lineHeight = 14
      rl.horizontalAlign = 1
      rl.color = new Color(rarityCfg.color.r, rarityCfg.color.g, rarityCfg.color.b, 255)
      rl.string = rarityCfg.label

      const nameN = new Node('name')
      nameN.setParent(slotBg)
      nameN.setPosition(v3(-200, -4, 1))
      const nl = nameN.addComponent(Label)
      nl.fontSize = 13
      nl.lineHeight = 18
      nl.color = new Color(rarityCfg.color.r, rarityCfg.color.g, rarityCfg.color.b, 255)
      nl.string = item.label

      const priceN = new Node('price')
      priceN.setParent(slotBg)
      priceN.setPosition(v3(110, 6, 1))
      const pl = priceN.addComponent(Label)
      pl.fontSize = 14
      pl.lineHeight = 18
      pl.horizontalAlign = 2
      pl.color = canAfford ? new Color(255, 215, 0, 255) : new Color(150, 80, 80, 200)
      pl.string = price > 0 ? `${price}💰` : '免费'

      const buyBg = PlaceholderFactory.createColoredNode(`buy_${i}`, 52, 22, new Color(60, 130, 60, 230))
      buyBg.setParent(slotBg)
      buyBg.setPosition(v3(190, 0, 1))
      const buyLabel = buyBg.addComponent(Label)
      buyLabel.fontSize = 11
      buyLabel.lineHeight = 15
      buyLabel.horizontalAlign = 1
      buyLabel.verticalAlign = 1
      buyLabel.color = new Color(255, 255, 255, 255)
      buyLabel.string = canAfford ? '购买' : '不足'

      if (canAfford) {
        buyBg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
          this.buyItem(i)
        })
        PlaceholderFactory.addPressFeedback(buyBg)
      }
    }
  }

  private removeSlot(index: number) {
    if (index >= 0 && this.slotNodes[index]) {
      this.stocks.splice(index, 1)
      this.slotNodes[index].destroy()
      this.slotNodes.splice(index, 1)
      this.refreshSlots()
    }
  }

  private refreshSlots() {
    this.slotNodes.forEach(n => n.destroy())
    this.slotNodes = []
    this.createSlots()
    this.updateGoldLabel()
  }

  private updateGoldLabel() {
    if (this.goldLabel) {
      this.goldLabel.string = `金币 ${GameContext.get().hero.state.runGold}`
    }
    eventBus.emit(GameEvent.GoldChanged, GameContext.get().hero.state.runGold)
  }

  private buyItem(index: number) {
    const ctx = GameContext.get()
    const stock = this.stocks[index]
    if (!stock || ctx.hero.state.runGold < stock.price) return
    ctx.hero.state.runGold -= stock.price
    ctx.hero.applyItem(stock.item)
    eventBus.emit(GameEvent.ItemUnlocked, stock.item)
    this.removeSlot(index)
  }

  private onRefresh() {
    const ctx = GameContext.get()
    if (ctx.hero.state.runGold < REFRESH_COST) return
    ctx.hero.state.runGold -= REFRESH_COST
    this.stocks = this.generateStock()
    this.refreshSlots()
  }

  private closeShop() {
    if (this.overlay) {
      this.overlay.destroy()
      this.overlay = null
      this.panel = null
      this.goldLabel = null
      this.slotNodes = []
      this.stocks = []
    }
    eventBus.emit(GameEvent.ResumeGame)
  }

  onDestroy() {
    eventBus.off(GameEvent.WaveEnd, this.onWaveEnd)
    eventBus.off(GameEvent.EnemyKilled, this.onEnemyKilled)
    if (this.overlay) {
      this.overlay.destroy()
      this.overlay = null
      this.panel = null
      this.goldLabel = null
      this.slotNodes = []
      this.stocks = []
    }
  }
}