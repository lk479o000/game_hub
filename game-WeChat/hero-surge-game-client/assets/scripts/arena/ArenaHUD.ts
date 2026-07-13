import { Node, v3, Color, Label } from 'cc'
import { PlaceholderFactory } from '../effects/PlaceholderFactory'
import { GAME_CONFIG } from '../../config/GameConfig'

const HEIGHT = GAME_CONFIG.DESIGN_HEIGHT
const HALF_H = HEIGHT / 2

export class ArenaHUD {
  private canvas: Node | null = null
  private root: Node | null = null
  private playerHpFill: Node | null = null
  private opponentHpFill: Node | null = null
  private roundLabel: Label | null = null
  private roundResultRoot: Node | null = null

  getCanvas(): Node | null { return this.canvas }

  setup(canvas: Node, playerMaxHp: number) {
    this.canvas = canvas
    this.root = new Node('ArenaHUD')
    this.root.setParent(canvas)
    this.root.setPosition(v3(0, 0, 50))

    this.createHpBar(-HALF_H + 20, true, playerMaxHp)
    this.createHpBar(HALF_H - 30, false, 0)

    this.createRoundIndicator()
  }

  private createHpBar(y: number, isPlayer: boolean, maxHp: number) {
    const barWidth = 180
    const barHeight = 10

    const bg = PlaceholderFactory.createColoredNode(
      `hp_bg_${isPlayer ? 'p' : 'o'}`, barWidth, barHeight,
      new Color(40, 40, 40, 200),
    )
    bg.setParent(this.root!)
    bg.setPosition(v3(0, y, 0))

    const fill = PlaceholderFactory.createColoredNode(
      `hp_fill_${isPlayer ? 'p' : 'o'}`, barWidth - 4, barHeight - 4,
      isPlayer ? new Color(80, 200, 80, 255) : new Color(255, 80, 80, 255),
    )
    fill.setParent(bg)
    fill.setPosition(v3(0, 0, 1))
    bg['_hpFill'] = fill

    const label = new Node(`hp_label_${isPlayer ? 'p' : 'o'}`).addComponent(Label)
    label.node.setParent(this.root!)
    label.node.setPosition(v3(0, y - 14, 1))
    label.fontSize = 10
    label.lineHeight = 14
    label.horizontalAlign = 1
    label.color = new Color(200, 200, 200, 255)
    label.string = isPlayer ? '你' : 'AI 对手'

    if (isPlayer) this.playerHpFill = fill
    else this.opponentHpFill = fill
  }

  private createRoundIndicator() {
    const label = new Node('RoundLabel').addComponent(Label)
    label.node.setParent(this.root!)
    label.node.setPosition(v3(0, HALF_H - 65, 1))
    label.fontSize = 16
    label.lineHeight = 22
    label.horizontalAlign = 1
    label.color = new Color(255, 220, 100, 255)
    label.string = '回合 1/3'
    this.roundLabel = label

    this.roundResultRoot = new Node('RoundResult')
    this.roundResultRoot.setParent(this.root!)
    this.roundResultRoot.setPosition(v3(0, 0, 2))
    this.roundResultRoot.active = false
  }

  setRound(current: number, max: number) {
    if (this.roundLabel) this.roundLabel.string = `回合 ${current}/${max}`
    this.roundResultRoot!.active = false
  }

  showRoundResult(playerWon: boolean) {
    const root = this.roundResultRoot!
    root.active = true
    root.removeAllChildren()

    const bg = PlaceholderFactory.createColoredNode('rr_bg', 200, 60, new Color(0, 0, 0, 180))
    bg.setParent(root)
    bg.setPosition(v3(0, 0, 0))

    const label = bg.addComponent(Label)
    label.fontSize = 24
    label.lineHeight = 32
    label.horizontalAlign = 1
    label.verticalAlign = 1
    label.color = playerWon ? new Color(100, 255, 100, 255) : new Color(255, 100, 100, 255)
    label.string = playerWon ? '你赢了本局！' : '你输了本局'
  }

  updateHp(playerHp: number, playerMaxHp: number, opponentHp: number, opponentMaxHp: number) {
    if (this.playerHpFill) {
      this.playerHpFill.setScale(v3(Math.max(0, playerHp / playerMaxHp), 1, 1))
    }
    if (this.opponentHpFill) {
      this.opponentHpFill.setScale(v3(Math.max(0, opponentHp / opponentMaxHp), 1, 1))
    }
  }

  cleanup() {
    this.root?.destroy()
    this.root = null
    this.canvas = null
  }
}
