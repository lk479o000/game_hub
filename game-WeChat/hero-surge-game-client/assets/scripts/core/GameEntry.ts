import { _decorator, Component, Prefab, resources, Node, EventTouch, input, Input, find, director, tween, v3, Label, Color, Button, EventKeyboard, KeyCode } from 'cc'
import { GameLoop } from './GameLoop'
import { GameContext } from './GameContext'
import { SceneManager } from './SceneManager'
import { eventBus, GameEvent } from '../utils/EventBus'
import { SaveManager } from '../systems/SaveManager'
import { PoolManager } from './PoolManager'
import { DIFFICULTY_CONFIG, GAME_CONFIG } from '../../config/GameConfig'
import { ScreenShake } from '../effects/ScreenShake'
import { DamageNumber } from '../effects/DamageNumber'
import { HealNumber } from '../effects/HealNumber'
import { LevelUpEffect } from '../effects/LevelUpEffect'
import { WaveAnnouncement } from '../ui/WaveAnnouncement'
import { PauseMenu } from '../ui/PauseMenu'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { setDailySeed, clearDailySeed } from '../utils/SeededRandom'
import { createRandomEquipment } from '../../config/EquipmentConfig'
import { flashScreen } from '../effects/ScreenFlash'
import { StageConfigManager, STAGE_COUNT } from '../../config/StageConfig'
import { PickupItem } from '../effects/PickupItem'
import { createEffectNode, effectForElement } from '../effects/EffectVisuals'
import { AchievementToast } from '../ui/AchievementToast'
import { AchievementManager } from '../systems/AchievementManager'
import { MissionTracker } from '../systems/MissionTracker'
import { PlatformManager } from '../platform/PlatformManager'
import { MiniMap } from '../ui/MiniMap'
import { WaveShop } from '../ui/WaveShop'
import { EquipmentShopPanel } from '../ui/EquipmentShopPanel'
import { WeaponSelectPanel } from '../ui/WeaponSelectPanel'
import { I18n } from '../utils/I18n'
import { ArenaController } from '../arena/ArenaController'

const { ccclass } = _decorator

@ccclass('GameEntry')
export class GameEntry extends Component {
  private gameLoop: GameLoop | null = null

  private onTouchStart: (event: EventTouch) => void
  private onTouchMove: (event: EventTouch) => void
  private onTouchEnd: () => void
  private onKeyDown: (event: EventKeyboard) => void

  private deathTimer = 0
  private isDying = false
  private pendingRevive = false
  private reviveBtnNode: Node | null = null

  private arenaController: ArenaController | null = null

  private onHeroDeath = () => {
    if (this.isDying || SceneManager.isArenaMode) return
    this.isDying = true
    this.pendingRevive = true
    this.deathTimer = 5
    flashScreen(new Color(180, 20, 20, 180), 0.3, 0.5)
    const hero = find('Canvas/BattleRoot/Hero')
    if (hero) {
      GameContext.get().hero.animator.setState('death')
      tween(hero)
        .delay(2.5)
        .to(0.5, { scale: v3(0.1, 0.1, 1), angle: -15 })
        .start()
    }
    this.createReviveBtn()
  }

  private createReviveBtn() {
    this.destroyReviveBtn()
    const canvas = find('Canvas')
    if (!canvas) return
    const bg = PlaceholderFactory.createColoredNode('ReviveAdBtn', 200, 44, new Color(40, 60, 120, 220))
    bg.setParent(canvas)
    bg.setPosition(v3(0, -80, 20))
    bg.setScale(v3(0.8, 0.8, 1))
    const lbl = bg.addComponent(Label)
    lbl.fontSize = 20
    lbl.lineHeight = 28
    lbl.horizontalAlign = 1
    lbl.verticalAlign = 1
    lbl.color = new Color(255, 220, 80, 255)
    lbl.string = '观看广告复活 (5s)'
    const btn = bg.addComponent(Button)
    btn.node.on(Button.EventType.CLICK, this.onReviveClick)
    this.reviveBtnNode = bg
  }

  private destroyReviveBtn() {
    if (this.reviveBtnNode) {
      this.reviveBtnNode.destroy()
      this.reviveBtnNode = null
    }
  }

