import { _decorator, Component, Label, ProgressBar, Sprite, Node, Color, tween, Tween, v3, Button } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'
import { MilestoneConfig } from '../../config/MilestoneConfig'
import { GameContext } from '../core/GameContext'
import { HeroConfig } from '../../config/HeroConfig'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { StageConfigManager } from '../../config/StageConfig'
import { SceneManager } from '../core/SceneManager'
import { DIFFICULTY_CONFIG } from '../../config/GameConfig'
import { I18n } from '../utils/I18n'

const { ccclass } = _decorator

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

@ccclass('HUD')
export class HUD extends Component {
  private hpLabel: Label | null = null
  private hpBar: ProgressBar | null = null
  private hitBar: ProgressBar | null = null
  private hitLabel: Label | null = null
  private goldLabel: Label | null = null
  private diamondLabel: Label | null = null
  private waveLabel: Label | null = null
  private shieldLabel: Label | null = null
  private bulletLabel: Label | null = null
  private timerLabel: Label | null = null
  private buffLabels: Label[] = []
  private skillNodes: { key: string; bg: Node; label: Label; cdLabel: Label }[] = []
  private xpBar: ProgressBar | null = null
  private levelLabel: Label | null = null
  private timeSlowLabel: Label | null = null
  private timeSlowOverlay: Node | null = null
  private timeSlowActive = false
  private bossHpBar: ProgressBar | null = null
  private bossHpLabel: Label | null = null
  private bossNameLabel: Label | null = null
  private bossNode: Node | null = null
  private bossIndicator: Node | null = null
  private bossIndicatorLabel: Label | null = null
  private currentWaveTotal = 0
  private nextMilestoneLabel: Label | null = null
  private elementLabel: Label | null = null
  private lastElement = ''
  private statsPanel: Node | null = null
  private statsBtn: Node | null = null
  private statsVisible = false
  private statsLabel: Label | null = null
  private weaponSlotLabels: Label[] = []
  private weaponSlotNodes: Node[] = []
  private hpNormalColor = new Color(80, 220, 80, 255)

  onLoad() {
    // 旧版场景里遗留了一套静态 HUD 节点，隐藏它们避免与脚本生成的 HUD 重叠
    const parent = this.node.parent
    if (parent) {
      for (const name of ['hpLabel', 'hpBar', 'hitBar', 'hitLabel', 'goldLabel', 'diamondLabel', 'waveLabel']) {
        const legacy = parent.getChildByName(name)
        if (legacy) legacy.active = false
      }
    }
    eventBus.on(GameEvent.HitsUpdated, this.onHitsUpdated)
    eventBus.on(GameEvent.HeroDamaged, this.onHeroDamaged)
    eventBus.on(GameEvent.HeroHealed, this.onHeroHealed)
    eventBus.on(GameEvent.GoldChanged, this.onGoldChanged)
    eventBus.on(GameEvent.DiamondChanged, this.onDiamondChanged)
    eventBus.on(GameEvent.WaveStart, this.onWaveStart)
    eventBus.on(GameEvent.ShieldChanged, this.onShieldChanged)
    eventBus.on(GameEvent.HeroInvincibleStart, this.onInvincibleStart)
    eventBus.on(GameEvent.HeroInvincibleEnd, this.onInvincibleEnd)
    eventBus.on(GameEvent.BulletCountChanged, this.onBulletCountChanged)
    eventBus.on(GameEvent.SkillCooldownUpdated, this.onSkillCooldownUpdated)
    eventBus.on(GameEvent.TimeSlowChanged, this.onTimeSlowChanged)
    eventBus.on(GameEvent.XPChanged, this.onXPChanged)
    eventBus.on(GameEvent.EndlessWaveUpdated, this.onEndlessWaveUpdated)
    eventBus.on(GameEvent.EndlessModeStarted, this.onEndlessModeStarted)
    eventBus.on(GameEvent.WeaponChanged, this.onWeaponChanged)
    this.createDisplay()
  }

