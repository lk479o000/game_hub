import { _decorator, Component, Label, Node, v3, Tween, tween, Color, UITransform } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'

const { ccclass, property } = _decorator

@ccclass('HealNumber')
export class HealNumber extends Component {
  @property(Label)
  label: Label | null = null

  private pool: Node[] = []

  onLoad() {
    eventBus.on(GameEvent.HealEffect, this.onHeal)
  }

  private onHeal = (amount: number, worldPos: { x: number; y: number }) => {
    const label = this.getLabel()
    if (!label) return
    label.string = `+${amount}`
    label.node.setPosition(v3(worldPos.x, worldPos.y + 30, 0))
    label.node.active = true
    label.color = new Color(80, 255, 80, 255)

    const targetY = worldPos.y + 90
    tween(label.node)
      .to(0.6, { position: v3(label.node.position.x, targetY, 0) })
      .call(() => {
        label.node.active = false
        this.pool.push(label.node)
      })
      .start()

    tween(label)
      .to(0.5, { color: new Color(80, 255, 80, 0) })
      .start()
  }

  private getLabel(): Label | null {
    if (this.pool.length > 0) {
      const node = this.pool.pop()!
      return node.getComponent(Label)
    }
    const node = new Node('HealNumber')
    node.setParent(this.node)
    const transform = node.addComponent(UITransform)
    transform.setContentSize(100, 30)
    const label = node.addComponent(Label)
    label.fontSize = 22
    label.lineHeight = 30
    label.horizontalAlign = 1
    node.active = false
    return label
  }

  onDestroy() {
    eventBus.off(GameEvent.HealEffect, this.onHeal)
    for (const node of this.pool) {
      Tween.stopAllByTarget(node)
      node.destroy()
    }
    this.pool = []
  }
}
