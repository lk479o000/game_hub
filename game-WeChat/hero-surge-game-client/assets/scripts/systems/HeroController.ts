import { Vec3, v3, Node, Color } from 'cc'
import { GAME_CONFIG, ElementType } from '../../config/GameConfig'
import { HeroConfig, HeroType, HERO_DEFINITIONS } from '../../config/HeroConfig'
import { ItemDefinition, RarityItem } from '../../config/ItemConfig'
import { ItemEvolutionConfig } from '../../config/ItemEvolutionConfig'
import { WeaponConfig, WeaponKey } from '../../config/WeaponConfig'
import { BulletManager } from '../core/BulletManager'
import { EnemyManager } from '../core/EnemyManager'
import { InputSystem } from './InputSystem'
import { eventBus, GameEvent } from '../utils/EventBus'
import { SaveManager } from './SaveManager'
import { EquipmentManager } from './EquipmentManager'
import { CompanionConfig } from '../../config/CompanionConfig'
import { HeroTalentConfig } from '../../config/HeroTalentConfig'
import { RuneManager } from './RuneManager'
import { designHeroY, clampHeroX } from '../utils/CoordUtils'
import { GameContext } from '../core/GameContext'
import { HeroAnimator } from '../effects/HeroAnimator'

const ELEMENT_COLORS: Record<string, Color> = {
  fire:   new Color(255, 150, 100, 255),
  ice:    new Color(180, 220, 255, 255),
  shadow: new Color(200, 150, 255, 255),
  thunder:new Color(255, 255, 180, 255),
  water:  new Color(150, 200, 255, 255),
  light:  new Color(255, 255, 220, 255),
}

export interface BuffEntry {
  type: 'atk_speed' | 'atk_up' | 'move_speed' | 'shield_charge' | 'pierce_shot'
  remaining: number
  count?: number
}

export interface WeaponSlotData {
  key: string
  label: string
  damage: number
  fireRate: number
  bulletCount: number
  pierceCount: number
  rangeMult: number
  element?: string
  special?: string
}

export interface HeroState {
  heroType: HeroType
  position: Vec3
  hp: number
  maxHp: number
  attackDamage: number
  attackLevel: number
  bulletCount: number
  pierceCount: number
  fireRateMultiplier: number
  shieldCount: number
  maxShieldCount: number
  critRate: number
  critDamage: number
  rangeMultiplier: number
  goldMultiplier: number
  diamondMultiplier: number
  bulletElement: ElementType
  activeDebuffs: { type: 'corrosion' | 'slow_debuff'; remaining: number }[]
  activeBuffs: BuffEntry[]
  companion: TempCompanionState | null
  companionType: 'drone' | 'turret' | 'shieldbot'
  companionLevel: number
  weaponSlots: (WeaponSlotData | null)[]
  weaponTimers: number[]
  appliedMilestones: number[]
  totalKills: number
  stageKills: number
  currentHits: number
  hasSplitShot: boolean
  hasExplodeShot: boolean
  hasChainLightning: boolean
  chainLightningCount: number
  splitShotCount: number
  moveSpeedMult: number
  lifeStealPercent: number
  thornsPercent: number
  runLevel: number
  runXp: number
  runXpToNext: number
  hasHoming: boolean
  hasRegen: boolean
  hasCorrosion: boolean
  hasSlow: boolean
  magnetRangeMult: number
  xpMult: number
  regenTimer: number
  collectedItems: string[]
  runGold: number
  evolutions: string[]
  synergyBonuses: { elementDmgMult: number; fireRateMult: number; companionDmgMult: number; extraShieldCap: number; explosionRadiusMult: number; freezePierceDmgMult: number; chainExtraJumps: number; companionElementShot: boolean }
}

export interface TempCompanionState {
  type: 'swordsman' | 'archer' | 'mage'
  remainingTime: number
  duration: number
  damage: number
  attackInterval: number
  attackTimer: number
}

export class HeroController {
  state: HeroState
  readonly animator = new HeroAnimator()
  private magePulseTimer = 0
  private assassinSpeedTimer = 0
  private heroNode: Node | null = null
  private invincibleTimer = 0
  private skillInvincibleTimer = 0
  private hitAnimTimer = 0
  private enemyManager: EnemyManager | null = null
  private wasMoving = false
  private rootTimer = 0
  private slowTimer = 0
  aimTarget: Vec3 | null = null
  private talentSpecials: Record<string, number> = {}
  private rageTimer = 0

  private onEnemyKilled = (enemy: import('../core/EnemyManager').EnemyData) => {
    // 统一在这里计数，避免燃烧/连锁/召唤物击杀漏算
    this.state.totalKills++
    this.state.stageKills++
    const xpMap: Record<string, number> = {
      normal: 10, fast: 8, tank: 25, shooter: 12, elite: 40,
      splitter: 6, bomber: 15, mine_layer: 15, healer: 15, laser: 18, boss: 100,
    }
    const xp = Math.round((xpMap[enemy.template.type] ?? 10) * this.state.xpMult)
    this.addXp(xp)

    if (this.state.heroType === 'warrior') {
      this.healFlat(2)
    }
    if (this.state.heroType === 'assassin') {
      this.assassinSpeedTimer = 3
      const buff = this.state.activeBuffs.find(b => b.type === 'move_speed')
      if (!buff) {
        this.state.activeBuffs.push({ type: 'move_speed', remaining: 3 })
      } else {
        buff.remaining = 3
      }
    }
    const rageLv = this.talentSpecials['rage'] ?? 0
    if (rageLv > 0) {
      this.rageTimer = 3
    }
    const shadowLv = this.talentSpecials['shadow'] ?? 0
    if (shadowLv > 0) {
      this.invincibleTimer = Math.max(this.invincibleTimer, 0.3 + shadowLv * 0.1)
      eventBus.emit(GameEvent.HeroInvincibleStart)
    }
  }