  private createDisplay() {
    const stage = StageConfigManager.get(GameContext.get().stage.getCurrentStage())

    // 顶部 / 底部信息条：提升战斗背景上的文字对比度
    const headerBg = PlaceholderFactory.createColoredNode('hud_header_bg', 750, 92, new Color(5, 8, 20, 120))
    headerBg.setParent(this.node)
    headerBg.setPosition(v3(0, 306, 0))
    const footerBg = PlaceholderFactory.createColoredNode('hud_footer_bg', 750, 84, new Color(5, 8, 20, 100))
    footerBg.setParent(this.node)
    footerBg.setPosition(v3(0, -270, 0))

    const diffNode = new Node('DifficultyLabel')
    diffNode.setParent(this.node)
    diffNode.setPosition(v3(0, 336, 0))
    const diffLbl = diffNode.addComponent(Label)
    diffLbl.fontSize = 11
    diffLbl.lineHeight = 15
    diffLbl.horizontalAlign = 1
    const diffCfg = DIFFICULTY_CONFIG[SceneManager.currentDifficulty]
    diffLbl.color = new Color(diffCfg.color.r, diffCfg.color.g, diffCfg.color.b, 200)
    diffLbl.string = `[${diffCfg.label}]`

    const timerNode = new Node('TimerLabel')
    timerNode.setParent(this.node)
    timerNode.setPosition(v3(0, 310, 0))
    const timerLbl = timerNode.addComponent(Label)
    timerLbl.fontSize = 16
    timerLbl.lineHeight = 22
    timerLbl.color = new Color(200, 200, 200, 200)
    timerLbl.horizontalAlign = 1
    timerLbl.string = '00:00'
    this.timerLabel = timerLbl

    const waveNode = new Node('WaveLabel')
    waveNode.setParent(this.node)
    waveNode.setPosition(v3(0, 286, 0))
    const waveLbl = waveNode.addComponent(Label)
    waveLbl.fontSize = 14
    waveLbl.lineHeight = 20
    waveLbl.color = new Color(180, 180, 180, 200)
    waveLbl.horizontalAlign = 1
    waveLbl.string = stage ? `第 1/${stage.totalWaves} 波` : '第 1 波'
    this.waveLabel = waveLbl

    const hitNode = new Node('HitCountLabel')
    hitNode.setParent(this.node)
    hitNode.setPosition(v3(240, 336, 0))
    const hitLbl = hitNode.addComponent(Label)
    hitLbl.fontSize = 18
    hitLbl.lineHeight = 26
    hitLbl.color = new Color(255, 255, 255, 255)
    hitLbl.string = '0 击'
    this.hitLabel = hitLbl

    this.createBulletLabel()
    this.createElementIndicator()
    this.createGoldDisplay()
    this.createShieldDisplay()
    this.createXpBar()
    this.createHpBar()
    this.createHitProgressBar()
    this.createSkillDisplay()
    this.createBossHpBar()
    this.createTimeSlowIndicator()
    this.createStatsPanel()
    this.createWeaponDisplay()
    this.updateSkillDisplay()
    this.onHeroHealed(GameContext.get().hero.state.hp)
  }

  private createStatsPanel() {
    const btn = PlaceholderFactory.createColoredNode('stats_btn', 50, 22, new Color(40, 50, 70, 200))
    btn.setParent(this.node)
    // 属性按钮从左上角挪到右侧，给左上角的小地图腾位置，且避开命中进度条
    btn.setPosition(v3(330, 178, 60))
    const btnLbl = btn.addComponent(Label)
    btnLbl.fontSize = 12
    btnLbl.lineHeight = 16
    btnLbl.horizontalAlign = 1
    btnLbl.verticalAlign = 1
    btnLbl.color = new Color(180, 200, 220, 255)
    btnLbl.string = I18n.t('pause_stats')
    const btnComp = btn.addComponent(Button)
    btnComp.node.on(Button.EventType.CLICK, () => this.toggleStatsPanel())
    this.statsBtn = btn

    const panel = PlaceholderFactory.createColoredNode('stats_panel', 200, 160, new Color(10, 10, 30, 220))
    panel.setParent(this.node)
    panel.setPosition(v3(100, 100, 60))
    panel.active = false
    const lbl = panel.addComponent(Label)
    lbl.fontSize = 11
    lbl.lineHeight = 16
    lbl.horizontalAlign = 0
    lbl.verticalAlign = 0
    lbl.color = new Color(180, 200, 220, 255)
    lbl.string = ''
    this.statsLabel = lbl
    this.statsPanel = panel
  }

