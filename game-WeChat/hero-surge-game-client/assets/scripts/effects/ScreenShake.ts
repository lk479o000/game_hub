import { _decorator, Component, Node, v3, Vec3, Tween, tween } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'

const { ccclass } = _decorator

@ccclass('ScreenShake')
export class ScreenShake extends Component {
  private intensity = 8
  private duration = 0.15
  private originalPos: Vec3 = v3(0, 0, 0)
  private shaking = false

  onLoad() {
    eventBus.on(GameEvent.ScreenShake, this.onShake)
    eventBus.on(GameEvent.HeroDamaged, this.onHeroDamaged)
  }

  start() {
    this.originalPos = this.node.position.clone()
  }

  private onShake = (intensity?: number) => {
    this.play(intensity ?? this.intensity)
  }

  private onHeroDamaged = () => {
    this.play(this.intensity)
  }

  play(intensity: number = 8, duration: number = 0.15) {
    if (this.shaking) return
    this.shaking = true
    this.originalPos = this.node.position.clone()
    const orig = this.originalPos
    const shakeCount = 6
    const steps: { pos: Vec3; time: number }[] = []
    for (let i = 0; i < shakeCount; i++) {
      const decay = 1 - i / shakeCount
      const ox = (Math.random() - 0.5) * 2 * intensity * decay
      const oy = (Math.random() - 0.5) * 2 * intensity * decay
      steps.push({ pos: v3(orig.x + ox, orig.y + oy, orig.z), time: duration / shakeCount })
    }
    steps.push({ pos: orig, time: duration / shakeCount })

    let seq = tween(this.node)
    for (const step of steps) {
      seq = seq.to(step.time, { position: step.pos })
    }
    seq.call(() => { this.shaking = false }).start()
  }

  onDestroy() {
    eventBus.off(GameEvent.ScreenShake, this.onShake)
    eventBus.off(GameEvent.HeroDamaged, this.onHeroDamaged)
    Tween.stopAllByTarget(this.node)
  }
}