  private onReviveClick = () => {
    if (!this.pendingRevive) return
    this.pendingRevive = false
    this.destroyReviveBtn()
    const lbl = this.reviveBtnNode?.getComponent(Label)
    if (lbl) lbl.string = '广告加载中...'
    PlatformManager.getAdapter().showRewardAd((rewarded) => {
      if (rewarded) {
        this.reviveHero()
      } else {
        this.pendingRevive = false
        this.showAdFailed()
        this.proceedToDeath()
      }
    })
  }

  private reviveHero() {
    this.destroyReviveBtn()
    this.isDying = false
    this.deathTimer = 0
    this.pendingRevive = false
    const ctx = GameContext.get()
    ctx.hero.state.hp = Math.round(ctx.hero.state.maxHp * 0.5)
    ctx.hero.invincibleTimer = 3
    ctx.hero.animator.setState('idle')
    eventBus.emit(GameEvent.HeroInvincibleStart)
    eventBus.emit(GameEvent.HpChanged, ctx.hero.state.hp)
    const hero = find('Canvas/BattleRoot/Hero')
    if (hero) {
      tween(hero).stop()
      hero.setScale(v3(1, 1, 1))
      hero.angle = 0
    }
    flashScreen(new Color(50, 200, 50, 120), 0.2, 0.3)
    this.showToast('已复活！')
  }

  private showToast(message: string) {
    const canvas = find('Canvas')
    if (!canvas) return
    const node = new Node('Toast')
    node.setParent(canvas)
    node.setPosition(v3(0, 40, 30))
    const lbl = node.addComponent(Label)
    lbl.string = message
    lbl.fontSize = 24
    lbl.lineHeight = 32
    lbl.horizontalAlign = 1
    lbl.verticalAlign = 1
    lbl.color = new Color(255, 255, 255, 255)
    tween(node)
      .delay(0.5)
      .to(0.8, { position: v3(0, 100, 30), scale: v3(0.5, 0.5, 1) })
      .call(() => node.destroy())
      .start()
  }

  private showAdFailed() {
    const canvas = find('Canvas')
    if (!canvas) return
    const node = new Node('AdFailTip')
    node.setParent(canvas)
    node.setPosition(v3(0, 40, 30))
    const lbl = node.addComponent(Label)
    lbl.string = '广告未完成，无法复活'
    lbl.fontSize = 22
    lbl.lineHeight = 28
    lbl.horizontalAlign = 1
    lbl.verticalAlign = 1
    lbl.color = new Color(255, 120, 120, 255)
    tween(node)
      .delay(1.2)
      .to(0.5, { scale: v3(0.3, 0.3, 1) })
      .call(() => node.destroy())
      .start()
  }

  private proceedToDeath() {
    this.pendingRevive = false
    this.destroyReviveBtn()
    const hero = find('Canvas/BattleRoot/Hero')
    if (hero) {
      tween(hero)
        .delay(0.3)
        .to(0.5, { scale: v3(0.1, 0.1, 1), angle: -15 })
        .start()
    }
  }
  private endlessEntryShown = false

