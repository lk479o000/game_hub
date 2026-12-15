import { _decorator, Component, Node, Button, Sprite, SpriteFrame, resources, find, Color, Label, v3, tween } from 'cc'
import { SceneManager } from '../core/SceneManager'
import { GameContext } from '../core/GameContext'
import { SaveManager } from '../systems/SaveManager'
import { UpgradeShop } from './UpgradeShop'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { StageConfigManager } from '../../config/StageConfig'
import { DIFFICULTY_CONFIG, Difficulty, ElementType, ELEMENT_MULTIPLIERS } from '../../config/GameConfig'
import { AchievementConfig } from '../../config/AchievementConfig'
import { PlatformManager } from '../platform/PlatformManager'
import { I18n } from '../utils/I18n'
import { TalentPanel } from './TalentPanel'
import { EquipmentPanel } from './EquipmentPanel'
import { DailyChallengePanel } from './DailyChallengePanel'
import { DailyMissionPanel } from './DailyMissionPanel'
import { CompanionPanel } from './CompanionPanel'
import { HeroTalentPanel } from './HeroTalentPanel'
import { RunePanel } from './RunePanel'

const { ccclass } = _decorator

const TOTAL_STAGES = 6

const STAGE_THEME_COLORS: Record<number, Color> = {
  1: new Color(120, 180, 80, 255),
  2: new Color(255, 120, 60, 255),
  3: new Color(100, 200, 255, 255),
  4: new Color(160, 100, 220, 255),
  5: new Color(255, 230, 80, 255),
  6: new Color(80, 180, 255, 255),
}

@ccclass('HomeScene')
export class HomeScene extends Component {
  private selectedDifficulty: Difficulty = SceneManager.currentDifficulty

  onLoad() {
    PlatformManager.applySafeAreaToCanvas()
    this.loadBackground()
    this.createTitle()
    this.createGoldDisplay()
    this.createHeroSelector()
    this.createDailyChallengeButton()
    this.createDifficultySelector()
    this.createStatsSummary()
    this.createQuickStartButton()
    this.createStageSelect()
    this.createEndlessButton()
    this.createAchievementButton()
    this.createMissionButton()
    this.createCompanionButton()
    this.createHeroTalentButton()
    this.createRuneButton()
    this.createArenaButton()
    this.createTalentButton()
    this.createEquipmentButton()
    this.createSettingsButton()
    this.createSlotSwitchButton()
    this.createShopButton()
    // 所有按钮统一按压缩放反馈（按钮创建顺序无关，这里一次性绑定）
    PlaceholderFactory.applyPressFeedback(this.node)
  }

  private loadBackground() {
    const bgNode = find('Canvas/Camera/Background')
    if (!bgNode) return
    resources.load('sprites/backgrounds/bg_menu', SpriteFrame, (err, frame) => {
      if (err) return
      const sprite = bgNode.getComponent(Sprite)
      if (sprite) sprite.spriteFrame = frame
    })
  }

  private createTitle() {
    const titleNode = new Node('Title')
    titleNode.setParent(this.node)
    titleNode.setPosition(v3(0, 330, 10))
    const lbl = titleNode.addComponent(Label)
    lbl.string = I18n.t('title')
    lbl.fontSize = 36
    lbl.lineHeight = 46
    lbl.color = new Color(255, 215, 0, 255)
    lbl.horizontalAlign = 1
  }

  private createGoldDisplay() {
    const save = SaveManager.get()
    if (!save) return
    const goldNode = new Node('HomeGoldLabel')
    goldNode.setParent(this.node)
    goldNode.setPosition(v3(0, 288, 10))
    this.goldNode = goldNode
    const text = goldNode.addComponent(Label)
    text.fontSize = 16
    text.lineHeight = 22
    text.color = new Color(220, 220, 220, 255)
    text.horizontalAlign = 1
    text.string = I18n.t('gold_diamond', save.gold, save.diamond)
  }

  private createStatsSummary() {
    const save = SaveManager.get()
    if (!save) return
    const hours = Math.floor(save.totalPlayTime / 3600)
    const mins = Math.floor((save.totalPlayTime % 3600) / 60)
    const timeStr = hours > 0 ? `${hours}h${mins}m` : `${mins}m`
    const node = new Node('StatsSummary')
    node.setParent(this.node)
    node.setPosition(v3(0, -155, 10))
    const lbl = node.addComponent(Label)
    lbl.fontSize = 11
    lbl.lineHeight = 15
    lbl.horizontalAlign = 1
    lbl.color = new Color(140, 140, 140, 200)
    lbl.string = I18n.t('kills_best_time_stages', save.totalKills, save.bestCombo, timeStr, save.maxStage - 1)
  }

  private heroNodes: Node[] = []

  private createDailyChallengeButton() {
    const bg = PlaceholderFactory.createColoredNode('daily_challenge_btn', 200, 36, new Color(200, 150, 50, 230))
    bg.setParent(this.node)
    bg.setPosition(v3(0, 100, 10))
    const btn = bg.addComponent(Button)
    const label = bg.addComponent(Label)
    label.fontSize = 15
    label.lineHeight = 20
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = new Color(255, 255, 255, 255)
    label.string = '每日挑战'
    btn.node.on(Button.EventType.CLICK, () => {
      const panel = this.getComponent(DailyChallengePanel) ?? this.addComponent(DailyChallengePanel)
      panel.show()
    })
  }

