/**
 * 8个关卡的难度配置数据
 */
export interface BarrierConfig {
    leftMultiplier: number;  // 左侧屏障倍率 (0=无屏障)
    rightMultiplier: number; // 右侧屏障倍率
}

export interface LaneItemConfig {
    count: number;      // 道具总数
    hpMin: number;      // 最小血量（命中次数）
    hpMax: number;      // 最大血量
}

export interface LevelConfig {
    id: number;
    name: string;
    waves: number;           // 总波次数
    enemySpeedMult: number;  // 敌人速度倍率
    barrier: BarrierConfig;
    leftItems: LaneItemConfig;
    rightItems: LaneItemConfig;
    movingItemDemand: { min: number; max: number }; // 负值范围（击打需求）
    bossWaveInterval: number; // Boss出现波次间隔 (0=无Boss)
}

export const LEVEL_DATA: LevelConfig[] = [
    {
        id: 1,
        name: '新手通道',
        waves: 5,
        enemySpeedMult: 0.6,
        barrier: { leftMultiplier: 2, rightMultiplier: 0 },
        leftItems: { count: 8, hpMin: 200, hpMax: 200 },
        rightItems: { count: 12, hpMin: 80, hpMax: 80 },
        movingItemDemand: { min: -5, max: -8 },
        bossWaveInterval: 0,
    },
    {
        id: 2,
        name: '初级防御',
        waves: 6,
        enemySpeedMult: 0.7,
        barrier: { leftMultiplier: 2, rightMultiplier: 0 },
        leftItems: { count: 9, hpMin: 220, hpMax: 260 },
        rightItems: { count: 13, hpMin: 90, hpMax: 110 },
        movingItemDemand: { min: -6, max: -10 },
        bossWaveInterval: 0,
    },
    {
        id: 3,
        name: '双重屏障',
        waves: 8,
        enemySpeedMult: 0.8,
        barrier: { leftMultiplier: 2, rightMultiplier: 2 },
        leftItems: { count: 10, hpMin: 240, hpMax: 300 },
        rightItems: { count: 15, hpMin: 100, hpMax: 130 },
        movingItemDemand: { min: -10, max: -15 },
        bossWaveInterval: 0,
    },
    {
        id: 4,
        name: '强化攻势',
        waves: 10,
        enemySpeedMult: 0.85,
        barrier: { leftMultiplier: 2, rightMultiplier: 2 },
        leftItems: { count: 10, hpMin: 260, hpMax: 320 },
        rightItems: { count: 16, hpMin: 110, hpMax: 140 },
        movingItemDemand: { min: -12, max: -18 },
        bossWaveInterval: 5,
    },
    {
        id: 5,
        name: '精英挑战',
        waves: 12,
        enemySpeedMult: 0.9,
        barrier: { leftMultiplier: 2, rightMultiplier: 3 },
        leftItems: { count: 11, hpMin: 280, hpMax: 350 },
        rightItems: { count: 17, hpMin: 120, hpMax: 150 },
        movingItemDemand: { min: -14, max: -20 },
        bossWaveInterval: 5,
    },
    {
        id: 6,
        name: '三倍裂变',
        waves: 13,
        enemySpeedMult: 0.95,
        barrier: { leftMultiplier: 3, rightMultiplier: 3 },
        leftItems: { count: 11, hpMin: 300, hpMax: 370 },
        rightItems: { count: 18, hpMin: 130, hpMax: 160 },
        movingItemDemand: { min: -16, max: -25 },
        bossWaveInterval: 5,
    },
    {
        id: 7,
        name: '最终试炼',
        waves: 14,
        enemySpeedMult: 1.0,
        barrier: { leftMultiplier: 3, rightMultiplier: 3 },
        leftItems: { count: 12, hpMin: 340, hpMax: 380 },
        rightItems: { count: 19, hpMin: 140, hpMax: 170 },
        movingItemDemand: { min: -20, max: -30 },
        bossWaveInterval: 5,
    },
    {
        id: 8,
        name: '终极防线',
        waves: 15,
        enemySpeedMult: 1.1,
        barrier: { leftMultiplier: 3, rightMultiplier: 3 },
        leftItems: { count: 12, hpMin: 360, hpMax: 400 },
        rightItems: { count: 20, hpMin: 150, hpMax: 180 },
        movingItemDemand: { min: -22, max: -35 },
        bossWaveInterval: 4,
    },
];

/**
 * 敌人波次数据模板
 */
export interface WaveEnemyConfig {
    type: 'normal' | 'elite' | 'miniBoss' | 'bigBoss';
    count: number;
    hp: number;
    speed: number;
    spawnInterval: number; // 每个敌人生成间隔(秒)
}

export interface WaveConfig {
    enemies: WaveEnemyConfig[];
    hasMovingItem: boolean;
    movingItemCount: number;
    itemSpawnDelay: number; // 道具在敌人之后多久出现(秒)
}

/**
 * 生成某一波次的配置
 */
export function generateWaveConfig(waveIndex: number, levelConfig: LevelConfig): WaveConfig {
    const wave = waveIndex + 1;
    const isEliteWave = levelConfig.bossWaveInterval > 0 && wave % levelConfig.bossWaveInterval === 0;
    const isBossWave = wave === levelConfig.waves;
    const isMiniBossWave = levelConfig.bossWaveInterval > 0 && wave === Math.floor(levelConfig.waves / 2);

    const baseCount = 3 + Math.floor(wave * 1.5);
    const baseHp = 30 + wave * 10;

    const enemies: WaveEnemyConfig[] = [];

    if (isBossWave && levelConfig.waves >= 15) {
        enemies.push({
            type: 'bigBoss',
            count: 1,
            hp: baseHp * 30,
            speed: 30 * levelConfig.enemySpeedMult,
            spawnInterval: 2,
        });
    } else if (isBossWave) {
        enemies.push({
            type: 'miniBoss',
            count: 1,
            hp: baseHp * 15,
            speed: 35 * levelConfig.enemySpeedMult,
            spawnInterval: 2,
        });
    }

    if (isEliteWave || isMiniBossWave) {
        enemies.push({
            type: 'elite',
            count: Math.max(1, Math.floor(baseCount * 0.3)),
            hp: baseHp * 5,
            speed: 40 * levelConfig.enemySpeedMult,
            spawnInterval: 1.2,
        });
    }

    enemies.push({
        type: 'normal',
        count: baseCount,
        hp: baseHp,
        speed: 50 * levelConfig.enemySpeedMult,
        spawnInterval: 0.8,
    });

    const hasMovingItem = wave % 3 === 0 || isEliteWave;

    return {
        enemies,
        hasMovingItem,
        movingItemCount: hasMovingItem ? (isEliteWave ? 2 : 1) : 0,
        itemSpawnDelay: 1.0,
    };
}