  private onStageComplete = (stage: number, rewards: any) => {
    clearDailySeed()
    const ctx = GameContext.get()
    const save = SaveManager.get()
    const runState = SceneManager.runState
    const maxStageReached = save?.maxStage ?? stage
    const accumGold = rewards.gold + (runState?.accumulatedGold ?? 0)
    const accumDia = rewards.diamond + (runState?.accumulatedDiamond ?? 0)
    SceneManager.lastResult = {
      win: true, stage, gold: accumGold, diamond: accumDia,
      kills: ctx.hero.state.stageKills, hits: ctx.hit.getTotalStageHits(),
      maxStageReached, elapsedTime: ctx.stage.getElapsedTime(),
      difficulty: SceneManager.currentDifficulty,
      collectedItems: ctx.hero.state.collectedItems.slice(),
    }
    if (save) {
      SaveManager.updateGold(accumGold)
      SaveManager.updateDiamond(accumDia)
      save.totalKills += ctx.hero.state.stageKills
      SaveManager.updateBestCombo(ctx.hit.getTotalStageHits())
      SaveManager.addPlayTime(ctx.stage.getElapsedTime())
      if (stage >= save.maxStage) {
        save.maxStage = stage + 1
      }
      SaveManager.save()
    }
    this.achievementManager.checkAll()
    flashScreen(new Color(255, 255, 200, 60), 0.1, 0.3)

    if (SceneManager.isEndlessMode) {
      if (SceneManager.lastResult) {
        SceneManager.lastResult.endlessWaves = SceneManager.endlessWave
      }
      SceneManager.isEndlessMode = false
      SceneManager.runState = null
      SceneManager.goResult()
      return
    }

    const nextStageNum = stage + 1
    if (nextStageNum <= STAGE_COUNT) {
      const heroState = ctx.hero.saveRunState()
      const skillKeys = ctx.skills.getUnlockedKeys()
      const prevCleared = SceneManager.runState?.stagesCleared ?? 0
      SceneManager.runState = {
        ...heroState,
        unlockedSkills: skillKeys,
        accumulatedGold: accumGold,
        accumulatedDiamond: accumDia,
        stagesCleared: prevCleared + 1,
      }
      SceneManager.currentStage = nextStageNum
      director.loadScene('Game')
      return
    }

    SceneManager.isEndlessMode = true
    SceneManager.endlessWave = 0
    this.endlessEntryShown = false
    ctx.spawn.enterEndlessMode()
    eventBus.emit(GameEvent.EndlessModeStarted)
    const canvas = find('Canvas')
    if (canvas) {
      const labelNode = new Node('StageClearLabel')
      labelNode.setParent(canvas)
      labelNode.setPosition(v3(0, 0, 0))
      labelNode.setScale(v3(0.3, 0.3, 1))
      const label = labelNode.addComponent(Label)
      label.string = I18n.t('endless_mode')
      label.fontSize = 52
      label.lineHeight = 64
      label.color = new Color(255, 215, 0, 255)
      label.horizontalAlign = 1
      label.verticalAlign = 1

      tween(labelNode)
        .to(0.4, { scale: v3(1.1, 1.1, 1) }, { easing: 'backOut' })
        .to(0.15, { scale: v3(1, 1, 1) })
        .delay(1.5)
        .to(0.3, { scale: v3(0.1, 0.1, 1) })
        .call(() => { labelNode.destroy(); this.endlessEntryShown = true })
        .start()
    } else {
      this.endlessEntryShown = true
    }
  }

  private onHeroShot = () => {
    const hero = find('Canvas/BattleRoot/Hero')
    if (!hero) return
    tween(hero)
      .to(0.04, { scale: v3(1.15, 1.15, 1) })
      .to(0.04, { scale: v3(1, 1, 1) })
      .start()
  }

  private onCompanionSpawned = (companion: any) => {
    GameContext.get().companion.spawnVisual(companion)
  }

  private onCompanionExpired = () => {
    GameContext.get().companion.removeVisual()
  }

  private onWaveStart = (wave: number, total: number) => {
    if (wave === total) {
      GameContext.get().audio.playSfx('boss_warn')
      const ctx = GameContext.get()
      const stage = ctx.stage.getCurrentStage()
      ctx.audio.playBgm(`bgm_boss_${stage}`)
    }
  }
  private onHeroDamagedSfx = () => GameContext.get().audio.playSfx('hit')
  private onItemUnlockedSfx = () => GameContext.get().audio.playSfx('item')
  private onEnemyKilledSfx = () => {
    GameContext.get().audio.playSfx('kill')
    this.achievementManager.checkAll()
  }
  private onHeroLevelUpSfx = () => GameContext.get().audio.playSfx('levelup')
  private onHeroShotSfx = () => GameContext.get().audio.playSfx('shoot')
  private onComboUpdated = (combo: number) => {
    if (combo >= 50 || combo >= 100 || combo >= 200) this.achievementManager.checkAll()
    for (const step of [10, 20, 30, 50, 100, 200]) {
      if (combo > 0 && combo % step === 0 && combo >= step) {
        eventBus.emit(GameEvent.DamageNumber, I18n.t('combo_label', step), { x: 0, y: 140 })
      }
    }
  }
  private onEnemyHit = (enemy: any) => {
    const pos = enemy.node?.position
    if (!pos) return
    const ctx = GameContext.get()
    const elem = ctx.hero.state?.bulletElement ?? 'none'
    const spark = createEffectNode(effectForElement(elem), 8)
    const parent = enemy.node.parent ?? find('Canvas/BattleRoot')
    if (parent) spark.setParent(parent)
    spark.setPosition(v3(pos.x, pos.y, 0))
    tween(spark).delay(0.05).to(0.15, { scale: v3(0.2, 0.2, 1) }).call(() => spark.destroy()).start()
  }
  private onPickupCollected = (type: string, value: number, pos: { x: number; y: number }) => {
    const labels: Record<string, string> = { gold: I18n.t('pickup_gold', value), diamond: I18n.t('pickup_diamond', value), heal: I18n.t('pickup_heal', value), chest: I18n.t('pickup_chest') }
    const label = labels[type] ?? ''
    if (label) eventBus.emit(GameEvent.DamageNumber, label, { x: pos.x + 20, y: pos.y + 30 })
    if (type === 'gold') {
      GameContext.get().hero.state.runGold += value
      eventBus.emit(GameEvent.GoldChanged, GameContext.get().hero.state.runGold)
    }
    if (type === 'chest') {
      if (Math.random() < 0.3) {
        const eq = createRandomEquipment()
        SaveManager.get()?.equipmentInventory.push(eq)
        eventBus.emit(GameEvent.DamageNumber, '装备+' + eq.label, { x: pos.x, y: pos.y + 50 })
      }
    }
  }
  private onSkillUsed = (key: string) => {
    const names: Record<string, string> = { shield: I18n.t('skill_shield'), time_slow: I18n.t('skill_time_slow'), ultimate: I18n.t('skill_ultimate') }
    const ctx = GameContext.get()
    eventBus.emit(GameEvent.DamageNumber, names[key] ?? key, { x: ctx.hero.state.position.x, y: ctx.hero.state.position.y + 60 })
    flashScreen(new Color(255, 255, 255, 30), 0.05, 0.1)
  }

