/**
 * 静态道具增益配置
 * 左侧通道：数量少(8-12)、血量高(200-400)、增益强
 * 右侧通道：数量多(12-20)、血量低(50-150)、增益弱
 */

export type BuffType = 'attack' | 'critRate' | 'critDamage' | 'bulletCount' | 'penetration' | 'fireRate' | 'roleCount';

export interface BuffConfig {
    type: BuffType;
    label: string;      // 显示文本，如 "攻击+1999"
    value: number;      // 实际加成数值
    suffix: string;     // 后缀，如 "%"
}

/** 左侧通道增益池（强力，指数增长） */
export const LEFT_BUFF_POOL: BuffConfig[] = [
    { type: 'attack', label: '攻击+', value: 1999, suffix: '' },
    { type: 'attack', label: '攻击+', value: 2999, suffix: '' },
    { type: 'critDamage', label: '暴伤+', value: 40, suffix: '%' },
    { type: 'critDamage', label: '暴伤+', value: 60, suffix: '%' },
    { type: 'critDamage', label: '暴伤+', value: 80, suffix: '%' },
    { type: 'penetration', label: '穿透+', value: 1, suffix: '' },
    { type: 'bulletCount', label: '弹道+', value: 1, suffix: '' },
    { type: 'fireRate', label: '攻速+', value: 1.2, suffix: 'x' },
    { type: 'roleCount', label: '角色+', value: 1, suffix: '' },
    { type: 'attack', label: '攻击+', value: 3999, suffix: '' },
];

/** 右侧通道增益池（弱力，线性增长） */
export const RIGHT_BUFF_POOL: BuffConfig[] = [
    { type: 'attack', label: '攻击+', value: 599, suffix: '' },
    { type: 'attack', label: '攻击+', value: 799, suffix: '' },
    { type: 'attack', label: '攻击+', value: 999, suffix: '' },
    { type: 'attack', label: '攻击+', value: 1299, suffix: '' },
    { type: 'critRate', label: '暴击+', value: 10, suffix: '%' },
    { type: 'critRate', label: '暴击+', value: 15, suffix: '%' },
    { type: 'critRate', label: '暴击+', value: 20, suffix: '%' },
    { type: 'bulletCount', label: '弹道+', value: 1, suffix: '' },
    { type: 'penetration', label: '穿透+', value: 1, suffix: '' },
    { type: 'fireRate', label: '攻速+', value: 1.1, suffix: 'x' },
];

/**
 * 根据位置(index)和通道选择增益
 * 左侧：指数增长 - 越靠后越强
 * 右侧：线性增长 - 越靠后略强
 */
export function getBuffForPosition(index: number, totalCount: number, lane: 'left' | 'right'): BuffConfig {
    const t = totalCount > 1 ? index / (totalCount - 1) : 0; // 0~1

    const pool = lane === 'left' ? LEFT_BUFF_POOL : RIGHT_BUFF_POOL;

    // 根据位置从池中选择，越靠后选越后面的（更强的）
    const poolIndex = Math.min(
        Math.floor(t * pool.length * (lane === 'left' ? 1.2 : 0.8)),
        pool.length - 1
    );

    return pool[poolIndex];
}
