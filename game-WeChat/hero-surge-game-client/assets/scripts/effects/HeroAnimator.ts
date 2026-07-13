import { Node, Sprite, SpriteFrame, resources, Color } from 'cc'

type AnimState = 'idle' | 'move' | 'shoot' | 'hit' | 'death' | 'shield'

const ANIM_FRAMES: Record<AnimState, { path: string; count: number; fps: number }> = {
  idle:  { path: 'sprites/atlas/hero/hero_idle_',  count: 4, fps: 6 },
  move:  { path: 'sprites/atlas/hero/hero_move_',  count: 6, fps: 10 },
  shoot: { path: 'sprites/atlas/hero/hero_shoot_', count: 4, fps: 12 },
  hit:   { path: 'sprites/atlas/hero/hero_hit_',   count: 3, fps: 10 },
  death: { path: 'sprites/atlas/hero/hero_death_', count: 6, fps: 8 },
  shield:{ path: 'sprites/atlas/hero/hero_shield_',count: 4, fps: 8 },
}

export class HeroAnimator {
  private sprite: Sprite | null = null
  private frames: Map<string, SpriteFrame[]> = new Map()
  private currentState: AnimState = 'idle'
  private frameIndex = 0
  private frameTimer = 0
  private loaded = false
  private loadingQueue = 0
  private elementColor: Color | null = null
  private originalColor: Color | null = null

  setElementColor(color: Color | null) {
    this.elementColor = color
    if (this.sprite) {
      if (color) {
        if (!this.originalColor) this.originalColor = this.sprite.color.clone()
        this.sprite.color = color
      } else if (this.originalColor) {
        this.sprite.color = this.originalColor
        this.originalColor = null
      }
    }
  }

  bindNode(node: Node) {
    this.sprite = node.getComponent(Sprite)
    if (!this.sprite) return
    this.preloadAll()
  }

  private preloadAll() {
    const states = Object.keys(ANIM_FRAMES) as AnimState[]
    this.loadingQueue = states.length
    for (const state of states) {
      const cfg = ANIM_FRAMES[state]
      const loaded: SpriteFrame[] = []
      let loadedCount = 0
      for (let i = 1; i <= cfg.count; i++) {
        const num = i.toString().padStart(2, '0')
        resources.load(`${cfg.path}${num}`, SpriteFrame, (err, frame) => {
          loadedCount++
          if (!err && frame) loaded.push(frame)
          if (loadedCount === cfg.count) {
            if (loaded.length > 0) this.frames.set(state, loaded)
            this.loadingQueue--
            if (this.loadingQueue === 0) {
              this.loaded = true
              this.applyFrame()
            }
          }
        })
      }
    }
  }

  setState(state: AnimState) {
    if (this.currentState === state) return
    this.currentState = state
    this.frameIndex = 0
    this.frameTimer = 0
  }

  update(dt: number) {
    if (!this.loaded || !this.sprite) return
    const cfg = ANIM_FRAMES[this.currentState]
    const frames = this.frames.get(this.currentState)
    if (!frames || frames.length === 0) return

    this.frameTimer += dt
    if (this.frameTimer >= 1 / cfg.fps) {
      this.frameTimer = 0
      this.frameIndex = (this.frameIndex + 1) % frames.length
      this.applyFrame()
    }
  }

  private applyFrame() {
    if (!this.sprite) return
    const frames = this.frames.get(this.currentState)
    if (!frames || frames.length === 0) return
    const idx = Math.min(this.frameIndex, frames.length - 1)
    this.sprite.spriteFrame = frames[idx]
  }

  isLoaded(): boolean {
    return this.loaded
  }

  reset() {
    this.currentState = 'idle'
    this.frameIndex = 0
    this.frameTimer = 0
    this.applyFrame()
  }
}