  private onShieldChanged = (count: number) => {
    const show = count > 0
    if (this.shieldBubble && this.shieldBubble.active !== show) this.shieldBubble.active = show
    if (this.shieldRim && this.shieldRim.active !== show) this.shieldRim.active = show
  }

  private bindSfxEvents() {
    eventBus.on(GameEvent.WaveStart, this.onWaveStart)
    eventBus.on(GameEvent.HeroDamaged, this.onHeroDamagedSfx)
    eventBus.on(GameEvent.ItemUnlocked, this.onItemUnlockedSfx)
    eventBus.on(GameEvent.EnemyKilled, this.onEnemyKilledSfx)
    eventBus.on(GameEvent.HeroLevelUp, this.onHeroLevelUpSfx)
    eventBus.on(GameEvent.HeroShot, this.onHeroShotSfx)
    eventBus.on(GameEvent.ComboUpdated, this.onComboUpdated)
    eventBus.on(GameEvent.EnemyHit, this.onEnemyHit)
    eventBus.on(GameEvent.PickupCollected, this.onPickupCollected)
    eventBus.on(GameEvent.SkillUsed, this.onSkillUsed)
  }

  private unbindSfxEvents() {
    eventBus.off(GameEvent.WaveStart, this.onWaveStart)
    eventBus.off(GameEvent.HeroDamaged, this.onHeroDamagedSfx)
    eventBus.off(GameEvent.ItemUnlocked, this.onItemUnlockedSfx)
    eventBus.off(GameEvent.EnemyKilled, this.onEnemyKilledSfx)
    eventBus.off(GameEvent.HeroLevelUp, this.onHeroLevelUpSfx)
    eventBus.off(GameEvent.HeroShot, this.onHeroShotSfx)
    eventBus.off(GameEvent.ComboUpdated, this.onComboUpdated)
    eventBus.off(GameEvent.EnemyHit, this.onEnemyHit)
    eventBus.off(GameEvent.PickupCollected, this.onPickupCollected)
    eventBus.off(GameEvent.SkillUsed, this.onSkillUsed)
  }

  private onStageFailed = (stage: number, rewards: any) => {
    const ctx = GameContext.get()
    const save = SaveManager.get()
    const runState = SceneManager.runState
    const accumGold = (runState?.accumulatedGold ?? 0) + rewards.gold
    const accumDia = (runState?.accumulatedDiamond ?? 0) + rewards.diamond
    SceneManager.lastResult = {
      win: false, stage, gold: accumGold, diamond: accumDia,
      kills: ctx.hero.state.stageKills, hits: ctx.hit.getTotalStageHits(),
      maxStageReached: save?.maxStage ?? stage,
      elapsedTime: ctx.stage.getElapsedTime(),
      difficulty: SceneManager.currentDifficulty,
      collectedItems: ctx.hero.state.collectedItems.slice(),
    }
    if (save) {
      SaveManager.updateGold(accumGold)
      SaveManager.updateDiamond(accumDia)
      save.totalKills += ctx.hero.state.stageKills
      SaveManager.updateBestCombo(ctx.hit.getTotalStageHits())
      SaveManager.addPlayTime(ctx.stage.getElapsedTime())
      SaveManager.save()
    }
    this.achievementManager.checkAll()
    SceneManager.runState = null
    flashScreen(new Color(80, 10, 10, 180), 0.15, 0.6)
    const canvas = find('Canvas')
    if (canvas) {
      const labelNode = new Node('GameOverLabel')
      labelNode.setParent(canvas)
      labelNode.setPosition(v3(0, 40, 0))
      labelNode.setScale(v3(0.5, 0.5, 1))
      const label = labelNode.addComponent(Label)
      label.string = I18n.t('game_over')
      label.fontSize = 52
      label.lineHeight = 64
      label.color = new Color(255, 80, 80, 255)
      label.horizontalAlign = 1
      label.verticalAlign = 1
      tween(labelNode)
        .delay(0.3)
        .to(0.3, { scale: v3(1.1, 1.1, 1) })
        .delay(0.5)
        .to(0.2, { scale: v3(0.1, 0.1, 1) })
        .call(() => {
          labelNode.destroy()
          SceneManager.goResult()
        })
        .start()
    } else {
      SceneManager.goResult()
    }
  }

