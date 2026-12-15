export enum GameEvent {
  EnemyHit = 'enemy_hit',
  EnemyKilled = 'enemy_killed',
  HeroDamaged = 'hero_damaged',
  HeroHealed = 'hero_healed',
  HeroMoved = 'hero_moved',
  HeroShot = 'hero_shot',
  HitsUpdated = 'hits_updated',
  MilestoneReached = 'milestone_reached',
  ItemUnlocked = 'item_unlocked',
  WaveStart = 'wave_start',
  WaveEnd = 'wave_end',
  StageComplete = 'stage_complete',
  StageFailed = 'stage_failed',
  SaveLoaded = 'save_loaded',
  PlatformReady = 'platform_ready',
  CompanionSpawned = 'companion_spawned',
  CompanionExpired = 'companion_expired',
  CompanionAttack = 'companion_attack',
  GoldChanged = 'gold_changed',
  DiamondChanged = 'diamond_changed',

  HeroInvincibleStart = 'hero_invincible_start',
  HeroInvincibleEnd = 'hero_invincible_end',
  DamageNumber = 'damage_number',
  PickupSpawned = 'pickup_spawned',
  PickupCollected = 'pickup_collected',
  ChestSpawned = 'chest_spawned',
  ChestOpened = 'chest_opened',
  BulletCountChanged = 'bullet_count_changed',
  HeroLevelUp = 'hero_level_up',
  ScreenShake = 'screen_shake',
  HealEffect = 'heal_effect',
  ShieldChanged = 'shield_changed',
  HeroDeath = 'hero_death',
  Hitstop = 'hitstop',
  PauseGame = 'pause_game',
  ResumeGame = 'resume_game',
  SkillUsed = 'skill_used',
  SkillCooldownUpdated = 'skill_cd_updated',
  TimeSlowChanged = 'time_slow_changed',
  XPChanged = 'xp_changed',
  ComboUpdated = 'combo_updated',
  AchievementUnlocked = 'achievement_unlocked',
  EndlessModeStarted = 'endless_mode_started',
  EndlessWaveUpdated = 'endless_wave_updated',
  WeaponChanged = 'weapon_changed',
  WeaponAcquired = 'weapon_acquired',
}

type Handler = (...args: any[]) => void

export class EventBus {
  private handlers: Map<string, Handler[]> = new Map()

  on(event: string, handler: Handler): void {
    if (!this.handlers.has(event)) {
      this.handlers.set(event, [])
    }
    this.handlers.get(event)!.push(handler)
  }

  off(event: string, handler: Handler): void {
    const list = this.handlers.get(event)
    if (!list) return
    const idx = list.indexOf(handler)
    if (idx >= 0) list.splice(idx, 1)
  }

  emit(event: string, ...data: any[]): void {
    const list = this.handlers.get(event)
    if (!list) return
    for (const handler of list) {
      handler(...data)
    }
  }

  clear(): void {
    this.handlers.clear()
  }
}

export const eventBus = new EventBus()
