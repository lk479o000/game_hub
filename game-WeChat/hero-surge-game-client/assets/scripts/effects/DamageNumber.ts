import { _decorator, Component, Label, Node, v3, Tween, tween, Color, UITransform } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'

const { ccclass, property } = _decorator

@ccclass('DamageNumber')
export class DamageNumber extends Component {
  @property(Label)
  label: Label | null = null

  private pool: Node[] = []

  onLoad() {
    eventBus.on(GameEvent.DamageNumber, this.onDamageNumber)
  }

  private onDamageNumber = (damage: number | string, worldPos: { x: number; y: number }) => {
    const label = this.getLabel()
    if (!label) return
    const isString = typeof damage === 'string'
    label.string = isString ? `${damage}` : `-${damage}`
    label.node.setPosition(v3(worldPos.x + (Math.random() - 0.5) * 40, worldPos.y + 20, 0))
    label.node.active = true
    if (isString) {
      label.color = damage.toString().startsWith('+') ? new Color(255, 215, 0, 255) : new Color(255, 80, 80, 255)
    } else {
      label.color = new Color(255, 80, 80, 255)
    }

    const targetY = worldPos.y + 80
    tween(label.node)
      .to(0.6, { position: v3(label.node.position.x, targetY, 0) })
      .call(() => {
        label.node.active = false
        this.pool.push(label.node)
      })
      .start()

    tween(label)
      .to(0.5, { color: isString ? new Color(255, 215, 0, 0) : new Color(255, 80, 80, 0) })
      .start()
  }

  private getLabel(): Label | null {
    if (this.pool.length > 0) {
      const node = this.pool.pop()!
      return node.getComponent(Label)
    }
    const node = new Node('DamageNumber')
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
    eventBus.off(GameEvent.DamageNumber, this.onDamageNumber)
    for (const node of this.pool) {
      Tween.stopAllByTarget(node)
      node.destroy()
    }
    this.pool = []
  }
}