  constructor() {
    super()
    const ctx = GameContext.get()
    this.onTouchStart = (event: EventTouch) => ctx.input.onTouchStart(event.getLocation().x)
    this.onTouchMove = (event: EventTouch) => ctx.input.onTouchMove(event.getLocation().x)
    this.onTouchEnd = () => ctx.input.onTouchEnd()
    this.onKeyDown = (event: EventKeyboard) => {
      if (event.key === KeyCode.DIGIT_1) {
        ctx.skills.useSkill('ultimate')
      } else if (event.key === KeyCode.DIGIT_2) {
        ctx.skills.useSkill('shield')
      } else if (event.key === KeyCode.DIGIT_3) {
        ctx.skills.useSkill('time_slow')
      } else if (event.key === KeyCode.KEY_F1) {
        ctx.hero.heal(100)
        ctx.hero.state.shieldCount = 10
        eventBus.emit(GameEvent.ShieldChanged, 10)
      } else if (event.key === KeyCode.KEY_F2) {
        ctx.hit.recordHit(1000)
      } else if (event.key === KeyCode.KEY_F3) {
        SaveManager.updateGold(10000)
        eventBus.emit(GameEvent.GoldChanged, SaveManager.get()?.gold ?? 0)
      }
    }
  }

  onLoad() {
    SaveManager.initialize()
    GameContext.get().talent.initialize()
    this.initPools()
    eventBus.on(GameEvent.StageComplete, this.onStageComplete)
    eventBus.on(GameEvent.StageFailed, this.onStageFailed)
    eventBus.on(GameEvent.HeroShot, this.onHeroShot)
    eventBus.on(GameEvent.CompanionSpawned, this.onCompanionSpawned)
    eventBus.on(GameEvent.CompanionExpired, this.onCompanionExpired)
    eventBus.on(GameEvent.HeroDeath, this.onHeroDeath)
  }