  constructor(
    private inputSystem: InputSystem,
    private bulletManager: BulletManager,
    heroType?: HeroType,
  ) {
    this.state = this.createDefaultState(heroType)
    eventBus.on(GameEvent.EnemyKilled, this.onEnemyKilled)
  }

  getRunLevelBonus(): { dmgMult: number; fireRateMult: number; rangeMult: number } {
    const level = this.state.runLevel - 1
    return {
      dmgMult: 1 + level * 0.03,
      fireRateMult: 1 - level * 0.02,
      rangeMult: 1 + level * 0.03,
    }
  }

  addXp(amount: number) {
    this.state.runXp += amount
    while (this.state.runXp >= this.state.runXpToNext && this.state.runLevel < 20) {
      this.state.runXp -= this.state.runXpToNext
      this.state.runLevel++
      this.state.runXpToNext = 50 + this.state.runLevel * 30
      eventBus.emit(GameEvent.HeroLevelUp, this.state.runLevel)
      const healAmt = Math.round(this.state.maxHp * 0.1)
      this.healFlat(healAmt)
    }
    if (this.state.runLevel >= 20) {
      this.state.runXp = 0
    }
    eventBus.emit(GameEvent.XPChanged, this.state.runLevel, this.state.runXp, this.state.runXpToNext)
  }

  setEnemyManager(em: EnemyManager) {
    this.enemyManager = em
  }

  bindNode(node: Node) {
    this.heroNode = node
    node.setPosition(this.state.position)
    this.animator.bindNode(node)
  }

  private createDefaultState(heroType?: HeroType): HeroState {
    const save = SaveManager.get()
    const u = save?.upgrades
    const ht = heroType ?? (save?.selectedHero as HeroType) ?? 'warrior'
    const def = HERO_DEFINITIONS[ht] ?? HERO_DEFINITIONS.warrior
    const savedLevel = Math.max(1, Math.min(u?.attackLevel ?? 1, HeroConfig.LEVEL_MULTIPLIERS.length - 1))
    const savedCritBase = def.baseCritRate + ((u?.critRate ?? 0) / 100)
    const savedCrit = Math.min(savedCritBase + GAME_CONFIG.CRIT_BASE_RATE, GAME_CONFIG.CRIT_RATE_CAP)
    const savedGoldMult = 1 + (u?.goldBoost ?? 0) / 100
    const savedDiaMult = 1 + (u?.diamondRate ?? 0) / 100
    const savedMaxHpPct = 1 + ((u?.maxHp ?? 0) * 10) / 100
    const savedShieldCap = Math.min((u?.shieldCap ?? 0), 5)
    const savedMoveSpeed = 1 + ((u?.moveSpeed ?? 0) * 5) / 100

    const equipBonus = EquipmentManager.computeBonus()
    const runeBonuses = RuneManager.computeBonuses()

    const companionType = (save?.companionType ?? 'drone') as 'drone' | 'turret' | 'shieldbot'
    const companionLv = save?.companionLevel ?? 1
    const lvDef = CompanionConfig.LEVELS[Math.min(companionLv, CompanionConfig.LEVELS.length) - 1] ?? CompanionConfig.LEVELS[0]

    const heroTalentBonuses = this.computeHeroTalentBonuses(ht)
    this.computeTalentSpecials(ht)
    this.applyCdrToSkills()

    const baseMaxHp = def.baseHp + heroTalentBonuses.hp
    const baseAtk = def.baseAttack + heroTalentBonuses.atk

    return {
      heroType: ht,
      position: v3(0, designHeroY(), 0),
      hp: Math.round(baseMaxHp * savedMaxHpPct + equipBonus.hp),
      maxHp: Math.round(baseMaxHp * savedMaxHpPct + equipBonus.hp),
      attackDamage: Math.round((baseAtk + Math.max(0, savedLevel - 1) * 2 + equipBonus.attack) * lvDef.atkMult),
      attackLevel: savedLevel,
      bulletCount: 1 + runeBonuses.bullet,
      pierceCount: runeBonuses.pierce,
      fireRateMultiplier: def.baseFireRate * (1 - (equipBonus.fireRate / 100) - (runeBonuses.fireRate / 100)) * (1 - heroTalentBonuses.fireRate / 100) / lvDef.fireRateMult,
      shieldCount: runeBonuses.startShield,
      maxShieldCount: GAME_CONFIG.MAX_SHIELD + savedShieldCap + equipBonus.shieldCap,
      critRate: Math.min(savedCrit + equipBonus.critRate / 100 + heroTalentBonuses.critRate / 100, GAME_CONFIG.CRIT_RATE_CAP),
      critDamage: def.baseCritDamage + equipBonus.critDamage / 100 + heroTalentBonuses.critDamage + (runeBonuses.critDamage / 100),
      rangeMultiplier: 1,
      goldMultiplier: savedGoldMult + equipBonus.goldMult / 100 + (runeBonuses.goldMult / 100),
      diamondMultiplier: savedDiaMult,
      bulletElement: 'none',
      activeDebuffs: [],
      activeBuffs: [],
      companion: null,
      companionType: companionType,
      companionLevel: companionLv,
      weaponSlots: this.createDefaultWeaponSlots(),
      weaponTimers: [0, 0],
      appliedMilestones: [],
      totalKills: 0,
      stageKills: 0,
      currentHits: 0,
      hasSplitShot: false,
      hasExplodeShot: false,
      hasChainLightning: false,
      chainLightningCount: 3,
      splitShotCount: 3,
      moveSpeedMult: savedMoveSpeed * (1 + equipBonus.moveSpeed / 100 + heroTalentBonuses.moveSpeed / 100 + runeBonuses.moveSpeed / 100) * def.baseMoveSpeed,
      lifeStealPercent: equipBonus.lifeSteal + runeBonuses.lifeSteal,
      thornsPercent: ht === 'tank' ? 25 + equipBonus.thorns + heroTalentBonuses.thorns : equipBonus.thorns + heroTalentBonuses.thorns,
      runLevel: 1,
      runXp: 0,
      runXpToNext: 80,
      hasHoming: false,
      hasRegen: false,
      hasCorrosion: false,
      hasSlow: false,
      magnetRangeMult: 1,
      xpMult: 1 + equipBonus.xpMult / 100,
      regenTimer: 0,
      collectedItems: [],
      runGold: 0,
      evolutions: [],
      synergyBonuses: { elementDmgMult: 1, fireRateMult: 1, companionDmgMult: 1, extraShieldCap: 0, explosionRadiusMult: 1, freezePierceDmgMult: 1, chainExtraJumps: 0, companionElementShot: false },
    }
  }

