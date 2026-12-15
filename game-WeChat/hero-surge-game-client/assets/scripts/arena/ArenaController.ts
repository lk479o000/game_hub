import { Node, Vec3, v3, Color, Label, Button } from 'cc'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { PoolManager } from '../core/PoolManager'
import { GAME_CONFIG } from '../../config/GameConfig'
import { SceneManager } from '../core/SceneManager'
import { GameContext } from '../core/GameContext'
import { SaveManager } from '../systems/SaveManager'
import { eventBus, GameEvent } from '../utils/EventBus'
import { ArenaAI } from './ArenaAI'
import { ArenaHUD } from './ArenaHUD'

interface OpponentBullet {
  node: Node; x: number; y: number; dx: number; dy: number; speed: number; alive: boolean
}

export class ArenaController {
  private opponent: { node: Node; hp: number; maxHp: number; x: number; y: number; hpBarFill: Node | null } | null = null
  private opponentBullets: OpponentBullet[] = []
  private ai: ArenaAI | null = null
  private hud: ArenaHUD | null = null
  private round = 1
  private maxRounds = 3
  private playerWins = 0
  private opponentWins = 0

  private state: 'active' | 'transition' | 'over' = 'over'
  private transitionTimer = 0
  private matchResultNode: Node | null = null

  setup(canvas: Node) {
    const ctx = GameContext.get()
    const heroState = ctx.hero.state
    ctx.hero.state.position = v3(0, -GAME_CONFIG.DESIGN_HEIGHT / 2 + 60, 0)

    this.ai = new ArenaAI()
    this.hud = new ArenaHUD()
    this.hud.setup(canvas, heroState.maxHp)

    this.createOpponent(ctx.battleRoot!, heroState)
    this.startRound()
  }

  private createOpponent(battleRoot: Node, heroState: any) {
    const ratio = 1.3
    const node = PlaceholderFactory.createColoredNode('arena_opponent', 32, 48, new Color(180, 50, 50, 255))
    node.setParent(battleRoot)

    const hpBarBg = PlaceholderFactory.createColoredNode('opponent_hp_bg', 120, 6, new Color(60, 20, 20, 200))
    hpBarBg.setParent(node)
    hpBarBg.setPosition(v3(0, -30, 0))
    const hpBarFill = PlaceholderFactory.createColoredNode('opponent_hp_fill', 120, 6, new Color(255, 80, 80, 255))
    hpBarFill.setParent(hpBarBg)
    hpBarFill.setPosition(v3(0, 0, 1))

    const label = node.addComponent(Label)
    label.fontSize = 10
    label.lineHeight = 14
    label.horizontalAlign = 2
    label.color = new Color(255, 255, 220, 255)
    label.string = 'AI'

    this.opponent = {
      node,
      hp: Math.round(heroState.maxHp * ratio),
      maxHp: Math.round(heroState.maxHp * ratio),
      x: 0,
      y: GAME_CONFIG.DESIGN_HEIGHT / 2 - 80,
      hpBarFill,
    }
    node.setPosition(v3(this.opponent.x, this.opponent.y, 0))
  }

  private startRound() {
    if (!this.opponent) return
    this.opponent.hp = this.opponent.maxHp
    this.opponent.x = 0
    this.opponent.y = GAME_CONFIG.DESIGN_HEIGHT / 2 - 80
    this.opponent.node.setPosition(v3(this.opponent.x, this.opponent.y, 0))
    this.opponent.node.active = true
    this.updateOpponentHpBar()

    this.cleanupOpponentBullets()

    const ctx = GameContext.get()
    ctx.hero.state.hp = ctx.hero.state.maxHp
    ctx.hero.state.position = v3(0, -GAME_CONFIG.DESIGN_HEIGHT / 2 + 60, 0)
    // 回合开始回满血，用 HeroHealed 初始化血条，避免每回合误播受击音效与震屏
    eventBus.emit(GameEvent.HeroHealed, ctx.hero.state.maxHp)
    eventBus.emit(GameEvent.ShieldChanged, ctx.hero.state.shieldCount)

    GameContext.arenaHomingTarget = { x: this.opponent.x, y: this.opponent.y }
    ctx.hero.aimTarget = v3(this.opponent.x, this.opponent.y, 0)

    this.state = 'active'
    this.hud?.setRound(this.round, this.maxRounds)
  }

