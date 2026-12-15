import {
  Button, Color, gfx, ImageAsset, Node, Rect, Sprite, SpriteFrame, Texture2D, Tween, UITransform, tween, v3,
} from 'cc'

/** 无美术素材时用纯色块占位，正式素材到位后替换 Prefab 即可 */
export class PlaceholderFactory {
  private static whiteFrame: SpriteFrame | null = null

  static getWhiteFrame(): SpriteFrame {
    if (this.whiteFrame) return this.whiteFrame
    const data = new Uint8Array([255, 255, 255, 255])
    const imageAsset = new ImageAsset()
    imageAsset.reset({
      _data: data,
      width: 1,
      height: 1,
      format: gfx.Format.RGBA8,
      _compressed: false,
    })
    const texture = new Texture2D()
    texture.image = imageAsset
    texture.reset({ width: 1, height: 1, format: gfx.Format.RGBA8 })
    const frame = new SpriteFrame()
    frame.texture = texture
    frame.rect = new Rect(0, 0, 1, 1)
    // 运行时生成的 1×1 纹理不能进动态合图，否则 WebGL2 会报 texSubImage2D 错误
    frame.packable = false
    this.whiteFrame = frame
    return frame
  }

  static createColoredNode(name: string, width: number, height: number, color: Color): Node {
    const node = new Node(name)
    node.addComponent(UITransform).setContentSize(width, height)
    const sprite = node.addComponent(Sprite)
    sprite.spriteFrame = this.getWhiteFrame()
    sprite.color = color
    return node
  }

  static createHeroNode(): Node {
    return this.createColoredNode('Hero', 64, 64, new Color(60, 140, 255, 255))
  }

  static createBulletNode(): Node {
    return this.createColoredNode('Bullet', 16, 24, new Color(255, 220, 60, 255))
  }

  static createEnemyNode(): Node {
    return this.createColoredNode('Enemy', 56, 56, new Color(230, 70, 70, 255))
  }

  /** 给按钮节点添加按压缩放反馈，移动端点击更有确认感 */
  static addPressFeedback(node: Node) {
    const flagNode = node as Node & { __pressFeedbackBound?: boolean }
    if (flagNode.__pressFeedbackBound) return
    flagNode.__pressFeedbackBound = true
    // 按下时才读当前缩放：首页关卡按钮有入场缩放动画，提前固化 base 会把按钮缩到一半
    let base = v3(1, 1, 1)
    const press = () => {
      base = node.scale.clone()
      Tween.stopAllByTarget(node)
      tween(node).to(0.06, { scale: v3(base.x * 0.93, base.y * 0.93, base.z) }).start()
    }
    const release = () => {
      Tween.stopAllByTarget(node)
      tween(node).to(0.1, { scale: v3(base.x, base.y, base.z) }, { easing: 'backOut' }).start()
    }
    node.on(Node.EventType.TOUCH_START, press)
    node.on(Node.EventType.TOUCH_END, release)
    node.on(Node.EventType.TOUCH_CANCEL, release)
  }

  /** 递归给一棵子树里的所有按钮添加按压反馈 */
  static applyPressFeedback(root: Node) {
    if (root.getComponent(Button)) this.addPressFeedback(root)
    for (const child of root.children) this.applyPressFeedback(child)
  }
}