  private computeHeroTalentBonuses(heroType: string): { hp: number; atk: number; critRate: number; critDamage: number; fireRate: number; moveSpeed: number; thorns: number } {
    const save = SaveManager.get()
    const result = { hp: 0, atk: 0, critRate: 0, critDamage: 0, fireRate: 0, moveSpeed: 0, thorns: 0 }
    const talents = HeroTalentConfig.TALENTS[heroType] ?? []
    for (const t of talents) {
      const lv = save?.heroTalents[t.key] ?? 0
      if (lv <= 0) continue
      const e = t.effect
      result.hp += (e.hpBonus ?? 0) * lv
      result.atk += (e.atkBonus ?? 0) * lv
      result.critRate += (e.critBonus ?? 0) * lv
      result.fireRate += (e.fireRateBonus ?? 0) * lv
      result.moveSpeed += (e.moveSpeedBonus ?? 0) * lv
      if (e.special === 'crit_dmg') result.critDamage += lv * 0.2
      if (e.special === 'thorns') result.thorns += lv * 5
    }
    return result
  }

  private computeTalentSpecials(heroType: string): void {
    const save = SaveManager.get()
    this.talentSpecials = {}
    const talents = HeroTalentConfig.TALENTS[heroType] ?? []
    for (const t of talents) {
      if (!t.effect.special) continue
      const lv = save?.heroTalents[t.key] ?? 0
      if (lv > 0) this.talentSpecials[t.effect.special] = lv
    }
  }

  private applyCdrToSkills(): void {
    const cdrLv = this.talentSpecials['cdr'] ?? 0
    if (cdrLv > 0) {
      const ctx = GameContext.getIfExists()
      if (ctx) ctx.skills.cdrMult = 1 - cdrLv * 0.1
    }
  }

  private createDefaultWeaponSlots(): (WeaponSlotData | null)[] {
    const defaultKey = WeaponConfig.getDefaultWeapon()
    const def = WeaponConfig.WEAPONS[defaultKey]
    if (!def) return [null, null]
    const slot: WeaponSlotData = {
      key: def.key, label: def.label, damage: def.damage, fireRate: def.fireRate,
      bulletCount: def.bulletCount, pierceCount: def.pierceCount, rangeMult: def.rangeMult,
      element: def.element, special: def.special,
    }
    return [slot, null]
  }

  equipWeapon(slotIndex: number, weaponKey: WeaponKey) {
    if (slotIndex < 0 || slotIndex >= WeaponConfig.SLOT_COUNT) return
    const def = WeaponConfig.WEAPONS[weaponKey]
    if (!def) return
    this.state.weaponSlots[slotIndex] = {
      key: def.key, label: def.label, damage: def.damage, fireRate: def.fireRate,
      bulletCount: def.bulletCount, pierceCount: def.pierceCount, rangeMult: def.rangeMult,
      element: def.element, special: def.special,
    }
    this.state.weaponTimers[slotIndex] = 0
    eventBus.emit(GameEvent.WeaponChanged, slotIndex, this.state.weaponSlots[slotIndex])
  }

  handleWeaponAcquire(weaponKey: WeaponKey) {
    const emptyIdx = this.state.weaponSlots.findIndex(w => w === null)
    if (emptyIdx >= 0) {
      this.equipWeapon(emptyIdx, weaponKey)
      eventBus.emit(GameEvent.DamageNumber, `装备: ${WeaponConfig.WEAPONS[weaponKey].label}`, this.state.position)
    } else {
      const first = this.state.weaponSlots[0]
      const second = this.state.weaponSlots[1]
      const replaceLabel = second?.label ?? '空'
      eventBus.emit(GameEvent.WeaponAcquired, weaponKey, first, second)
    }
  }

  move(deltaX: number) {
    const speedBuff = this.state.activeBuffs.find(b => b.type === 'move_speed')
    const mult = speedBuff ? 2 : 1
    const slowMult = this.slowTimer > 0 ? 0.5 : 1
    this.state.position.x = clampHeroX(this.state.position.x + deltaX * mult * slowMult * this.state.moveSpeedMult)
    this.heroNode?.setPosition(this.state.position)
    eventBus.emit(GameEvent.HeroMoved, this.state.position)
  }

  isInvincible(): boolean {
    return this.invincibleTimer > 0 || this.skillInvincibleTimer > 0
  }

  grantInvincible(duration: number) {
    this.invincibleTimer = duration
  }

  get isDying(): boolean {
    return this.state.hp <= 0
  }