  private createHeroSelector() {
    const save = SaveManager.get()
    const heroes: import('../../config/HeroConfig').HeroType[] = ['warrior', 'tank', 'mage', 'ranger', 'assassin']
    const HERO_DEFS: Record<string, { label: string; description: string; passiveLabel: string; passiveDesc: string }> = {
      warrior: { label: '战士', description: '均衡型', passiveLabel: '嗜血', passiveDesc: '击杀回 2HP' },
      tank: { label: '坦克', description: '高HP', passiveLabel: '反伤甲', passiveDesc: '反 25% 伤害' },
      mage: { label: '法师', description: '高伤低HP', passiveLabel: '奥术脉冲', passiveDesc: '5秒全场AOE' },
      ranger: { label: '游侠', description: '射速快', passiveLabel: '精准射击', passiveDesc: '暴击额外子弹' },
      assassin: { label: '刺客', description: '高暴击', passiveLabel: '暗影疾走', passiveDesc: '击杀加移速' },
    }
    const selected = save?.selectedHero ?? 'warrior'
    const startX = -160

    for (let i = 0; i < heroes.length; i++) {
      const h = heroes[i]
      const def = HERO_DEFS[h]
      const isSelected = h === selected
      const bg = PlaceholderFactory.createColoredNode(
        `hero_${h}`, 72, 70,
        isSelected ? new Color(100, 160, 220, 230) : new Color(40, 40, 55, 200),
      )
      bg.setParent(this.node)
      bg.setPosition(v3(startX + i * 76, 195, 10))
      this.heroNodes.push(bg)

      const nameL = new Node('name')
      nameL.setParent(bg)
      nameL.setPosition(v3(0, 18, 1))
      const nl = nameL.addComponent(Label)
      nl.fontSize = 14; nl.lineHeight = 18; nl.horizontalAlign = 1
      nl.color = new Color(255, 255, 255, 255); nl.string = def.label

      const descL = new Node('desc')
      descL.setParent(bg)
      descL.setPosition(v3(0, 0, 1))
      const dl = descL.addComponent(Label)
      dl.fontSize = 9; dl.lineHeight = 13; dl.horizontalAlign = 1
      dl.color = new Color(180, 200, 220, 255); dl.string = def.description

      const passL = new Node('passive')
      passL.setParent(bg)
      passL.setPosition(v3(0, -16, 1))
      const pl = passL.addComponent(Label)
      pl.fontSize = 9; pl.lineHeight = 13; pl.horizontalAlign = 1
      pl.color = new Color(220, 220, 150, 255); pl.string = def.passiveLabel

      bg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
        if (save) {
          save.selectedHero = h
          SaveManager.save()
        }
        for (const n of this.heroNodes) n.destroy()
        this.heroNodes = []
        const pd = this.node.getChildByName('hero_passive_detail')
        if (pd) pd.destroy()
        this.createHeroSelector()
      })
    }

    const passiveN = new Node('hero_passive_detail')
    passiveN.setParent(this.node)
    passiveN.setPosition(v3(0, 142, 10))
    const pdl = passiveN.addComponent(Label)
    pdl.fontSize = 9; pdl.lineHeight = 13; pdl.horizontalAlign = 1
    pdl.color = new Color(180, 200, 220, 255)
    pdl.string = `被动: ${HERO_DEFS[selected].passiveLabel} — ${HERO_DEFS[selected].passiveDesc}`
  }

  private diffBgs: { node: Node; difficulty: Difficulty; unlocked: boolean }[] = []

  private createDifficultySelector() {
    const difficulties: Difficulty[] = ['normal', 'hard', 'hell']
    const save = SaveManager.get()
    const maxStage = save?.maxStage ?? 1
    const startX = -120
    this.diffBgs = []
    for (let i = 0; i < difficulties.length; i++) {
      const d = difficulties[i]
      const cfg = DIFFICULTY_CONFIG[d]
      const unlocked = d === 'normal' || (d === 'hard' && maxStage >= 2) || (d === 'hell' && maxStage >= 4)
      const bg = PlaceholderFactory.createColoredNode(
        `diff_${d}`,
        100, 32,
        unlocked ? new Color(cfg.color.r, cfg.color.g, cfg.color.b, 230) : new Color(30, 30, 30, 200),
      )
      bg.setParent(this.node)
      bg.setPosition(v3(startX + i * 110, 250, 10))
      const lbl = bg.addComponent(Label)
      lbl.fontSize = 15
      lbl.lineHeight = 20
      lbl.horizontalAlign = 1
      lbl.verticalAlign = 1
      lbl.string = unlocked ? cfg.label : '🔒'
      if (unlocked) {
        const btn = bg.addComponent(Button)
        const idx = i
        btn.node.on(Button.EventType.CLICK, () => {
          this.selectedDifficulty = difficulties[idx]
          this.refreshDifficultyVisuals()
        })
      }
      this.diffBgs.push({ node: bg, difficulty: d, unlocked })
    }
    this.refreshDifficultyVisuals()
  }

  /** 统一刷新难度按钮配色：原来只把旧标签刷灰，旧选中底色会残留，看起来像两个都被选中 */
  private refreshDifficultyVisuals() {
    for (const item of this.diffBgs) {
      const cfg = DIFFICULTY_CONFIG[item.difficulty]
      const sprite = item.node.getComponent(Sprite)
      const lbl = item.node.getComponent(Label)
      if (!item.unlocked) {
        if (sprite) sprite.color = new Color(30, 30, 30, 200)
        if (lbl) lbl.color = new Color(60, 60, 60, 200)
        continue
      }
      const isSelected = item.difficulty === this.selectedDifficulty
      if (sprite) sprite.color = isSelected ? new Color(cfg.color.r, cfg.color.g, cfg.color.b, 230) : new Color(50, 50, 60, 200)
      if (lbl) lbl.color = isSelected ? new Color(255, 255, 255, 255) : new Color(150, 150, 160, 255)
    }
  }

  private createStageSelect() {
    const save = SaveManager.get()
    const maxStage = save?.maxStage ?? 1
    const cols = 3
    const startX = -130
    const startY = 30
    const spacingX = 130
    const spacingY = -115

    for (let i = 0; i < TOTAL_STAGES; i++) {
      const stageNum = i + 1
      const col = i % cols
      const row = Math.floor(i / cols)
      const x = startX + col * spacingX
      const y = startY + row * spacingY
      const unlocked = stageNum <= maxStage
      const themeColor = STAGE_THEME_COLORS[stageNum] ?? new Color(80, 80, 80, 255)
      const bossCfg = StageConfigManager.getBossConfig(stageNum)

      const bg = PlaceholderFactory.createColoredNode(
        `stage_${stageNum}_btn`,
        100, 80,
        unlocked ? themeColor : new Color(40, 40, 40, 200),
      )
      bg.setParent(this.node)
      bg.setPosition(v3(x, y, 10))

      if (unlocked) {
        const btn = bg.addComponent(Button)
        const lbl = bg.addComponent(Label)
        lbl.fontSize = 20
        lbl.lineHeight = 28
        lbl.horizontalAlign = 1
        lbl.verticalAlign = 0
        lbl.color = new Color(255, 255, 255, 255)
        lbl.string = I18n.t('stage_label', stageNum)
        const nameLblNode = new Node('BossName')
        nameLblNode.setParent(bg)
        nameLblNode.setPosition(v3(0, -24, 1))
        const nameLbl = nameLblNode.addComponent(Label)
        nameLbl.fontSize = 11
        nameLbl.lineHeight = 15
        nameLbl.horizontalAlign = 1
        nameLbl.color = new Color(255, 215, 0, 255)
        nameLbl.string = bossCfg?.name ?? ''
        btn.node.on(Button.EventType.CLICK, () => {
          this.showStagePreview(stageNum)
        })
        bg.setScale(v3(0.5, 0.5, 1))
        tween(bg).delay(i * 0.05).to(0.3, { scale: v3(1, 1, 1) }, { easing: 'backOut' }).start()
      } else {
        const lbl = bg.addComponent(Label)
        lbl.fontSize = 20
        lbl.lineHeight = 28
        lbl.horizontalAlign = 1
        lbl.verticalAlign = 1
        lbl.color = new Color(80, 80, 80, 200)
        lbl.string = '🔒'
      }
    }
  }

  private createEndlessButton() {
    const save = SaveManager.get()
    const maxStage = save?.maxStage ?? 1
    if (maxStage < 7) return
    const bg = PlaceholderFactory.createColoredNode('endless_btn', 130, 28, new Color(200, 80, 200, 230))
    bg.setParent(this.node)
    bg.setPosition(v3(0, -375, 10))
    const btn = bg.addComponent(Button)
    const label = bg.addComponent(Label)
    label.fontSize = 14
    label.lineHeight = 20
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = new Color(255, 255, 255, 255)
    label.string = I18n.t('endless')
    btn.node.on(Button.EventType.CLICK, () => {
      SceneManager.goEndless(this.selectedDifficulty)
    })
  }

  private previewPanel: Node | null = null

  private readonly ELEMENT_NAMES: Record<string, string> = {
    none: '无', fire: '火', ice: '冰', shadow: '暗', thunder: '雷', water: '水', light: '光',
  }

  private showStagePreview(stageNum: number) {
    if (this.previewPanel) { this.previewPanel.destroy(); this.previewPanel = null }
    const cfg = StageConfigManager.get(stageNum)
    const bossCfg = StageConfigManager.getBossConfig(stageNum)
    if (!cfg) return

    const overlay = PlaceholderFactory.createColoredNode('preview_overlay', 750, 1334, new Color(0, 0, 0, 180))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 50))

    const panel = PlaceholderFactory.createColoredNode('preview_panel', 560, 420, new Color(15, 15, 40, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 20, 1))

    let y = 140
    const addLine = (text: string, fontSize = 16, color?: Color) => {
      const n = new Node('line')
      n.setParent(panel)
      n.setPosition(v3(0, y, 1))
      const l = n.addComponent(Label)
      l.fontSize = fontSize
      l.lineHeight = fontSize + 6
      l.horizontalAlign = 1
      l.color = color ?? new Color(200, 200, 220, 255)
      l.string = text
      y -= fontSize + 10
      return l
    }

    addLine(`${cfg.name}  —  ${I18n.t('stage', stageNum)}`, 22, new Color(255, 215, 0, 255))
    y -= 6
    addLine(I18n.t('stage_boss', bossCfg?.name ?? ''), 16, new Color(255, 200, 100, 255))
    addLine(I18n.t('waves', cfg.totalWaves, DIFFICULTY_CONFIG[this.selectedDifficulty].label), 13)
    y -= 4

    const elemParts: string[] = []
    for (const [el, pct] of Object.entries(cfg.elementDistribution)) {
      if (pct > 0) elemParts.push(`${this.ELEMENT_NAMES[el] ?? el} ${pct}%`)
    }
    addLine(I18n.t('element_dist', elemParts.join('  ')), 12)
    y -= 4

    const dominant = Object.entries(cfg.elementDistribution).find(([, pct]) => pct > 0)?.[0] as ElementType | undefined
    if (dominant && dominant !== 'none') {
      const counterEl = Object.entries(ELEMENT_MULTIPLIERS[dominant]).find(([, mult]) => mult! > 1)?.[0]
      if (counterEl && counterEl !== 'none') {
        const shotMap: Record<string, string> = { fire: '火焰弹', ice: '冰霜弹', shadow: '暗影弹', thunder: '雷电弹', water: '水波弹', light: '光弹' }
        const recommended = shotMap[counterEl] ?? ''
        if (recommended) addLine(I18n.t('recommended_element', recommended, this.ELEMENT_NAMES[dominant]), 12, new Color(100, 220, 100, 255))
      }
    }
    addLine(I18n.t('recommended_upgrades'), 12, new Color(100, 220, 100, 255))

    const startBg = PlaceholderFactory.createColoredNode('start_btn', 140, 40, new Color(60, 140, 60, 230))
    startBg.setParent(panel)
    startBg.setPosition(v3(-80, -140, 1))
    const startBtn = startBg.addComponent(Button)
    const startLbl = startBg.addComponent(Label)
    startLbl.fontSize = 18
    startLbl.lineHeight = 26
    startLbl.horizontalAlign = 1
    startLbl.verticalAlign = 1
    startLbl.color = new Color(255, 255, 255, 255)
    startLbl.string = I18n.t('start')
    startBtn.node.on(Button.EventType.CLICK, () => {
      overlay.destroy()
      SceneManager.goGame(stageNum, this.selectedDifficulty)
    })

    const backBg = PlaceholderFactory.createColoredNode('back_btn', 140, 40, new Color(120, 60, 60, 230))
    backBg.setParent(panel)
    backBg.setPosition(v3(80, -140, 1))
    const backBtn = backBg.addComponent(Button)
    const backLbl = backBg.addComponent(Label)
    backLbl.fontSize = 18
    backLbl.lineHeight = 26
    backLbl.horizontalAlign = 1
    backLbl.verticalAlign = 1
    backLbl.color = new Color(255, 255, 255, 255)
    backLbl.string = I18n.t('back')
    backBtn.node.on(Button.EventType.CLICK, () => overlay.destroy())

    panel.setScale(v3(0.3, 0.3, 1))
    tween(panel).to(0.25, { scale: v3(1, 1, 1) }, { easing: 'backOut' }).start()
    this.previewPanel = overlay
  }

  private createQuickStartButton() {
    const save = SaveManager.get()
    const maxStage = Math.min(save?.maxStage ?? 1, 6)
    const bg = PlaceholderFactory.createColoredNode('quick_start', 280, 50, new Color(50, 130, 70, 230))
    bg.setParent(this.node)
    bg.setPosition(v3(0, -205, 10))
    const btn = bg.addComponent(Button)
    const label = bg.addComponent(Label)
    label.fontSize = 22
    label.lineHeight = 30
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = new Color(255, 255, 255, 255)
    label.string = I18n.t('quick_start', maxStage)
    btn.node.on(Button.EventType.CLICK, () => {
      this.showStagePreview(maxStage)
    })
  }

  private showAchievementHall() {
    if (this.previewPanel) { this.previewPanel.destroy(); this.previewPanel = null }
    const save = SaveManager.get()
    if (!save) return
    const unlocked = new Set(save.unlockedAchievements)
    const claimed = new Set(save.claimedAchievements)

    const overlay = PlaceholderFactory.createColoredNode('achievement_overlay', 750, 1334, new Color(0, 0, 0, 200))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 50))

    const panel = PlaceholderFactory.createColoredNode('achievement_panel', 380, 500, new Color(15, 15, 40, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 20, 1))

    let y = 160
    const pageSize = 6
    let page = 0
    const totalPages = Math.ceil(AchievementConfig.ACHIEVEMENTS.length / pageSize)

    const pageLabel = new Node('PageLabel')
    pageLabel.setParent(panel)
    pageLabel.setPosition(v3(0, -165, 1))
    const pageLbl = pageLabel.addComponent(Label)
    pageLbl.fontSize = 12
    pageLbl.lineHeight = 16
    pageLbl.horizontalAlign = 1
    pageLbl.color = new Color(180, 180, 180, 255)

    const titleLbl = new Node('Title')
    titleLbl.setParent(panel)
    titleLbl.setPosition(v3(0, 170, 1))
    const title = titleLbl.addComponent(Label)
    title.fontSize = 22
    title.lineHeight = 30
    title.horizontalAlign = 1
    title.color = new Color(255, 215, 0, 255)
    title.string = I18n.t('achievement_title', unlocked.size, AchievementConfig.ACHIEVEMENTS.length)

    const renderPage = () => {
      const oldRows = panel.children.filter(c => c.name.startsWith('row_'))
      for (const r of oldRows) r.destroy()

      const start = page * pageSize
      const end = Math.min(start + pageSize, AchievementConfig.ACHIEVEMENTS.length)
      let ry = 120
      for (let i = start; i < end; i++) {
        const a = AchievementConfig.ACHIEVEMENTS[i]
        const isUnlocked = unlocked.has(a.key)
        const isClaimed = claimed.has(a.key)
        const rowClr = isUnlocked ? new Color(220, 220, 220, 255) : new Color(80, 80, 80, 255)
        const rowBg = PlaceholderFactory.createColoredNode(`row_${a.key}`, 300, 36, new Color(30, 30, 50, 200))
        rowBg.setParent(panel)
        rowBg.setPosition(v3(0, ry, 1))
        ry -= 42

        const iconN = new Node('icon')
        iconN.setParent(rowBg)
        iconN.setPosition(v3(-130, 0, 1))
        const iconL = iconN.addComponent(Label)
        iconL.fontSize = 18
        iconL.lineHeight = 24
        iconL.horizontalAlign = 1
        iconL.verticalAlign = 1
        iconL.string = a.icon

        const labelN = new Node('label')
        labelN.setParent(rowBg)
        labelN.setPosition(v3(-100, 6, 1))
        const labelL = labelN.addComponent(Label)
        labelL.fontSize = 13
        labelL.lineHeight = 18
        labelL.color = rowClr
        labelL.string = a.label

        const descN = new Node('desc')
        descN.setParent(rowBg)
        descN.setPosition(v3(-100, -10, 1))
        const descL = descN.addComponent(Label)
        descL.fontSize = 10
        descL.lineHeight = 14
        descL.color = isUnlocked ? new Color(180, 180, 180, 255) : new Color(60, 60, 60, 255)
        descL.string = a.description

        const rewardN = new Node('reward')
        rewardN.setParent(rowBg)
        rewardN.setPosition(v3(90, 0, 1))
        const rewardL = rewardN.addComponent(Label)
        rewardL.fontSize = 10
        rewardL.lineHeight = 14
        rewardL.horizontalAlign = 2
        rewardL.verticalAlign = 1
        if (isUnlocked) {
          rewardL.string = isClaimed ? I18n.t('achievement_claimed') : I18n.t('achievement_reward', a.rewardGold, a.rewardDiamond)
          rewardL.color = isClaimed ? new Color(100, 200, 100, 255) : new Color(255, 215, 0, 255)
        } else {
          rewardL.string = '🔒'
          rewardL.color = new Color(80, 80, 80, 200)
        }
      }

      pageLbl.string = I18n.t('achievement_page', page + 1, totalPages)
      prevBtn!.interactable = page > 0
      nextBtn!.interactable = page < totalPages - 1
    }

    const prevBg = PlaceholderFactory.createColoredNode('prev_btn', 60, 28, new Color(40, 50, 70, 200))
    prevBg.setParent(panel)
    prevBg.setPosition(v3(-90, -195, 1))
    const prevBtn = prevBg.addComponent(Button)
    const prevLbl = prevBg.addComponent(Label)
    prevLbl.fontSize = 13
    prevLbl.lineHeight = 18
    prevLbl.horizontalAlign = 1
    prevLbl.verticalAlign = 1
    prevLbl.color = new Color(180, 180, 180, 255)
    prevLbl.string = I18n.t('achievement_prev')
    prevBtn.node.on(Button.EventType.CLICK, () => { if (page > 0) { page--; renderPage() } })

    const nextBg = PlaceholderFactory.createColoredNode('next_btn', 60, 28, new Color(40, 50, 70, 200))
    nextBg.setParent(panel)
    nextBg.setPosition(v3(90, -195, 1))
    const nextBtn = nextBg.addComponent(Button)
    const nextLbl = nextBg.addComponent(Label)
    nextLbl.fontSize = 13
    nextLbl.lineHeight = 18
    nextLbl.horizontalAlign = 1
    nextLbl.verticalAlign = 1
    nextLbl.color = new Color(180, 180, 180, 255)
    nextLbl.string = I18n.t('achievement_next')
    nextBtn.node.on(Button.EventType.CLICK, () => { if (page < totalPages - 1) { page++; renderPage() } })

    const closeBg = PlaceholderFactory.createColoredNode('close_btn', 80, 32, new Color(120, 60, 60, 230))
    closeBg.setParent(panel)
    closeBg.setPosition(v3(0, -230, 1))
    const closeBtn = closeBg.addComponent(Button)
    const closeLbl = closeBg.addComponent(Label)
    closeLbl.fontSize = 15
    closeLbl.lineHeight = 20
    closeLbl.horizontalAlign = 1
    closeLbl.verticalAlign = 1
    closeLbl.color = new Color(255, 255, 255, 255)
    closeLbl.string = I18n.t('close')
    closeBtn.node.on(Button.EventType.CLICK, () => overlay.destroy())

    renderPage()
    panel.setScale(v3(0.3, 0.3, 1))
    tween(panel).to(0.25, { scale: v3(1, 1, 1) }, { easing: 'backOut' }).start()
    this.previewPanel = overlay
  }

  private createTalentButton() {
    const bg = PlaceholderFactory.createColoredNode('talent_btn', 130, 28, new Color(120, 80, 160, 230))
    bg.setParent(this.node)
    bg.setPosition(v3(-160, -270, 10))
    const btn = bg.addComponent(Button)
    const label = bg.addComponent(Label)
    label.fontSize = 13
    label.lineHeight = 18
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = new Color(255, 255, 255, 255)
    label.string = '天赋树'
    btn.node.on(Button.EventType.CLICK, () => {
      const panel = this.getComponent(TalentPanel) ?? this.addComponent(TalentPanel)
      panel.show()
    })
  }

  private createMissionButton() {
    const bg = PlaceholderFactory.createColoredNode('mission_btn', 130, 28, new Color(80, 160, 80, 230))
    bg.setParent(this.node)
    bg.setPosition(v3(0, -270, 10))
    const btn = bg.addComponent(Button)
    const label = bg.addComponent(Label)
    label.fontSize = 13
    label.lineHeight = 18
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = new Color(255, 255, 255, 255)
    label.string = '每日任务'
    btn.node.on(Button.EventType.CLICK, () => {
      const panel = this.getComponent(DailyMissionPanel) ?? this.addComponent(DailyMissionPanel)
      panel.show()
    })
  }

  private createCompanionButton() {
    const bg = PlaceholderFactory.createColoredNode('companion_btn', 130, 28, new Color(60, 130, 130, 230))
    bg.setParent(this.node)
    bg.setPosition(v3(-160, -305, 10))
    const btn = bg.addComponent(Button)
    const label = bg.addComponent(Label)
    label.fontSize = 13
    label.lineHeight = 18
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = new Color(255, 255, 255, 255)
    label.string = '宠物进化'
    btn.node.on(Button.EventType.CLICK, () => {
      const panel = this.getComponent(CompanionPanel) ?? this.addComponent(CompanionPanel)
      panel.show()
    })
  }

  private createHeroTalentButton() {
    const bg = PlaceholderFactory.createColoredNode('hero_talent_btn', 130, 28, new Color(160, 100, 60, 230))
    bg.setParent(this.node)
    bg.setPosition(v3(0, -305, 10))
    const btn = bg.addComponent(Button)
    const label = bg.addComponent(Label)
    label.fontSize = 13
    label.lineHeight = 18
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = new Color(255, 255, 255, 255)
    label.string = '专精天赋'
    btn.node.on(Button.EventType.CLICK, () => {
      const panel = this.getComponent(HeroTalentPanel) ?? this.addComponent(HeroTalentPanel)
      panel.show()
    })
  }

  private createRuneButton() {
    const bg = PlaceholderFactory.createColoredNode('rune_btn', 130, 28, new Color(100, 60, 140, 230))
    bg.setParent(this.node)
    bg.setPosition(v3(160, -305, 10))
    const btn = bg.addComponent(Button)
    const label = bg.addComponent(Label)
    label.fontSize = 12
    label.lineHeight = 16
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = new Color(255, 255, 255, 255)
    label.string = '符文'
    btn.node.on(Button.EventType.CLICK, () => {
      const panel = this.getComponent(RunePanel) ?? this.addComponent(RunePanel)
      panel.show()
    })
  }

  private createArenaButton() {
    const bg = PlaceholderFactory.createColoredNode('arena_btn', 130, 28, new Color(140, 40, 40, 230))
    bg.setParent(this.node)
    bg.setPosition(v3(-160, -340, 10))
    const btn = bg.addComponent(Button)
    const label = bg.addComponent(Label)
    label.fontSize = 13
    label.lineHeight = 18
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = new Color(255, 255, 255, 255)
    label.string = '竞技场'
    btn.node.on(Button.EventType.CLICK, () => {
      SceneManager.goArena()
    })
  }

  private createEquipmentButton() {
    const bg = PlaceholderFactory.createColoredNode('equip_btn', 130, 28, new Color(80, 120, 180, 230))
    bg.setParent(this.node)
    bg.setPosition(v3(0, -340, 10))
    const btn = bg.addComponent(Button)
    const label = bg.addComponent(Label)
    label.fontSize = 13
    label.lineHeight = 18
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = new Color(255, 255, 255, 255)
    label.string = '装备'
    btn.node.on(Button.EventType.CLICK, () => {
      const panel = this.getComponent(EquipmentPanel) ?? this.addComponent(EquipmentPanel)
      panel.show()
    })
  }

  private createShopButton() {
    const bg = PlaceholderFactory.createColoredNode('shop_btn', 130, 28, new Color(60, 80, 160, 230))
    bg.setParent(this.node)
    bg.setPosition(v3(160, -340, 10))
    const btn = bg.addComponent(Button)
    const label = bg.addComponent(Label)
    label.fontSize = 13
    label.lineHeight = 18
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = new Color(255, 255, 255, 255)
    label.string = I18n.t('shop')
    btn.node.on(Button.EventType.CLICK, () => {
      const shop = this.getComponent(UpgradeShop) ?? this.addComponent(UpgradeShop)
      shop.show()
    })
  }

  private createSettingsButton() {
    const bg = PlaceholderFactory.createColoredNode('settings_btn', 40, 40, new Color(40, 50, 70, 200))
    bg.setParent(this.node)
    bg.setPosition(v3(330, 385, 10))
    const btn = bg.addComponent(Button)
    const lbl = bg.addComponent(Label)
    lbl.fontSize = 20
    lbl.lineHeight = 28
    lbl.horizontalAlign = 1
    lbl.verticalAlign = 1
    lbl.color = new Color(180, 200, 220, 255)
    lbl.string = '⚙'
    btn.node.on(Button.EventType.CLICK, () => this.showSettings())
  }

  private showSettings() {
    const ctx = GameContext.get()
    const audio = ctx.audio
    const save = SaveManager.get()
    if (!save) return

    const overlay = PlaceholderFactory.createColoredNode('settings_overlay', 750, 1334, new Color(0, 0, 0, 180))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 50))

    const panel = PlaceholderFactory.createColoredNode('settings_panel', 380, 360, new Color(15, 15, 40, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 20, 1))

    const title = new Node('Title')
    title.setParent(panel)
    title.setPosition(v3(0, 150, 1))
    const titleL = title.addComponent(Label)
    titleL.fontSize = 22
    titleL.lineHeight = 30
    titleL.horizontalAlign = 1
    titleL.color = new Color(255, 215, 0, 255)
    titleL.string = I18n.t('settings_title')

    const rebuild = () => {
      for (const c of panel.children.filter(c => c.name.startsWith('row_'))) c.destroy()
      let y = 70

      const addToggle = (label: string, enabled: boolean, onChange: (v: boolean) => void) => {
        const row = PlaceholderFactory.createColoredNode(`row_${label}`, 260, 30, new Color(30, 30, 50, 200))
        row.setParent(panel)
        row.setPosition(v3(0, y, 1))
        y -= 38
        const lblN = new Node('label')
        lblN.setParent(row)
        lblN.setPosition(v3(-80, 0, 1))
        const lblL = lblN.addComponent(Label)
        lblL.fontSize = 15
        lblL.lineHeight = 20
        lblL.color = new Color(200, 200, 220, 255)
        lblL.string = label
        const btnBg = PlaceholderFactory.createColoredNode('toggle', 60, 24, enabled ? new Color(40, 100, 60, 230) : new Color(80, 40, 40, 230))
        btnBg.setParent(row)
        btnBg.setPosition(v3(90, 0, 1))
        const btnB = btnBg.addComponent(Button)
        const btnL = btnBg.addComponent(Label)
        btnL.fontSize = 12
        btnL.lineHeight = 16
        btnL.horizontalAlign = 1
        btnL.verticalAlign = 1
        btnL.color = new Color(255, 255, 255, 255)
        btnL.string = enabled ? 'ON' : 'OFF'
        btnB.node.on(Button.EventType.CLICK, () => onChange(!enabled))
      }

      const addSlider = (label: string, value: number, onChange: (v: number) => void) => {
        const row = PlaceholderFactory.createColoredNode(`row_${label}`, 260, 30, new Color(30, 30, 50, 200))
        row.setParent(panel)
        row.setPosition(v3(0, y, 1))
        y -= 38
        const lblN = new Node('label')
        lblN.setParent(row)
        lblN.setPosition(v3(-80, 0, 1))
        const lblL = lblN.addComponent(Label)
        lblL.fontSize = 15
        lblL.lineHeight = 20
        lblL.color = new Color(200, 200, 220, 255)
        lblL.string = label
        const valN = new Node('value')
        valN.setParent(row)
        valN.setPosition(v3(100, 0, 1))
        const valL = valN.addComponent(Label)
        valL.fontSize = 13
        valL.lineHeight = 18
        valL.horizontalAlign = 2
        valL.color = new Color(180, 180, 180, 255)
        valL.string = `${Math.round(value * 100)}%`
      }

      addToggle(I18n.t('bgm'), audio.isBgmEnabled(), (v) => {
        audio.setBgmEnabled(v); save.bgmEnabled = v; SaveManager.save()
        overlay.destroy(); this.showSettings()
      })
      addToggle(I18n.t('sfx'), audio.isSfxEnabled(), (v) => {
        audio.setSfxEnabled(v); save.sfxEnabled = v; SaveManager.save()
        overlay.destroy(); this.showSettings()
      })
      addSlider(I18n.t('bgm_volume'), audio.getBgmVolume(), (v) => {
        audio.setBgmVolume(v); save.bgmVolume = v; SaveManager.save()
      })
      addSlider(I18n.t('sfx_volume'), audio.getSfxVolume(), (v) => {
        audio.setSfxVolume(v); save.sfxVolume = v; SaveManager.save()
      })
    const langLabel = I18n.getLang() === 'en' ? '中文' : 'English'
      addToggle(langLabel, I18n.getLang() === 'en', () => {
        I18n.setLang(I18n.getLang() === 'en' ? 'zh' : 'en')
        overlay.destroy(); this.showSettings()
      })
    }

    const closeBg = PlaceholderFactory.createColoredNode('close_btn', 80, 32, new Color(120, 60, 60, 230))
    closeBg.setParent(panel)
    closeBg.setPosition(v3(0, -150, 1))
    const closeBtn = closeBg.addComponent(Button)
    const closeLbl = closeBg.addComponent(Label)
    closeLbl.fontSize = 15
    closeLbl.lineHeight = 20
    closeLbl.horizontalAlign = 1
    closeLbl.verticalAlign = 1
    closeLbl.color = new Color(255, 255, 255, 255)
    closeLbl.string = I18n.t('close')
    closeBtn.node.on(Button.EventType.CLICK, () => overlay.destroy())

    panel.setScale(v3(0.3, 0.3, 1))
    tween(panel).to(0.25, { scale: v3(1, 1, 1) }, { easing: 'backOut' }).start()
  }

  private createSlotSwitchButton() {
    const bg = PlaceholderFactory.createColoredNode('slot_switch', 240, 28, new Color(40, 50, 70, 200))
    bg.setParent(this.node)
    bg.setPosition(v3(-160, 385, 11))
    const btn = bg.addComponent(Button)
    const label = bg.addComponent(Label)
    label.fontSize = 12
    label.lineHeight = 16
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = new Color(180, 180, 180, 255)
    const updateLabel = () => {
      label.string = I18n.t('slot_switch', SaveManager.getActiveSlot() + 1, SaveManager.MAX_SLOTS)
    }
    updateLabel()
    bg.on(Button.EventType.CLICK, () => {
      this.showSlotPicker(() => updateLabel())
    })
  }

  private showSlotPicker(onSwitch: () => void) {
    const overlay = PlaceholderFactory.createColoredNode('slot_overlay', 750, 1334, new Color(0, 0, 0, 180))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 50))

    const panel = PlaceholderFactory.createColoredNode('slot_panel', 380, 360, new Color(15, 15, 40, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 20, 1))

    const titleN = new Node('Title')
    titleN.setParent(panel)
    titleN.setPosition(v3(0, 150, 1))
    const titleL = titleN.addComponent(Label)
    titleL.fontSize = 22
    titleL.lineHeight = 30
    titleL.horizontalAlign = 1
    titleL.color = new Color(255, 215, 0, 255)
    titleL.string = I18n.t('slot_title')

    const slots = SaveManager.listSlots()
    let y = 70
    for (const slot of slots) {
      const row = PlaceholderFactory.createColoredNode(`slot_${slot.index}`, 280, 50, new Color(30, 30, 50, 200))
      row.setParent(panel)
      row.setPosition(v3(0, y, 1))
      y -= 60

      const numN = new Node('num')
      numN.setParent(row)
      numN.setPosition(v3(-120, 10, 1))
      const numL = numN.addComponent(Label)
      numL.fontSize = 16
      numL.lineHeight = 22
      numL.horizontalAlign = 1
      numL.color = SaveManager.getActiveSlot() === slot.index ? new Color(255, 215, 0, 255) : new Color(200, 200, 200, 255)
      numL.string = I18n.t('slot_label', slot.index + 1)

      if (slot.exists) {
        const infoN = new Node('info')
        infoN.setParent(row)
        infoN.setPosition(v3(0, 10, 1))
        const infoL = infoN.addComponent(Label)
        infoL.fontSize = 11
        infoL.lineHeight = 14
        infoL.horizontalAlign = 1
        infoL.color = new Color(180, 180, 180, 255)
        infoL.string = I18n.t('slot_gold_stages_kills', slot.gold, slot.maxStage - 1, slot.totalKills)

        if (SaveManager.getActiveSlot() !== slot.index) {
          const loadBg = PlaceholderFactory.createColoredNode('load', 60, 24, new Color(60, 140, 60, 230))
          loadBg.setParent(row)
          loadBg.setPosition(v3(100, 10, 1))
          const loadBtn = loadBg.addComponent(Button)
          const loadL = loadBg.addComponent(Label)
          loadL.fontSize = 12
          loadL.lineHeight = 16
          loadL.horizontalAlign = 1
          loadL.verticalAlign = 1
          loadL.color = new Color(255, 255, 255, 255)
          loadL.string = I18n.t('slot_switch_btn')
          loadBtn.node.on(Button.EventType.CLICK, () => {
            SaveManager.load(slot.index)
            overlay.destroy()
            onSwitch()
            this.node.removeChild(this.goldNode)
            this.createGoldDisplay()
          })
        } else {
          const curN = new Node('current')
          curN.setParent(row)
          curN.setPosition(v3(100, 10, 1))
          const curL = curN.addComponent(Label)
          curL.fontSize = 12
          curL.lineHeight = 16
          curL.horizontalAlign = 1
          curL.color = new Color(100, 200, 100, 255)
          curL.string = I18n.t('slot_current')
        }
      } else {
        const emptyN = new Node('empty')
        emptyN.setParent(row)
        emptyN.setPosition(v3(0, 10, 1))
        const emptyL = emptyN.addComponent(Label)
        emptyL.fontSize = 11
        emptyL.lineHeight = 14
        emptyL.horizontalAlign = 1
        emptyL.color = new Color(100, 100, 100, 255)
        emptyL.string = I18n.t('slot_empty')

        const createBg = PlaceholderFactory.createColoredNode('create', 60, 24, new Color(60, 80, 140, 230))
        createBg.setParent(row)
        createBg.setPosition(v3(100, 10, 1))
        const createBtn = createBg.addComponent(Button)
        const createL = createBg.addComponent(Label)
        createL.fontSize = 12
        createL.lineHeight = 16
        createL.horizontalAlign = 1
        createL.verticalAlign = 1
        createL.color = new Color(255, 255, 255, 255)
        createL.string = I18n.t('slot_create')
        createBtn.node.on(Button.EventType.CLICK, () => {
          SaveManager.load(slot.index)
          overlay.destroy()
          onSwitch()
          this.node.removeChild(this.goldNode)
          this.createGoldDisplay()
        })
      }
    }

    const closeBg = PlaceholderFactory.createColoredNode('close_btn', 80, 32, new Color(120, 60, 60, 230))
    closeBg.setParent(panel)
    closeBg.setPosition(v3(0, -150, 1))
    const closeBtn = closeBg.addComponent(Button)
    const closeLbl = closeBg.addComponent(Label)
    closeLbl.fontSize = 15
    closeLbl.lineHeight = 20
    closeLbl.horizontalAlign = 1
    closeLbl.verticalAlign = 1
    closeLbl.color = new Color(255, 255, 255, 255)
    closeLbl.string = I18n.t('close')
    closeBtn.node.on(Button.EventType.CLICK, () => overlay.destroy())

    panel.setScale(v3(0.3, 0.3, 1))
    tween(panel).to(0.25, { scale: v3(1, 1, 1) }, { easing: 'backOut' }).start()
  }

  private goldNode: Node | null = null

  private createAchievementButton() {
    const save = SaveManager.get()
    const unlocked = save?.unlockedAchievements.length ?? 0
    const total = AchievementConfig.ACHIEVEMENTS.length
    const bg = PlaceholderFactory.createColoredNode('achievement_btn', 130, 28, new Color(180, 140, 60, 230))
    bg.setParent(this.node)
    bg.setPosition(v3(160, -270, 10))
    const btn = bg.addComponent(Button)
    const label = bg.addComponent(Label)
    label.fontSize = 13
    label.lineHeight = 18
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = new Color(255, 255, 255, 255)
    label.string = `🏆 ${unlocked}/${total}`
    btn.node.on(Button.EventType.CLICK, () => this.showAchievementHall())
  }
}
