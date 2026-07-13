import { Node, Sprite, Color, v3, tween, Tween, find } from 'cc'

let flashNode: Node | null = null
let flashTween: Tween<Sprite> | null = null

export function flashScreen(color: Color, duration = 0.3, fadeOut = 0.3) {
  const canvas = find('Canvas')
  if (!canvas) return
  let flash = canvas.getChildByName('__flashOverlay')
  if (!flash) {
    flash = new Node('__flashOverlay')
    flash.addComponent(Sprite)
    canvas.addChild(flash)
    flash.setPosition(v3(0, 0, 999))
    flashNode = flash
  }
  flash.active = true
  const sprite = flash.getComponent(Sprite)!
  sprite.color = color
  flash.setScale(v3(50, 50, 1))
  if (flashTween) { flashTween.stop(); flashTween = null }
  flashTween = tween(sprite)
    .delay(duration)
    .to(fadeOut, { color: new Color(color.r, color.g, color.b, 0) })
    .call(() => {
      if (flash && flash.isValid) flash.active = false
      sprite.color = color
      flashTween = null
    })
    .start()
}
