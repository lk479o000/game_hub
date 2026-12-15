"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BOARD_CARD_MIN_SCALE = exports.PLAYER_NAMES = exports.COLOR_ORDER = exports.PLAYER_COLORS = exports.DEBUG_BRIDGE_ENABLED = exports.COMBO_STAR_CAP = exports.REVIVE_MAX_PER_MATCH = exports.HINT_FREE_PER_MATCH = exports.AI_DELAY_MAX = exports.AI_DELAY_MIN = exports.MIN_PLAYER_COUNT = exports.MAX_PLAYER_COUNT = exports.DEFAULT_PLAYER_COUNT = exports.DECK_SIZE = exports.WORLD_LIMIT = exports.FREE_PLACE_GAP = exports.OTHER_CARD_OVERLAP_RATIO = exports.MAX_OVERLAP_RATIO = exports.MIN_OVERLAP_RATIO = exports.DOT_RADIUS = exports.SOCKET_SIZE = exports.SOCKET_INSET_Y = exports.SOCKET_INSET_X = exports.CARD_H = exports.CARD_W = void 0;
exports.calcStarReward = calcStarReward;
/** 卡牌世界尺寸（宽 1，高 1.4） */
exports.CARD_W = 1;
exports.CARD_H = 1.4;
/** 四个角槽位相对卡牌中心的坐标 */
exports.SOCKET_INSET_X = 0.29;
exports.SOCKET_INSET_Y = 0.43;
exports.SOCKET_SIZE = 0.22;
exports.DOT_RADIUS = 0.018;
/** 合法位阈值 */
exports.MIN_OVERLAP_RATIO = 0.04;
exports.MAX_OVERLAP_RATIO = 0.72;
exports.OTHER_CARD_OVERLAP_RATIO = 0.005;
exports.FREE_PLACE_GAP = 0.18;
exports.WORLD_LIMIT = 60;
/** 牌组 */
exports.DECK_SIZE = 18;
exports.DEFAULT_PLAYER_COUNT = 3;
exports.MAX_PLAYER_COUNT = 4;
exports.MIN_PLAYER_COUNT = 2;
/** AI 延迟（毫秒） */
exports.AI_DELAY_MIN = 550;
exports.AI_DELAY_MAX = 900;
/** 每局免费提示次数（超出后看激励视频） */
exports.HINT_FREE_PER_MATCH = 1;
/** 每局最多回溯次数（广告复活） */
exports.REVIVE_MAX_PER_MATCH = 1;
/** 叠击连击的星币加成上限（每级 +2 星币） */
exports.COMBO_STAR_CAP = 5;
/** 开发期调试桥；发布前改为 false */
exports.DEBUG_BRIDGE_ENABLED = true;
exports.PLAYER_COLORS = {
    blue: { key: 'blue', name: '蓝', hex: '#4aa8ff', dark: '#123a63', light: '#9fd0ff', symbol: '●' },
    red: { key: 'red', name: '红', hex: '#ff5d6c', dark: '#5c1620', light: '#ffb3ba', symbol: '▲' },
    green: { key: 'green', name: '绿', hex: '#3ddc97', dark: '#0f3d2c', light: '#a8f0cf', symbol: '■' },
    orange: { key: 'orange', name: '橙', hex: '#ffa64d', dark: '#4d2c0d', light: '#ffd6a6', symbol: '◆' },
    purple: { key: 'purple', name: '紫', hex: '#b98cff', dark: '#2f1f52', light: '#dcc7ff', symbol: '★' },
    pink: { key: 'pink', name: '粉', hex: '#ff8ccf', dark: '#4d1f3b', light: '#ffc7e8', symbol: '✦' },
};
exports.COLOR_ORDER = ['blue', 'red', 'green', 'orange', 'purple', 'pink'];
exports.PLAYER_NAMES = ['你', '赤焰', '青藤', '金雀'];
/** 每局星币奖励：基础 + 露点 + 叠击加成（叠击只影响元货币，不影响胜负） */
function calcStarReward(humanScore, bestCombo = 0) {
    const comboBonus = Math.min(Math.max(0, bestCombo), exports.COMBO_STAR_CAP) * 2;
    return 10 + Math.floor(humanScore / 3) + comboBonus;
}
/** 棋盘卡牌最小显示宽度（px），保证形状可辨认 */
exports.BOARD_CARD_MIN_SCALE = 24;
