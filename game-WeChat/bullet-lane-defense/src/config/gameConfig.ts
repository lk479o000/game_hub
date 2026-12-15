import { EnemyKind } from '../types/game';

export const CFG = {
  LEFT_LANE_RATIO: 0.2,
  CENTER_LANE_RATIO: 0.6,
  RIGHT_LANE_RATIO: 0.2,

  COLLISION_LINE_OFFSET: 30,
  CHAR_ROW_OFFSET: 14,
  CHAR_SPACING: 26,
  DRAG_MARGIN: 26,

  BASE_HP: 20,
  // 子弹改成沿所在列直上后，一发只覆盖一条列；1.0s 跟不上出怪密度（实测 2/4/5 关从 3/4 掉到 1/4 胜），0.7s 是全关可通关的下限
  SHOOT_INTERVAL: 0.7,
  MIN_SHOOT_INTERVAL: 0.2,
  BULLET_SPEED: 520,
  BULLET_ITEM_DAMAGE: 1,
  ITEM_BOX_HALF_W_RATIO: 0.08,
  ITEM_BOX_H: 40,
  LEFT_ITEM_GAP: 24,
  RIGHT_ITEM_GAP: 12,
  ITEM_TOP_MARGIN: 24,

  ENEMY_DAMAGE: { normal: 1, elite: 3, miniBoss: 5, bigBoss: 10 } as Record<EnemyKind, number>,
  ENEMY_HP_MULT: { normal: 1, elite: 5, miniBoss: 15, bigBoss: 30 } as Record<EnemyKind, number>,
  ENEMY_SIZE: { normal: 22, elite: 32, miniBoss: 44, bigBoss: 56 } as Record<EnemyKind, number>,
  ENEMY_COLOR: {
    normal: '#ff6b6b',
    elite: '#ff3838',
    miniBoss: '#c050ff',
    bigBoss: '#ff2020',
  } as Record<EnemyKind, string>,

  MOVING_ITEM_SIZE: 40,
  MOVING_RARE_CHANCE: 0.06,

  MAX_CHARS: 10,
  MAX_BULLETS_PER_CHAR: 8,
  MAX_PIERCE: 4,
  MAX_CRIT_CHANCE: 0.75,

  WAVE_CLEAR_DELAY: 2.2,
  FIRST_WAVE_DELAY: 1.2,
  ENEMY_GAP_BEHIND_MOVING: 1.6,

  SPEED_OPTIONS: [1, 2, 3] as number[],

  FLOAT_LIFE: 0.9,
  GOLD_PER_KILL: 1,
  WIN_BASE_GOLD: 20,
  WIN_HP_GOLD: 2,
};

export const COLORS = {
  bg: '#0d0d1f',
  centerLane: 'rgba(120, 140, 200, 0.08)',
  laneDivider: 'rgba(255, 255, 255, 0.12)',
  leftFrame: '#f1c40f',
  rightFrame: '#b8c4d8',
  movingFrame: '#e74c3c',
  movingRevealed: '#2ecc71',
  barrier: '#4ad4ff',
  collisionLine: 'rgba(255, 255, 255, 0.55)',
  bullet: '#ffe082',
  splitBullet: '#9be7ff',
  character: '#4dd0e1',
  textWhite: '#ffffff',
  textYellow: '#f1c40f',
  textRed: '#ff5252',
  textGreen: '#2ecc71',
};
