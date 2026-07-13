import { Node, Sprite, SpriteFrame, resources } from 'cc'

const STAGE_BG_MAP: Record<number, string> = {
  1: 'sprites/backgrounds/bg_forest',
  2: 'sprites/backgrounds/bg_volcano',
  3: 'sprites/backgrounds/bg_glacier',
  4: 'sprites/backgrounds/bg_shadow',
  5: 'sprites/backgrounds/bg_thunder',
  6: 'sprites/backgrounds/bg_ocean',
}

export class StageBackground {
  private bgNode: Node | null = null
  private currentLoaded: string | null = null

  bindNode(node: Node) {
    this.bgNode = node
  }

  setStage(stage: number) {
    const path = STAGE_BG_MAP[stage]
    if (!path || path === this.currentLoaded) return
    this.currentLoaded = path
    resources.load(path, SpriteFrame, (err, frame) => {
      if (err) { console.warn('Failed to load background:', path, err); return }
      if (!this.bgNode) return
      const sprite = this.bgNode.getComponent(Sprite)
      if (sprite) {
        sprite.spriteFrame = frame
      }
    })
  }

  reset() {
    this.currentLoaded = null
  }
}
