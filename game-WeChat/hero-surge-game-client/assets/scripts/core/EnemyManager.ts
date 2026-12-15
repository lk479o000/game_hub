import { Node, v3, Color, Vec3, Sprite, tween } from 'cc'
import { PoolManager } from './PoolManager'
import { GAME_CONFIG, ElementType } from '../../config/GameConfig'
import { EnemyConfig, EnemyTemplate } from '../../config/EnemyConfig'
import { BossConfig, EliteModifier, StageConfigManager } from '../../config/StageConfig'
import { eventBus, GameEvent } from '../utils/EventBus'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { HeroController } from '../systems/HeroController'
import { applyEnemyVisual, getEnemyColor } from '../effects/EnemyVisuals'
import { loadEnemyFrames, animateEnemyFrame } from '../effects/EnemyAnimator'
import { createEffectNode } from '../effects/EffectVisuals'

export interface ElementStatus {
  type: 'burn' | 'freeze' | 'stun'
  remaining: number
  tickTimer: number
}

export type MovePattern = 'straight' | 'sine' | 'stop' | 'dash' | 'charge' | 'mine' | 'chase'

export interface EnemyData {
  node: Node
  template: EnemyTemplate
  hp: number
  maxHp: number
  defense: number
  speed: number
  damage: number
  element: ElementType
  attackInterval: number
  attackTimer: number
  alive: boolean
  isBoss: boolean
  activeDebuffs: { type: 'corrosion' | 'slow_debuff'; remaining: number }[]
  shootTimer: number
  minionSpawned: boolean
  halfHealthMinionSpawned: boolean
  animTime: number
  baseColor: Color
  statusEffects: ElementStatus[]
  hpBarBg: Node
  hpBar: Node
  movePattern: MovePattern
  moveTimer: number
  moveStartY: number
  moveStartX: number
  splitCount: number
  mineTimer: number
}

export const ENEMY_SIZES: Record<string, number> = {
  normal:     40,
  fast:       28,
  tank:       52,
  shooter:    36,
  elite:      48,
  boss:       72,
  splitter:   32,
  bomber:     38,
  mine_layer: 42,
  healer:     34,
  laser:      38,
}

interface Projectile {
  node: Node; dx: number; dy: number; alive: boolean; damage: number
}

interface MineData {
  node: Node
  timer: number
  alive: boolean
}

export class EnemyManager {
  private enemies: EnemyData[] = []
  private parent: Node | null = null
  private heroController: HeroController | null = null
  private projectiles: Projectile[] = []
  private mines: MineData[] = []
  private bossConfig: BossConfig | null = null
  private currentStage = 1
  private stageEliteModifier: EliteModifier = 'none'

  setBossConfig(config: BossConfig | null) {
    this.bossConfig = config
  }

  setStage(stage: number) {
    this.currentStage = stage
    this.stageEliteModifier = StageConfigManager.get(stage)?.eliteModifier ?? 'none'
  }

  setHeroController(hc: HeroController) {
    this.heroController = hc
  }

  setParent(parent: Node) {
    this.parent = parent
  }

  spawn(template: EnemyTemplate, position: import('cc').Vec3, element: ElementType): EnemyData | null {
    const node = PoolManager.getInstance().get('enemy')
    if (!node) return null
    if (this.parent) node.setParent(this.parent)
    node.setPosition(position)
    node.active = true

    const size = ENEMY_SIZES[template.type] ?? 40
    const loaded = applyEnemyVisual(node, template.type)
    if (!loaded) {
      const color = getEnemyColor(template.type)
      const sprite = node.getComponent(Sprite)
      if (sprite) {
        sprite.spriteFrame = PlaceholderFactory.getWhiteFrame()
        sprite.color = color
      }
    }

    node.setScale(v3(0.3, 0.3, 1))
    if (template.type === 'boss') {
      node.setScale(v3(0.1, 0.1, 1))
      tween(node)
        .to(0.4, { scale: v3(1.2, 1.2, 1) }, { easing: 'backOut' })
        .to(0.1, { scale: v3(1, 1, 1) })
        .start()
      eventBus.emit(GameEvent.ScreenShake, 16)
    } else {
      tween(node)
        .to(0.15, { scale: v3(1, 1, 1) }, { easing: 'backOut' })
        .start()
    }

    const barWidth = template.type === 'boss' ? size + 4 : Math.max(size, 50)
    const hpBarBg = PlaceholderFactory.createColoredNode('hp_bg', barWidth, 5, new Color(40, 40, 40, 200))
    hpBarBg.setParent(node)
    hpBarBg.setPosition(v3(0, size / 2 + 10, 0))

    const hpBarFill = PlaceholderFactory.createColoredNode('hp_fill', barWidth - 2, 3, new Color(80, 220, 80, 255))
    hpBarFill.setParent(node)
    hpBarFill.setPosition(v3(0, size / 2 + 10, 0))

    const ELEMENT_TINTS: Record<string, Color> = {
      fire:   new Color(255, 180, 140, 255),
      ice:    new Color(180, 220, 255, 255),
      shadow: new Color(200, 160, 220, 255),
      thunder:new Color(255, 255, 180, 255),
      water:  new Color(160, 200, 255, 255),
      light:  new Color(255, 245, 220, 255),
    }

    const isBoss = template.type === 'boss'
    let spriteColor = node.getComponent(Sprite)?.color ?? new Color(255, 255, 255, 255)
    if (isBoss && this.bossConfig) {
      const bc = this.bossConfig
      template = { ...template, hp: Math.round(template.hp * bc.hpMultiplier), damage: Math.round(template.damage * bc.damageMultiplier) }
      spriteColor = new Color(bc.color.r, bc.color.g, bc.color.b, 255)
      const sprite = node.getComponent(Sprite)
      if (sprite) sprite.color = spriteColor
    } else if (element && element !== 'none') {
      const tint = ELEMENT_TINTS[element]
      if (tint) {
        spriteColor = tint
        const sprite = node.getComponent(Sprite)
        if (sprite) sprite.color = tint
      }
    }
    const enemy: EnemyData = {
      node, template,
      hp: template.hp, maxHp: template.hp,
      defense: template.defense,
      speed: template.speed, damage: template.damage,
      element: isBoss && this.bossConfig ? this.bossConfig.element : element,
      attackInterval: template.attackInterval,
      attackTimer: 0, alive: true,
      isBoss,
      activeDebuffs: [],
      shootTimer: 0,
      minionSpawned: false,
      halfHealthMinionSpawned: false,
      animTime: Math.random() * 100,
      baseColor: spriteColor,
      statusEffects: [],
      hpBarBg, hpBar: hpBarFill,
      movePattern:     template.type === 'fast' ? 'sine' :
    template.type === 'shooter' ? 'stop' :
    template.type === 'elite' ? 'dash' :
    template.type === 'bomber' ? 'charge' :
    template.type === 'mine_layer' ? 'mine' :
    template.type === 'healer' ? 'stop' :
    template.type === 'laser' ? 'stop' :
    template.type === 'chaser' ? 'chase' :
    'straight',
      moveTimer: 0,
      moveStartY: position.y,
      moveStartX: position.x,
      splitCount: template.type === 'splitter' ? 2 : 0,
      mineTimer: 0,
    }
    loadEnemyFrames(template.type, () => {})
    this.enemies.push(enemy)
    return enemy
  }

