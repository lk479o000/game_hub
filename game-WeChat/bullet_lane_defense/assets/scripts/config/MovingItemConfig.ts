/**
 * 移动道具配置
 * 出现在中央通道，随敌人波次下落
 * 显示负需求数值，击满后揭示隐藏增益上限
 */

import { BuffType } from './StaticItemConfig';

/** 移动道具增益类型（可提供的加成） */
export const MOVING_ITEM_BUFF_TYPES: BuffType[] = [
    'roleCount',
    'bulletCount',
    'penetration',
];

/**
 * 根据关卡阶段生成移动道具参数
 * @param levelId 关卡ID (1-8)
 * @returns 需求范围和增益配置
 */
export function getMovingItemParams(levelId: number): {
    demandMin: number;
    demandMax: number;
    bonusMaxNormal: number;
    bonusMaxRare: number;
    rareChance: number;
} {
    if (levelId <= 3) {
        // 前期：需求低
        return {
            demandMin: -5,
            demandMax: -10,
            bonusMaxNormal: 1,
            bonusMaxRare: 2,
            rareChance: 0.05,
        };
    } else if (levelId <= 6) {
        // 中期：需求中等
        return {
            demandMin: -12,
            demandMax: -20,
            bonusMaxNormal: 1,
            bonusMaxRare: 2,
            rareChance: 0.05,
        };
    } else {
        // 后期：需求高
        return {
            demandMin: -22,
            demandMax: -35,
            bonusMaxNormal: 1,
            bonusMaxRare: 2,
            rareChance: 0.08, // 后期略高概率出+2
        };
    }
}

/**
 * 生成移动道具的随机需求值
 */
export function generateMovingItemDemand(levelId: number): number {
    const params = getMovingItemParams(levelId);
    const range = Math.abs(params.demandMax - params.demandMin);
    return params.demandMin - Math.floor(Math.random() * range);
}

/**
 * 生成移动道具的隐藏增益上限
 */
export function generateMovingItemBonus(levelId: number): number {
    const params = getMovingItemParams(levelId);
    return Math.random() < params.rareChance ? params.bonusMaxRare : params.bonusMaxNormal;
}

/**
 * 随机选择一个移动道具增益类型
 */
export function randomMovingItemType(): BuffType {
    return MOVING_ITEM_BUFF_TYPES[Math.floor(Math.random() * MOVING_ITEM_BUFF_TYPES.length)];
}
