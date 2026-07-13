import { Node, Sprite, SpriteFrame, resources, Color } from 'cc'
import { PlaceholderFactory } from '../utils/PlaceholderFactory'

type EffectType = 'hit' | 'explode' | 'levelup' | 'pickup' | 'heal' | 'crit' | 'shield_break' | 'spawn' | 'thunder' | 'fire' | 'ice' | 'shadow' | 'water' | 'light' | 'trail'

const EFFECT_PATHS: Record<EffectType, string> = {
  hit:          'sprites/atlas/effects/fx_hit_01',
  explode:      'sprites/atlas/effects/fx_explode_01',
  levelup:      'sprites/atlas/effects/fx_levelup_01',
  pickup:       'sprites/atlas/effects/fx_pickup_01',
  heal:         'sprites/atlas/effects/fx_heal_01',
  crit:         'sprites/atlas/effects/fx_crit_01',
  shield_break: 'sprites/atlas/effects/fx_shield_break_01',
  spawn:        'sprites/atlas/effects/fx_spawn_01',
  thunder:      'sprites/atlas/effects/fx_thunder_attach',
  fire:         'sprites/atlas/effects/fx_fire_attach',
  ice:          'sprites/atlas/effects/fx_ice_attach',
  shadow:       'sprites/atlas/effects/fx_shadow_attach',
  water:        'sprites/atlas/effects/fx_water_attach',
  light:        'sprites/atlas/effects/fx_light_attach',
  trail:        'sprites/atlas/effects/fx_trail_01',
}

const loadedFrames: Map<string, SpriteFrame> = new Map()

const ELEMENT_EFFECT_MAP: Record<string, EffectType> = {
  none:    'hit',
  fire:    'fire',
  ice:     'ice',
  shadow:  'shadow',
  thunder: 'thunder',
  water:   'water',
  light:   'light',
}

export function effectForElement(element: string): EffectType {
  return ELEMENT_EFFECT_MAP[element] ?? 'hit'
}

export function createEffectNode(effect: EffectType, size = 16): Node {
  const path = EFFECT_PATHS[effect]
  const existing = loadedFrames.get(path)
  if (existing) {
    const node = new Node(`fx_${effect}`)
    const sprite = node.addComponent(Sprite)
    sprite.spriteFrame = existing
    sprite.color = new Color(255, 255, 255, 255)
    return node
  }

  const node = PlaceholderFactory.createColoredNode(`fx_${effect}`, size, size, new Color(255, 255, 200, 255))
  resources.load(path, SpriteFrame, (err, frame) => {
    if (err || !frame || !node.isValid) return
    loadedFrames.set(path, frame)
    const sprite = node.getComponent(Sprite)
    if (sprite) {
      sprite.spriteFrame = frame
      sprite.color = new Color(255, 255, 255, 255)
    }
  })
  return node
}
