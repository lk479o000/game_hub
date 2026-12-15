import { Node } from 'cc'
import { InputSystem } from '../systems/InputSystem'
import { HeroController } from '../systems/HeroController'
import { BulletManager } from './BulletManager'
import { EnemyManager } from './EnemyManager'
import { CollisionManager } from './CollisionManager'
import { SpawnManager } from './SpawnManager'
import { HitSystem } from '../systems/HitSystem'
import { StageSystem } from '../systems/StageSystem'
import { RewardManager } from '../systems/RewardManager'
import { DropManager } from './DropManager'
import { PickupItem } from '../effects/PickupItem'
import { StageBackground } from '../systems/StageBackground'
import { CompanionVisuals } from '../effects/CompanionVisuals'
import { SummonVisuals } from '../effects/SummonVisuals'
import { SkillManager } from '../systems/SkillManager'
import { AudioManager } from '../systems/AudioManager'
import { TalentManager } from '../systems/TalentManager'

export class GameContext {
  private static instance: GameContext | null = null

  readonly input = new InputSystem()
  readonly bullets = new BulletManager()
  readonly enemies = new EnemyManager()
  readonly hero: HeroController
  readonly collision: CollisionManager
  readonly hit: HitSystem
  readonly spawn: SpawnManager
  readonly rewards = new RewardManager()
  readonly stage: StageSystem
  readonly pickups: PickupItem
  readonly drop: DropManager
  readonly bg = new StageBackground()
  readonly companion = new CompanionVisuals()
  readonly summons = new SummonVisuals()
  readonly skills = new SkillManager()
  readonly audio = new AudioManager()
readonly talent = new TalentManager()

  battleRoot: Node | null = null
  heroNode: Node | null = null
  private destroyed = false
  static arenaHomingTarget: { x: number; y: number } | null = null

  private constructor() {
    this.hero = new HeroController(this.input, this.bullets)
    this.enemies.setHeroController(this.hero)
    this.hero.setEnemyManager(this.enemies)
    this.hit = new HitSystem(this.hero)
    this.pickups = new PickupItem()
    this.drop = new DropManager(this.pickups, this.hero)
    this.pickups.setCollectHandler((type, value, pos) => this.drop.onPickupCollected(type, value, pos))
    this.collision = new CollisionManager(this.bullets, this.enemies, this.hero, this.hit)
    this.spawn = new SpawnManager(this.enemies)
    this.skills.setEnemyManager(this.enemies)
    this.skills.setHeroController(this.hero)
    this.stage = new StageSystem(this)
  }

  static get(): GameContext {
    if (!GameContext.instance) {
      GameContext.instance = new GameContext()
    }
    return GameContext.instance
  }

  static getIfExists(): GameContext | null {
    return GameContext.instance
  }

  static reset(): void {
    GameContext.instance?.destroy()
    GameContext.instance = null
  }

  bindHeroNode(node: Node) {
    this.heroNode = node
    this.hero.bindNode(node)
    this.pickups.setHeroNode(node)
  }

  bindBattleRoot(root: Node) {
    this.battleRoot = root
    this.bullets.setParent(root)
    this.enemies.setParent(root)
    this.summons.setParent(root)
  }

  destroy() {
    if (this.destroyed) return
    this.destroyed = true
    this.bullets.reset()
    this.enemies.reset()
    this.collision.reset()
    this.spawn.reset()
    this.hit.reset()
    this.hero.reset()
    this.hero.destroy()
    this.drop.reset()
    this.drop.destroy()
    this.input.reset()
    this.stage.reset()
    this.pickups.reset()
    this.bg.reset()
    this.skills.reset()
    this.companion.removeVisual()
    this.companion.destroy()
    this.summons.reset()
  }
}
