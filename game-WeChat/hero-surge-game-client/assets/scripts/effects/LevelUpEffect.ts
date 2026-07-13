import { _decorator, Component, Node, v3, tween } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'
import { createEffectNode } from './EffectVisuals'

const { ccclass } = _decorator

@ccclass('LevelUpEffect')
export class LevelUpEffect extends Component {
  onLoad() {
    eventBus.on(GameEvent.HeroLevelUp, this.onLevelUp)
    eventBus.on(GameEvent.BulletCountChanged, this.onBulletCountChanged)
  }

  private onLevelUp = (level: number) => {
    this.burstEffect('levelup', 6)
  }

  private onBulletCountChanged = (count: number) => {
    this.burstEffect('levelup', 4)
  }

  private burstEffect(effect: 'levelup' | 'pickup', count: number) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 / count) * i + Math.random() * 0.5
      const dist = 40 + Math.random() * 30
      const particle = createEffectNode(effect, 12)
      particle.setParent(this.node)
      particle.setPosition(v3(0, 0, 0))
      const targetX = Math.cos(angle) * dist
      const targetY = Math.sin(angle) * dist
      tween(particle)
        .to(0.3, { position: v3(targetX, targetY, 0), scale: v3(0.2, 0.2, 1) })
        .call(() => particle.destroy())
        .start()
    }
  }

  onDestroy() {
    eventBus.off(GameEvent.HeroLevelUp, this.onLevelUp)
    eventBus.off(GameEvent.BulletCountChanged, this.onBulletCountChanged)
  }
}
