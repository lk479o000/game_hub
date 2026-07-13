import { Node, Sprite, SpriteFrame, resources, Color } from 'cc'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'

const ENEMY_SPRITE_MAP: Record<string, string> = {
  normal:     'sprites/atlas/enemies/enemy_normal_move_01',
  fast:       'sprites/atlas/enemies/enemy_fast_move_01',
  tank:       'sprites/atlas/enemies/enemy_tank_move_01',
  shooter:    'sprites/atlas/enemies/enemy_shooter_move_01',
  elite:      'sprites/atlas/enemies/enemy_elite_move_01',
  boss:       'sprites/atlas/enemies/boss_stage1_idle_01',
  splitter:   'sprites/atlas/enemies/enemy_normal_move_01',
  bomber:     'sprites/atlas/enemies/enemy_fast_move_01',
  mine_layer: 'sprites/atlas/enemies/enemy_tank_move_01',
  healer:     'sprites/atlas/enemies/enemy_shooter_move_01',
  laser:      'sprites/atlas/enemies/enemy_elite_move_01',
  chaser:     'sprites/atlas/enemies/enemy_fast_move_01',
}

const ENEMY_COLORS: Record<string, Color> = {
  normal:     new Color(200, 120, 120, 255),
  fast:       new Color(120, 200, 120, 255),
  tank:       new Color(100, 100, 200, 255),
  shooter:    new Color(200, 180, 80, 255),
  elite:      new Color(200, 60, 200, 255),
  boss:       new Color(255, 50, 50, 255),
  splitter:   new Color(120, 200, 200, 255),
  bomber:     new Color(255, 150, 50, 255),
  mine_layer: new Color(200, 100, 200, 255),
  healer:     new Color(80, 200, 120, 255),
  laser:      new Color(100, 200, 255, 255),
}

const loadedFrames: Map<string, SpriteFrame> = new Map()

export function applyEnemyVisual(node: Node, type: string): boolean {
  const path = ENEMY_SPRITE_MAP[type]
  if (!path) return false
  const existing = loadedFrames.get(path)
  if (existing) {
    const sprite = node.getComponent(Sprite)
    if (sprite) {
      sprite.spriteFrame = existing
      sprite.color = new Color(255, 255, 255, 255)
      return true
    }
    return false
  }
  resources.load(path, SpriteFrame, (err, frame) => {
    if (!node.isValid) return
    if (err || !frame) {
      const sprite = node.getComponent(Sprite)
      if (sprite) {
        sprite.spriteFrame = PlaceholderFactory.getWhiteFrame()
        sprite.color = ENEMY_COLORS[type] ?? new Color(200, 120, 120, 255)
      }
      return
    }
    loadedFrames.set(path, frame)
    const sprite = node.getComponent(Sprite)
    if (sprite) {
      sprite.spriteFrame = frame
      sprite.color = new Color(255, 255, 255, 255)
    }
  })
  return true
}

export function getEnemyColor(type: string): Color {
  return ENEMY_COLORS[type] ?? new Color(200, 120, 120, 255)
}