  private toggleStatsPanel() {
    if (!this.statsPanel) return
    this.statsVisible = !this.statsVisible
    this.statsPanel.active = this.statsVisible
    if (this.statsVisible) this.updateStatsPanel()
  }

  private updateStatsPanel() {
    if (!this.statsVisible || !this.statsLabel) return
    const h = GameContext.get().hero.state
    const elemNames: Record<string, string> = { fire: '火', ice: '冰', shadow: '暗', thunder: '雷', water: '水', light: '光' }
    const elem = elemNames[h.bulletElement] ?? '无'
    const itemCount = h.collectedItems.length
    this.statsLabel.string =
      `攻击 ${h.attackDamage}  弹道 ${h.bulletCount}\n` +
      `穿透 ${h.pierceCount}  射速 ${h.fireRateMultiplier.toFixed(1)}x\n` +
      `暴击 ${Math.round(h.critRate * 100)}%  暴伤 ${Math.round(h.critDamage * 100)}%\n` +
      `护盾 ${h.shieldCount}  移速 ${h.moveSpeedMult.toFixed(1)}x\n` +
      `元素 ${elem}  Lv.${h.runLevel}\n` +
      `道具 ${itemCount}  金币 ${h.goldMultiplier.toFixed(1)}x`
   
  }

  private createWeaponDisplay() {
    for (let i = 0; i < 2; i++) {
      const bg = PlaceholderFactory.createColoredNode(`weapon_slot_${i}`, 120, 22, new Color(30, 40, 60, 200))
      bg.setParent(this.node)
      bg.setPosition(v3(-210, -238 - i * 26, 0))
      const lbl = bg.addComponent(Label)
      lbl.fontSize = 10
      lbl.lineHeight = 14
      lbl.horizontalAlign = 1
      lbl.verticalAlign = 1
      lbl.color = new Color(200, 200, 220, 255)
      const ctx = GameContext.get()
      const weapon = ctx.hero.state.weaponSlots[i]
      lbl.string = weapon ? `W${i + 1}: ${weapon.label}` : '空'
      this.weaponSlotLabels.push(lbl)
      this.weaponSlotNodes.push(bg)
    }
  }

  private onWeaponChanged = (slotIndex: number, weapon: any) => {
    if (slotIndex < this.weaponSlotLabels.length) {
      this.weaponSlotLabels[slotIndex].string = weapon ? `W${slotIndex + 1}: ${weapon.label}` : '空'
    }
  }

  private createBulletLabel() {
    const node = new Node('BulletCountLabel')
    node.setParent(this.node)
    node.setPosition(v3(-210, -306, 0))
    const label = node.addComponent(Label)
    label.fontSize = 14
    label.lineHeight = 20
    label.color = new Color(180, 180, 220, 255)
    label.string = '弹: 1'
    this.bulletLabel = label
  }

  private createElementIndicator() {
    const node = new Node('ElementLabel')
    node.setParent(this.node)
    node.setPosition(v3(-210, -282, 0))
    const label = node.addComponent(Label)
    label.fontSize = 13
    label.lineHeight = 18
    label.color = new Color(180, 180, 220, 255)
    label.string = ''
    this.elementLabel = label
  }

  private createGoldDisplay() {
    const goldNode = new Node('GoldLabel')
    goldNode.setParent(this.node)
    goldNode.setPosition(v3(-285, 336, 0))
    const goldLbl = goldNode.addComponent(Label)
    goldLbl.fontSize = 16
    goldLbl.lineHeight = 22
    goldLbl.color = new Color(255, 215, 0, 255)
    goldLbl.string = '金币 0'
    this.goldLabel = goldLbl

    const diaNode = new Node('DiaLabel')
    diaNode.setParent(this.node)
    diaNode.setPosition(v3(-285, 310, 0))
    const diaLbl = diaNode.addComponent(Label)
    diaLbl.fontSize = 14
    diaLbl.lineHeight = 20
    diaLbl.color = new Color(100, 200, 255, 255)
    diaLbl.string = '钻石 0'
    this.diamondLabel = diaLbl
  }