  update(dt: number) {
    if (this.state === 'over') return

    if (this.state === 'transition') {
      this.transitionTimer -= dt
      if (this.transitionTimer <= 0) {
        if (this.playerWins >= 2 || this.opponentWins >= 2) {
          this.endMatch()
        } else {
          this.round++
          this.startRound()
        }
      }
      return
    }

    const ctx = GameContext.get()
    if (ctx.hero.state.hp <= 0) { this.endRound(false); return }
    if (this.opponent && this.opponent.hp <= 0) { this.endRound(true); return }

    ctx.hero.update(dt)
    ctx.bullets.update(dt)
    ctx.hero.animator.update(dt)

    this.updateOpponentBullets(dt)
    this.ai?.update(dt, this.opponent!, ctx.hero.state.position, this)
    this.checkBulletCollisions()
    this.hud?.updateHp(ctx.hero.state.hp, ctx.hero.state.maxHp, this.opponent?.hp ?? 0, this.opponent?.maxHp ?? 1)
  }

  private updateOpponentBullets(dt: number) {
    const halfH = GAME_CONFIG.DESIGN_HEIGHT / 2
    const halfW = GAME_CONFIG.DESIGN_WIDTH / 2
    for (let i = this.opponentBullets.length - 1; i >= 0; i--) {
      const b = this.opponentBullets[i]
      if (!b.alive) continue
      b.x += b.dx * b.speed * dt
      b.y += b.dy * b.speed * dt
      b.node.setPosition(v3(b.x, b.y, 0))
      if (b.y < -halfH - 50 || b.y > halfH + 50 || b.x < -halfW - 50 || b.x > halfW + 50) {
        this.recycleOpponentBullet(b, i)
      }
    }
  }

  fireOpponentBullet(x: number, y: number, dx: number, dy: number) {
    const node = PoolManager.getInstance().get('bullet')
    if (!node || !this.opponent) return
    const battleRoot = this.opponent.node.parent
    if (battleRoot) node.setParent(battleRoot)
    node.setPosition(v3(x, y, 0))
    node.active = true
    const len = Math.sqrt(dx * dx + dy * dy)
    if (len === 0) return
    this.opponentBullets.push({
      node, x, y, dx: dx / len, dy: dy / len,
      speed: GAME_CONFIG.BULLET_SPEED * 0.9,
      alive: true,
    })
  }

  private checkBulletCollisions() {
    const ctx = GameContext.get()
    const heroPos = ctx.hero.state.position
    const heroHitRadius = 20

    for (let i = this.opponentBullets.length - 1; i >= 0; i--) {
      const b = this.opponentBullets[i]
      if (!b.alive) continue
      const dx = b.x - heroPos.x
      const dy = b.y - heroPos.y
      if (dx * dx + dy * dy < heroHitRadius * heroHitRadius) {
        this.recycleOpponentBullet(b, i)
        ctx.hero.takeDamage(Math.round(ctx.hero.state.attackDamage * 0.8))
        if (ctx.hero.state.hp <= 0) return
      }
    }

    if (!this.opponent) return
    const oppPos = this.opponent.node.position
    const oppHitRadius = 28
    for (const b of ctx.bullets.getActiveBullets()) {
      if (!b.alive) continue
      const bp = b.node.position
      const dx = bp.x - oppPos.x
      const dy = bp.y - oppPos.y
      if (dx * dx + dy * dy < oppHitRadius * oppHitRadius) {
        this.opponent.hp -= b.baseAttack
        b.pierceCount--
        eventBus.emit(GameEvent.DamageNumber, `${b.baseAttack}`, { x: oppPos.x, y: oppPos.y + 20 })
        if (b.pierceCount < 0) { b.alive = false; ctx.bullets.recycle(b) }
        this.updateOpponentHpBar()
        if (this.opponent.hp <= 0) return
      }
    }
  }

  private updateOpponentHpBar() {
    if (!this.opponent || !this.opponent.hpBarFill) return
    const pct = Math.max(0, this.opponent.hp / this.opponent.maxHp)
    this.opponent.hpBarFill.setScale(v3(pct, 1, 1))
  }

