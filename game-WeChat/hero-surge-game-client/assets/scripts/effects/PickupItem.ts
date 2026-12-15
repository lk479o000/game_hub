import { Node, v3, Color, Tween, tween, Sprite, resources, SpriteFrame } from 'cc'
import { GAME_CONFIG } from '../../config/GameConfig'
import { eventBus, GameEvent } from '../utils/EventBus'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { createEffectNode } from './EffectVisuals'


export type PickupType = 'gold' | 'heal' | 'chest' | 'diamond' | 'equip' | 'buff_atk_speed' | 'buff_atk_up' | 'buff_move_speed' | 'buff_shield' | 'buff_pierce'

export interface PickupData {
  node: Node
  type: PickupType
  value: number
  alive: boolean
  lifetime: number
}

export class PickupItem {
  private pickups: PickupData[] = []
  private heroNode: Node | null = null
  private rootNode: Node | null = null
  private collectHandler: ((type: PickupType, value: number, pos: { x: number; y: number }) => void) | null = null
  magnetRangeMult = 1

  setRootNode(node: Node) {
    this.rootNode = node
  }

  setCollectHandler(handler: ((type: PickupType, value: number, pos: { x: number; y: number }) => void) | null) {
    this.collectHandler = handler
  }

  setHeroNode(node: Node) {
    this.heroNode = node
  }

  spawn(type: PickupType, value: number, worldPos: { x: number; y: number }): PickupData {
    const colors: Record<PickupType, Color> = {
      gold: new Color(255, 215, 0, 255),
      heal: new Color(80, 255, 80, 255),
      chest: new Color(200, 120, 50, 255),
      diamond: new Color(100, 200, 255, 255),
      equip: new Color(180, 100, 255, 255),
      buff_atk_speed: new Color(255, 80, 80, 255),
      buff_atk_up: new Color(255, 180, 50, 255),
      buff_move_speed: new Color(80, 255, 120, 255),
      buff_shield: new Color(80, 150, 255, 255),
      buff_pierce: new Color(200, 100, 255, 255),
    }
    const sizes: Record<PickupType, { w: number; h: number }> = {
      gold: { w: 16, h: 16 },
      heal: { w: 20, h: 20 },
      chest: { w: 36, h: 30 },
      diamond: { w: 18, h: 18 },
      equip: { w: 20, h: 20 },
      buff_atk_speed: { w: 18, h: 18 },
      buff_atk_up: { w: 18, h: 18 },
      buff_move_speed: { w: 18, h: 18 },
      buff_shield: { w: 18, h: 18 },
      buff_pierce: { w: 18, h: 18 },
    }
    const s = sizes[type]
    const node = PlaceholderFactory.createColoredNode(`pickup_${type}_${Date.now()}`, s.w, s.h, colors[type])
    if (this.rootNode) node.setParent(this.rootNode)
    node.setPosition(v3(worldPos.x, worldPos.y, 0))
    node.active = true
    node.setScale(v3(0.3, 0.3, 1))
    tween(node).to(0.2, { scale: v3(1, 1, 1) }, { easing: 'backOut' }).start()

    const iconPath = type === 'gold' ? 'sprites/atlas/ui/item_gold_boost' : type === 'heal' ? 'sprites/atlas/ui/item_heal' : type === 'diamond' ? 'sprites/atlas/ui/item_diamond_rate' : type === 'equip' ? 'sprites/atlas/ui/equip_sword' : null
    if (iconPath) {
      resources.load(iconPath, SpriteFrame, (err, frame) => {
        if (err || !frame || !node.isValid) return
        const sprite = node.getComponent(Sprite)
        if (sprite) {
          sprite.spriteFrame = frame
          sprite.color = new Color(255, 255, 255, 255)
        }
      })
    }

    const fxNode = createEffectNode(type === 'heal' ? 'heal' : 'pickup', 12)
    fxNode.setParent(node)
    fxNode.setPosition(v3(0, 0, 1))
    tween(fxNode)
      .repeatForever(
        tween(fxNode)
          .to(0.5, { scale: v3(1.3, 1.3, 1) })
          .to(0.5, { scale: v3(1, 1, 1) })
      )
      .start()

    if (type === 'chest' || type === 'equip') {
      const border = PlaceholderFactory.createColoredNode(`${type}_border`, s.w + 4, s.h + 4, new Color(type === 'chest' ? 255 : 180, type === 'chest' ? 180 : 100, type === 'chest' ? 60 : 255, 255))
      border.setParent(node)
      border.setPosition(v3(0, 0, -1))
      tween(node)
        .repeatForever(
          tween(node)
            .to(0.6, { scale: v3(1.05, 1.05, 1) })
            .to(0.6, { scale: v3(1, 1, 1) })
        )
        .start()
    }

    const data: PickupData = {
      node,
      type,
      value,
      alive: true,
      lifetime: GAME_CONFIG.PICKUP_LIFETIME,
    }
    this.pickups.push(data)
    eventBus.emit(GameEvent.PickupSpawned, data)
    return data
  }