  private createXpBar() {
    const halfW = 80
    const barBg = PlaceholderFactory.createColoredNode('xp_bar_bg', halfW * 2, 8, new Color(30, 30, 50, 200))
    barBg.setParent(this.node)
    barBg.setPosition(v3(0, -248, 0))

    const barFill = PlaceholderFactory.createColoredNode('xp_bar_fill', halfW * 2 - 2, 6, new Color(100, 180, 255, 255))
    barFill.setParent(this.node)
    barFill.setPosition(v3(0, -248, 1))

    const bar = barFill.addComponent(ProgressBar)
    bar.barSprite = barFill.getComponent(Sprite)!
    bar.totalLength = halfW * 2 - 2
    bar.progress = 0
    this.xpBar = bar

    const lvlNode = new Node('LevelLabel')
    lvlNode.setParent(this.node)
    lvlNode.setPosition(v3(85, -248, 2))
    const lbl = lvlNode.addComponent(Label)
    lbl.fontSize = 10
    lbl.lineHeight = 14
    lbl.color = new Color(180, 220, 255, 255)
    lbl.string = 'Lv.1'
    this.levelLabel = lbl
  }

  private createShieldDisplay() {
    const shieldNode = new Node('ShieldLabel')
    shieldNode.setParent(this.node)
    shieldNode.setPosition(v3(0, -280, 0))
    const shieldLbl = shieldNode.addComponent(Label)
    shieldLbl.fontSize = 14
    shieldLbl.lineHeight = 20
    shieldLbl.color = new Color(150, 200, 255, 255)
    shieldLbl.horizontalAlign = 1
    shieldLbl.string = ''
    this.shieldLabel = shieldLbl
  }

  private onXPChanged = (level: number, xp: number, xpToNext: number) => {
    if (this.xpBar) this.xpBar.progress = xpToNext > 0 ? xp / xpToNext : 1
    if (this.levelLabel) this.levelLabel.string = `Lv.${level}`
  }

  private createHpBar() {
    const halfW = 80
    const barBg = PlaceholderFactory.createColoredNode('hp_bar_bg', halfW * 2, 12, new Color(40, 40, 40, 200))
    barBg.setParent(this.node)
    barBg.setPosition(v3(0, -260, 0))

    const barFill = PlaceholderFactory.createColoredNode('hp_bar_fill', halfW * 2 - 4, 8, new Color(80, 220, 80, 255))
    barFill.setParent(this.node)
    barFill.setPosition(v3(0, -260, 1))

    const bar = barFill.addComponent(ProgressBar)
    bar.barSprite = barFill.getComponent(Sprite)!
    bar.totalLength = halfW * 2 - 4
    bar.progress = 1
    this.hpBar = bar

    const hpLbl = new Node('HPText')
    hpLbl.setParent(this.node)
    hpLbl.setPosition(v3(0, -260, 2))
    const lbl = hpLbl.addComponent(Label)
    lbl.fontSize = 10
    lbl.lineHeight = 14
    lbl.horizontalAlign = 1
    lbl.color = new Color(255, 255, 255, 255)
    lbl.string = '100'
    this.hpLabel = lbl
  }

