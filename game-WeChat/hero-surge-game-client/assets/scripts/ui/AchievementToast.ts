import { _decorator, Component, Label, Node, Color, v3, tween } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'
import { AchievementConfig } from '../../config/AchievementConfig'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'

const { ccclass } = _decorator

@ccclass('AchievementToast')
export class AchievementToast extends Component {
  private queue: { key: string; gold: number; diamond: number }[] = []
  private showing = false

  onLoad() {
    eventBus.on(GameEvent.AchievementUnlocked, this.onAchievement)
  }

  private onAchievement = (key: string, gold?: number, diamond?: number) => {
    this.queue.push({ key, gold: gold ?? 0, diamond: diamond ?? 0 })
    if (!this.showing) this.showNext()
  }

  private showNext() {
    if (this.queue.length === 0) { this.showing = false; return }
    this.showing = true
    const { key, gold, diamond } = this.queue.shift()!
    const def = AchievementConfig.ACHIEVEMENTS.find(a => a.key === key)
    if (!def) { this.showNext(); return }

    const bgH = gold > 0 || diamond > 0 ? 72 : 56
    const bg = PlaceholderFactory.createColoredNode('achievement_bg', 270, bgH, new Color(20, 20, 40, 230))
    bg.setParent(this.node)
    bg.setPosition(v3(0, 180, 0))
    bg.setScale(v3(0.3, 0.3, 1))

    const iconNode = new Node('icon')
    iconNode.setParent(bg)
    iconNode.setPosition(v3(-110, 8, 1))
    const iconLbl = iconNode.addComponent(Label)
    iconLbl.fontSize = 24
    iconLbl.lineHeight = 32
    iconLbl.horizontalAlign = 2
    iconLbl.verticalAlign = 1
    iconLbl.string = def.icon

    const titleNode = new Node('title')
    titleNode.setParent(bg)
    titleNode.setPosition(v3(0, 8, 1))
    const titleLbl = titleNode.addComponent(Label)
    titleLbl.fontSize = 15
    titleLbl.lineHeight = 20
    titleLbl.horizontalAlign = 1
    titleLbl.color = def.color
    titleLbl.string = `成就解锁: ${def.label}`

    const descNode = new Node('desc')
    descNode.setParent(bg)
    descNode.setPosition(v3(0, -10, 1))
    const descLbl = descNode.addComponent(Label)
    descLbl.fontSize = 11
    descLbl.lineHeight = 15
    descLbl.horizontalAlign = 1
    descLbl.color = new Color(180, 180, 180, 255)
    descLbl.string = def.description

    if (gold > 0 || diamond > 0) {
      const rewardNode = new Node('reward')
      rewardNode.setParent(bg)
      rewardNode.setPosition(v3(0, -28, 1))
      const rewardLbl = rewardNode.addComponent(Label)
      rewardLbl.fontSize = 12
      rewardLbl.lineHeight = 16
      rewardLbl.horizontalAlign = 1
      rewardLbl.color = new Color(255, 215, 0, 255)
      const parts: string[] = []
      if (gold > 0) parts.push(`+${gold}金币`)
      if (diamond > 0) parts.push(`+${diamond}钻`)
      rewardLbl.string = parts.join(' ')
      rewardLbl.verticalAlign = 1
    }

    tween(bg)
      .to(0.35, { scale: v3(1, 1, 1) }, { easing: 'backOut' })
      .delay(2.5)
      .to(0.3, { scale: v3(0.1, 0.1, 1) })
      .call(() => { bg.destroy(); this.showNext() })
      .start()
  }

  onDestroy() {
    eventBus.off(GameEvent.AchievementUnlocked, this.onAchievement)
  }
}