  update(dt: number) {
    const halfH = GAME_CONFIG.DESIGN_HEIGHT / 2
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i]
      if (!e.alive) {
        this.recycle(e, i)
        continue
      }
      this.updateDebuffs(e, dt)
      this.updateElementStatus(e, dt)
      e.animTime += dt
      animateEnemyFrame(e.node, e.template.type, dt, e.animTime, 8)
      const isFrozen = e.statusEffects.some(s => s.type === 'freeze')
      const speedMultiplier = e.activeDebuffs.some(d => d.type === 'slow_debuff') ? 0.7 : (isFrozen ? 0.4 : 1)
      this.applyDebuffVisual(e)
      this.updateHealthBar(e)
      const pos = e.node.position
      const baseSpeed = e.speed * speedMultiplier

      if (e.movePattern === 'sine') {
        e.moveTimer += dt
        const amp = 60
        const freq = 2.5
        const fallY = pos.y - baseSpeed * dt
        const sineX = e.moveStartX + Math.sin(e.moveTimer * Math.PI * freq) * amp
        e.node.setPosition(v3(sineX, fallY, 0))
      } else if (e.movePattern === 'stop') {
        const stopY = e.moveStartY - 120
        if (pos.y > stopY) {
          e.node.setPosition(v3(pos.x, pos.y - baseSpeed * dt, 0))
        }
      } else if (e.movePattern === 'dash') {
        e.moveTimer += dt
        const dashInterval = 2
        const dashSpeed = baseSpeed * 4
        const normalSpeed = baseSpeed * 0.5
        const cycle = e.moveTimer % dashInterval
        const speed = cycle < 0.4 ? dashSpeed : normalSpeed
        e.node.setPosition(v3(pos.x, pos.y - speed * dt, 0))
      } else if (e.movePattern === 'charge' && this.heroController) {
        const heroPos = this.heroController.state.position
        const dx = heroPos.x - pos.x
        const dy = heroPos.y - pos.y
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (dist < 200) {
          const speed = baseSpeed * 1.8
          e.node.setPosition(v3(pos.x + (dx / dist) * speed * dt, pos.y + (dy / dist) * speed * dt, 0))
        } else {
          e.node.setPosition(v3(pos.x, pos.y - baseSpeed * dt, 0))
        }
      } else if (e.movePattern === 'mine') {
        e.node.setPosition(v3(pos.x, pos.y - baseSpeed * dt, 0))
        e.mineTimer += dt
        if (e.mineTimer >= 2.5) {
          e.mineTimer = 0
          this.dropMine(e)
        }
      } else if (e.movePattern === 'chase' && this.heroController) {
        const hx = this.heroController.state.position.x
        const dx = hx - pos.x
        const chaseSpeed = baseSpeed * 1.2
        const fallSpeed = baseSpeed * 0.6
        const step = Math.min(Math.abs(dx), chaseSpeed * dt) * Math.sign(dx) || 0
        e.node.setPosition(v3(pos.x + step, pos.y - fallSpeed * dt, 0))
      } else {
        e.node.setPosition(v3(pos.x, pos.y - baseSpeed * dt, 0))
      }

      // Boss 固定在上半屏，避免其缓慢下移出屏被回收后被误判为通关
      if (e.isBoss) {
        const p = e.node.position
        if (p.y < 220) e.node.setPosition(v3(p.x, 220, 0))
      }

      if (e.template.type === 'bomber' && this.heroController && !e.isBoss) {
        const heroPos = this.heroController.state.position
        const bDist = Math.sqrt((pos.x - heroPos.x) ** 2 + (pos.y - heroPos.y) ** 2)
        if (bDist < 30) {
          if (!this.heroController.isInvincible()) {
            this.heroController.takeDamage(this.getEnemyDamage(e))
            eventBus.emit(GameEvent.DamageNumber, this.getEnemyDamage(e), { x: heroPos.x, y: heroPos.y + 30 })
          }
          eventBus.emit(GameEvent.ScreenShake, 10)
          const boom = createEffectNode('explode', 16)
          boom.setParent(this.parent!)
          boom.setPosition(pos)
          boom.active = true
          tween(boom).delay(0.15).call(() => boom.destroy()).start()
          e.alive = false
          this.recycle(e, i)
          continue
        }
      }

      if (e.isBoss) {
        this.updateBoss(e, dt)
      } else if (e.template.type === 'shooter' && this.heroController) {
        e.shootTimer += dt
        if (e.shootTimer >= e.template.attackInterval) {
          const heroPos = this.heroController.state.position
          const dx = heroPos.x - pos.x
          const dy = heroPos.y - pos.y
          const dist = Math.sqrt(dx * dx + dy * dy)
          if (dist < e.template.attackRange) {
            e.shootTimer = 0
            const shootSprite = e.node.getComponent(Sprite)
            if (shootSprite) {
              const orig = shootSprite.color.clone()
              shootSprite.color = new Color(255, 255, 200, 255)
              tween(shootSprite).delay(0.06).to(0.06, { color: orig }).start()
            }
            this.fireProjectile(e, dx / dist, dy / dist)
          }
        }
      }