  private createHitProgressBar() {
    const halfW = 70
    const barBg = PlaceholderFactory.createColoredNode('hit_bar_bg', halfW * 2, 8, new Color(40, 40, 60, 200))
    barBg.setParent(this.node)
    barBg.setPosition(v3(240, 310, 0))

    const barFill = PlaceholderFactory.createColoredNode('hit_bar_fill', halfW * 2 - 2, 6, new Color(255, 200, 80, 255))
    barFill.setParent(this.node)
    barFill.setPosition(v3(240, 310, 1))

    const bar = barFill.addComponent(ProgressBar)
    bar.barSprite = barFill.getComponent(Sprite)!
    bar.totalLength = halfW * 2 - 2
    bar.progress = 0
    this.hitBar = bar

    const nextLblNode = new Node('NextMilestoneLabel')
    nextLblNode.setParent(this.node)
    nextLblNode.setPosition(v3(240, 292, 0))
    const nextLbl = nextLblNode.addComponent(Label)
    nextLbl.fontSize = 10
    nextLbl.lineHeight = 14
    nextLbl.color = new Color(180, 180, 180, 200)
    nextLbl.string = ''
    this.nextMilestoneLabel = nextLbl
  }

  private createSkillDisplay() {
    const skills = GameContext.get().skills.skills
    const startX = 200
    const ctx = GameContext.get()
    for (let i = 0; i < skills.length; i++) {
      const bg = PlaceholderFactory.createColoredNode(`skill_${skills[i].key}`, 46, 46, new Color(40, 40, 60, 200))
      bg.setParent(this.node)
      bg.setPosition(v3(startX - i * 52, -280, 0))
      bg.active = false
      const btn = bg.addComponent(Button)
      const key = skills[i].key
      btn.node.on(Button.EventType.CLICK, () => ctx.skills.useSkill(key))
      const lbl = bg.addComponent(Label)
      lbl.fontSize = 14
      lbl.lineHeight = 18
      lbl.horizontalAlign = 1
      lbl.verticalAlign = 1
      lbl.color = new Color(255, 215, 0, 255)
      const hotkeys: Record<string, string> = { ultimate: '1', shield: '2', time_slow: '3' }
      lbl.string = hotkeys[key] ?? ''
      const cdLblNode = new Node('CD')
      cdLblNode.setParent(bg)
      cdLblNode.setPosition(v3(0, -24, 0))
      const cdLbl = cdLblNode.addComponent(Label)
      cdLbl.fontSize = 12
      cdLbl.lineHeight = 16
      cdLbl.horizontalAlign = 1
      cdLbl.verticalAlign = 1
      cdLbl.color = new Color(255, 100, 100, 255)
      cdLbl.string = ''
      this.skillNodes.push({ key, bg, label: lbl, cdLabel: cdLbl })
    }
  }

  private createBossHpBar() {
    const root = new Node('BossHpRoot')
    root.setParent(this.node)
    root.setPosition(v3(0, 220, 0))
    root.active = false
    this.bossNode = root

    const bg = PlaceholderFactory.createColoredNode('boss_hp_bg', 200, 16, new Color(40, 40, 60, 200))
    bg.setParent(root)
    bg.setPosition(v3(0, 0, 0))

    const fill = PlaceholderFactory.createColoredNode('boss_hp_fill', 196, 12, new Color(220, 60, 60, 255))
    fill.setParent(root)
    fill.setPosition(v3(0, 0, 1))

    const bar = fill.addComponent(ProgressBar)
    bar.barSprite = fill.getComponent(Sprite)!
    bar.totalLength = 196
    bar.progress = 1
    this.bossHpBar = bar

    const nameNode = new Node('BossName')
    nameNode.setParent(root)
    nameNode.setPosition(v3(0, 18, 0))
    const nameLbl = nameNode.addComponent(Label)
    nameLbl.fontSize = 13
    nameLbl.lineHeight = 18
    nameLbl.horizontalAlign = 1
    nameLbl.color = new Color(255, 200, 100, 255)
    nameLbl.string = 'BOSS'
    this.bossNameLabel = nameLbl

    const hpNode = new Node('BossHpText')
    hpNode.setParent(root)
    hpNode.setPosition(v3(0, -18, 0))
    const hpLbl = hpNode.addComponent(Label)
    hpLbl.fontSize = 10
    hpLbl.lineHeight = 14
    hpLbl.horizontalAlign = 1
    hpLbl.color = new Color(255, 255, 255, 255)
    hpLbl.string = ''
    this.bossHpLabel = hpLbl

    const indicator = new Node('BossIndicator')
    indicator.setParent(this.node)
    indicator.setPosition(v3(0, 262, 0))
    indicator.active = false
    const indLbl = indicator.addComponent(Label)
    indLbl.fontSize = 16
    indLbl.lineHeight = 20
    indLbl.horizontalAlign = 1
    indLbl.color = new Color(255, 80, 80, 200)
    indLbl.string = '▼ BOSS ▼'
    this.bossIndicator = indicator
    this.bossIndicatorLabel = indLbl
  }

