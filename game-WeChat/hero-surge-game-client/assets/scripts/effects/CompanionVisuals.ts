import { Node, Sprite, SpriteFrame, resources, v3, tween } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'
import { TempCompanionState } from '../systems/HeroController'
import { createEffectNode } from './EffectVisuals'

type CompanionType = 'swordsman' | 'archer' | 'mage'

interface AnimData {
  frames: SpriteFrame[]
  fps: number
}

const FRAME_MAP: Record<string, { base: string }> = {
  swordsman: { base: 'sprites/atlas/companion/companion_sword' },
  archer:    { base: 'sprites/atlas/companion/companion_bow' },
  mage:      { base: 'sprites/atlas/companion/companion_mage' },
}

const FRAME_COUNTS: Record<string, { idle: number; attack: number }> = {
  swordsman: { idle: 4, attack: 4 },
  archer:    { idle: 4, attack: 4 },
  mage:      { idle: 4, attack: 6 },
}

const OFFSETS: Record<string, { x: number; y: number }> = {
  swordsman: { x: -60, y: -10 },
  archer:    { x: 60, y: -10 },
  mage:      { x: 0, y: 50 },
}

export class CompanionVisuals {
  private node: Node | null = null
  private rootNode: Node | null = null
  private heroNode: Node | null = null
  private companionType: CompanionType | null = null
  private idleFrames: SpriteFrame[] | null = null
  private attackFrames: SpriteFrame[] | null = null
  private currentFrames: SpriteFrame[] | null = null
  private frameIndex = 0
  private animTime = 0
  private fps = 8
  private attackAnimTime = 0
  private showingAttack = false
  private loaded = false

  init(rootNode: Node, heroNode: Node) {
    this.rootNode = rootNode
    this.heroNode = heroNode
    eventBus.on(GameEvent.CompanionAttack, this.onCompanionAttack)
  }

  destroy() {
    eventBus.off(GameEvent.CompanionAttack, this.onCompanionAttack)
    this.removeVisual()
  }

  private onCompanionAttack = () => {
    if (this.showingAttack || !this.node) return
    this.showingAttack = true
    this.attackAnimTime = 0
    this.frameIndex = 0
    this.currentFrames = this.attackFrames
    if (!this.currentFrames || this.currentFrames.length === 0) {
      this.currentFrames = this.idleFrames
    }
    this.spawnAttackEffect()
  }

  private spawnAttackEffect() {
    if (!this.node || !this.companionType || !this.rootNode) return
    const pos = this.node.position.clone()
    const effectType = this.companionType === 'swordsman' ? 'hit' :
      this.companionType === 'archer' ? 'spawn' : 'levelup'
    const fx = createEffectNode(effectType, 8)
    fx.setParent(this.rootNode)
    fx.setPosition(pos)
    if (this.companionType === 'swordsman') {
      const dist = 30
      const leftSlash = createEffectNode('hit', 6)
      leftSlash.setParent(this.rootNode)
      leftSlash.setPosition(v3(pos.x - dist, pos.y + 5, 0))
      leftSlash.setScale(v3(0.5, 0.5, 1))
      tween(leftSlash)
        .delay(0.05)
        .to(0.1, { scale: v3(0.8, 0.8, 1) })
        .call(() => leftSlash.destroy())
        .start()
      tween(fx)
        .delay(0.05)
        .to(0.15, { scale: v3(0.6, 0.6, 1) })
        .call(() => fx.destroy())
        .start()
    } else if (this.companionType === 'archer') {
      fx.setRotationFromEuler(v3(0, 0, -90))
      tween(fx)
        .to(0.2, { scale: v3(0.5, 0.5, 1) })
        .call(() => fx.destroy())
        .start()
    } else {
      tween(fx)
        .to(0.3, { scale: v3(0.4, 0.4, 1) })
        .call(() => fx.destroy())
        .start()
    }
  }

  spawnVisual(companion: TempCompanionState) {
    this.removeVisual()
    this.companionType = companion.type as CompanionType
    this.loadFrames(this.companionType, () => {
      if (!this.rootNode || !this.heroNode) return
      this.node = new Node(`companion_${this.companionType}`)
      this.rootNode.addChild(this.node)
      const sprite = this.node.addComponent(Sprite)
      this.currentFrames = this.idleFrames
      if (this.currentFrames && this.currentFrames.length > 0) {
        sprite.spriteFrame = this.currentFrames[0]
      }
      this.frameIndex = 0
      this.animTime = 0
      this.showingAttack = false
      this.loaded = true
    })
  }

  removeVisual() {
    if (this.node) {
      this.node.destroy()
      this.node = null
    }
    this.loaded = false
    this.showingAttack = false
    this.companionType = null
    this.idleFrames = null
    this.attackFrames = null
    this.currentFrames = null
  }

  private loadFrames(type: CompanionType, cb: () => void) {
    const map = FRAME_MAP[type]
    const counts = FRAME_COUNTS[type]
    if (!map || !counts) { cb(); return }

    const idlePath = `${map.base}_idle_`
    const attackPath = `${map.base}_attack_`
    let loaded = 0
    const total = counts.idle + counts.attack
    const idleFrames: SpriteFrame[] = []
    const attackFrames: SpriteFrame[] = []

    const onLoad = () => {
      loaded++
      if (loaded === total) {
        this.idleFrames = idleFrames.length > 0 ? idleFrames : null
        this.attackFrames = attackFrames.length > 0 ? attackFrames : null
        cb()
      }
    }

    for (let i = 1; i <= counts.idle; i++) {
      const num = i.toString().padStart(2, '0')
      resources.load(`${idlePath}${num}`, SpriteFrame, (err, frame) => {
        if (!err && frame) idleFrames.push(frame)
        onLoad()
      })
    }
    for (let i = 1; i <= counts.attack; i++) {
      const num = i.toString().padStart(2, '0')
      resources.load(`${attackPath}${num}`, SpriteFrame, (err, frame) => {
        if (!err && frame) attackFrames.push(frame)
        onLoad()
      })
    }
  }

  update(dt: number) {
    if (!this.loaded || !this.node || !this.heroNode) return

    const offset = this.companionType ? OFFSETS[this.companionType] : { x: 0, y: 0 }
    const heroPos = this.heroNode.position
    this.node.setPosition(v3(heroPos.x + offset.x, heroPos.y + offset.y, 0))

    if (!this.currentFrames || this.currentFrames.length === 0) return

    if (this.showingAttack) {
      this.attackAnimTime += dt
      const attackDuration = (FRAME_COUNTS[this.companionType!]?.attack ?? 4) / this.fps
      this.frameIndex = Math.floor(this.attackAnimTime * this.fps)
      if (this.attackAnimTime >= attackDuration) {
        this.showingAttack = false
        this.animTime = 0
        this.frameIndex = 0
        this.currentFrames = this.idleFrames
        if (!this.currentFrames) return
      }
    } else {
      this.animTime += dt
      this.frameIndex = Math.floor(this.animTime * this.fps) % (this.currentFrames?.length ?? 1)
    }

    const sprite = this.node.getComponent(Sprite)
    if (sprite && this.frameIndex < this.currentFrames.length) {
      sprite.spriteFrame = this.currentFrames[this.frameIndex]
    }
  }
}