      if (e.template.type === 'tank' && this.heroController && !e.isBoss) {
        e.shootTimer += dt
        if (e.shootTimer >= 3) {
          e.shootTimer = 0
          const heroPos = this.heroController.state.position
          const dx = heroPos.x - pos.x
          const dy = heroPos.y - pos.y
          if (dx * dx + dy * dy < 60 * 60) {
            if (!this.heroController.isInvincible()) {
              this.heroController.takeDamage(this.getEnemyDamage(e))
              eventBus.emit(GameEvent.DamageNumber, this.getEnemyDamage(e), { x: heroPos.x, y: heroPos.y + 30 })
            }
            eventBus.emit(GameEvent.ScreenShake, 6)
          }
          const pulse = createEffectNode('spawn', 10)
          pulse.setParent(this.parent!)
          pulse.setPosition(v3(pos.x, pos.y, 0))
          const pulseSprite = pulse.getComponent(Sprite)
          if (pulseSprite) pulseSprite.color = new Color(180, 120, 80, 200)
          tween(pulse).to(0.2, { scale: v3(3, 3, 1) }).call(() => pulse.destroy()).start()
        }
      }

      if (e.template.type === 'elite' && this.heroController && !e.isBoss) {
        const heroPos = this.heroController.state.position
        const dx = heroPos.x - pos.x
        const dy = heroPos.y - pos.y
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (dist > 1) {
          e.shootTimer += dt
          if (this.stageEliteModifier === 'shadow_rush') {
            // 第 4 关暗影精英：拉开距离时瞬步贴脸，近身后才按原节奏射击
            if (dist > 350) {
              if (e.shootTimer >= 3) {
                e.shootTimer = 0
                this.shadowRush(e, heroPos, dist)
              }
            } else if (e.shootTimer >= 2.2) {
              e.shootTimer = 0
              this.fireProjectile(e, dx / dist, dy / dist)
            }
          } else if (this.stageEliteModifier === 'thunder_charge') {
            // 第 5 关雷霆精英：射击间隔缩短 + 三连散射，靠持续弹幕制造压迫感
            if (dist < 380 && e.shootTimer >= 2.0) {
              e.shootTimer = 0
              this.thunderVolley(e, dx / dist, dy / dist)
            }
          } else if (dist < 350 && e.shootTimer >= 2.5) {
            e.shootTimer = 0
            this.fireProjectile(e, dx / dist, dy / dist)
          }
        }
      }

      if (e.template.type === 'healer' && !e.isBoss) {
        e.shootTimer += dt
        if (e.shootTimer >= e.template.attackInterval) {
          e.shootTimer = 0
          const healAmount = 10
          for (const ally of this.enemies) {
            if (ally === e || !ally.alive || ally.isBoss) continue
            const adx = ally.node.position.x - pos.x
            const ady = ally.node.position.y - pos.y
            if (adx * adx + ady * ady < 120 * 120) {
              ally.hp = Math.min(ally.maxHp, ally.hp + healAmount)
            }
          }
          const pulse = createEffectNode('spawn', 10)
          pulse.setParent(this.parent!)
          pulse.setPosition(v3(pos.x, pos.y, 0))
          const pulseSprite = pulse.getComponent(Sprite)
          if (pulseSprite) pulseSprite.color = new Color(80, 220, 80, 200)
          tween(pulse).to(0.35, { scale: v3(3, 3, 1) }).call(() => pulse.destroy()).start()
        }
      }

      if (e.template.type === 'laser' && this.heroController && !e.isBoss) {
        const heroPos = this.heroController.state.position
        const dx = heroPos.x - pos.x
        const dy = heroPos.y - pos.y
        const dist = Math.sqrt(dx * dx + dy * dy)
        if (dist < e.template.attackRange) {
          e.shootTimer += dt
          if (e.shootTimer >= e.template.attackInterval) {
            e.shootTimer = 0
            this.fireProjectile(e, dx / dist, dy / dist)
          }
        }
      }

