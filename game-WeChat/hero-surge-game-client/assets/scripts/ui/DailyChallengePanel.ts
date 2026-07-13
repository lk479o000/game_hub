import { _decorator, Component, Node, Label, Color, v3, Button } from 'cc'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { PlatformManager } from '../platform/PlatformManager'
import { SceneManager } from '../core/SceneManager'
import { SaveManager } from '../systems/SaveManager'
import { RankEntry } from '../platform/PlatformAdapter'
import { I18n } from '../utils/I18n'

const { ccclass } = _decorator

@ccclass('DailyChallengePanel')
export class DailyChallengePanel extends Component {
  private overlay: Node | null = null

  show() {
    if (this.overlay) return

    const overlay = PlaceholderFactory.createColoredNode('daily_overlay', 500, 800, new Color(0, 0, 0, 200))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 50))
    this.overlay = overlay

    const panel = PlaceholderFactory.createColoredNode('daily_panel', 340, 460, new Color(10, 10, 35, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 0, 1))

    const titleN = new Node('Title')
    titleN.setParent(panel)
    titleN.setPosition(v3(0, 210, 1))
    const tl = titleN.addComponent(Label)
    tl.fontSize = 22
    tl.lineHeight = 30
    tl.horizontalAlign = 1
    tl.color = new Color(255, 215, 0, 255)
    tl.string = '每日挑战'

    const dateN = new Node('Date')
    dateN.setParent(panel)
    dateN.setPosition(v3(0, 185, 1))
    const dl = dateN.addComponent(Label)
    dl.fontSize = 12
    dl.lineHeight = 16
    dl.horizontalAlign = 1
    dl.color = new Color(180, 180, 200, 255)
    const d = new Date()
    dl.string = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

    const startBg = PlaceholderFactory.createColoredNode('start_btn', 200, 44, new Color(60, 130, 60, 230))
    startBg.setParent(panel)
    startBg.setPosition(v3(0, 140, 1))
    const sl = startBg.addComponent(Label)
    sl.fontSize = 18
    sl.lineHeight = 26
    sl.horizontalAlign = 1
    sl.verticalAlign = 1
    sl.color = new Color(255, 255, 255, 255)
    sl.string = '开始挑战'
    startBg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
      this.close()
      SceneManager.goDailyChallenge()
    })

    const rankN = new Node('RankTitle')
    rankN.setParent(panel)
    rankN.setPosition(v3(0, 90, 1))
    const rtl = rankN.addComponent(Label)
    rtl.fontSize = 14
    rtl.lineHeight = 18
    rtl.horizontalAlign = 1
    rtl.color = new Color(200, 200, 220, 255)
    rtl.string = '好友排行榜'

    const loadingN = new Node('Loading')
    loadingN.setParent(panel)
    loadingN.setPosition(v3(0, 50, 1))
    const ll = loadingN.addComponent(Label)
    ll.fontSize = 11
    ll.lineHeight = 15
    ll.horizontalAlign = 1
    ll.color = new Color(120, 120, 140, 255)
    ll.string = '加载中...'

    this.loadLeaderboard(panel, loadingN)

    const backBg = PlaceholderFactory.createColoredNode('back_btn', 140, 36, new Color(120, 60, 60, 230))
    backBg.setParent(panel)
    backBg.setPosition(v3(0, -210, 1))
    const bl = backBg.addComponent(Label)
    bl.fontSize = 16
    bl.lineHeight = 22
    bl.horizontalAlign = 1
    bl.verticalAlign = 1
    bl.color = new Color(255, 255, 255, 255)
    bl.string = '返回'
    backBg.addComponent(Button).node.on(Button.EventType.CLICK, () => this.close())
  }

  private async loadLeaderboard(panel: Node, loadingN: Node) {
    try {
      const adapter = PlatformManager.getAdapter()
      const ranks = await adapter.getDailyLeaderboard()
      loadingN.destroy()
      const save = SaveManager.get()
      const myScore = save?.dailyBestScore ?? 0

      const myScoreN = new Node('MyScore')
      myScoreN.setParent(panel)
      myScoreN.setPosition(v3(0, 55, 1))
      const msl = myScoreN.addComponent(Label)
      msl.fontSize = 12
      msl.lineHeight = 16
      msl.horizontalAlign = 1
      msl.color = new Color(255, 215, 0, 255)
      msl.string = myScore > 0 ? `我的最佳: ${myScore}` : '今日还未挑战'

      let y = 30
      const maxShow = 10
      for (let i = 0; i < Math.min(ranks.length, maxShow); i++) {
        const r = ranks[i]
        const rowN = new Node(`rank_${i}`)
        rowN.setParent(panel)
        rowN.setPosition(v3(0, y, 1))
        y -= 24
        const rl = rowN.addComponent(Label)
        rl.fontSize = 11
        rl.lineHeight = 15
        rl.color = new Color(200, 200, 220, 255)
        rl.string = `#${r.rank}  ${r.nickname}  ${r.score}`
      }
      if (ranks.length === 0) {
        const emptyN = new Node('Empty')
        emptyN.setParent(panel)
        emptyN.setPosition(v3(0, 30, 1))
        const el = emptyN.addComponent(Label)
        el.fontSize = 11
        el.lineHeight = 15
        el.horizontalAlign = 1
        el.color = new Color(120, 120, 140, 255)
        el.string = '暂无好友数据'
      }
    } catch {
      loadingN.destroy()
      const errN = new Node('Error')
      errN.setParent(panel)
      errN.setPosition(v3(0, 30, 1))
      const el = errN.addComponent(Label)
      el.fontSize = 11
      el.lineHeight = 15
      el.horizontalAlign = 1
      el.color = new Color(180, 80, 80, 255)
      el.string = '加载失败'
    }
  }

  close() {
    if (this.overlay) {
      this.overlay.destroy()
      this.overlay = null
    }
  }

  onDestroy() {
    this.overlay?.destroy()
    this.overlay = null
  }
}