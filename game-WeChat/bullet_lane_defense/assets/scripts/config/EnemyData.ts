/**
 * 敌人类型配置
 */
export interface EnemyDataConfig {
    baseHp: number;
    baseSpeed: number;
    color: string;        // 主色调(用于绘制)
    size: number;         // 半径
    damageToBase: number; // 碰线扣血
    hpMult: number;       // 血量倍率
}

export const ENEMY_DATA: Record<string, EnemyDataConfig> = {
    normal: {
        baseHp: 30,
        baseSpeed: 50,
        color: '#FF6B6B',
        size: 18,
        damageToBase: 1,
        hpMult: 1,
    },
    elite: {
        baseHp: 150,
        baseSpeed: 40,
        color: '#FF4444',
        size: 26,
        damageToBase: 3,
        hpMult: 5,
    },
    miniBoss: {
        baseHp: 450,
        baseSpeed: 35,
        color: '#CC00FF',
        size: 35,
        damageToBase: 5,
        hpMult: 15,
    },
    bigBoss: {
        baseHp: 900,
        baseSpeed: 30,
        color: '#FF0000',
        size: 45,
        damageToBase: 10,
        hpMult: 30,
    },
};