  takeDamage(amount: number) {
    if (this.invincibleTimer > 0 || this.skillInvincibleTimer > 0) return
    const guardLv = this.talentSpecials['guard'] ?? 0
    if (guardLv > 0) {
      amount = Math.max(1, Math.round(amount * (1 - guardLv * 0.05)))
    }
    if (this.state.thornsPercent > 0) {
      const ctx = GameContext.get()
      const enemies = ctx.enemies.getActiveEnemies()
      if (enemies.length > 0) {
        const pos = this.state.position
        let nearest = enemies[0]
        let minDist = Infinity
        for (const e of enemies) {
          const dx = e.node.position.x - pos.x
          const dy = e.node.position.y - pos.y
          const d = dx * dx + dy * dy
          if (d < minDist) { minDist = d; nearest = e }
        }
        const reflectDmg = Math.max(1, Math.round(amount * this.state.thornsPercent / 100))
        ctx.enemies.takeDamage(nearest, reflectDmg)
        eventBus.emit(GameEvent.DamageNumber, `荆棘 ${reflectDmg}`, {
          x: nearest.node.position.x, y: nearest.node.position.y + 20,
        })
      }
    }
    if (this.state.shieldCount > 0) {
      this.state.shieldCount--
      eventBus.emit(GameEvent.ShieldChanged, this.state.shieldCount)
      this.invincibleTimer = GAME_CONFIG.HERO_INVINCIBLE_DURATION
      eventBus.emit(GameEvent.HeroInvincibleStart)
      return
    }
    this.state.hp = Math.max(0, this.state.hp - amount)
    this.invincibleTimer = GAME_CONFIG.HERO_INVINCIBLE_DURATION
    this.hitAnimTimer = 0.2
    eventBus.emit(GameEvent.HeroInvincibleStart)
    eventBus.emit(GameEvent.HeroDamaged, this.state.hp)
    if (this.state.hp <= 0) {
      eventBus.emit(GameEvent.HeroDeath)
    }
  }

  heal(percent: number) {
    // 死亡倒计时期间喝血/回血道具不应该让血量回到正数（否则会绕过广告复活流程）
    if (this.state.hp <= 0) return
    this.state.hp = Math.min(this.state.maxHp, this.state.hp + Math.round(this.state.maxHp * percent / 100))
    eventBus.emit(GameEvent.HeroHealed, this.state.hp)
  }

  healFlat(amount: number) {
    if (amount <= 0 || this.state.hp <= 0) return
    this.state.hp = Math.min(this.state.maxHp, this.state.hp + Math.round(amount))
    eventBus.emit(GameEvent.HeroHealed, this.state.hp)
  }

  activateSkillShield() {
    this.skillInvincibleTimer = 3
    eventBus.emit(GameEvent.HeroInvincibleStart)
  }

  applyBuff(pickupType: string) {
    const buffMap: Record<string, BuffEntry> = {
      buff_atk_speed: { type: 'atk_speed', remaining: 10 },
      buff_atk_up: { type: 'atk_up', remaining: 10 },
      buff_move_speed: { type: 'move_speed', remaining: 8 },
      buff_shield: { type: 'shield_charge', remaining: 0 },
      buff_pierce: { type: 'pierce_shot', remaining: 0, count: 5 },
    }
    const entry = buffMap[pickupType]
    if (!entry) return
    if (entry.type === 'shield_charge') {
      this.state.shieldCount = Math.min(this.state.shieldCount + 1, this.state.maxShieldCount)
      eventBus.emit(GameEvent.ShieldChanged, this.state.shieldCount)
      return
    }
    if (entry.type === 'pierce_shot') {
      const existing = this.state.activeBuffs.find(b => b.type === 'pierce_shot')
      if (existing) {
        existing.count = Math.min((existing.count ?? 0) + (entry.count ?? 5), 10)
        existing.remaining = 10
      } else {
        this.state.activeBuffs.push({ type: 'pierce_shot', remaining: 10, count: entry.count })
      }
      return
    }
    const existing = this.state.activeBuffs.find(b => b.type === entry.type)
    if (existing) {
      existing.remaining = entry.remaining
    } else {
      this.state.activeBuffs.push({ type: entry.type, remaining: entry.remaining })
    }
  }

  private updateBuffs(dt: number) {
    for (let i = this.state.activeBuffs.length - 1; i >= 0; i--) {
      const b = this.state.activeBuffs[i]
      b.remaining -= dt
      if (b.remaining <= 0) {
        this.state.activeBuffs.splice(i, 1)
      }
    }
  }

  update(dt: number) {
    if (this.skillInvincibleTimer > 0) {
      this.skillInvincibleTimer -= dt
      const blink = Math.floor(this.skillInvincibleTimer * 10) % 2 === 0
      if (this.heroNode) this.heroNode.active = blink
      if (this.skillInvincibleTimer <= 0) {
        this.skillInvincibleTimer = 0
        if (this.invincibleTimer <= 0) {
          eventBus.emit(GameEvent.HeroInvincibleEnd)
          if (this.heroNode) this.heroNode.active = true
        }
      }
    } else if (this.invincibleTimer > 0) {
      this.invincibleTimer -= dt
      const blink = Math.floor(this.invincibleTimer * 10) % 2 === 0
      if (this.heroNode) {
        this.heroNode.active = blink
      }
      if (this.invincibleTimer <= 0) {
        this.invincibleTimer = 0
        eventBus.emit(GameEvent.HeroInvincibleEnd)
        if (this.heroNode) this.heroNode.active = true
      }
    }
    this.updateShoot(dt)
    this.updateDebuffs(dt)
    this.updateBuffs(dt)
    this.updateCompanion(dt)
    if (this.rootTimer > 0) {
      this.rootTimer -= dt
      this.wasMoving = false
    } else {
      const delta = this.inputSystem.getMoveDelta()
      if (delta !== 0) {
        this.move(delta)
        this.wasMoving = true
      } else {
        this.wasMoving = false
      }
    }
    if (this.slowTimer > 0) {
      this.slowTimer -= dt
    }
    if (this.animator.isLoaded()) {
      if (this.rootTimer > 0) {
        this.animator.setState('idle')
      } else if (this.hitAnimTimer > 0) {
        this.hitAnimTimer -= dt
        this.animator.setState('hit')
      } else if (this.state.shieldCount > 0) {
        this.animator.setState('shield')
      } else if (this.wasMoving) {
        this.animator.setState('move')
      } else {
        this.animator.setState('idle')
      }
    }
    this.animator.update(dt)
    if (this.state.hasRegen) {
      this.state.regenTimer += dt
      if (this.state.regenTimer >= 5) {
        this.state.regenTimer = 0
        this.state.hp = Math.min(this.state.maxHp, this.state.hp + 1)
        eventBus.emit(GameEvent.HealEffect, 1, { x: this.state.position.x, y: this.state.position.y + 30 })
      }
    }

    if (this.state.heroType === 'mage') {
      this.magePulseTimer += dt
      if (this.magePulseTimer >= 5) {
        this.magePulseTimer = 0
        const pulseLv = this.talentSpecials['pulse'] ?? 0
        const pulseMult = 0.5 + pulseLv * 0.2
        const dmg = Math.round(this.state.attackDamage * pulseMult)
        const ctx = GameContext.get()
        for (const e of ctx.enemies.getActiveEnemies()) {
          ctx.enemies.takeDamage(e, dmg)
        }
      }
    }
    if (this.state.heroType === 'assassin') {
      if (this.assassinSpeedTimer > 0) {
        this.assassinSpeedTimer -= dt
        if (this.assassinSpeedTimer <= 0) {
          this.assassinSpeedTimer = 0
          const idx = this.state.activeBuffs.findIndex(b => b.type === 'move_speed')
          if (idx >= 0) this.state.activeBuffs.splice(idx, 1)
        }
      }
    }
  }