      if (!e.isBoss && e.node.position.y < -halfH - 100) {
        if (this.heroController && !this.heroController.isInvincible()) {
          const breachDmg = e.template.type === 'elite' ? 5 : e.template.type === 'tank' ? 3 : e.template.type === 'bomber' ? 3 : e.template.type === 'fast' ? 2 : e.template.type === 'shooter' ? 2 : e.template.type === 'mine_layer' ? 2 : e.template.type === 'laser' ? 2 : e.template.type === 'chaser' ? 2 : e.template.type === 'splitter' ? 1 : e.template.type === 'healer' ? 1 : 1
          this.heroController.takeDamage(breachDmg)
          eventBus.emit(GameEvent.DamageNumber, breachDmg, { x: 0, y: -halfH - 40 })
          eventBus.emit(GameEvent.ScreenShake, 4)
          if (this.parent) {
            const flash = createEffectNode('hit', 14)
            flash.setParent(this.parent)
            flash.setPosition(v3(e.node.position.x, -halfH, 0))
            flash.active = true
            tween(flash).delay(0.1).call(() => flash.destroy()).start()
          }
        }
        this.recycle(e, i)
      }
    }
    this.updateProjectiles(dt)
    this.updateMines(dt)
  }

  private bossPhaseFlashCount = 0
  private bossSpiralAngle = 0
  private bossPatternTimer = 0
  private bossAbilityTimer = 0

  private updateBoss(boss: EnemyData, dt: number) {
    boss.attackTimer += dt
    boss.shootTimer += dt
    this.bossPatternTimer += dt
    this.bossAbilityTimer += dt
    const hpRatio = Math.max(0, boss.hp / boss.maxHp)
    const phase = hpRatio > 0.75 ? 1 : hpRatio > 0.4 ? 2 : 3
    const style = this.bossConfig?.style ?? 'balanced'

    const minionCount2 = this.bossConfig?.minionCountPhase2 ?? 2
    const minionCount3 = this.bossConfig?.minionCountPhase3 ?? 4

    if (!boss.minionSpawned && boss.hp <= boss.maxHp * 0.75) {
      boss.minionSpawned = true
      this.spawnMinions(boss, minionCount2)
      this.bossPhaseFlash(boss)
    }
    if (!boss.halfHealthMinionSpawned && boss.hp <= boss.maxHp * 0.4) {
      boss.halfHealthMinionSpawned = true
      this.spawnMinions(boss, minionCount3)
      this.bossPhaseFlash(boss)
    }

    if (!this.heroController) return
    const heroPos = this.heroController.state.position
    const bossPos = boss.node.position
    const dx = heroPos.x - bossPos.x
    const dy = heroPos.y - bossPos.y
    const dist2 = Math.sqrt(dx * dx + dy * dy)
    if (dist2 <= 10) return

    if (phase === 1) {
      this.bossAttackPhase1(boss, dx, dy, dist2, dt, style)
    } else if (phase === 2) {
      this.bossAttackPhase2(boss, dx, dy, dist2, dt, style)
    } else {
      this.bossAttackPhase3(boss, dx, dy, dist2, dt, style)
    }

    const bc = this.bossConfig
    if (bc && bc.specialAbility !== 'none') {
      const cd = bc.abilityCooldown * (phase === 3 ? 0.6 : phase === 2 ? 0.8 : 1)
      if (this.bossAbilityTimer >= cd) {
        this.bossAbilityTimer = 0
        this.useBossSpecialAbility(bc.specialAbility, boss, heroPos)
      }
    }

    const bossSprite = boss.node.getComponent(Sprite)
    if (bossSprite) {
      if (bc) {
        const t = Math.max(0, hpRatio)
        const r = Math.round(bc.color.r * t + 80 * (1 - t))
        const g = Math.round(bc.color.g * t + 20 * (1 - t))
        const b = Math.round(bc.color.b * t + 20 * (1 - t))
        bossSprite.color = new Color(r, g, b, 255)
      } else {
        bossSprite.color = new Color(255, 255, 255, 255)
      }
    }
  }

  private useBossSpecialAbility(ability: string, boss: EnemyData, heroPos: import('cc').Vec3) {
    if (!this.heroController || !this.parent) return
    switch (ability) {
      case 'root': {
        this.heroController.applyRoot(1.2)
        eventBus.emit(GameEvent.DamageNumber, '缠绕!', { x: heroPos.x, y: heroPos.y })
        for (let i = 0; i < 4; i++) {
          const vine = createEffectNode('spawn', 8)
          vine.setParent(this.parent)
          vine.setPosition(v3(heroPos.x + (Math.random() - 0.5) * 40, heroPos.y + (Math.random() - 0.5) * 40, 0))
          const sprite = vine.getComponent(Sprite)
          if (sprite) sprite.color = new Color(60, 180, 60, 255)
          tween(vine).delay(i * 0.1).to(0.3, { scale: v3(0.5, 0.5, 1) }).call(() => vine.destroy()).start()
        }
        break
      }
      case 'lava_pool': {
        for (let i = 0; i < 3; i++) {
          const pool = createEffectNode('explode', 16)
          pool.setParent(this.parent)
          const x = heroPos.x + (Math.random() - 0.5) * 120
          const y = heroPos.y + (Math.random() - 0.5) * 80
          pool.setPosition(v3(x, y, 0))
          const sprite = pool.getComponent(Sprite)
          if (sprite) sprite.color = new Color(255, 80, 20, 200)
          tween(pool).delay(i * 0.2)
            .to(0.4, { scale: v3(1.5, 1.5, 1) })
            .call(() => {
              if (this.heroController) {
                const hp = this.heroController.state.position
                const dx2 = hp.x - x
                const dy2 = hp.y - y
                if (dx2 * dx2 + dy2 * dy2 < 50 * 50) {
                  this.heroController.takeDamage(8)
                }
              }
              tween(pool).delay(2.5).to(0.3, { scale: v3(0, 0, 1) }).call(() => pool.destroy()).start()
            })
            .start()
        }
        break
      }
      case 'freeze_breath': {
        this.heroController.applySlow(2.5)
        eventBus.emit(GameEvent.DamageNumber, '冰冻!', { x: heroPos.x, y: heroPos.y })
        for (let i = 0; i < 6; i++) {
          const ice = createEffectNode('hit', 6)
          ice.setParent(this.parent)
          ice.setPosition(v3(heroPos.x + (Math.random() - 0.5) * 60, heroPos.y + (Math.random() - 0.5) * 40, 0))
          const sprite = ice.getComponent(Sprite)
          if (sprite) sprite.color = new Color(150, 220, 255, 255)
          tween(ice).delay(i * 0.15).to(0.25, { scale: v3(1, 1, 1) }).call(() => ice.destroy()).start()
        }
        break
      }
      case 'shadow_veil': {
        const bossNode = boss.node
        tween(bossNode).to(0.3, { scale: v3(0, 0, 1) }).call(() => {
          const newX = heroPos.x + (Math.random() - 0.5) * 80
          const newY = heroPos.y + 100
          bossNode.setPosition(v3(newX, newY, 0))
          tween(bossNode).to(0.3, { scale: v3(1, 1, 1) }).start()
        }).start()
        eventBus.emit(GameEvent.DamageNumber, '瞬移!', { x: heroPos.x, y: heroPos.y })
        break
      }
      case 'lightning_storm': {
        const count = 3
        for (let i = 0; i < count; i++) {
          const strike = createEffectNode('spawn', 14)
          strike.setParent(this.parent)
          const x = heroPos.x + (Math.random() - 0.5) * 100
          const y = heroPos.y + 10
          strike.setPosition(v3(x, y, 0))
          const sprite = strike.getComponent(Sprite)
          if (sprite) sprite.color = new Color(255, 255, 100, 255)
          tween(strike).delay(i * 0.15)
            .to(0.1, { scale: v3(2, 2, 1) })
            .call(() => {
              if (this.heroController) {
                const hp = this.heroController.state.position
                if (Math.abs(hp.x - x) < 40 && Math.abs(hp.y - y) < 40) {
                  this.heroController.takeDamage(10)
                }
              }
            })
            .to(0.2, { scale: v3(0.3, 0.3, 1) })
            .call(() => strike.destroy())
            .start()
        }
        break
      }
      case 'tidal_wave': {
        // 最终 Boss 专属：三道带缺口的海墙从上方压下，
        // 扫到英雄高度时按横向重叠判定，逼玩家在弹幕里找缺口走位
        this.emitTidalWave()
        eventBus.emit(GameEvent.DamageNumber, '海啸!', { x: heroPos.x, y: heroPos.y + 40 })
        eventBus.emit(GameEvent.ScreenShake, 16)
        break
      }
    }
  }

  /** 生成三道自上方压下的水墙，每道留一个随机缺口，扫过英雄高度时判定一次伤害 */
  private emitTidalWave() {
    if (!this.parent || !this.heroController) return
    const halfW = GAME_CONFIG.DESIGN_WIDTH / 2
    const topY = GAME_CONFIG.DESIGN_HEIGHT / 2 + 80
    const bottomY = -GAME_CONFIG.DESIGN_HEIGHT / 2 - 80
    const travel = 1.6
    const wallH = 44
    const rowCount = 3
    for (let row = 0; row < rowCount; row++) {
      const gapHalf = 90
      const gapCenter = (Math.random() * 2 - 1) * (halfW - gapHalf - 40)
      const gapLeft = gapCenter - gapHalf
      const gapRight = gapCenter + gapHalf
      const segments: { x: number; w: number }[] = []
      if (gapLeft > -halfW + 20) {
        segments.push({ x: (-halfW + gapLeft) / 2, w: gapLeft + halfW })
      }
      if (gapRight < halfW - 20) {
        segments.push({ x: (gapRight + halfW) / 2, w: halfW - gapRight })
      }
      for (const seg of segments) {
        const width = Math.max(20, seg.w)
        const wall = PlaceholderFactory.createColoredNode('tidal_wall', width, wallH, new Color(40, 130, 255, 215))
        wall.setParent(this.parent)
        wall.setPosition(v3(seg.x, topY, 0))
        let hit = false
        tween(wall)
          .delay(row * 0.5)
          .to(travel, { position: v3(seg.x, bottomY, 0) }, {
            easing: 'linear',
            onUpdate: () => {
              if (hit || !this.heroController) return
              const hp = this.heroController.state.position
              if (Math.abs(hp.x - seg.x) > width / 2 + 16) return
              if (Math.abs(hp.y - wall.position.y) > wallH / 2 + 10) return
              hit = true
              if (!this.heroController.isInvincible()) {
                this.heroController.takeDamage(12)
                this.heroController.applySlow(1.2)
                eventBus.emit(GameEvent.DamageNumber, 12, { x: hp.x, y: hp.y + 30 })
              }
              eventBus.emit(GameEvent.ScreenShake, 10)
            },
          })
          .call(() => wall.destroy())
          .start()
      }
    }
  }

  /** 暗影精英瞬步：直接拉到英雄附近并留下残影，避免与逐帧位移的 tween 抢位置 */
  private shadowRush(e: EnemyData, heroPos: Vec3, dist: number) {
    if (!this.parent) return
    const from = e.node.position.clone()
    const step = dist - 260
    if (step <= 0) return
    const nx = (heroPos.x - from.x) / dist
    const ny = (heroPos.y - from.y) / dist
    const target = v3(from.x + nx * step, from.y + ny * step, 0)
    this.spawnRushTrail(from, new Color(180, 120, 255, 220))
    e.node.setPosition(target)
    this.spawnRushTrail(target, new Color(70, 30, 110, 200))
  }

  private spawnRushTrail(at: Vec3, color: Color) {
    if (!this.parent) return
    const trail = createEffectNode('spawn', 12)
    trail.setParent(this.parent)
    trail.setPosition(at)
    const sprite = trail.getComponent(Sprite)
    if (sprite) sprite.color = color
    tween(trail).to(0.22, { scale: v3(2.4, 2.4, 1) }).call(() => trail.destroy()).start()
  }

  /** 雷霆精英三连散射：单发伤害打折，避免三发全中时瞬间秒人 */
  private thunderVolley(e: EnemyData, nx: number, ny: number) {
    const spread = 22 * Math.PI / 180
    const dmg = Math.max(1, Math.round(e.damage * 0.6))
    for (let i = 0; i < 3; i++) {
      const offset = (i - 1) * spread
      const cos = Math.cos(offset)
      const sin = Math.sin(offset)
      this.fireProjectile(e, nx * cos - ny * sin, nx * sin + ny * cos, 200, dmg)
    }
  }

  private bossAttackPhase1(boss: EnemyData, dx: number, dy: number, dist: number, dt: number, style: string) {
    if (boss.shootTimer < 1.5) return
    boss.shootTimer = 0
    if (style === 'spiral') {
      this.bossSpiralAngle += dt * 60
      const count = 3
      for (let i = 0; i < count; i++) {
        const angle = (this.bossSpiralAngle + i * (360 / count)) * Math.PI / 180
        this.fireProjectile(boss, Math.sin(angle), Math.cos(angle), 180)
      }
    } else if (style === 'fan') {
      const count = 3; const spread = 25
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * (spread / count)
        const rad = Math.atan2(dx, dy) + offset * Math.PI / 180
        this.fireProjectile(boss, Math.sin(rad), Math.cos(rad), 200)
      }
    } else if (style === 'ring') {
      this.fireRing(boss, 6, 160)
    } else {
      this.fireProjectile(boss, dx / dist, dy / dist, 200)
    }
  }

  private bossAttackPhase2(boss: EnemyData, dx: number, dy: number, dist: number, dt: number, style: string) {
    if (boss.shootTimer >= 2) {
      boss.shootTimer = 0
      const count = style === 'fan' ? 5 : 4
      const spreadAngle = style === 'fan' ? 40 : 30
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * (spreadAngle / count)
        const rad = Math.atan2(dx, dy) + offset * Math.PI / 180
        this.fireProjectile(boss, Math.sin(rad), Math.cos(rad), 160)
      }
    }
    if (this.bossPatternTimer >= 3.5) {
      this.bossPatternTimer = 0
      const ringCount = style === 'ring' ? 10 : 8
      this.fireRing(boss, ringCount, 150)
    }
    if (style === 'spiral' && this.bossPatternTimer % 1.0 < dt) {
      this.bossSpiralAngle += dt * 90
      const count = 4
      for (let i = 0; i < count; i++) {
        const angle = (this.bossSpiralAngle + i * (360 / count)) * Math.PI / 180
        this.fireProjectile(boss, Math.sin(angle), Math.cos(angle), 130)
      }
    }
  }

  private bossAttackPhase3(boss: EnemyData, dx: number, dy: number, dist: number, dt: number, style: string) {
    this.bossSpiralAngle += dt * 150
    if (boss.shootTimer >= 1.2) {
      boss.shootTimer = 0
      const count = style === 'fan' ? 6 : 5
      const spreadAngle = style === 'fan' ? 50 : 45
      for (let i = 0; i < count; i++) {
        const offset = (i - (count - 1) / 2) * (spreadAngle / count)
        const rad = Math.atan2(dx, dy) + offset * Math.PI / 180
        this.fireProjectile(boss, Math.sin(rad), Math.cos(rad), 180)
      }
      if (style === 'spiral' || style === 'balanced') {
        const sCount = style === 'spiral' ? 8 : 6
        for (let i = 0; i < sCount; i++) {
          const angle = (this.bossSpiralAngle + i * (360 / sCount)) * Math.PI / 180
          this.fireProjectile(boss, Math.sin(angle), Math.cos(angle), 120)
        }
      }
      if (style === 'ring') {
        this.fireRing(boss, 10, 170)
      }
    }
    if (this.bossPatternTimer >= 3) {
      this.bossPatternTimer = 0
      const ringCount = style === 'ring' ? 14 : style === 'balanced' ? 12 : 10
      this.fireRing(boss, ringCount, 140)
    }
  }

  private fireRing(boss: EnemyData, count: number, speed: number) {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 / count) * i
      this.fireProjectile(boss, Math.sin(angle), Math.cos(angle), speed)
    }
  }

  private bossPhaseFlash(boss: EnemyData) {
    this.bossPhaseFlashCount++
    eventBus.emit(GameEvent.ScreenShake, 14)
    const hpPct = Math.round(boss.hp / boss.maxHp * 100)
    eventBus.emit(GameEvent.DamageNumber, `${hpPct}%`, {
      x: boss.node.position.x,
      y: boss.node.position.y + 40,
    })
    if (this.parent) {
      for (let i = 0; i < 6; i++) {
        const ring = createEffectNode('explode', 12)
        ring.setParent(this.parent)
        ring.setPosition(boss.node.position.clone())
        ring.setScale(v3(0.1, 0.1, 1))
        tween(ring)
          .delay(i * 0.05)
          .to(0.25, { scale: v3(2 + i * 0.3, 2 + i * 0.3, 1) })
          .call(() => ring.destroy())
          .start()
      }
    }
  }

  private spawnMinions(boss: EnemyData, count: number) {
    const halfW = GAME_CONFIG.DESIGN_WIDTH / 2 - 50
    const bossPos = boss.node.position
    const minionType = this.bossConfig?.minionType ?? 'normal'
    for (let i = 0; i < count; i++) {
      const x = bossPos.x + (Math.random() - 0.5) * 100
      const y = bossPos.y - 30 - Math.random() * 40
      const template = EnemyConfig.TEMPLATES[minionType]
      if (!template) continue
      const config = EnemyConfig.getStageEnemyConfig(Math.min(this.currentStage, 6), template)
      this.spawn(config, v3(x, y, 0), 'none')
    }
  }

  private fireProjectile(enemy: EnemyData, dx: number, dy: number, speed = 200, damageOverride?: number) {
    if (!this.parent) return
    const isBoss = enemy.isBoss
    const proj = createEffectNode(isBoss ? 'spawn' : 'hit', isBoss ? 14 : 10)
    proj.setParent(this.parent)
    proj.setPosition(enemy.node.position.clone())
    const angle = Math.atan2(dx, dy) * 180 / Math.PI
    proj.setRotationFromEuler(v3(0, 0, -angle))
    proj.active = true
    const projSprite = proj.getComponent(Sprite)
    if (projSprite && enemy.element && enemy.element !== 'none') {
      const elementColors: Record<string, Color> = {
        fire: new Color(255, 120, 50, 255), ice: new Color(150, 220, 255, 255),
        shadow: new Color(180, 120, 255, 255), thunder: new Color(255, 255, 150, 255),
        water: new Color(100, 180, 255, 255), light: new Color(255, 255, 230, 255),
      }
      projSprite.color = elementColors[enemy.element] ?? new Color(255, 100, 100, 255)
    }
    this.projectiles.push({
      node: proj,
      dx: dx * speed,
      dy: dy * speed,
      alive: true,
      damage: damageOverride ?? enemy.damage,
    })
  }

  private updateProjectiles(dt: number) {
    if (!this.heroController) return
    const heroPos = this.heroController.state.position
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i]
      if (!p.alive) {
        p.node.destroy()
        this.projectiles.splice(i, 1)
        continue
      }
      const pos = p.node.position
      p.node.setPosition(v3(pos.x + p.dx * dt, pos.y + p.dy * dt, 0))

      const dx = pos.x - heroPos.x
      const dy = pos.y - heroPos.y
      const dist = Math.sqrt(dx * dx + dy * dy)
      if (dist < 25) {
        p.alive = false
        if (!this.heroController.isInvincible()) {
          this.heroController.takeDamage(p.damage)
          eventBus.emit(GameEvent.DamageNumber, p.damage, { x: heroPos.x, y: heroPos.y + 30 })
        }
      }

      const halfH = GAME_CONFIG.DESIGN_HEIGHT / 2
      const halfW = GAME_CONFIG.DESIGN_WIDTH / 2
      if (pos.x < -halfW - 50 || pos.x > halfW + 50 || pos.y < -halfH - 50 || pos.y > halfH + 50) {
        p.alive = false
      }
    }
  }

  private applyDebuffVisual(e: EnemyData) {
    const sprite = e.node.getComponent(Sprite)
    if (!sprite) return
    const hasCorrosion = e.activeDebuffs.some(d => d.type === 'corrosion')
    const hasSlow = e.activeDebuffs.some(d => d.type === 'slow_debuff')
    const isFrozen = e.statusEffects.some(s => s.type === 'freeze')
    const isStunned = e.statusEffects.some(s => s.type === 'stun')
    const isBurning = e.statusEffects.some(s => s.type === 'burn')
    if (isStunned) {
      sprite.color = new Color(255, 255, 150, 255)
    } else if (isBurning) {
      const flicker = Math.sin(e.animTime * 20) * 0.15 + 0.85
      sprite.color = new Color(255, Math.round(80 * flicker), Math.round(40 * flicker), 255)
    } else if (hasCorrosion) {
      sprite.color = new Color(180, 60, 200, 255)
    } else if (isFrozen) {
      sprite.color = new Color(150, 220, 255, 255)
    } else if (hasSlow) {
      sprite.color = new Color(100, 200, 255, 255)
    } else {
      sprite.color = e.baseColor
    }
  }

  private triggerCombo(enemy: EnemyData, label: string, bonusDmg: number, aoeRange: number) {
    const pos = enemy.node.position
    eventBus.emit(GameEvent.DamageNumber, label, { x: pos.x, y: pos.y + 25 })
    eventBus.emit(GameEvent.ScreenShake, 6)
    if (bonusDmg > 0) {
      enemy.hp -= bonusDmg
      if (enemy.hp <= 0) {
        enemy.alive = false
        eventBus.emit(GameEvent.EnemyKilled, enemy)
      }
    }
    if (aoeRange > 0 && this.parent) {
      for (let i = 0; i < 6; i++) {
        const p = createEffectNode('explode', 10)
        p.setParent(this.parent)
        p.setPosition(v3(pos.x + (Math.random() - 0.5) * 30, pos.y + (Math.random() - 0.5) * 30, 0))
        const s = p.getComponent(Sprite)
        if (s) s.color = new Color(255, 200, 100, 255)
        tween(p).delay(i * 0.04).to(0.2, { scale: v3(0.8, 0.8, 1) }).call(() => p.destroy()).start()
      }
      const ring = createEffectNode('explode', 16)
      ring.setParent(this.parent)
      ring.setPosition(v3(pos.x, pos.y, 0))
      ring.setScale(v3(0.1, 0.1, 1))
      tween(ring).to(0.25, { scale: v3(aoeRange / 10, aoeRange / 10, 1) }).call(() => ring.destroy()).start()
      for (const e of this.enemies) {
        if (e === enemy || !e.alive) continue
        const dx = e.node.position.x - pos.x
        const dy = e.node.position.y - pos.y
        if (dx * dx + dy * dy < aoeRange * aoeRange) {
          e.hp -= Math.round(bonusDmg * 0.4)
          if (e.hp <= 0) { e.alive = false; eventBus.emit(GameEvent.EnemyKilled, e) }
          eventBus.emit(GameEvent.DamageNumber, Math.round(bonusDmg * 0.4), { x: e.node.position.x, y: e.node.position.y })
        }
      }
    }
  }

  applyElementStatus(enemy: EnemyData, bulletElement: ElementType) {
    const hasBurn = enemy.statusEffects.some(s => s.type === 'burn')
    const hasFreeze = enemy.statusEffects.some(s => s.type === 'freeze')
    const hasStun = enemy.statusEffects.some(s => s.type === 'stun')

    if (bulletElement === 'fire' && hasFreeze) {
      enemy.statusEffects = enemy.statusEffects.filter(s => s.type !== 'freeze')
      this.triggerCombo(enemy, '融化!', 12, 0)
      return
    }
    if (bulletElement === 'fire') {
      enemy.statusEffects.push({ type: 'burn', remaining: 3, tickTimer: 0 })
      return
    }

    if (bulletElement === 'ice' && hasBurn) {
      enemy.statusEffects = enemy.statusEffects.filter(s => s.type !== 'burn')
      this.triggerCombo(enemy, '蒸发!', 12, 0)
      return
    }
    if (bulletElement === 'ice') {
      enemy.statusEffects.push({ type: 'freeze', remaining: 2, tickTimer: 0 })
      return
    }

    if (bulletElement === 'thunder' && hasStun) {
      enemy.statusEffects = enemy.statusEffects.filter(s => s.type !== 'stun')
      this.triggerCombo(enemy, '过载!', 15, 60)
      return
    }
    if (bulletElement === 'thunder' && hasFreeze) {
      enemy.statusEffects = enemy.statusEffects.filter(s => s.type !== 'freeze')
      this.triggerCombo(enemy, '碎冰!', 18, 50)
      return
    }
    if (bulletElement === 'thunder') {
      enemy.statusEffects.push({ type: 'stun', remaining: 1, tickTimer: 0 })
      return
    }
  }

  private updateElementStatus(e: EnemyData, dt: number) {
    for (let i = e.statusEffects.length - 1; i >= 0; i--) {
      const s = e.statusEffects[i]
      s.remaining -= dt
      s.tickTimer += dt
      if (s.type === 'burn' && s.tickTimer >= 1) {
        s.tickTimer = 0
        e.hp -= 2
        eventBus.emit(GameEvent.DamageNumber, 2, { x: e.node.position.x, y: e.node.position.y + 15 })
        if (e.hp <= 0) {
          e.alive = false
          eventBus.emit(GameEvent.EnemyKilled, e)
        }
      }
      if (s.remaining <= 0) {
        e.statusEffects.splice(i, 1)
      }
    }
  }

  private updateDebuffs(enemy: EnemyData, dt: number) {
    for (let i = enemy.activeDebuffs.length - 1; i >= 0; i--) {
      enemy.activeDebuffs[i].remaining -= dt
      if (enemy.activeDebuffs[i].remaining <= 0) {
        enemy.activeDebuffs.splice(i, 1)
      }
    }
  }

  takeDamage(enemy: EnemyData, damage: number): boolean {
    enemy.hp -= damage
    const sprite = enemy.node.getComponent(Sprite)
    if (sprite) {
      const origColor = sprite.color.clone()
      sprite.color = new Color(255, 255, 255, 255)
      tween(sprite)
        .delay(0.04)
        .to(0.08, { color: origColor })
        .start()
    }
    if (enemy.hp <= 0) {
      enemy.alive = false
      this.spawnDeathEffect(enemy)
      eventBus.emit(GameEvent.EnemyKilled, enemy)
      return true
    }
    eventBus.emit(GameEvent.EnemyHit, enemy)
    return false
  }

  private spawnDeathEffect(enemy: EnemyData) {
    if (!this.parent) return
    const pos = enemy.node.position
    const count = enemy.isBoss ? 12 : 4
    const effect = enemy.isBoss ? 'explode' : 'hit'
    const isBoss = enemy.isBoss
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 / count) * i + (Math.random() - 0.5) * 0.4
      const dist = isBoss ? 25 + Math.random() * 40 : 15 + Math.random() * 15
      const p = createEffectNode(effect, isBoss ? 12 : 6)
      p.setParent(this.parent)
      p.setPosition(pos.clone())
      const tx = pos.x + Math.cos(angle) * dist
      const ty = pos.y + Math.sin(angle) * dist
      tween(p)
        .to(isBoss ? 0.35 : 0.25, { position: v3(tx, ty, 0), scale: v3(0.15, 0.15, 1) })
        .call(() => p.destroy())
        .start()
    }
    if (isBoss) {
      eventBus.emit(GameEvent.ScreenShake, 18)
      for (let i = 0; i < 6; i++) {
        const ring = createEffectNode('explode', 14)
        ring.setParent(this.parent)
        ring.setPosition(pos.clone())
        ring.setScale(v3(0.1, 0.1, 1))
        tween(ring)
          .delay(i * 0.08)
          .to(0.3, { scale: v3(2 + i * 0.5, 2 + i * 0.5, 1) })
          .call(() => ring.destroy())
          .start()
      }
    }
  }

  private updateHealthBar(e: EnemyData) {
    const ratio = Math.max(0, e.hp / e.maxHp)
    const bar = e.hpBar
    if (bar) {
      bar.setScale(v3(ratio, 1, 1))
      const sprite = bar.getComponent(Sprite)
      if (sprite) {
        const c = new Color(
          Math.round(255 * (1 - ratio)),
          Math.round(200 + 55 * ratio),
          80,
          255
        )
        sprite.color = c
      }
    }
  }

  recycle(enemy: EnemyData, index?: number) {
    if (enemy.splitCount > 0 && this.parent) {
      const pos = enemy.node.position
      const template = EnemyConfig.TEMPLATES['splitter']
      if (template) {
        const stageForSplit = Math.min(this.currentStage, 6)
        const config = EnemyConfig.getStageEnemyConfig(stageForSplit, { ...template, hp: Math.round(template.hp * 0.5), damage: Math.round(template.damage * 0.5) })
        for (let i = 0; i < enemy.splitCount; i++) {
          const offsetX = (i - (enemy.splitCount - 1) / 2) * 20
          const child = this.spawn(config, v3(pos.x + offsetX, pos.y + 10, 0), enemy.element)
          if (child) child.splitCount = 0
        }
      }
    }
    enemy.node.active = false
    for (let ci = enemy.node.children.length - 1; ci >= 0; ci--) {
      enemy.node.children[ci].destroy()
    }
    PoolManager.getInstance().put('enemy', enemy.node)
    if (index !== undefined) {
      this.enemies.splice(index, 1)
    }
  }

  private dropMine(enemy: EnemyData) {
    if (!this.parent) return
    const mine = createEffectNode('spawn', 8)
    mine.setParent(this.parent)
    mine.setPosition(enemy.node.position.clone())
    const sprite = mine.getComponent(Sprite)
    if (sprite) sprite.color = new Color(255, 100, 100, 200)
    mine.active = true
    this.mines.push({ node: mine, timer: 5, alive: true })
  }

  private updateMines(dt: number) {
    if (!this.heroController) return
    const heroPos = this.heroController.state.position
    for (let i = this.mines.length - 1; i >= 0; i--) {
      const m = this.mines[i]
      if (!m.alive) { m.node.destroy(); this.mines.splice(i, 1); continue }
      m.timer -= dt
      if (m.timer <= 0) { m.alive = false; continue }
      const dx = m.node.position.x - heroPos.x
      const dy = m.node.position.y - heroPos.y
      if (Math.sqrt(dx * dx + dy * dy) < 25) {
        m.alive = false
        if (!this.heroController.isInvincible()) {
          this.heroController.takeDamage(15)
          eventBus.emit(GameEvent.DamageNumber, 15, { x: heroPos.x, y: heroPos.y + 30 })
        }
        eventBus.emit(GameEvent.ScreenShake, 8)
        const boom = createEffectNode('explode', 14)
        boom.setParent(this.parent!)
        boom.setPosition(m.node.position)
        boom.active = true
        tween(boom).delay(0.15).call(() => boom.destroy()).start()
      }
    }
  }

  getActiveEnemies(): EnemyData[] {
    return this.enemies.filter(e => e.alive)
  }

  getAliveCount(): number {
    return this.enemies.filter(e => e.alive).length
  }

  getEnemyDamage(enemy: EnemyData): number {
    const hasCorrosion = enemy.activeDebuffs.some(d => d.type === 'corrosion')
    return hasCorrosion ? Math.round(enemy.damage * 0.7) : enemy.damage
  }

  reset() {
    this.bossPhaseFlashCount = 0
    this.bossSpiralAngle = 0
    this.bossPatternTimer = 0
    this.bossAbilityTimer = 0
    for (const e of this.enemies) {
      e.node.active = false
      for (let ci = e.node.children.length - 1; ci >= 0; ci--) {
        e.node.children[ci].destroy()
      }
      PoolManager.getInstance().put('enemy', e.node)
    }
    this.enemies = []
    for (const p of this.projectiles) {
      p.node.destroy()
    }
    this.projectiles = []
    for (const m of this.mines) {
      m.node.destroy()
    }
    this.mines = []
  }
}
