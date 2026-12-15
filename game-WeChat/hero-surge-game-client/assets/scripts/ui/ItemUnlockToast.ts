import { _decorator, Component, Label, Node, Sprite, SpriteFrame, UITransform, resources, v3, tween, Color } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'
import { ItemDefinition } from '../../config/ItemConfig'
import { RARITY_CONFIG } from '../../config/GameConfig'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'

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

    const bgNode = PlaceholderFactory.createColoredNode('toast_bg', 520, 60, new Color(10, 12, 24, 220))
    bgNode.setParent(this.node)
    bgNode.setPosition(v3(0, 0, 0))

    this.iconNode = new Node('toast_icon')
    const sprite = this.iconNode.addComponent(Sprite)
    const iconTransform = this.iconNode.addComponent(UITransform)
    iconTransform.setContentSize(40, 40)
    sprite.spriteFrame = PlaceholderFactory.getWhiteFrame()
    sprite.color = new Color(255, 255, 255, 60)
    this.node.addChild(this.iconNode)
    this.iconNode.setPosition(v3(-220, 0, 1))

    if (!this.label) {
      const lblNode = new Node('ToastLabel')
      lblNode.setParent(this.node)
      lblNode.setPosition(v3(20, 8, 1))
      const transform = lblNode.addComponent(UITransform)
      transform.setContentSize(420, 30)
      const l = lblNode.addComponent(Label)
      l.fontSize = 15
      l.lineHeight = 20
      l.horizontalAlign = 1
      l.verticalAlign = 1
      l.overflow = Label.Overflow.SHRINK
      this.label = l
    }

    const rlbl = new Node('RarityLabel')
    rlbl.setParent(this.node)
    rlbl.setPosition(v3(20, -14, 1))
    const l = rlbl.addComponent(Label)
    l.fontSize = 10
    l.lineHeight = 14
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
        sprite.color = new Color(255, 255, 255, 255)
      } else {
        const path = `sprites/atlas/ui/${item.icon}`
        resources.load(path, SpriteFrame, (err, frame) => {
          if (!err && frame) {
            iconCache.set(item.icon, frame)
            sprite.spriteFrame = frame
            sprite.color = new Color(255, 255, 255, 255)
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