  applyRoot(duration: number) {
    this.rootTimer = duration
  }

  applySlow(duration: number) {
    this.slowTimer = duration
  }

  isRooted(): boolean {
    return this.rootTimer > 0
  }

  isSlowed(): boolean {
    return this.slowTimer > 0
  }

  private updateShoot(dt: number) {
    if (this.rageTimer > 0) this.rageTimer = Math.max(0, this.rageTimer - dt)
    const debuffMultiplier = this.state.activeDebuffs.some(d => d.type === 'slow_debuff') ? 0.7 : 1
    const bossSlowMultiplier = this.slowTimer > 0 ? 0.5 : 1
    const speedBuff = this.state.activeBuffs.find(b => b.type === 'atk_speed')
    const speedMult = speedBuff ? 0.5 : 1
    const rageLv = this.talentSpecials['rage'] ?? 0
    const rageMult = this.rageTimer > 0 ? Math.max(0.4, 1 - rageLv * 0.1) : 1
    const runBonus = this.getRunLevelBonus()
    const baseInterval = GAME_CONFIG.HERO_SHOOT_INTERVAL * this.state.fireRateMultiplier * this.state.synergyBonuses.fireRateMult * runBonus.fireRateMult * speedMult * rageMult / (debuffMultiplier * bossSlowMultiplier)

    for (let i = 0; i < WeaponConfig.SLOT_COUNT; i++) {
      const weapon = this.state.weaponSlots[i]
      if (!weapon) continue
      this.state.weaponTimers[i] += dt
      const weaponInterval = baseInterval * weapon.fireRate
      if (this.state.weaponTimers[i] >= weaponInterval) {
        this.state.weaponTimers[i] = 0
        this.shootWeapon(i, weapon)
      }
    }
  }

  private shootWeapon(slotIndex: number, weapon: WeaponSlotData) {
    if (this.animator.isLoaded()) {
      this.animator.setState('shoot')
    }
    const corrosionDebuff = this.state.activeDebuffs.some(d => d.type === 'corrosion')
    let bonusPercent = corrosionDebuff ? -20 : 0
    const atkUpBuff = this.state.activeBuffs.find(b => b.type === 'atk_up')
    if (atkUpBuff) bonusPercent += 50
    let extraPierce = 0
    const pierceBuff = this.state.activeBuffs.find(b => b.type === 'pierce_shot')
    if (pierceBuff) {
      extraPierce = 99
      pierceBuff.count = (pierceBuff.count ?? 1) - 1
      if (pierceBuff.count <= 0) {
        pierceBuff.remaining = 0
      }
    }

    const heroPos = this.state.position
    let aimAngle = 0
    if (this.aimTarget) {
      const dx = this.aimTarget.x - heroPos.x
      const dy = this.aimTarget.y - heroPos.y
      if (dy > 0) {
        aimAngle = Math.atan2(dx, dy) * 180 / Math.PI
        aimAngle = Math.max(-45, Math.min(45, aimAngle))
      }
    } else {
      const enemies = this.enemyManager?.getActiveEnemies() ?? []
      if (enemies.length > 0) {
        let nearest = enemies[0]
        let minDist = Infinity
        for (const e of enemies) {
          const dx = e.node.position.x - heroPos.x
          const dy = e.node.position.y - heroPos.y
          if (dy <= 0) continue
          const d = dx * dx + dy * dy
          if (d < minDist) { minDist = d; nearest = e }
        }
        const dx = nearest.node.position.x - heroPos.x
        const dy = nearest.node.position.y - heroPos.y
        if (dy > 0) {
          aimAngle = Math.atan2(dx, dy) * 180 / Math.PI
          aimAngle = Math.max(-45, Math.min(45, aimAngle))
        }
      }
    }

    const effectiveBulletCount = Math.max(1, this.state.bulletCount + weapon.bulletCount - 1)
    const angles = HeroConfig.getAngleSpread(effectiveBulletCount)
    const effectivePierce = this.state.pierceCount + weapon.pierceCount
    const effectiveElement = weapon.element || this.state.bulletElement
    const effectiveHoming = this.state.hasHoming || weapon.special === 'homing' ? true : this.state.hasHoming
    const runBonus = this.getRunLevelBonus()
    const elementMult = effectiveElement !== 'none' ? this.state.synergyBonuses.elementDmgMult : 1
    const baseDmg = Math.round(this.state.attackDamage * weapon.damage * runBonus.dmgMult * elementMult)
    let hadCrit = false

    for (const angle of angles) {
      const rad = (aimAngle + angle) * Math.PI / 180
      const dir = v3(Math.sin(rad), Math.cos(rad), 0).normalize()
      const isCrit = Math.random() < this.state.critRate
      if (isCrit) hadCrit = true
      this.bulletManager.spawnBullet({
        position: heroPos.clone(),
        direction: dir,
        baseAttack: baseDmg,
        heroLevel: this.state.attackLevel,
        bonusPercent,
        isCrit,
        critDamage: this.state.critDamage,
        element: effectiveElement as any,
        pierceCount: effectivePierce + extraPierce,
        isHoming: effectiveHoming,
      })
    }
    if (hadCrit && this.state.heroType === 'ranger') {
      const rad = aimAngle * Math.PI / 180
      const dir = v3(Math.sin(rad), Math.cos(rad), 0).normalize()
      this.bulletManager.spawnBullet({
        position: heroPos.clone(),
        direction: dir,
        baseAttack: baseDmg,
        heroLevel: this.state.attackLevel,
        bonusPercent,
        isCrit: false,
        critDamage: this.state.critDamage,
        element: effectiveElement as any,
        pierceCount: effectivePierce + extraPierce,
        isHoming: effectiveHoming,
      })
    }
  }