  private updateBossHpBar() {
    const enemies = GameContext.get().enemies.getActiveEnemies()
    const boss = enemies.find(e => e.isBoss)
    if (boss) {
      if (this.bossNode && !this.bossNode.active) this.bossNode.active = true
      if (this.bossHpBar) this.bossHpBar.progress = Math.max(0, boss.hp / boss.maxHp)
      if (this.bossHpLabel) this.bossHpLabel.string = `${Math.ceil(boss.hp)}/${Math.ceil(boss.maxHp)}`
      const bY = boss.node.position.y
      const halfH = 667
      if (bY > halfH * 0.7 && this.bossIndicator) {
        this.bossIndicator.active = true
        const bX = boss.node.position.x
        this.bossIndicator.setPosition(v3(Math.max(-330, Math.min(330, bX)), 262, 0))
      } else if (this.bossIndicator) {
        this.bossIndicator.active = false
      }
    } else {
      if (this.bossNode && this.bossNode.active) this.bossNode.active = false
      if (this.bossIndicator && this.bossIndicator.active) this.bossIndicator.active = false
    }
  }

  private createTimeSlowIndicator() {
    const overlay = PlaceholderFactory.createColoredNode('time_slow_overlay', 750, 1334, new Color(30, 60, 120, 60))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 5))
    overlay.active = false
    this.timeSlowOverlay = overlay

    const lblNode = new Node('TimeSlowLabel')
    lblNode.setParent(this.node)
    lblNode.setPosition(v3(0, 0, 6))
    lblNode.active = false
    const lbl = lblNode.addComponent(Label)
    lbl.fontSize = 20
    lbl.lineHeight = 28
    lbl.horizontalAlign = 1
    lbl.verticalAlign = 1
    lbl.color = new Color(100, 200, 255, 200)
    lbl.string = `⏱ ${I18n.t('skill_time_slow')}`
    this.timeSlowLabel = lbl
  }

  private onTimeSlowChanged = (active: boolean) => {
    this.timeSlowActive = active
    if (this.timeSlowOverlay) this.timeSlowOverlay.active = active
    if (this.timeSlowLabel) this.timeSlowLabel.node.active = active
  }

  update(dt: number) {
    const ctx = GameContext.get()
    if (this.timerLabel) {
      this.timerLabel.string = formatTime(ctx.stage.getElapsedTime())
    }
    this.updateBuffDisplay()
    this.updateElementDisplay()
    this.updateBossHpBar()
    this.updateWaveLabel()
    if (this.timeSlowActive && this.timeSlowLabel) {
      this.timeSlowLabel.string = `⏱ ${I18n.t('skill_time_slow')} ${Math.ceil(ctx.skills.timeSlowTimer)}s`
    }
    if (this.statsVisible) this.updateStatsPanel()
  }

  private updateBuffDisplay() {
    const buffs = GameContext.get().hero.state.activeBuffs
    while (this.buffLabels.length < buffs.length) {
      const idx = this.buffLabels.length
      const node = new Node(`Buff_${idx}`)
      node.setParent(this.node)
      node.setPosition(v3(-210 + idx * 32, -330, 0))
      const lbl = node.addComponent(Label)
      lbl.fontSize = 11
      lbl.lineHeight = 15
      lbl.color = new Color(180, 255, 180, 255)
      lbl.string = ''
      this.buffLabels.push(lbl)
    }
    for (let i = 0; i < this.buffLabels.length; i++) {
      const lbl = this.buffLabels[i]
      if (i < buffs.length) {
        const b = buffs[i]
        const icons: Record<string, string> = { atk_speed: '⚡', atk_up: '🗡', move_speed: '💨', shield_charge: '🛡', pierce_shot: '🎯' }
        const remaining = b.type === 'pierce_shot' ? `${b.count ?? 0}` : `${Math.ceil(b.remaining)}s`
        lbl.string = `${icons[b.type] ?? ''}${remaining}`
      } else {
        lbl.string = ''
      }
    }
  }

  private updateSkillDisplay() {
    const ctx = GameContext.get()
    for (const node of this.skillNodes) {
      const skill = ctx.skills.skills.find(s => s.key === node.key)
      if (!skill) continue
      node.bg.active = skill.unlocked
      node.cdLabel.string = skill.currentCooldown > 0 ? Math.ceil(skill.currentCooldown).toString() : ''
      node.cdLabel.node.active = skill.currentCooldown > 0
    }
  }

  private onSkillCooldownUpdated = () => {
    this.updateSkillDisplay()
  }

  private onBulletCountChanged = (count: number) => {
    if (this.bulletLabel) this.bulletLabel.string = `弹: ${count}`
  }

  private onHitsUpdated = (hits: number) => {
    if (this.hitLabel) {
      this.hitLabel.string = `${hits} 击`
      if (hits >= 50) {
        this.hitLabel.color = new Color(255, 80, 80, 255)
      } else if (hits >= 20) {
        this.hitLabel.color = new Color(255, 180, 60, 255)
      } else if (hits >= 10) {
        this.hitLabel.color = new Color(255, 215, 0, 255)
      } else {
        this.hitLabel.color = new Color(255, 255, 255, 255)
      }
      if (hits > 0 && hits % 10 === 0) {
        Tween.stopAllByTarget(this.hitLabel.node)
        this.hitLabel.node.setScale(v3(1.3, 1.3, 1))
        tween(this.hitLabel.node)
          .to(0.15, { scale: v3(1, 1, 1) }, { easing: 'backOut' })
          .start()
      }
    }
    const nextMilestone = MilestoneConfig.findNextMilestone(hits)
    if (nextMilestone && this.hitBar) {
      const lastThresh = this.lastMilestoneThreshold(hits)
      const progress = (hits - lastThresh) / (nextMilestone.threshold - lastThresh)
      this.hitBar.progress = Math.min(1, progress)
    }
    if (this.nextMilestoneLabel) {
      this.nextMilestoneLabel.string = nextMilestone ? `>${nextMilestone.threshold}` : 'MAX'
    }
  }

  private hpBarTween: Tween<ProgressBar> | null = null

  private onHeroDamaged = (hp: number) => {
    this.updateHpBar(hp, true)
  }

  private onHeroHealed = (hp: number) => {
    this.updateHpBar(hp, false)
  }

  private updateHpBar(hp: number, flash: boolean) {
    if (this.hpLabel) this.hpLabel.string = `${Math.max(0, Math.round(hp))}`
    if (this.hpBar) {
      const target = Math.max(0, Math.min(1, hp / GameContext.get().hero.state.maxHp))
      if (this.hpBarTween) { this.hpBarTween.stop(); this.hpBarTween = null }
      this.hpBarTween = tween(this.hpBar)
        .to(0.2, { progress: target })
        .call(() => this.hpBarTween = null)
        .start()
    }
    const barSprite = this.hpBar?.barSprite
    if (barSprite) {
      Tween.stopAllByTarget(barSprite)
      if (flash) {
        barSprite.color = new Color(255, 50, 50, 255)
        tween(barSprite)
          .delay(0.15)
          .to(0.2, { color: this.hpNormalColor })
          .start()
      } else {
        barSprite.color = this.hpNormalColor
      }
    }
  }

  private onInvincibleStart = () => {
    const barSprite = this.hpBar?.barSprite
    if (barSprite) {
      Tween.stopAllByTarget(barSprite)
      tween(barSprite)
        .to(0.08, { color: new Color(255, 255, 255, 255) })
        .to(0.08, { color: new Color(255, 50, 50, 255) })
        .union()
        .repeat(3)
        .start()
    }
  }

  private onInvincibleEnd = () => {
    const barSprite = this.hpBar?.barSprite
    if (barSprite) {
      Tween.stopAllByTarget(barSprite)
      barSprite.color = this.hpNormalColor
    }
  }

  private onGoldChanged = () => {
    const ctx = GameContext.getIfExists()
    if (this.goldLabel) this.goldLabel.string = `金币 ${ctx ? ctx.hero.state.runGold : 0}`
  }

  private onDiamondChanged = (diamond: number) => {
    if (this.diamondLabel) this.diamondLabel.string = `钻石 ${diamond}`
  }

  private onWaveStart = (wave: number, total: number) => {
    this.currentWaveTotal = total
    if (SceneManager.isEndlessMode) {
      if (this.waveLabel) this.waveLabel.string = I18n.t('endless_wave', SceneManager.endlessWave)
    } else if (total > 0) {
      if (this.waveLabel) this.waveLabel.string = `第 ${wave}/${total} 波`
    }
  }

  private onEndlessModeStarted = () => {
    if (this.waveLabel) this.waveLabel.string = I18n.t('endless_mode')
  }

  private onEndlessWaveUpdated = (wave: number) => {
    if (this.waveLabel) this.waveLabel.string = I18n.t('endless_wave', wave)
  }

  private updateElementDisplay() {
    const elem = GameContext.get().hero.state.bulletElement
    if (elem === this.lastElement) return
    this.lastElement = elem
    if (this.elementLabel) {
      const names: Record<string, string> = { fire: '火', ice: '冰', shadow: '暗', thunder: '雷', water: '水', light: '光' }
      this.elementLabel.string = elem !== 'none' ? names[elem] ?? '' : ''
    }
  }

  private updateWaveLabel() {
    if (!this.waveLabel || this.currentWaveTotal === 0) return
    const alive = GameContext.get().enemies.getAliveCount()
    this.waveLabel.string = this.waveLabel.string.replace(/余\d+$/, '') + `余${alive}`
  }

  private onShieldChanged = (count: number) => {
    if (this.shieldLabel) {
      this.shieldLabel.string = count > 0 ? `${I18n.t('shield_bubble')} ${count}` : ''
    }
  }

  private findNextMilestone(hits: number) {
    return MilestoneConfig.findNextMilestone(hits)
  }

  private lastMilestoneThreshold(hits: number): number {
    let last = 0
    for (const m of MilestoneConfig.MILESTONES) {
      if (m.threshold <= hits) last = m.threshold
    }
    return last
  }

  onDestroy() {
    eventBus.off(GameEvent.HitsUpdated, this.onHitsUpdated)
    eventBus.off(GameEvent.HeroDamaged, this.onHeroDamaged)
    eventBus.off(GameEvent.HeroHealed, this.onHeroHealed)
    eventBus.off(GameEvent.GoldChanged, this.onGoldChanged)
    eventBus.off(GameEvent.DiamondChanged, this.onDiamondChanged)
    eventBus.off(GameEvent.WaveStart, this.onWaveStart)
    eventBus.off(GameEvent.ShieldChanged, this.onShieldChanged)
    eventBus.off(GameEvent.HeroInvincibleStart, this.onInvincibleStart)
    eventBus.off(GameEvent.HeroInvincibleEnd, this.onInvincibleEnd)
    eventBus.off(GameEvent.BulletCountChanged, this.onBulletCountChanged)
    eventBus.off(GameEvent.SkillCooldownUpdated, this.onSkillCooldownUpdated)
    eventBus.off(GameEvent.TimeSlowChanged, this.onTimeSlowChanged)
    eventBus.off(GameEvent.XPChanged, this.onXPChanged)
    eventBus.off(GameEvent.EndlessWaveUpdated, this.onEndlessWaveUpdated)
    eventBus.off(GameEvent.EndlessModeStarted, this.onEndlessModeStarted)
    eventBus.off(GameEvent.WeaponChanged, this.onWeaponChanged)
  }
}