  start() {
    this.bindNodes()
    GameContext.get().talent.applyEffects(GameContext.get().hero.state)
    this.gameLoop = new GameLoop()
    this.initInput()
    this.initPause()
    const ctx = GameContext.get()
    ctx.audio.init(this.node)
    const save = SaveManager.get()
    if (save) {
      ctx.audio.setBgmVolume(save.bgmVolume)
      ctx.audio.setSfxVolume(save.sfxVolume)
      ctx.audio.setBgmEnabled(save.bgmEnabled)
      ctx.audio.setSfxEnabled(save.sfxEnabled)
    }
    ctx.audio.playBgm(StageConfigManager.get(SceneManager.currentStage)?.bgmKey ?? 'bgm_forest')
    this.bindSfxEvents()
    this.missionTracker.start()

    if (SceneManager.isArenaMode) {
      const arenaCanvas = find('Canvas')
      if (arenaCanvas) {
        this.arenaController = new ArenaController()
        this.arenaController.setup(arenaCanvas)
      }
      return
    }

    const canvas = find('Canvas')
    if (canvas && !SceneManager.runState && !(save?.tutorialShown)) {
      const tutBg = PlaceholderFactory.createColoredNode('tutorial_overlay', 450, 700, new Color(0, 0, 0, 160))
      tutBg.setParent(canvas)
      tutBg.setPosition(v3(0, 0, 100))
      const tutPanel = PlaceholderFactory.createColoredNode('tutorial_panel', 320, 300, new Color(10, 10, 30, 230))
      tutPanel.setParent(tutBg)
      tutPanel.setPosition(v3(0, 0, 1))
      const tutLines = [
        I18n.t('tutorial_title'),
        '',
        I18n.t('tutorial_move'),
        I18n.t('tutorial_auto'),
        '',
        I18n.t('tutorial_skills'),
        I18n.t('tutorial_skill_1'),
        I18n.t('tutorial_skill_2'),
        I18n.t('tutorial_skill_3'),
        '',
        I18n.t('tutorial_pickup'),
        I18n.t('tutorial_milestone'),
        '',
      ]
      let ty = 120
      for (const line of tutLines) {
        const n = new Node('tut_line')
        n.setParent(tutPanel)
        n.setPosition(v3(0, ty, 1))
        const l = n.addComponent(Label)
        l.fontSize = line.length > 10 ? 14 : 18
        l.lineHeight = 22
        l.horizontalAlign = 1
        l.color = line === I18n.t('tutorial_title') ? new Color(255, 215, 0, 255) : new Color(200, 200, 220, 255)
        l.string = line
        ty -= 22
      }
      const okBg = PlaceholderFactory.createColoredNode('tut_ok', 120, 36, new Color(60, 140, 60, 230))
      okBg.setParent(tutPanel)
      okBg.setPosition(v3(0, -110, 1))
      const okBtn = okBg.addComponent(Button)
      const okLbl = okBg.addComponent(Label)
      okLbl.fontSize = 16
      okLbl.lineHeight = 22
      okLbl.horizontalAlign = 1
      okLbl.verticalAlign = 1
      okLbl.color = new Color(255, 255, 255, 255)
      okLbl.string = I18n.t('tutorial_ok')
      okBtn.node.on(Button.EventType.CLICK, () => {
        tutBg.destroy()
        if (save) { save.tutorialShown = true; SaveManager.save() }
      })
    }
    if (canvas) {
      const showBanner = (text: string, color: Color) => {
        const node = new Node('StageBanner')
        node.setParent(canvas)
        node.setPosition(v3(0, 0, 10))
        node.setScale(v3(0.3, 0.3, 1))
        const lbl = node.addComponent(Label)
        lbl.string = text
        lbl.fontSize = 60
        lbl.lineHeight = 80
        lbl.color = color
        lbl.horizontalAlign = 1
        lbl.verticalAlign = 1
        tween(node)
          .to(0.5, { scale: v3(1.2, 1.2, 1) }, { easing: 'backOut' })
          .delay(1)
          .to(0.3, { scale: v3(0.1, 0.1, 1) })
          .call(() => node.destroy())
          .start()
      }
      if (SceneManager.runState) {
        showBanner(I18n.t('stage_label', SceneManager.currentStage), new Color(255, 215, 0, 255))
      }
      if (SceneManager.currentStage >= 6) {
        showBanner(I18n.t('final_battle'), new Color(255, 200, 50, 255))
      }
    }
    const runState = SceneManager.runState
    if (runState) {
      this.scheduleOnce(() => {
        this.gameLoop?.continueStage(SceneManager.currentStage, SceneManager.currentDifficulty)
        ctx.hit.reset()
        ctx.hero.loadRunState(runState)
        ctx.skills.loadUnlockedKeys(runState.unlockedSkills)
        ctx.hero.state.stageKills = 0
        ctx.hero.state.currentHits = 0
        eventBus.emit(GameEvent.HeroDamaged, ctx.hero.state.hp)
        eventBus.emit(GameEvent.ShieldChanged, ctx.hero.state.shieldCount)
        eventBus.emit(GameEvent.HitsUpdated, 0)
        eventBus.emit(GameEvent.XPChanged, ctx.hero.state.runLevel, ctx.hero.state.runXp, ctx.hero.state.runXpToNext)
        eventBus.emit(GameEvent.BulletCountChanged, ctx.hero.state.bulletCount)
      }, 1)
    } else {
      if (SceneManager.isDailyChallenge) {
        setDailySeed(SceneManager.dailySeed)
      }
      this.scheduleOnce(() => this.gameLoop?.startStage(SceneManager.currentStage, SceneManager.currentDifficulty), 1)
    }
    PlatformManager.applySafeAreaToCanvas(canvas)
    if (canvas) {
      const mmNode = new Node('MiniMap')
      mmNode.setParent(canvas)
      mmNode.setPosition(v3(-GAME_CONFIG.DESIGN_WIDTH / 2 + 70, -GAME_CONFIG.DESIGN_HEIGHT / 2 + 100, 50))
      mmNode.addComponent(MiniMap)
      const wsNode = new Node('WaveShop')
      wsNode.setParent(canvas)
      wsNode.addComponent(WaveShop)
      const wpNode = new Node('WeaponSelect')
      wpNode.setParent(canvas)
      wpNode.addComponent(WeaponSelectPanel)
    }
    eventBus.emit(GameEvent.PlatformReady)
  }

