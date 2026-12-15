import type { PlayerColorKey } from '../types/game';

/** 卡牌世界尺寸（宽 1，高 1.4） */
export const CARD_W = 1;
export const CARD_H = 1.4;

/** 四个角槽位相对卡牌中心的坐标 */
export const SOCKET_INSET_X = 0.29;
export const SOCKET_INSET_Y = 0.43;
export const SOCKET_SIZE = 0.22;
export const DOT_RADIUS = 0.018;

/** 合法位阈值 */
export const MIN_OVERLAP_RATIO = 0.04;
export const MAX_OVERLAP_RATIO = 0.72;
export const OTHER_CARD_OVERLAP_RATIO = 0.005;
export const FREE_PLACE_GAP = 0.18;
export const WORLD_LIMIT = 60;

/** 牌组 */
export const DECK_SIZE = 18;
export const DEFAULT_PLAYER_COUNT = 3;
export const MAX_PLAYER_COUNT = 4;
export const MIN_PLAYER_COUNT = 2;

/** AI 延迟（毫秒） */
export const AI_DELAY_MIN = 550;
export const AI_DELAY_MAX = 900;

/** 每局免费提示次数（超出后看激励视频） */
export const HINT_FREE_PER_MATCH = 1;

/** 每局最多回溯次数（广告复活） */
export const REVIVE_MAX_PER_MATCH = 1;

/** 叠击连击的星币加成上限（每级 +2 星币） */
export const COMBO_STAR_CAP = 5;

/** 开发期调试桥；发布前改为 false */
export const DEBUG_BRIDGE_ENABLED = true;

export interface PlayerColorDef {
  key: PlayerColorKey;
  name: string;
  hex: string;
  dark: string;
  light: string;
  symbol: string;
}

export const PLAYER_COLORS: Record<PlayerColorKey, PlayerColorDef> = {
  blue: { key: 'blue', name: '蓝', hex: '#4aa8ff', dark: '#123a63', light: '#9fd0ff', symbol: '●' },
  red: { key: 'red', name: '红', hex: '#ff5d6c', dark: '#5c1620', light: '#ffb3ba', symbol: '▲' },
  green: { key: 'green', name: '绿', hex: '#3ddc97', dark: '#0f3d2c', light: '#a8f0cf', symbol: '■' },
  orange: { key: 'orange', name: '橙', hex: '#ffa64d', dark: '#4d2c0d', light: '#ffd6a6', symbol: '◆' },
  purple: { key: 'purple', name: '紫', hex: '#b98cff', dark: '#2f1f52', light: '#dcc7ff', symbol: '★' },
  pink: { key: 'pink', name: '粉', hex: '#ff8ccf', dark: '#4d1f3b', light: '#ffc7e8', symbol: '✦' },
};

export const COLOR_ORDER: PlayerColorKey[] = ['blue', 'red', 'green', 'orange', 'purple', 'pink'];

export const PLAYER_NAMES = ['你', '赤焰', '青藤', '金雀'];

/** 每局星币奖励：基础 + 露点 + 叠击加成（叠击只影响元货币，不影响胜负） */
export function calcStarReward(humanScore: number, bestCombo = 0): number {
  const comboBonus = Math.min(Math.max(0, bestCombo), COMBO_STAR_CAP) * 2;
  return 10 + Math.floor(humanScore / 3) + comboBonus;
}

/** 棋盘卡牌最小显示宽度（px），保证形状可辨认 */
export const BOARD_CARD_MIN_SCALE = 24;
