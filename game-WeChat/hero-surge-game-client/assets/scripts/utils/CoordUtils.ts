import { GAME_CONFIG } from '../../config/GameConfig'

/** 设计分辨率坐标（原点在屏幕中心，y 向上） */
export function designHeroY(): number {
  return GAME_CONFIG.DESIGN_HEIGHT * GAME_CONFIG.HERO_Y_RATIO - GAME_CONFIG.DESIGN_HEIGHT / 2
}

export function clampHeroX(x: number): number {
  const pad = GAME_CONFIG.HERO_BOUNDARY_PADDING
  const half = GAME_CONFIG.DESIGN_WIDTH / 2
  return Math.max(-half + pad, Math.min(half - pad, x))
}
