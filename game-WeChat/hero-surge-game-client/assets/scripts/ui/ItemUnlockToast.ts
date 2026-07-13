import { _decorator, Component, Label, Node, Sprite, SpriteFrame, resources, v3, tween, Color } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'
import { ItemDefinition } from '../../config/ItemConfig'
import { RARITY_CONFIG } from '../../config/GameConfig'

const { ccclass, property } = _decorator

const iconCache: Map<string, SpriteFrame> = new Map()

@ccclass('ItemUnlockToast')
export class ItemUnlockToast extends Component {
  @property(Label)
  label: Label | null = null
  private rarityLabel: Label | null = null

  private iconNode: Node | null = null
  private hideTimer = 0

  onLoad() {
    eventBus.on(GameEvent.ItemUnlocked, this.onItemUnlocked)
    this.node.active = false
    this.iconNode = new Node('toast_icon')
    const sprite = this.iconNode.addComponent(Sprite)
    this.node.addChild(this.iconNode)
    this.iconNode.setPosition(v3(-40, 0, 0))
    const rlbl = new Node('RarityLabel')
    rlbl.setParent(this.node)
    rlbl.setPosition(v3(0, -20, 0))
    const l = rlbl.addComponent(Label)
    l.fontSize = 11
    l.lineHeight = 15
    l.horizontalAlign = 1
    this.rarityLabel = l
  }

  private onItemUnlocked = (item: ItemDefinition) => {
    const rarity = 'rarity' in item ? (item as any).rarity : 'common'
    const rarityCfg = RARITY_CONFIG[rarity as keyof typeof RARITY_CONFIG]
    if (this.label && rarityCfg) {
      this.label.string = `${item.label}: ${item.description}`
      this.label.color = new Color(rarityCfg.color.r, rarityCfg.color.g, rarityCfg.color.b, 255)
    }
    if (this.rarityLabel && rarityCfg) {
      this.rarityLabel.string = rarityCfg.label
      this.rarityLabel.color = new Color(rarityCfg.color.r, rarityCfg.color.g, rarityCfg.color.b, 255)
    }
    const sprite = this.iconNode?.getComponent(Sprite)
    if (sprite && item.icon) {
      const cached = iconCache.get(item.icon)
      if (cached) {
        sprite.spriteFrame = cached
      } else {
        const path = `sprites/atlas/ui/${item.icon}`
        resources.load(path, SpriteFrame, (err, frame) => {
          if (!err && frame) {
            iconCache.set(item.icon, frame)
            sprite.spriteFrame = frame
          }
        })
      }
    }
    this.node.active = true
    this.node.setScale(v3(0.3, 0.3, 1))
    tween(this.node)
      .to(0.25, { scale: v3(1, 1, 1) }, { easing: 'backOut' })
      .start()
    this.hideTimer = 2
  }

  update(dt: number) {
    if (!this.node.active || this.hideTimer <= 0) return
    this.hideTimer -= dt
    if (this.hideTimer <= 0) {
      this.node.active = false
    }
  }

  onDestroy() {
    eventBus.off(GameEvent.ItemUnlocked, this.onItemUnlocked)
  }
}