  update(dt: number) {
    if (SceneManager.isArenaMode) {
      this.arenaController?.update(dt)
      GameContext.get().input.handle(dt)
      return
    }

    if (this.isDying) {
      this.deathTimer -= dt
      if (this.pendingRevive && this.reviveBtnNode) {
        const secs = Math.ceil(this.deathTimer)
        const lbl = this.reviveBtnNode.getComponent(Label)
        if (lbl) lbl.string = `观看广告复活 (${secs}s)`
        this.reviveBtnNode.setScale(v3(0.8 + Math.max(0, secs - 2) * 0.05, 0.8 + Math.max(0, secs - 2) * 0.05, 1))
      }
      GameContext.get().hero.animator.update(dt)
      GameContext.get().input.handle(dt)
      GameContext.get().enemies.update(dt)
      GameContext.get().pickups.update(dt)
      if (this.deathTimer <= 0) {
        this.isDying = false
        this.pendingRevive = false
        this.destroyReviveBtn()
        this.onStageFailed(SceneManager.currentStage, { gold: 0, diamond: 0 })
      }
      return
    }
    this.gameLoop?.update(dt)
    this.updateElementalAura()
  }

  private initPause() {
    const canvas = find('Canvas')
    if (canvas) {
      canvas.addComponent(PauseMenu)
      const pauseBtn = PlaceholderFactory.createColoredNode('pause_btn', 36, 36, new Color(60, 60, 80, 200))
      pauseBtn.setParent(canvas)
      pauseBtn.setPosition(v3(220, 280, 50))
      const btn = pauseBtn.addComponent(Button)
      const lbl = pauseBtn.addComponent(Label)
      lbl.fontSize = 18
      lbl.lineHeight = 26
      lbl.horizontalAlign = 1
      lbl.verticalAlign = 1
      lbl.color = new Color(255, 255, 255, 255)
      lbl.string = I18n.t('pause_btn')
      btn.node.on(Button.EventType.CLICK, () => {
        canvas.getComponent(PauseMenu)?.show()
      })

      const esBtn = PlaceholderFactory.createColoredNode('equip_shop_btn', 36, 36, new Color(80, 60, 120, 200))
      esBtn.setParent(canvas)
      esBtn.setPosition(v3(170, 280, 50))
      const esLbl = esBtn.addComponent(Label)
      esLbl.fontSize = 12
      esLbl.lineHeight = 16
      esLbl.horizontalAlign = 1
      esLbl.verticalAlign = 1
      esLbl.color = new Color(255, 255, 255, 255)
      esLbl.string = '装备'
      esBtn.addComponent(Button).node.on(Button.EventType.CLICK, () => {
        const panel = canvas.getComponent(EquipmentShopPanel) ?? canvas.addComponent(EquipmentShopPanel)
        panel.show()
      })
    }
  }

  private bindNodes() {
    const battleRoot = find('Canvas/BattleRoot')
    if (!battleRoot) { console.warn('BattleRoot not found in scene'); return }
    GameContext.get().bindBattleRoot(battleRoot)

    const heroNode = battleRoot.getChildByName('Hero')
    if (!heroNode) { console.warn('Hero not found under BattleRoot'); return }
    GameContext.get().bindHeroNode(heroNode)

    const pickupRoot = new Node('PickupRoot')
    battleRoot.addChild(pickupRoot)
    GameContext.get().pickups.setRootNode(pickupRoot)
    GameContext.get().collision.setEffectRoot(pickupRoot)

    const bgNode = find('Canvas/Camera/Background')
    if (bgNode) {
      GameContext.get().bg.bindNode(bgNode)
    }

    const companionRoot = new Node('CompanionRoot')
    battleRoot.addChild(companionRoot)
    GameContext.get().companion.init(companionRoot, heroNode)
    GameContext.get().summons.init(heroNode, GameContext.get().enemies)

    const camera = find('Canvas/Camera')
    if (camera && !camera.getComponent(ScreenShake)) {
      camera.addComponent(ScreenShake)
    }

    const canvas = find('Canvas')
    if (canvas) {
      if (!canvas.getComponent(DamageNumber)) canvas.addComponent(DamageNumber)
      if (!canvas.getComponent(HealNumber)) canvas.addComponent(HealNumber)
      if (!canvas.getComponent(WaveAnnouncement)) canvas.addComponent(WaveAnnouncement)
      if (!canvas.getComponent(AchievementToast)) canvas.addComponent(AchievementToast)
    }

    const hero = find('Canvas/BattleRoot/Hero')
    if (hero && !hero.getComponent(LevelUpEffect)) {
      hero.addComponent(LevelUpEffect)
    }

    this.initShieldVisual(heroNode)
    this.initElementalAura(heroNode)
  }

