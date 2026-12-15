import { Node, Vec3, v3, Color, Sprite } from 'cc'
import { PoolManager } from './PoolManager'
import { GAME_CONFIG, ElementType } from '../../config/GameConfig'
import { eventBus, GameEvent } from '../utils/EventBus'
import { applyBulletVisual } from '../effects/BulletVisuals'
import { createEffectNode } from '../effects/EffectVisuals'
import { GameContext } from './GameContext'

export interface BulletSpawnParams {
  position: Vec3
  direction: Vec3
  baseAttack: number
  heroLevel: number
  bonusPercent: number
  isCrit: boolean
  critDamage: number
  element: ElementType
  pierceCount: number
  isHoming: boolean
}

export interface BulletData {
  node: Node
  speed: number
  direction: Vec3
  baseAttack: number
  heroLevel: number
  bonusPercent: number
  isCrit: boolean
  critDamage: number
  pierceCount: number
  element: ElementType
  isHoming: boolean
  alive: boolean
}

const ELEMENT_TRAIL_COLORS: Record<string, Color> = {
  none:    new Color(255, 220, 60, 120),
  fire:    new Color(255, 80, 30, 120),
  ice:     new Color(80, 200, 255, 120),
  shadow:  new Color(180, 50, 200, 120),
  thunder: new Color(255, 255, 100, 120),
  water:   new Color(60, 170, 255, 120),
  light:   new Color(255, 255, 220, 120),
}

export class BulletManager {
  private bullets: BulletData[] = []
  private parent: Node | null = null

  setParent(parent: Node) {
    this.parent = parent
  }

  spawnBullet(params: BulletSpawnParams): BulletData | null {
    const node = PoolManager.getInstance().get('bullet')
    if (!node) return null
    if (this.parent) node.setParent(this.parent)
    node.setPosition(params.position)
    node.active = true
    applyBulletVisual(node, params.element)

    const trail = createEffectNode('trail', 6)
    trail.setParent(node)
    trail.setPosition(v3(0, -6, -1))
    const trailSprite = trail.getComponent(Sprite)
    if (trailSprite) {
      trailSprite.color = ELEMENT_TRAIL_COLORS[params.element] ?? ELEMENT_TRAIL_COLORS.none
    }

    const bullet: BulletData = {
      node,
      speed: GAME_CONFIG.BULLET_SPEED,
      direction: params.direction,
      baseAttack: params.baseAttack,
      heroLevel: params.heroLevel,
      bonusPercent: params.bonusPercent,
      isCrit: params.isCrit,
      critDamage: params.critDamage,
      pierceCount: params.pierceCount,
      element: params.element,
      isHoming: params.isHoming,
      alive: true,
    }
    this.bullets.push(bullet)
    eventBus.emit(GameEvent.HeroShot, bullet)
    return bullet
  }

  update(dt: number) {
    const halfH = GAME_CONFIG.DESIGN_HEIGHT / 2
    const halfW = GAME_CONFIG.DESIGN_WIDTH / 2
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i]
      if (!b.alive) {
        this.recycle(b, i)
        continue
      }
      const pos = b.node.position
      let dx = b.direction.x
      let dy = b.direction.y
      if (b.isHoming) {
        let nearest: { x: number; y: number } | null = null
        const arenaTarget = GameContext.arenaHomingTarget
        if (arenaTarget) {
          nearest = { x: arenaTarget.x - pos.x, y: arenaTarget.y - pos.y }
        } else {
          const enemies = GameContext.get().enemies.getActiveEnemies()
          let minDist = 99999
          for (const e of enemies) {
            if (!e.alive) continue
            const ex = e.node.position.x - pos.x
            const ey = e.node.position.y - pos.y
            const d = ex * ex + ey * ey
            if (d < minDist) { minDist = d; nearest = { x: ex, y: ey } }
          }
        }
        if (nearest) {
          const dLen = Math.sqrt(nearest.x * nearest.x + nearest.y * nearest.y)
          if (dLen > 0) {
            const homingStrength = 3
            dx = (dx * (b.speed - homingStrength) + (nearest.x / dLen) * homingStrength) / b.speed
            dy = (dy * (b.speed - homingStrength) + (nearest.y / dLen) * homingStrength) / b.speed
            const len = Math.sqrt(dx * dx + dy * dy)
            if (len > 0) { dx /= len; dy /= len }
            b.direction.x = dx; b.direction.y = dy
          }
        }
      }
      b.node.setPosition(v3(
        pos.x + dx * b.speed * dt,
        pos.y + dy * b.speed * dt,
        0,
      ))
      const px = b.node.position.x
      const py = b.node.position.y
      if (py > halfH + 50 || py < -halfH - 50 || px < -halfW - 50 || px > halfW + 50) {
        this.recycle(b, i)
      }
    }
  }

  recycle(bullet: BulletData, index?: number) {
    bullet.alive = false
    bullet.node.active = false
    for (let ci = bullet.node.children.length - 1; ci >= 0; ci--) {
      bullet.node.children[ci].destroy()
    }
    PoolManager.getInstance().put('bullet', bullet.node)
    const idx = index ?? this.bullets.indexOf(bullet)
    if (idx >= 0) {
      this.bullets.splice(idx, 1)
    }
  }

  getActiveBullets(): BulletData[] {
    return this.bullets.filter(b => b.alive)
  }

  reset() {
    for (const b of this.bullets) {
      b.node.active = false
      for (let ci = b.node.children.length - 1; ci >= 0; ci--) {
        b.node.children[ci].destroy()
      }
      PoolManager.getInstance().put('bullet', b.node)
    }
    this.bullets = []
  }
}