  spawnChestOpenEffect(worldPos: { x: number; y: number }) {
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI * 2 / 6) * i
      const dist = 20 + Math.random() * 20
      const p = createEffectNode('pickup', 8)
      if (this.rootNode) p.setParent(this.rootNode)
      p.setPosition(v3(worldPos.x, worldPos.y, 0))
      tween(p)
        .to(0.4, {
          position: v3(worldPos.x + Math.cos(angle) * dist, worldPos.y + Math.sin(angle) * dist, 0),
          scale: v3(0.2, 0.2, 1),
        })
        .call(() => p.destroy())
        .start()
    }
  }

  update(dt: number) {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const p = this.pickups[i]
      if (!p.alive) {
        this.removePickup(i)
        continue
      }

      p.lifetime -= dt
      if (p.lifetime <= 0) {
        this.removePickup(i)
        continue
      }

      const pos = p.node.position

      if (this.heroNode) {
        const hPos = this.heroNode.position
        const dx = hPos.x - pos.x
        const dy = hPos.y - pos.y
        const dist = Math.sqrt(dx * dx + dy * dy)

        if (dist < GAME_CONFIG.PICKUP_MAGNET_RANGE * this.magnetRangeMult) {
          const speed = GAME_CONFIG.PICKUP_MAGNET_SPEED
          const angle = Math.atan2(dy, dx)
          p.node.setPosition(v3(
            pos.x + Math.cos(angle) * speed * dt,
            pos.y + Math.sin(angle) * speed * dt,
            0,
          ))
        } else {
          p.node.setPosition(v3(pos.x, pos.y - GAME_CONFIG.PICKUP_SPEED * dt, 0))
        }

        const cx = hPos.x - pos.x
        const cy = hPos.y - pos.y
        const collectDist = Math.sqrt(cx * cx + cy * cy)
        if (collectDist < 30) {
          this.collect(p, i)
        }
      } else {
        p.node.setPosition(v3(pos.x, pos.y - GAME_CONFIG.PICKUP_SPEED * dt, 0))
      }
    }
  }

  private collect(p: PickupData, index: number) {
    p.alive = false
    const pos = { x: p.node.position.x, y: p.node.position.y }
    this.collectHandler?.(p.type, p.value, pos)
    eventBus.emit(GameEvent.PickupCollected, p.type, p.value, pos)
    if (p.type === 'chest') {
      this.spawnChestOpenEffect({
        x: p.node.position.x,
        y: p.node.position.y,
      })
    }
    this.pickups.splice(index, 1)
    tween(p.node)
      .to(0.15, { scale: v3(1.5, 1.5, 1) })
      .call(() => {
        if (p.node.isValid) p.node.destroy()
      })
      .start()
  }

  private removePickup(index: number) {
    const p = this.pickups[index]
    if (p) {
      p.node.destroy()
    }
    this.pickups.splice(index, 1)
  }

  getActivePickups(): PickupData[] {
    return this.pickups.filter(p => p.alive)
  }

  reset() {
    for (const p of this.pickups) {
      Tween.stopAllByTarget(p.node)
      p.node.destroy()
    }
    this.pickups = []
  }
}
