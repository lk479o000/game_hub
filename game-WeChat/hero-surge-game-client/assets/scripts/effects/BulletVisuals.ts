import { Node, Sprite, SpriteFrame, resources, Color } from 'cc'
import { ElementType } from '../../config/GameConfig'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'

const BULLET_SPRITE_MAP: Record<string, string> = {
  none:    'sprites/atlas/bullets/bullet_normal_01',
  fire:    'sprites/atlas/bullets/bullet_fire_01',
  ice:     'sprites/atlas/bullets/bullet_ice_01',
  shadow:  'sprites/atlas/bullets/bullet_shadow_01',
  thunder: 'sprites/atlas/bullets/bullet_thunder_01',
  water:   'sprites/atlas/bullets/bullet_water_01',
  light:   'sprites/atlas/bullets/bullet_light_01',
}

const BULLET_COLORS: Record<string, Color> = {
  none:    new Color(255, 220, 60, 255),
  fire:    new Color(255, 100, 50, 255),
  ice:     new Color(100, 200, 255, 255),
  shadow:  new Color(180, 60, 200, 255),
  thunder: new Color(255, 255, 100, 255),
  water:   new Color(80, 180, 255, 255),
  light:   new Color(255, 255, 200, 255),
}

const loadedFrames: Map<string, SpriteFrame> = new Map()

export function applyBulletVisual(node: Node, element: ElementType) {
  const path = BULLET_SPRITE_MAP[element] ?? BULLET_SPRITE_MAP.none
  const existing = loadedFrames.get(path)
  if (existing) {
    const sprite = node.getComponent(Sprite) ?? node.addComponent(Sprite)
    sprite.spriteFrame = existing
    return
  }

  resources.load(path, SpriteFrame, (err, frame) => {
    if (err || !frame) {
      const sprite = node.getComponent(Sprite) ?? node.addComponent(Sprite)
      sprite.spriteFrame = PlaceholderFactory.getWhiteFrame()
      sprite.color = BULLET_COLORS[element] ?? BULLET_COLORS.none
      return
    }
    loadedFrames.set(path, frame)
    const sprite = node.getComponent(Sprite) ?? node.addComponent(Sprite)
    sprite.spriteFrame = frame
    sprite.color = new Color(255, 255, 255, 255)
  })
}

export function applyBulletColor(node: Node, element: ElementType) {
  const sprite = node.getComponent(Sprite) ?? node.addComponent(Sprite)
  if (!sprite.spriteFrame) {
    sprite.spriteFrame = PlaceholderFactory.getWhiteFrame()
  }
  sprite.color = BULLET_COLORS[element] ?? BULLET_COLORS.none
}
