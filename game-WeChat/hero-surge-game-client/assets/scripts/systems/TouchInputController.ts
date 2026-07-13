import { _decorator, Component, EventTouch, Input, Node, UITransform } from 'cc'
import { GAME_CONFIG } from '../../config/GameConfig'
import { GameContext } from '../core/GameContext'

const { ccclass } = _decorator

/** 挂载在 Canvas 上，将触摸事件转发给 InputSystem */
@ccclass('TouchInputController')
export class TouchInputController extends Component {
  onLoad() {
    this.node.on(Input.EventType.TOUCH_START, this.onTouchStart, this)
    this.node.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this)
    this.node.on(Input.EventType.TOUCH_END, this.onTouchEnd, this)
    this.node.on(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this)
  }

  onDestroy() {
    this.node.off(Input.EventType.TOUCH_START, this.onTouchStart, this)
    this.node.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this)
    this.node.off(Input.EventType.TOUCH_END, this.onTouchEnd, this)
    this.node.off(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this)
  }

  private toDesignX(uiX: number): number {
    return uiX - GAME_CONFIG.DESIGN_WIDTH / 2
  }

  private onTouchStart(event: EventTouch) {
    const ui = event.getUILocation()
    GameContext.get().input.onTouchStart(this.toDesignX(ui.x))
  }

  private onTouchMove(event: EventTouch) {
    const ui = event.getUILocation()
    GameContext.get().input.onTouchMove(this.toDesignX(ui.x))
  }

  private onTouchEnd(_event: EventTouch) {
    GameContext.get().input.onTouchEnd()
  }
}
