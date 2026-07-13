import { Node, Sprite, SpriteFrame, resources, v3, Color, Vec3 } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'
import { EnemyManager } from '../core/EnemyManager'
import { GameContext } from '../core/GameContext'
import { ItemDefinition } from '../../config/ItemConfig'

type SummonType = 'drone' | 'turret' | 'shieldbot'

interface SummonInstance {
  type: SummonType
  node: Node
  position: Vec3
  attackTimer: number
  active: boolean
}

const SUMMON_SPRITE: Record<string, { path: string; count: number }> = {
  drone:    { path: 'sprites/atlas/companion/companion_drone_', count: 4 },
  turret:   { path: 'sprites/atlas/companion/companion_turret_idle_', count: 4 },
  shieldbot:{ path: 'sprites/atlas/companion/companion_shieldbot_', count: 4 },
}

const SUMMON_TYPE_MAP: Record<string, SummonType> = {
  summon_drone:    'drone',
  summon_turret:   'turret',
  summon_shieldbot:'shieldbot',
}

export class SummonVisuals {
  private summons: SummonInstance[] = []
  private heroNode: Node | null = null
  private enemyManager: EnemyManager | null = null
  private rootNode: Node | null = null

  setParent(root: Node) {
    this.rootNode = root
  }

  init(heroNode: Node, enemyManager: EnemyManager) {
    this.heroNode = heroNode
    this.enemyManager = enemyManager
    eventBus.on(GameEvent.ItemUnlocked, this.onItemUnlocked)
  }

  destroy() {
    eventBus.off(GameEvent.ItemUnlocked, this.onItemUnlocked)
    this.clearAll()
  }

  private onItemUnlocked = (item: ItemDefinition) => {
    const type = SUMMON_TYPE_MAP[item.type]
    if (type) this.addSummon(type)
  }

  private addSummon(type: SummonType) {
    if (!this.heroNode || !this.rootNode) return
    const existing = this.summons.find(s => s.type === type && s.active)
    if (existing) return

    const node = new Node(`summon_${type}_${Date.now()}`)
    this.rootNode.addChild(node)
    const sprite = node.addComponent(Sprite)

    const cfg = SUMMON_SPRITE[type]
    if (cfg) {
      const path = `${cfg.path}01`
      resources.load(path, SpriteFrame, (err, frame) => {
        if (!err && frame && sprite.node.isValid) sprite.spriteFrame = frame
      })
    }
    sprite.color = new Color(255, 255, 255, 255)

    const offset = type === 'turret' ? { x: 0, y: -50 } : { x: -80, y: 20 }
    const heroPos = this.heroNode.position

    this.summons.push({
      type,
      node,
      position: type === 'turret' ? v3(heroPos.x + offset.x, heroPos.y + offset.y, 0) : v3(0, 0, 0),
      attackTimer: 0,
      active: true,
    })
    this.summons[this.summons.length - 1].node.setPosition(
      this.summons[this.summons.length - 1].position
    )
  }

  update(dt: number) {
    if (!this.heroNode || !this.enemyManager) return
    const heroPos = this.heroNode.position

    for (const s of this.summons) {
      if (!s.active) continue

      if (s.type === 'drone') {
        const target = v3(heroPos.x - 80, heroPos.y + 20, 0)
        const pos = s.node.position
        s.node.setPosition(v3(
          pos.x + (target.x - pos.x) * 0.05,
          pos.y + (target.y - pos.y) * 0.05,
          0,
        ))
        s.attackTimer += dt
        if (s.attackTimer >= 0.5) {
          s.attackTimer = 0
          this.attackNearest(s)
        }
      } else if (s.type === 'turret') {
        const pos = s.node.position
        s.node.setPosition(v3(pos.x, pos.y, 0))
        s.attackTimer += dt
        if (s.attackTimer >= 0.8) {
          s.attackTimer = 0
          this.attackInRange(s, 200)
        }
      } else if (s.type === 'shieldbot') {
        const target = v3(heroPos.x + 80, heroPos.y - 10, 0)
        const pos = s.node.position
        s.node.setPosition(v3(
          pos.x + (target.x - pos.x) * 0.05,
          pos.y + (target.y - pos.y) * 0.05,
          0,
        ))
        s.attackTimer += dt
        if (s.attackTimer >= 5) {
          s.attackTimer = 0
          const hero = GameContext.get().hero
          const maxShields = hero.state.maxShieldCount
          if (hero.state.shieldCount < maxShields) {
            hero.state.shieldCount++
            eventBus.emit(GameEvent.ShieldChanged, hero.state.shieldCount)
          }
        }
      }
    }
  }

  private getScaledDamage(base: number): number {
    const hero = GameContext.get().hero.state
    const lvlMult = 1 + (hero.attackLevel - 1) * 0.15
    return Math.round(base * lvlMult)
  }

  private attackNearest(s: SummonInstance) {
    if (!this.enemyManager) return
    const enemies = this.enemyManager.getActiveEnemies()
    if (enemies.length === 0) return
    const pos = s.node.position
    let nearest = enemies[0]
    let minDist = Infinity
    for (const e of enemies) {
      const dx = e.node.position.x - pos.x
      const dy = e.node.position.y - pos.y
      const d = dx * dx + dy * dy
      if (d < minDist) { minDist = d; nearest = e }
    }
    if (minDist < 500 * 500) {
      const dmg = this.getScaledDamage(s.type === 'drone' ? 4 : 6)
      this.enemyManager.takeDamage(nearest, dmg)
    }
  }

  private attackInRange(s: SummonInstance, range: number) {
    if (!this.enemyManager) return
    if (s.type === 'shieldbot') return
    const enemies = this.enemyManager.getActiveEnemies()
    const pos = s.node.position
    const dmg = this.getScaledDamage(6)
    for (const e of enemies) {
      const dx = e.node.position.x - pos.x
      const dy = e.node.position.y - pos.y
      if (dx * dx + dy * dy <= range * range) {
        this.enemyManager.takeDamage(e, dmg)
      }
    }
  }

  getShieldbotActive(): boolean {
    return this.summons.some(s => s.type === 'shieldbot' && s.active)
  }

  clearAll() {
    for (const s of this.summons) {
      s.node.destroy()
    }
    this.summons = []
  }

  reset() {
    this.clearAll()
  }
}
