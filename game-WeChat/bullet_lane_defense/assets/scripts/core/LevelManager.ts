import { _decorator, Component } from 'cc';
import { LEVEL_DATA, LevelConfig, WaveConfig, generateWaveConfig } from '../config/LevelData';
import { GameConfig } from '../config/GameConfig';
import { GameManager } from './GameManager';
import { EventBus, GameEvents } from './EventBus';

const { ccclass, property } = _decorator;

@ccclass('LevelManager')
export class LevelManager extends Component {
    private static _instance: LevelManager;
    public static get instance(): LevelManager { return this._instance; }

    private _levelConfig!: LevelConfig;
    private _currentWaveIndex: number = 0;
    private _wavesCompleted: number = 0;

    public get levelConfig(): LevelConfig { return this._levelConfig; }
    public get totalWaves(): number { return this._levelConfig.waves; }
    public get currentWaveIndex(): number { return this._currentWaveIndex; }
    public get isLastWave(): boolean { return this._currentWaveIndex >= this._levelConfig.waves - 1; }

    onLoad() {
        LevelManager._instance = this;
    }

    onDestroy() {
        if (LevelManager._instance === this) {
            LevelManager._instance = null!;
        }
    }

    /** 初始化当前关卡数据 */
    public initLevel(levelId: number): void {
        const config = LEVEL_DATA.find(l => l.id === levelId);
        if (!config) {
            console.error(`关卡 ${levelId} 不存在`);
            return;
        }
        this._levelConfig = { ...config };
        this._currentWaveIndex = 0;
        this._wavesCompleted = 0;
    }

    /** 获取当前波次配置 */
    public getCurrentWaveConfig(): WaveConfig {
        return generateWaveConfig(this._currentWaveIndex, this._levelConfig);
    }

    /** 推进到下一波 */
    public advanceWave(): boolean {
        this._currentWaveIndex++;
        this._wavesCompleted++;

        if (this._currentWaveIndex >= this._levelConfig.waves) {
            return true; // 所有波次完成
        }
        return false;
    }

    /** 获取左侧道具配置（从关卡数据计算） */
    public getLeftItemConfig() {
        return {
            count: this._levelConfig.leftItems.count,
            hpMin: this._levelConfig.leftItems.hpMin,
            hpMax: this._levelConfig.leftItems.hpMax,
            barrierMultiplier: this._levelConfig.barrier.leftMultiplier,
        };
    }

    /** 获取右侧道具配置 */
    public getRightItemConfig() {
        return {
            count: this._levelConfig.rightItems.count,
            hpMin: this._levelConfig.rightItems.hpMin,
            hpMax: this._levelConfig.rightItems.hpMax,
            barrierMultiplier: this._levelConfig.barrier.rightMultiplier,
        };
    }

    /** 获取移动道具需求范围 */
    public getMovingItemDemand() {
        return this._levelConfig.movingItemDemand;
    }

    /** 重置波次 */
    public resetWaves(): void {
        this._currentWaveIndex = 0;
        this._wavesCompleted = 0;
    }
}