  private shieldBubble: Node | null = null
  private shieldRim: Node | null = null
  private elementAura: Node | null = null
  private achievementManager = new AchievementManager()
  private missionTracker = new MissionTracker()

  private initShieldVisual(heroNode: Node) {
    const bubble = PlaceholderFactory.createColoredNode('shield_bubble', 60, 60, new Color(80, 180, 255, 60))
    bubble.setParent(heroNode)
    bubble.setPosition(v3(0, 0, 5))
    bubble.active = false
    this.shieldBubble = bubble

    const rim = PlaceholderFactory.createColoredNode('shield_rim', 66, 66, new Color(80, 180, 255, 120))
    rim.setParent(heroNode)
    rim.setPosition(v3(0, 0, 4))
    rim.active = false
    this.shieldRim = rim

    eventBus.on(GameEvent.ShieldChanged, this.onShieldChanged)
  }

  private ELEMENT_AURA_COLORS: Record<string, Color> = {
    fire:   new Color(255, 120, 60, 30),
    ice:    new Color(120, 200, 255, 30),
    shadow: new Color(180, 80, 220, 30),
    thunder:new Color(255, 255, 120, 30),
    water:  new Color(80, 180, 255, 30),
    light:  new Color(255, 255, 220, 30),
  }

  private currentElement: string = 'none'

  private initElementalAura(heroNode: Node) {
    const aura = PlaceholderFactory.createColoredNode('element_aura', 80, 80, new Color(255, 255, 255, 0))
    aura.setParent(heroNode)
    aura.setPosition(v3(0, 0, -1))
    aura.active = false
    this.elementAura = aura
  }

  private updateElementalAura() {
    if (!this.elementAura) return
    const elem = GameContext.get().hero.state.bulletElement
    if (elem === this.currentElement) return
    this.currentElement = elem
    const color = this.ELEMENT_AURA_COLORS[elem]
    if (color) {
      this.elementAura.active = true
      const sprite = this.elementAura.getComponent(Sprite)
      if (sprite) sprite.color = color
    } else {
      this.elementAura.active = false
    }
  }

  private initPools() {
    resources.load('prefabs/Bullet', Prefab, (err, prefab) => {
      if (err) { console.error(err); return }
      PoolManager.getInstance().register('bullet', prefab, 20)
    })
    resources.load('prefabs/Enemy', Prefab, (err, prefab) => {
      if (err) { console.error(err); return }
      PoolManager.getInstance().register('enemy', prefab, 10)
    })
  }

  private initInput() {
    input.on(Input.EventType.TOUCH_START, this.onTouchStart, this)
    input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this)
    input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this)
    input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this)
  }

  onDestroy() {
    eventBus.off(GameEvent.StageComplete, this.onStageComplete)
    eventBus.off(GameEvent.StageFailed, this.onStageFailed)
    eventBus.off(GameEvent.HeroShot, this.onHeroShot)
    eventBus.off(GameEvent.CompanionSpawned, this.onCompanionSpawned)
    eventBus.off(GameEvent.CompanionExpired, this.onCompanionExpired)
    eventBus.off(GameEvent.HeroDeath, this.onHeroDeath)
    eventBus.off(GameEvent.ShieldChanged, this.onShieldChanged)
    this.unbindSfxEvents()
    input.off(Input.EventType.TOUCH_START, this.onTouchStart, this)
    input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this)
    input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this)
    input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this)
    this.gameLoop?.destroy()
    this.gameLoop = null
    this.arenaController?.cleanup()
    this.arenaController = null
    this.missionTracker.stop()
    eventBus.clear()
    GameContext.reset()
  }
}
