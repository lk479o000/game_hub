import { _decorator, Component, Label, Node, v3, tween, Tween, Color, UITransform } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'
import { flashScreen } from '../effects/ScreenFlash'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'

const { ccclass } = _decorator

@ccclass('WaveAnnouncement')
export class WaveAnnouncement extends Component {
  private label: Label | null = null
  private plate: Node | null = null
  private activeTimer = 0

  onLoad() {
    eventBus.on(GameEvent.WaveStart, this.onWaveStart)
    // 半透明底板垫在文字下面，浅色背景关卡（第 3/5 关）也能看清波次提示
    const plate = PlaceholderFactory.createColoredNode('AnnouncementPlate', 500, 72, new Color(5, 8, 20, 160))
    plate.setParent(this.node)
    plate.setPosition(v3(0, 100, 0))
    plate.active = false
    this.plate = plate
    const labelNode = new Node('AnnouncementLabel')
    labelNode.setParent(this.node)
    const transform = labelNode.addComponent(UITransform)
    transform.setContentSize(400, 60)
    this.label = labelNode.addComponent(Label)
    this.label.fontSize = 36
    this.label.lineHeight = 50
    this.label.horizontalAlign = 1
    this.label.verticalAlign = 1
    this.label.color = new Color(255, 255, 255, 255)
    labelNode.setPosition(v3(0, 100, 0))
    labelNode.active = false
  }

  private onWaveStart = (wave: number, total: number) => {
    if (!this.label) return
    const isBossWave = total > 0 && wave === total
    this.label.string = isBossWave
      ? '⚠ BOSS 来袭 ⚠'
      : (total > 0 ? `第 ${wave}/${total} 波` : `第 ${wave} 波`)
    Tween.stopAllByTarget(this.label.node)
    this.label.node.active = true
    this.label.node.setScale(v3(2, 2, 1))
    this.label.node.setPosition(v3(0, 100, 0))
    if (this.plate) {
      Tween.stopAllByTarget(this.plate)
      this.plate.active = true
      this.plate.setScale(v3(2, 2, 1))
      this.plate.setPosition(v3(0, 100, 0))
    }

    if (isBossWave) {
      flashScreen(new Color(255, 50, 50, 100), 0.1, 0.3)
    }

    tween(this.label.node)
      .to(0.3, { scale: v3(1, 1, 1) })
      .delay(0.8)
      .to(0.3, { scale: v3(0.8, 0.8, 1), position: v3(0, 50, 0) })
      .call(() => {
        if (this.label) this.label.node.active = false
      })
      .start()
    if (this.plate) {
      tween(this.plate)
        .to(0.3, { scale: v3(1, 1, 1) })
        .delay(0.8)
        .to(0.3, { scale: v3(0.8, 0.8, 1), position: v3(0, 50, 0) })
        .call(() => { if (this.plate) this.plate.active = false })
        .start()
    }
  }

  onDestroy() {
    eventBus.off(GameEvent.WaveStart, this.onWaveStart)
  }
}
