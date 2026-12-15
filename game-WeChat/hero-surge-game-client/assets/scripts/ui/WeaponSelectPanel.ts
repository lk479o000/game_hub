import { _decorator, Component, Node, Label, Color, v3, tween, Button, find } from 'cc'
import { eventBus, GameEvent } from '../utils/EventBus'
import { GameContext } from '../core/GameContext'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'
import { WeaponConfig, WeaponKey } from '../../config/WeaponConfig'
import { WeaponSlotData } from '../systems/HeroController'

const { ccclass } = _decorator

const SLOT_LABELS = ['武器槽 1', '武器槽 2']

@ccclass('WeaponSelectPanel')
export class WeaponSelectPanel extends Component {
  private overlay: Node | null = null
  private pendingWeapon: WeaponKey | null = null

  onLoad() {
    eventBus.on(GameEvent.WeaponAcquired, this.onWeaponAcquired)
  }

  private onWeaponAcquired = (weaponKey: WeaponKey) => {
    this.pendingWeapon = weaponKey
    this.show(weaponKey)
  }

  private show(weaponKey: WeaponKey) {
    if (this.overlay) this.close()
    const ctx = GameContext.get()
    const slots = ctx.hero.state.weaponSlots
    const def = WeaponConfig.WEAPONS[weaponKey]
    if (!def) return
    eventBus.emit(GameEvent.PauseGame)

    const overlay = PlaceholderFactory.createColoredNode('weapon_select_overlay', 750, 1334, new Color(0, 0, 0, 180))
    overlay.setParent(this.node)
    overlay.setPosition(v3(0, 0, 100))
    this.overlay = overlay

    const panel = PlaceholderFactory.createColoredNode('weapon_select_panel', 460, 340, new Color(10, 10, 40, 240))
    panel.setParent(overlay)
    panel.setPosition(v3(0, 0, 1))

    const titleN = new Node('Title')
    titleN.setParent(panel)
    titleN.setPosition(v3(0, 145, 1))
    const tl = titleN.addComponent(Label)
    tl.fontSize = 18
    tl.lineHeight = 26
    tl.horizontalAlign = 1
    tl.color = new Color(255, 215, 0, 255)
    tl.string = `获得新武器: ${def.label}`

    const descN = new Node('Desc')
    descN.setParent(panel)
    descN.setPosition(v3(0, 112, 1))
    const dl = descN.addComponent(Label)
    dl.fontSize = 12
    dl.lineHeight = 18
    dl.horizontalAlign = 1
    dl.color = new Color(180, 180, 220, 255)
    dl.string = def.description

    const promptN = new Node('Prompt')
    promptN.setParent(panel)
    promptN.setPosition(v3(0, 88, 1))
    const pl = promptN.addComponent(Label)
    pl.fontSize = 11
    pl.lineHeight = 16
    pl.horizontalAlign = 1
    pl.color = new Color(200, 200, 200, 255)
    pl.string = '选择一个武器槽替换（点击槽位）'

    let y = 40
    for (let i = 0; i < WeaponConfig.SLOT_COUNT; i++) {
      const slot = slots[i]
      const label = slot?.label ?? '空'
      const bg = PlaceholderFactory.createColoredNode(`slot_${i}`, 260, 44, new Color(slot ? 30 : 20, slot ? 50 : 30, slot ? 60 : 40, 220))
      bg.setParent(panel)
      bg.setPosition(v3(0, y, 1))
      y -= 54

      const sl = bg.addComponent(Label)
      sl.fontSize = 11
      sl.lineHeight = 15
      sl.string = `${SLOT_LABELS[i]}: ${label}`
      sl.color = slot ? new Color(200, 220, 255, 255) : new Color(120, 120, 160, 255)

      bg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
        ctx.hero.equipWeapon(i, weaponKey)
        eventBus.emit(GameEvent.ResumeGame)
        eventBus.emit(GameEvent.DamageNumber, `替换: ${def.label}`, ctx.hero.state.position)
        this.close()
      })
      PlaceholderFactory.addPressFeedback(bg)
    }

    const discardBg = PlaceholderFactory.createColoredNode('discard', 200, 32, new Color(100, 60, 60, 230))
    discardBg.setParent(panel)
    discardBg.setPosition(v3(0, -110, 1))
    const discLbl = discardBg.addComponent(Label)
    discLbl.fontSize = 13
    discLbl.lineHeight = 18
    discLbl.horizontalAlign = 1
    discLbl.verticalAlign = 1
    discLbl.color = new Color(255, 200, 200, 255)
    discLbl.string = '丢弃（不替换）'
    discardBg.addComponent(Button).node.on(Button.EventType.CLICK, () => {
      eventBus.emit(GameEvent.ResumeGame)
      this.close()
    })
    PlaceholderFactory.addPressFeedback(discardBg)

    panel.setScale(v3(0.3, 0.3, 1))
    tween(panel).to(0.25, { scale: v3(1, 1, 1) }, { easing: 'backOut' }).start()
  }

  close() {
    if (this.overlay) {
      this.overlay.destroy()
      this.overlay = null
    }
    this.pendingWeapon = null
  }

  onDestroy() {
    eventBus.off(GameEvent.WeaponAcquired, this.onWeaponAcquired)
    this.close()
  }
}
