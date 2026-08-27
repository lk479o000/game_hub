/**
 * 全局游戏常量配置
 */
export const GameConfig = {
    // 画布基准尺寸
    DESIGN_WIDTH: 750,
    DESIGN_HEIGHT: 1334,

    // 通道宽度占比
    LEFT_LANE_RATIO: 0.20,
    CENTER_LANE_RATIO: 0.60,
    RIGHT_LANE_RATIO: 0.20,

    // 防御碰撞线距底部距离(px)
    COLLISION_LINE_OFFSET: 120,

    // 角色操作区域高度(px)
    PLAYER_AREA_HEIGHT: 150,

    // 子弹基础参数
    BULLET_BASE_SPEED: 600,
    BULLET_BASE_DAMAGE_ENEMY: 1,
    BULLET_BASE_DAMAGE_ITEM: 1, // 固定1点，不受攻击力加成
    BULLET_BASE_INTERVAL: 1.0, // 秒

    // 基地生命值
    BASE_HP: 20,

    // 敌人碰线扣血
    DAMAGE_NORMAL: 1,
    DAMAGE_ELITE: 3,
    DAMAGE_MINI_BOSS: 5,
    DAMAGE_BIG_BOSS: 10,

    // 敌人类型血量倍率
    HP_ELITE_MULT: 5,
    HP_MINI_BOSS_MULT: 15,
    HP_BIG_BOSS_MULT: 30,

    // 移动道具增益上限（隐藏）
    MOVING_ITEM_BONUS_MAX_NORMAL: 1,
    MOVING_ITEM_BONUS_MAX_RARE: 2,
    MOVING_ITEM_RARE_CHANCE: 0.05, // 5%概率+2

    // 道具通道配置
    LEFT_ITEM_COUNT_MIN: 8,
    LEFT_ITEM_COUNT_MAX: 12,
    LEFT_ITEM_HP_MIN: 200,
    LEFT_ITEM_HP_MAX: 400,
    RIGHT_ITEM_COUNT_MIN: 12,
    RIGHT_ITEM_COUNT_MAX: 20,
    RIGHT_ITEM_HP_MIN: 50,
    RIGHT_ITEM_HP_MAX: 150,

    // 物理碰撞组
    GROUP_BULLET: 1,
    GROUP_ENEMY: 2,
    GROUP_ITEM: 4,
    GROUP_MOVING_ITEM: 8,

    // 对象池初始容量
    POOL_BULLET: 50,
    POOL_ENEMY: 30,
    POOL_ITEM: 40,
    POOL_DAMAGE_NUM: 20,

    // 倍速选项
    SPEED_OPTIONS: [1, 2, 3] as const,

    // 角色基础属性
    BASE_ROLE_COUNT: 1,
    BASE_BULLET_COUNT: 1,
    BASE_PENETRATION: 0,

    // 拖动限制（距边缘最小距离）
    DRAG_MARGIN: 30,
};
