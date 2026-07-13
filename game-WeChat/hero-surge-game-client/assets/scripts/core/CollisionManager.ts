import { v3, Color, Node, Sprite, tween } from 'cc'
import { GAME_CONFIG } from '../../config/GameConfig'
import { BulletManager, BulletData } from './BulletManager'
import { EnemyManager, EnemyData } from './EnemyManager'
import { DamageCalculator } from './DamageCalculator'
import { HeroController } from '../systems/HeroController'
import { HitSystem } from '../systems/HitSystem'
import { DropManager } from './DropManager'
import { PickupItem } from '../effects/PickupItem'
import { eventBus, GameEvent } from '../utils/EventBus'
import { createEffectNode, effectForElement } from '../effects/EffectVisuals'

export class CollisionManager {
  private enemyAttackTimers: Map<EnemyData, number> = new Map()
  private effectRoot: Node | null = null

  constructor(
    private bulletManager: BulletManager,
    private enemyManager: EnemyManager,
    private heroController: HeroController,
    private hitSystem: HitSystem,
    private dropManager: DropManager,
    private pickupItem: PickupItem,
  ) {}

  setEffectRoot(node: Node) {
    this.effectRoot = node
  }

  check(dt: number) {
    const bullets = this.bulletManager.getActiveBullets()
    const enemies = this.enemyManager.getActiveEnemies()
    for (const bullet of bullets) {
      for (const enemy of enemies) {
        if (!bullet.alive || !enemy.alive) continue
        if (this.checkBulletEnemyCollision(bullet, enemy)) {
          this.resolveBulletCollision(bullet, enemy)
        }
      }
    }
    this.checkEnemyHeroCollision(enemies, dt)
    this.checkPickupHeroCollision()
  }

  private checkBulletEnemyCollision(bullet: BulletData, enemy: EnemyData): boolean {
    const bx = bullet.node.position.x
    const by = bullet.node.position.y
    const ex = enemy.node.position.x
    const ey = enemy.node.position.y
    const runBonus = this.heroController.getRunLevelBonus()
    const hitRadius = 32 * this.heroController.state.rangeMultiplier * runBonus.rangeMult
    const dist = Math.sqrt((bx - ex) ** 2 + (by - ey) ** 2)
    return dist < hitRadius
  }

  private resolveBulletCollision(bullet: BulletData, enemy: EnemyData) {
    const dmg = DamageCalculator.calculate({
      baseAttack: bullet.baseAttack,
      heroLevel: bullet.heroLevel,
      bonusPercent: bullet.bonusPercent,
      critRate: bullet.isCrit ? 1 : 0,
      critDamage: bullet.critDamage,
      enemyDefense: enemy.defense,
      bulletElement: bullet.element,
      enemyElement: enemy.element,
    })
    const killed = this.enemyManager.takeDamage(enemy, dmg.damage)
    eventBus.emit(GameEvent.Hitstop, 0.04)
    if (bullet.element && bullet.element !== 'none') {
      this.enemyManager.applyElementStatus(enemy, bullet.element)
    }
    const hero = this.heroController
    if (hero.state.hasCorrosion) {
      enemy.activeDebuffs.push({ type: 'corrosion', remaining: 5 })
    }
    if (hero.state.hasSlow) {
      enemy.activeDebuffs.push({ type: 'slow_debuff', remaining: 3 })
    }
    const hitValue = enemy.template.score * (enemy.isBoss ? GAME_CONFIG.BOSS_HIT_MULTIPLIER : 1)
    this.hitSystem.recordHit(hitValue)

    eventBus.emit(GameEvent.DamageNumber, dmg.damage, {
      x: enemy.node.position.x,
      y: enemy.node.position.y,
    })

    const lifeStealPct = this.heroController.state.lifeStealPercent
    if (lifeStealPct > 0 && dmg.damage > 0) {
      const healAmount = Math.max(1, Math.round(dmg.damage * lifeStealPct / 100))
      const hero = this.heroController
      hero.state.hp = Math.min(hero.state.maxHp, hero.state.hp + healAmount)
      eventBus.emit(GameEvent.DamageNumber, `+${healAmount}`, { x: 0, y: -200 })
    }

    const hitPos = {
      x: enemy.node.position.x,
      y: enemy.node.position.y,
    }

    if (this.effectRoot) {
      const effectType = effectForElement(bullet.element)
      const hitFx = createEffectNode(effectType, 10)
      hitFx.setParent(this.effectRoot)
      hitFx.setPosition(v3(hitPos.x, hitPos.y, 0))
      if (bullet.isCrit) {
        hitFx.setScale(v3(0.5, 0.5, 1))
        const critFx = createEffectNode('crit', 14)
        critFx.setParent(this.effectRoot)
        critFx.setPosition(v3(hitPos.x, hitPos.y + 20, 0))
        critFx.setScale(v3(0.6, 0.6, 1))
        tween(critFx)
          .to(0.3, { scale: v3(0.3, 0.3, 1) })
          .call(() => critFx.destroy())
          .start()
      }
      tween(hitFx)
        .to(0.2, { scale: v3(bullet.isCrit ? 0.4 : 0.3, bullet.isCrit ? 0.4 : 0.3, 1) })
        .call(() => hitFx.destroy())
        .start()
    }

    if (this.heroController.state.hasSplitShot) {
      this.triggerSplitShot(bullet, hitPos)
    }
    if (this.heroController.state.hasExplodeShot) {
      this.triggerExplodeShot(hitPos, dmg.damage)
    }
    if (this.heroController.state.hasChainLightning) {
      this.triggerChainLightning(enemy, dmg.damage)
    }

    if (killed) {
      this.heroController.state.totalKills++
      this.heroController.state.stageKills++
    }
    if (bullet.pierceCount <= 0) {
      this.bulletManager.recycle(bullet)
    } else {
      bullet.pierceCount--
      const bulletSprite = bullet.node.getComponent(Sprite)
      if (bulletSprite) {
        const orig = bulletSprite.color.clone()
        bulletSprite.color = new Color(255, 255, 255, 255)
        tween(bulletSprite).delay(0.03).to(0.05, { color: orig }).start()
      }
    }
  }

