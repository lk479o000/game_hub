import { _decorator, Component, Node, Graphics, Color, find, v3 } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'
import { GameContext } from '../core/GameContext'
import { GAME_CONFIG } from '../../config/GameConfig'

const WORLD_W = GAME_CONFIG.DESIGN_WIDTH
const WORLD_H = GAME_CONFIG.DESIGN_HEIGHT
const MAP_W = 120
const MAP_H = 160
const PAD = 4
const DOT_R = 2
const BOSS_DOT_R = 4

function toMap(wx: number, wy: number): { x: number; y: number } {
  return {
    x: PAD + ((wx + WORLD_W / 2) / WORLD_W) * (MAP_W - PAD * 2),
    y: PAD + ((wy + WORLD_H / 2) / WORLD_H) * (MAP_H - PAD * 2),
  }
}

const { ccclass } = _decorator

@ccclass('MiniMap')
export class MiniMap extends Component {
  private graphics: Graphics | null = null
  private bgNode: Node | null = null
  private dirty = true

  onLoad() {
    const bg = new Node('minimap_bg')
    bg.setParent(this.node)
    bg.setPosition(v3(0, 0, 50))
    const g = bg.addComponent(Graphics)
    g.fillColor = new Color(0, 0, 0, 160)
    g.roundRect(-MAP_W / 2 - 2, -MAP_H / 2 - 2, MAP_W + 4, MAP_H + 4, 6)
    g.fill()
    this.bgNode = bg

    const fg = new Node('minimap_fg')
    fg.setParent(this.node)
    fg.setPosition(v3(0, 0, 51))
    this.graphics = fg.addComponent(Graphics)

    eventBus.on(GameEvent.EnemyKilled, this.markDirty)
    eventBus.on(GameEvent.PickupCollected, this.markDirty)
    eventBus.on(GameEvent.StageComplete, this.markDirty)
  }

  private markDirty = () => { this.dirty = true }

  update() {
    if (!this.dirty) return
    this.dirty = false
    this.render()
  }

  private render() {
    const g = this.graphics
    if (!g) return
    g.clear()

    const ctx = GameContext.get()
    const hero = ctx.hero

    const heroPos = hero.state.position
    if (heroPos) {
      const p = toMap(heroPos.x, heroPos.y)
      g.fillColor = new Color(80, 230, 80, 255)
      g.circle(-MAP_W / 2 + p.x, -MAP_H / 2 + p.y, DOT_R + 1)
      g.fill()
    }

    const enemies = ctx.enemies.getActiveEnemies?.() ?? []
    for (const e of enemies) {
      if (!e.node) continue
      const pos = e.node.position
      const p = toMap(pos.x, pos.y)
      const isBoss = e.isBoss
      g.fillColor = isBoss ? new Color(255, 80, 80, 255) : new Color(200, 60, 60, 200)
      g.circle(-MAP_W / 2 + p.x, -MAP_H / 2 + p.y, isBoss ? BOSS_DOT_R : DOT_R)
      g.fill()
    }

    const pickups = ctx.pickups.getActivePickups?.() ?? []
    for (const pn of pickups) {
      const pos = pn.node.position
      const p = toMap(pos.x, pos.y)
      g.fillColor = new Color(255, 215, 0, 180)
      g.circle(-MAP_W / 2 + p.x, -MAP_H / 2 + p.y, DOT_R)
      g.fill()
    }
  }

  onDestroy() {
    eventBus.off(GameEvent.EnemyKilled, this.markDirty)
    eventBus.off(GameEvent.PickupCollected, this.markDirty)
    eventBus.off(GameEvent.StageComplete, this.markDirty)
  }
}