  private updateDebuffs(dt: number) {
    for (let i = this.state.activeDebuffs.length - 1; i >= 0; i--) {
      this.state.activeDebuffs[i].remaining -= dt
      if (this.state.activeDebuffs[i].remaining <= 0) {
        this.state.activeDebuffs.splice(i, 1)
      }
    }
  }

  private updateCompanion(dt: number) {
    if (!this.state.companion) return
    this.state.companion.remainingTime -= dt
    this.state.companion.attackTimer += dt
    if (this.state.companion.attackTimer >= this.state.companion.attackInterval) {
      this.state.companion.attackTimer = 0
      this.companionAttack()
    }
    if (this.state.companion.remainingTime <= 0) {
      this.state.companion = null
      eventBus.emit(GameEvent.CompanionExpired)
    }
  }

  private companionAttack() {
    if (!this.state.companion || !this.enemyManager) return
    const enemies = this.enemyManager.getActiveEnemies()
    if (enemies.length === 0) return

    const heroPos = this.state.position
    let nearest = enemies[0]
    let minDist = Infinity
    for (const e of enemies) {
      const dx = e.node.position.x - heroPos.x
      const dy = e.node.position.y - heroPos.y
      const d = dx * dx + dy * dy
      if (d < minDist) {
        minDist = d
        nearest = e
      }
    }
    if (minDist < 500 * 500) {
      eventBus.emit(GameEvent.CompanionAttack)
      const dmg = Math.round(this.state.companion.damage * this.state.synergyBonuses.companionDmgMult)
      this.enemyManager.takeDamage(nearest, dmg)
      eventBus.emit(GameEvent.DamageNumber, dmg, {
        x: nearest.node.position.x,
        y: nearest.node.position.y,
      })
    }
  }

  applyItem(item: ItemDefinition | RarityItem) {
    const prevBulletCount = this.state.bulletCount
    const prevLevel = this.state.attackLevel
    const prevShield = this.state.shieldCount
    const rarity = 'rarity' in item ? (item as RarityItem).rarity : 'common'
    const rarityMult = 'rarityMult' in item ? (item as RarityItem).rarityMult : 1
    const scaledValue = Math.round(item.value * rarityMult)
    const storedKey = rarity !== 'common' ? `${item.type}@${rarity}` : item.type
    if (!this.state.collectedItems.includes(storedKey)) {
      this.state.collectedItems.push(storedKey)
    }

    switch (item.type) {
      case 'bullet_add': this.state.bulletCount = Math.min(this.state.bulletCount + item.value, GAME_CONFIG.MAX_BULLET_COUNT); break
      case 'hero_upgrade':
        this.state.attackLevel = Math.min(this.state.attackLevel + 1, HeroConfig.LEVEL_MULTIPLIERS.length)
        this.state.attackDamage += 2
        break
      case 'pierce_add': this.state.pierceCount += scaledValue; break
      case 'shield_add': this.state.shieldCount = Math.min(this.state.shieldCount + scaledValue, this.state.maxShieldCount); break
      case 'heal': this.heal(scaledValue); break
      case 'fire_rate_up': this.state.fireRateMultiplier *= (1 - scaledValue / 100); break
      case 'range_expand': this.state.rangeMultiplier *= (1 + scaledValue / 100); break
      case 'crit_rate_up': this.state.critRate = Math.min(this.state.critRate + scaledValue / 100, GAME_CONFIG.CRIT_RATE_CAP); break
      case 'gold_boost': this.state.goldMultiplier *= (1 + scaledValue / 100); break
      case 'diamond_rate_up': this.state.diamondMultiplier *= (1 + scaledValue / 100); break
      case 'corrosion': this.state.hasCorrosion = true; break
      case 'slow_debuff': this.state.hasSlow = true; break
      case 'fire_shot': this.state.bulletElement = 'fire'; break
      case 'ice_shot': this.state.bulletElement = 'ice'; break
      case 'shadow_shot': this.state.bulletElement = 'shadow'; break
      case 'thunder_shot': this.state.bulletElement = 'thunder'; break
      case 'water_shot': this.state.bulletElement = 'water'; break
      case 'light_shot': this.state.bulletElement = 'light'; break
      case 'split_shot': this.state.hasSplitShot = true; this.state.splitShotCount = Math.max(2, scaledValue); break
      case 'explode_shot': this.state.hasExplodeShot = true; break
      case 'chain_lightning': this.state.hasChainLightning = true; this.state.chainLightningCount = Math.max(1, scaledValue); break
      case 'summon_swordsman':
        this.state.companion = {
          type: 'swordsman', remainingTime: Math.round(15 * rarityMult), duration: 15,
          damage: Math.round(this.state.attackDamage * 0.5 * rarityMult),
          attackInterval: 1, attackTimer: 0,
        }
        eventBus.emit(GameEvent.CompanionSpawned, this.state.companion)
        break
      case 'summon_archer':
        this.state.companion = {
          type: 'archer', remainingTime: Math.round(20 * rarityMult), duration: 20,
          damage: Math.round(this.state.attackDamage * 0.3 * rarityMult),
          attackInterval: 0.333, attackTimer: 0,
        }
        eventBus.emit(GameEvent.CompanionSpawned, this.state.companion)
        break
      case 'summon_mage':
        this.state.companion = {
          type: 'mage', remainingTime: Math.round(15 * rarityMult), duration: 15,
          damage: Math.round(this.state.attackDamage * 0.8 * rarityMult),
          attackInterval: 2, attackTimer: 0,
        }
        eventBus.emit(GameEvent.CompanionSpawned, this.state.companion)
        break
      case 'life_steal': this.state.lifeStealPercent = Math.min(100, scaledValue); break
      case 'thorns': this.state.thornsPercent = Math.min(100, scaledValue); break
      case 'skill_shield': GameContext.get().skills.unlock('shield'); break
      case 'skill_time_slow': GameContext.get().skills.unlock('time_slow'); break
      case 'skill_ultimate': GameContext.get().skills.unlock('ultimate'); break
      case 'homing': this.state.hasHoming = true; break
      case 'regen': this.state.hasRegen = true; this.state.regenTimer = 0; break
      case 'magnet_up':
        this.state.magnetRangeMult = 1 + scaledValue / 100
        GameContext.get().pickups.magnetRangeMult = this.state.magnetRangeMult
        break
      case 'xp_boost': this.state.xpMult = 1 + scaledValue / 100; break
      case 'weapon_rapid_gun': this.handleWeaponAcquire('rapid_gun'); break
      case 'weapon_cannon': this.handleWeaponAcquire('cannon'); break
      case 'weapon_shotgun': this.handleWeaponAcquire('spread_shotgun'); break
      case 'weapon_lance': this.handleWeaponAcquire('pierce_lance'); break
      case 'weapon_wand': this.handleWeaponAcquire('wand'); break
    }

    this.updateElementGlow()

    if (this.state.bulletCount !== prevBulletCount) {
      eventBus.emit(GameEvent.BulletCountChanged, this.state.bulletCount)
    }
    if (this.state.attackLevel !== prevLevel) {
      eventBus.emit(GameEvent.HeroLevelUp, this.state.attackLevel)
    }
    if (this.state.shieldCount !== prevShield) {
      eventBus.emit(GameEvent.ShieldChanged, this.state.shieldCount)
    }

    this.checkEvolutions()
    this.applySynergies()
  }