  private triggerSplitShot(bullet: BulletData, pos: { x: number; y: number }) {
    const count = this.heroController.state.splitShotCount
    const angles = [-30, 0, 30]
    for (const angle of angles.slice(0, count)) {
      const rad = angle * Math.PI / 180
      const dir = v3(Math.sin(rad), 1, 0).normalize()
      this.bulletManager.spawnBullet({
        position: v3(pos.x, pos.y, 0),
        direction: dir,
        baseAttack: Math.round(bullet.baseAttack * 0.5),
        heroLevel: bullet.heroLevel,
        bonusPercent: bullet.bonusPercent,
        isCrit: bullet.isCrit,
        critDamage: bullet.critDamage,
        element: bullet.element,
        pierceCount: 0,
        isHoming: bullet.isHoming,
      })
    }
  }

  private triggerExplodeShot(pos: { x: number; y: number }, baseDamage: number) {
    const radius = 80
    const enemies = this.enemyManager.getActiveEnemies()
    for (const e of enemies) {
      if (!e.alive) continue
      const dx = e.node.position.x - pos.x
      const dy = e.node.position.y - pos.y
      const dist = Math.sqrt(dx * dx + dy * dy)
      if (dist < radius) {
        const falloff = 1 - dist / radius
        const aoeDmg = Math.max(1, Math.round(baseDamage * 0.6 * falloff))
        const killed = this.enemyManager.takeDamage(e, aoeDmg)
        eventBus.emit(GameEvent.DamageNumber, aoeDmg, {
          x: e.node.position.x,
          y: e.node.position.y,
        })
        if (killed) {
          this.heroController.state.totalKills++
          this.heroController.state.stageKills++
        }
      }
    }
    if (!this.effectRoot) return
    eventBus.emit(GameEvent.ScreenShake, 6)
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 / 12) * i + (Math.random() - 0.5) * 0.3
      const pNode = createEffectNode('explode', 10)
      pNode.setParent(this.effectRoot)
      pNode.setPosition(v3(pos.x, pos.y, 0))
      const dist2 = 20 + Math.random() * 50
      const targetX = pos.x + Math.cos(angle) * dist2
      const targetY = pos.y + Math.sin(angle) * dist2
      tween(pNode)
        .to(0.25, { position: v3(targetX, targetY, 0), scale: v3(0.15, 0.15, 1) })
        .call(() => pNode.destroy())
        .start()
    }
    const ring = createEffectNode('explode', 14)
    ring.setParent(this.effectRoot)
    ring.setPosition(v3(pos.x, pos.y, 0))
    ring.setScale(v3(0.1, 0.1, 1))
    tween(ring)
      .to(0.3, { scale: v3(2.5, 2.5, 1) })
      .call(() => ring.destroy())
      .start()
  }

  private triggerChainLightning(hitEnemy: EnemyData, baseDamage: number) {
    const chainCount = this.heroController.state.chainLightningCount
    const chainRange = 120
    const enemies = this.enemyManager.getActiveEnemies().filter(e => e !== hitEnemy && e.alive)
    let prev = hitEnemy
    for (let i = 0; i < Math.min(chainCount, enemies.length); i++) {
      let nearest: EnemyData | null = null
      let minDist = chainRange * chainRange
      for (const e of enemies) {
        if (e === prev || !e.alive) continue
        const dx = e.node.position.x - prev.node.position.x
        const dy = e.node.position.y - prev.node.position.y
        const d = dx * dx + dy * dy
        if (d < minDist) {
          minDist = d
          nearest = e
        }
      }
      if (!nearest) break

      if (this.effectRoot) {
        const fromPos = prev.node.position
        const toPos = nearest.node.position
        const steps = 4
        for (let s = 0; s < steps; s++) {
          const t = (s + 0.5) / steps
          const x = fromPos.x + (toPos.x - fromPos.x) * t + (Math.random() - 0.5) * 15
          const y = fromPos.y + (toPos.y - fromPos.y) * t + (Math.random() - 0.5) * 15
          const arc = createEffectNode('thunder', 16)
          arc.setParent(this.effectRoot)
          arc.setPosition(v3(x, y, 0))
          tween(arc)
            .delay(i * 0.04)
            .to(0.12, { scale: v3(0.2, 0.2, 1) })
            .call(() => arc.destroy())
            .start()
        }
        const hitFlash = createEffectNode('hit', 10)
        hitFlash.setParent(this.effectRoot)
        hitFlash.setPosition(v3(toPos.x, toPos.y, 0))
        tween(hitFlash)
          .delay(i * 0.04)
          .to(0.15, { scale: v3(0.4, 0.4, 1) })
          .call(() => hitFlash.destroy())
          .start()
      }

      const chainDmg = Math.max(1, Math.round(baseDamage * (1 - i * 0.2)))
      const killed = this.enemyManager.takeDamage(nearest, chainDmg)
      eventBus.emit(GameEvent.DamageNumber, chainDmg, {
        x: nearest.node.position.x,
        y: nearest.node.position.y,
      })
      if (killed) {
        this.heroController.state.totalKills++
        this.heroController.state.stageKills++
      }
      prev = nearest
    }
  }

  private checkEnemyHeroCollision(enemies: EnemyData[], dt: number) {
    if (this.heroController.isInvincible()) return

    const heroPos = this.heroController.state.position
    for (const enemy of enemies) {
      if (!enemy.alive) continue

      let timer = this.enemyAttackTimers.get(enemy) ?? 0
      timer += dt
      if (timer < GAME_CONFIG.ENEMY_DAMAGE_INTERVAL) {
        this.enemyAttackTimers.set(enemy, timer)
        continue
      }

      const dx = enemy.node.position.x - heroPos.x
      const dy = enemy.node.position.y - heroPos.y
      const dist = Math.sqrt(dx * dx + dy * dy)

      if (dist < GAME_CONFIG.HERO_DAMAGE_RANGE) {
        this.enemyAttackTimers.set(enemy, 0)
        const actualDamage = Math.max(1, Math.round(enemy.damage))
        this.heroController.takeDamage(actualDamage)

        eventBus.emit(GameEvent.DamageNumber, actualDamage, {
          x: heroPos.x,
          y: heroPos.y + 30,
        })

        if (!enemy.isBoss) {
          enemy.alive = false
          this.enemyManager.recycle(enemy)
        }
      }
    }
  }

  private checkPickupHeroCollision() {
    const pickups = this.pickupItem.getActivePickups()
    const heroPos = this.heroController.state.position
    for (const pickup of pickups) {
      if (!pickup.alive) continue
      const dx = pickup.node.position.x - heroPos.x
      const dy = pickup.node.position.y - heroPos.y
      const dist = Math.sqrt(dx * dx + dy * dy)
      if (dist < 30) {
        this.dropManager.onPickupCollected(pickup.type, pickup.value, {
          x: pickup.node.position.x,
          y: pickup.node.position.y,
        })
        pickup.alive = false
      }
    }
  }

  reset() {
    this.enemyAttackTimers.clear()
  }
}
