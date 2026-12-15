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
/** 开发期调试桥（tt.__XIAODIE_DEBUG__）；发布前必须改为 false，首页会同步显示提示 */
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
function calcStarReward(humanScore, bestCombo = 0, multiplier = 1) {
    const comboBonus = Math.min(Math.max(0, bestCombo), exports.COMBO_STAR_CAP) * 2;
    const base = 10 + Math.floor(humanScore / 3) + comboBonus;
    return Math.max(1, Math.round(base * (multiplier > 0 ? multiplier : 1)));
}
/** 棋盘卡牌最小显示宽度（px），保证形状可辨认 */
exports.BOARD_CARD_MIN_SCALE = 24;
/**
 * 对局模式：决定牌堆张数、AI 基础强度与星币倍率。
 * deckSize 会写进 match.deckSize，UI 与结算都从这里取，避免各处硬编码 18。
 */
exports.GAME_MODES = {
    classic: { key: 'classic', name: '经典局', deckSize: 18, aiBase: 1, rewardMul: 1, tag: '18 张 · 标准', desc: '标准节奏，适合熟悉规则与练手' },
    blitz: { key: 'blitz', name: '快攻局', deckSize: 12, aiBase: 1, rewardMul: 0.8, tag: '12 张 · 速战', desc: '牌更少、回合更短，适合碎片时间' },
    expert: { key: 'expert', name: '极限局', deckSize: 18, aiBase: 2, rewardMul: 1.6, tag: '18 张 · AI 强化', desc: 'AI 全速封锁，容错更低、星币更高' },
};
exports.MODE_ORDER = ['classic', 'blitz', 'expert'];
/** 每日挑战：全网同种子，每天只记录最佳一次成绩 */
exports.DAILY_MODE = {
    key: 'daily',
    name: '每日挑战',
    deckSize: 18,
    aiBase: 3,
    rewardMul: 1.4,
    tag: '每日 1 次',
    desc: '同日期同牌序，挑战全球同款牌局',
};
exports.DAILY_REWARD = 60;
/** 每日挑战段位：按当日最佳露点结算，只在该段位首次达成时补发星币 */
exports.DAILY_TIERS = [
    { key: 'bronze', name: '铜牌', min: 8, bonus: 20 },
    { key: 'silver', name: '银牌', min: 12, bonus: 45 },
    { key: 'gold', name: '金牌', min: 16, bonus: 80 },
];
/** 连续打卡里程碑（达到当天数时补发一次） */
exports.DAILY_STREAK_REWARDS = { 3: 50, 7: 150 };
/** 新手保护：前 N 局额外免费提示、首局自动用 2 人快攻局 + 分步引导 */
exports.NEW_PLAYER_MATCHES = 3;
exports.NEW_PLAYER_FREE_HINTS = 2;
exports.FIRST_MATCH_GUIDE_PLACEMENTS = 3;
exports.AI_LEVEL_LABELS = { 1: '★☆☆ 轻松', 2: '★★☆ 标准', 3: '★★★ 压迫' };
/** AI 强度：模式基础强度 + 熟练度（每 5 局 +1，最多 +2，封顶 3） */
function aiLevelFor(modeKey, matches) {
    const mode = exports.GAME_MODES[modeKey] || exports.GAME_MODES.classic;
    const bonus = Math.min(2, Math.floor(Math.max(0, matches || 0) / 5));
    return Math.max(1, Math.min(3, mode.aiBase + bonus));
}
exports.aiLevelFor = aiLevelFor;
/** AI 思考延迟随强度递减（毫秒） */
function aiDelayFor(level) {
    if (level >= 3)
        return { min: 380, max: 620 };
    if (level === 2)
        return { min: 520, max: 820 };
    return { min: 700, max: 1000 };
}
exports.aiDelayFor = aiDelayFor;