  private checkEvolutions() {
    const newEvolutions = ItemEvolutionConfig.checkEvolutions(this.state.collectedItems)
    for (const evo of newEvolutions) {
      if (this.state.evolutions.includes(evo.key)) continue
      this.state.evolutions.push(evo.key)
      const parts: string[] = []
      if (evo.bonus.explosionRadiusMult) parts.push(`爆炸范围×${evo.bonus.explosionRadiusMult}`)
      if (evo.bonus.fireDotSpread) parts.push('火焰扩散')
      if (evo.bonus.iceSplitFreeze) parts.push('冰冻结界')
      if (evo.bonus.chainAllScreen) parts.push('全屏连锁')
      if (evo.bonus.voidPierceDmg) parts.push(`虚空+${evo.bonus.voidPierceDmg}%`)
      if (evo.bonus.holyHealOnHit) parts.push('圣光回血')
      if (evo.bonus.summonFireRateMult) parts.push(`召唤加速×${evo.bonus.summonFireRateMult}`)
      if (evo.bonus.bloodArmorHealPct) parts.push(`血甲${evo.bonus.bloodArmorHealPct}%`)
      if (evo.bonus.minigunExtraBullets) {
        this.state.bulletCount = Math.min(this.state.bulletCount + evo.bonus.minigunExtraBullets, GAME_CONFIG.MAX_BULLET_COUNT)
        eventBus.emit(GameEvent.BulletCountChanged, this.state.bulletCount)
        parts.push(`+${evo.bonus.minigunExtraBullets}弹道`)
      }
      if (evo.bonus.minigunFireRate) {
        this.state.fireRateMultiplier *= (1 - evo.bonus.minigunFireRate)
        parts.push(`射速+${Math.round(evo.bonus.minigunFireRate * 100)}%`)
      }
      eventBus.emit(GameEvent.DamageNumber, `进化: ${evo.label}`, this.state.position)
      eventBus.emit(GameEvent.ItemUnlocked, { label: evo.label, description: parts.join(' ') } as any)
    }
  }