  private recycleOpponentBullet(b: OpponentBullet, index: number) {
    b.alive = false
    b.node.active = false
    for (let ci = b.node.children.length - 1; ci >= 0; ci--) {
      b.node.children[ci].removeFromParent()
    }
    PoolManager.getInstance().put('bullet', b.node)
    this.opponentBullets.splice(index, 1)
  }

  private cleanupOpponentBullets() {
    for (let i = this.opponentBullets.length - 1; i >= 0; i--) {
      this.recycleOpponentBullet(this.opponentBullets[i], i)
    }
  }

  private endRound(playerWon: boolean) {
    if (playerWon) this.playerWins++
    else this.opponentWins++

    const ctx = GameContext.get()
    ctx.hero.aimTarget = null
    GameContext.arenaHomingTarget = null

    this.state = 'transition'
    this.transitionTimer = 2
    this.hud?.showRoundResult(playerWon)
  }

  private endMatch() {
    this.state = 'over'
    const playerWon = this.playerWins >= 2
    this.cleanupOpponentBullets()

    const ctx = GameContext.get()
    ctx.hero.aimTarget = null
    GameContext.arenaHomingTarget = null

    const canvas = GameContext.get().battleRoot?.parent
    if (!canvas) return

    const isCanvas = (n: Node) => n.name === 'Canvas'
    let canvasNode = canvas
    while (canvasNode.parent && !isCanvas(canvasNode)) canvasNode = canvasNode.parent
    if (!isCanvas(canvasNode)) canvasNode = canvas

    this.matchResultNode = new Node('ArenaResult')
    this.matchResultNode.setParent(canvasNode)
    this.matchResultNode.setPosition(v3(0, 0, 100))

    const bg = PlaceholderFactory.createColoredNode('result_bg', 300, 200, new Color(0, 0, 0, 200))
    bg.setParent(this.matchResultNode)
    bg.setPosition(v3(0, 0, 0))

    const titleLbl = this.matchResultNode.addComponent(Label)
    titleLbl.node.setPosition(v3(0, 60, 1))
    titleLbl.fontSize = 28
    titleLbl.lineHeight = 36
    titleLbl.horizontalAlign = 1
    titleLbl.color = playerWon ? new Color(255, 215, 0, 255) : new Color(200, 150, 150, 255)
    titleLbl.string = playerWon ? '胜利！' : '失败'

    const scoreLbl = new Node('Score').addComponent(Label)
    scoreLbl.node.setParent(this.matchResultNode)
    scoreLbl.node.setPosition(v3(0, 20, 1))
    scoreLbl.fontSize = 20
    scoreLbl.lineHeight = 28
    scoreLbl.horizontalAlign = 1
    scoreLbl.color = new Color(255, 255, 255, 255)
    scoreLbl.string = `${this.playerWins} - ${this.opponentWins}`

    const diamondReward = playerWon ? 20 : 5
    const save = SaveManager.get()
    if (save) {
      save.diamond = (save.diamond ?? 0) + diamondReward
      SaveManager.save()
    }

    const rewardLbl = new Node('Reward').addComponent(Label)
    rewardLbl.node.setParent(this.matchResultNode)
    rewardLbl.node.setPosition(v3(0, -20, 1))
    rewardLbl.fontSize = 16
    rewardLbl.lineHeight = 22
    rewardLbl.horizontalAlign = 1
    rewardLbl.color = new Color(100, 200, 255, 255)
    rewardLbl.string = `奖励：${diamondReward} 💎`

    const btnBg = PlaceholderFactory.createColoredNode('home_btn', 160, 40, new Color(60, 140, 60, 230))
    btnBg.setParent(this.matchResultNode)
    btnBg.setPosition(v3(0, -70, 1))
    const btn = btnBg.addComponent(Button)
    const btnLbl = btnBg.addComponent(Label)
    btnLbl.fontSize = 16
    btnLbl.lineHeight = 22
    btnLbl.horizontalAlign = 1
    btnLbl.verticalAlign = 1
    btnLbl.color = new Color(255, 255, 255, 255)
    btnLbl.string = '返回主页'
    btn.node.on(Button.EventType.CLICK, () => {
      SceneManager.goHome()
    })
  }

  cleanup() {
    this.cleanupOpponentBullets()
    this.matchResultNode?.destroy()
    this.opponent?.node.destroy()
    this.hud?.cleanup()
  }
}
