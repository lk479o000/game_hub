import { Node, Sprite, SpriteFrame, resources } from 'cc'

const ENEMY_MOVE_FRAME_COUNT: Record<string, number> = {
  normal:     4,
  fast:       4,
  tank:       4,
  shooter:    4,
  elite:      4,
  boss:       4,
  splitter:   4,
  bomber:     4,
  mine_layer: 4,
  healer:     4,
  laser:      4,
  chaser:     4,
}

const ENEMY_BASE_PATH: Record<string, string> = {
  normal:     'sprites/atlas/enemies/enemy_normal_move_',
  fast:       'sprites/atlas/enemies/enemy_fast_move_',
  tank:       'sprites/atlas/enemies/enemy_tank_move_',
  shooter:    'sprites/atlas/enemies/enemy_shooter_move_',
  elite:      'sprites/atlas/enemies/enemy_elite_move_',
  boss:       'sprites/atlas/enemies/boss_stage1_idle_',
  splitter:   'sprites/atlas/enemies/enemy_normal_move_',
  bomber:     'sprites/atlas/enemies/enemy_fast_move_',
  mine_layer: 'sprites/atlas/enemies/enemy_tank_move_',
  healer:     'sprites/atlas/enemies/enemy_shooter_move_',
  laser:      'sprites/atlas/enemies/enemy_elite_move_',
  chaser:     'sprites/atlas/enemies/enemy_fast_move_',
}

const cachedFrames: Map<string, SpriteFrame[]> = new Map()

export function loadEnemyFrames(type: string, cb: () => void) {
  const cacheKey = `move_${type}`
  if (cachedFrames.has(cacheKey)) { cb(); return }

  const basePath = ENEMY_BASE_PATH[type]
  if (!basePath) { cb(); return }

  const count = ENEMY_MOVE_FRAME_COUNT[type] ?? 1
  const frames: SpriteFrame[] = []
  let loaded = 0
  for (let i = 1; i <= count; i++) {
    const num = i.toString().padStart(2, '0')
    resources.load(`${basePath}${num}`, SpriteFrame, (err, frame) => {
      loaded++
      if (!err && frame) frames.push(frame)
      if (loaded === count) {
        if (frames.length > 0) cachedFrames.set(cacheKey, frames)
        cb()
      }
    })
  }
}

export function animateEnemyFrame(node: Node, type: string, _dt: number, time: number, fps = 8): boolean {
  const cacheKey = `move_${type}`
  const frames = cachedFrames.get(cacheKey)
  if (!frames || frames.length === 0) return false

  const sprite = node.getComponent(Sprite)
  if (!sprite) return false

  const idx = Math.floor(time * fps) % frames.length
  sprite.spriteFrame = frames[idx]
  return true
}