  private applySynergies() {
    const syn = ItemEvolutionConfig.computeSynergies(this.state.collectedItems)
    this.state.synergyBonuses = {
      elementDmgMult: 1, fireRateMult: 1, companionDmgMult: 1,
      extraShieldCap: 0, explosionRadiusMult: 1, freezePierceDmgMult: 1,
      chainExtraJumps: 0, companionElementShot: false,
    }
    for (const bonus of Object.values(syn)) {
      if (bonus.elementDmgMult > 1) this.state.synergyBonuses.elementDmgMult = Math.max(this.state.synergyBonuses.elementDmgMult, bonus.elementDmgMult)
      if (bonus.fireRateMult < 1) this.state.synergyBonuses.fireRateMult = Math.min(this.state.synergyBonuses.fireRateMult, bonus.fireRateMult)
      if (bonus.companionDmgMult > 1) this.state.synergyBonuses.companionDmgMult = Math.max(this.state.synergyBonuses.companionDmgMult, bonus.companionDmgMult)
      if (bonus.extraShieldCap > 0) this.state.synergyBonuses.extraShieldCap = Math.max(this.state.synergyBonuses.extraShieldCap, bonus.extraShieldCap)
      if (bonus.explosionRadiusMult > 1) this.state.synergyBonuses.explosionRadiusMult = Math.max(this.state.synergyBonuses.explosionRadiusMult, bonus.explosionRadiusMult)
      if (bonus.freezePierceDmgMult > 1) this.state.synergyBonuses.freezePierceDmgMult = Math.max(this.state.synergyBonuses.freezePierceDmgMult, bonus.freezePierceDmgMult)
      if (bonus.chainExtraJumps > 0) this.state.synergyBonuses.chainExtraJumps = Math.max(this.state.synergyBonuses.chainExtraJumps, bonus.chainExtraJumps)
      if (bonus.companionElementShot) this.state.synergyBonuses.companionElementShot = true
    }
    if (this.state.synergyBonuses.extraShieldCap > 0 && this.state.maxShieldCount < GAME_CONFIG.MAX_SHIELD + this.state.synergyBonuses.extraShieldCap) {
      this.state.maxShieldCount = GAME_CONFIG.MAX_SHIELD + this.state.synergyBonuses.extraShieldCap
      eventBus.emit(GameEvent.ShieldChanged, this.state.shieldCount)
    }
  }

  private updateElementGlow() {
    const element = this.state.bulletElement
    if (element && element !== 'none' && ELEMENT_COLORS[element]) {
      this.animator.setElementColor(ELEMENT_COLORS[element])
    } else {
      this.animator.setElementColor(null)
    }
  }

  saveRunState() {
    const s = this.state
    return {
      hp: s.hp, maxHp: s.maxHp,
      attackDamage: s.attackDamage, attackLevel: s.attackLevel,
      bulletCount: s.bulletCount, pierceCount: s.pierceCount,
      fireRateMultiplier: s.fireRateMultiplier,
      shieldCount: s.shieldCount, maxShieldCount: s.maxShieldCount,
      critRate: s.critRate, critDamage: s.critDamage,
      rangeMultiplier: s.rangeMultiplier,
      goldMultiplier: s.goldMultiplier, diamondMultiplier: s.diamondMultiplier,
      bulletElement: s.bulletElement,
      appliedMilestones: [...s.appliedMilestones],
      totalKills: s.totalKills,
      hasSplitShot: s.hasSplitShot, hasExplodeShot: s.hasExplodeShot,
      hasChainLightning: s.hasChainLightning,
      chainLightningCount: s.chainLightningCount, splitShotCount: s.splitShotCount,
      moveSpeedMult: s.moveSpeedMult,
      lifeStealPercent: s.lifeStealPercent, thornsPercent: s.thornsPercent,
      runLevel: s.runLevel, runXp: s.runXp, runXpToNext: s.runXpToNext,
      hasHoming: s.hasHoming, hasRegen: s.hasRegen,
      magnetRangeMult: s.magnetRangeMult, xpMult: s.xpMult,
      collectedItems: [...s.collectedItems],
      runGold: s.runGold,
      evolutions: [...s.evolutions],
      synergyBonuses: { ...s.synergyBonuses },
      weaponSlots: s.weaponSlots.map(w => w ? { ...w } : null),
    }
  }

  loadRunState(data: ReturnType<HeroController['saveRunState']>) {
    const s = this.state
    s.hp = data.hp; s.maxHp = data.maxHp
    s.attackDamage = data.attackDamage; s.attackLevel = data.attackLevel
    s.bulletCount = data.bulletCount; s.pierceCount = data.pierceCount
    s.fireRateMultiplier = data.fireRateMultiplier
    s.shieldCount = data.shieldCount; s.maxShieldCount = data.maxShieldCount
    s.critRate = data.critRate; s.critDamage = data.critDamage
    s.rangeMultiplier = data.rangeMultiplier
    s.goldMultiplier = data.goldMultiplier; s.diamondMultiplier = data.diamondMultiplier
    s.bulletElement = data.bulletElement
    s.appliedMilestones = [...data.appliedMilestones]
    s.totalKills = data.totalKills
    s.hasSplitShot = data.hasSplitShot; s.hasExplodeShot = data.hasExplodeShot
    s.hasChainLightning = data.hasChainLightning
    s.chainLightningCount = data.chainLightningCount; s.splitShotCount = data.splitShotCount
    s.moveSpeedMult = data.moveSpeedMult
    s.lifeStealPercent = data.lifeStealPercent; s.thornsPercent = data.thornsPercent
    s.runLevel = data.runLevel; s.runXp = data.runXp; s.runXpToNext = data.runXpToNext
    s.hasHoming = data.hasHoming; s.hasRegen = data.hasRegen
    s.magnetRangeMult = data.magnetRangeMult; s.xpMult = data.xpMult
    s.collectedItems = data.collectedItems ?? []
    s.runGold = data.runGold ?? 0
    s.evolutions = data.evolutions ?? []
    s.synergyBonuses = data.synergyBonuses ?? { elementDmgMult: 1, fireRateMult: 1, companionDmgMult: 1, extraShieldCap: 0, explosionRadiusMult: 1, freezePierceDmgMult: 1, chainExtraJumps: 0, companionElementShot: false }
    if (data.weaponSlots) {
      s.weaponSlots = data.weaponSlots.map(w => w ? { ...w } : null)
      s.weaponTimers = [0, 0]
    }
  }

  destroy() {
    eventBus.off(GameEvent.EnemyKilled, this.onEnemyKilled)
  }

  reset() {
    this.state = this.createDefaultState()
    this.state.weaponTimers = [0, 0]
    this.invincibleTimer = 0
    // 切场景时 GameEntry.onDestroy 会走到这儿，那时节点的局部坐标已被释放，
    // 再 setPosition 就是空指针异常，会把整条场景切换打断在 Result 之前
    if (this.heroNode?.isValid) this.heroNode.setPosition(this.state.position)
    this.animator.setElementColor(null)
  }
}
