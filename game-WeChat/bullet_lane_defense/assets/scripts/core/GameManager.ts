import { _decorator, Component, director, Node, find } from 'cc';
import { EventBus, GameEvents } from './EventBus';

const { ccclass, property } = _decorator;

/** 游戏状态枚举 */
export enum GameState {
    MENU = 'menu',
    LEVEL_SELECT = 'levelSelect',
    LOADING = 'loading',
    BATTLE = 'battle',
    PAUSED = 'paused',
    RESULT_WIN = 'resultWin',
    RESULT_LOSE = 'resultLose',
}

@ccclass('GameManager')
export class GameManager extends Component {
    private static _instance: GameManager;
    public static get instance(): GameManager { return this._instance; }

    /** 当前游戏状态 */
    private _state: GameState = GameState.MENU;
    public get state(): GameState { return this._state; }

    /** 当前选中关卡ID (1~8) */
    private _currentLevel: number = 1;
    public get currentLevel(): number { return this._currentLevel; }

    /** 当前波次索引 (从0开始) */
    private _currentWave: number = 0;
    public get currentWave(): number { return this._currentWave; }

    /** 当前游戏速度倍率 */
    private _speedMultiplier: number = 1;
    public get speedMultiplier(): number { return this._speedMultiplier; }

    /** 基地生命值 */
    private _baseHp: number = 20;
    public get baseHp(): number { return this._baseHp; }

    /** 已通关关卡列表 */
    private _unlockedLevels: Set<number> = new Set([1]);

    /** 金币 */
    private _coins: number = 0;
    public get coins(): number { return this._coins; }

    /** 总击杀数 */
    private _totalKills: number = 0;

    /** 运行时：玩家属性加成 */
    private _bonusAttack: number = 0;
    private _bonusFireRate: number = 1; // 乘算
    private _bonusBulletCount: number = 0;
    private _bonusRoleCount: number = 0;
    private _bonusPenetration: number = 0;
    private _bonusCritRate: number = 0;
    private _bonusCritDamage: number = 0;

    public get bonusAttack(): number { return this._bonusAttack; }
    public get bonusFireRate(): number { return this._bonusFireRate; }
    public get bonusBulletCount(): number { return this._bonusBulletCount; }
    public get bonusRoleCount(): number { return this._bonusRoleCount; }
    public get bonusPenetration(): number { return this._bonusPenetration; }
    public get bonusCritRate(): number { return this._bonusCritRate; }
    public get bonusCritDamage(): number { return this._bonusCritDamage; }

    onLoad() {
        if (GameManager._instance && GameManager._instance !== this) {
            this.node.destroy();
            return;
        }
        GameManager._instance = this;
        director.addPersistRootNode(this.node);

        // 加载存档
        this._loadSave();

        // 注册事件
        this._registerEvents();
    }

    onDestroy() {
        if (GameManager._instance === this) {
            GameManager._instance = null!;
        }
    }

    private _registerEvents() {
        const bus = EventBus.instance;
        bus.on(GameEvents.ENEMY_REACHED_LINE, this._onEnemyReachedLine.bind(this));
        bus.on(GameEvents.ENEMY_KILLED, this._onEnemyKilled.bind(this));
        bus.on(GameEvents.BUFF_APPLIED, this._onBuffApplied.bind(this));
        bus.on(GameEvents.MOVING_ITEM_PENALTY, this._onMovingItemPenalty.bind(this));
        bus.on(GameEvents.MOVING_ITEM_TRIGGERED, this._onMovingItemTriggered.bind(this));
    }

    /** 切换游戏状态 */
    public changeState(newState: GameState): void {
        const old = this._state;
        this._state = newState;
        EventBus.instance.emit(GameEvents.GAME_STATE_CHANGED, newState, old);
    }

    /** 选择关卡并开始游戏 */
    public startLevel(levelId: number): void {
        if (!this._unlockedLevels.has(levelId)) return;

        this._currentLevel = levelId;
        this._currentWave = 0;
        this._baseHp = 20;
        this._speedMultiplier = 1;

        // 重置加成属性
        this._bonusAttack = 0;
        this._bonusFireRate = 1;
        this._bonusBulletCount = 0;
        this._bonusRoleCount = 0;
        this._bonusPenetration = 0;
        this._bonusCritRate = 0;
        this._bonusCritDamage = 0;

        this.changeState(GameState.LOADING);

        // 加载战斗场景
        director.loadScene('BattleScene', () => {
            this.changeState(GameState.BATTLE);
            EventBus.instance.emit(GameEvents.GAME_START);
        });
    }

    /** 推进到下一波 */
    public nextWave(): void {
        this._currentWave++;
    }

    /** 切换倍速 */
    public toggleSpeed(): void {
        const speeds = [1, 2, 3];
        const idx = speeds.indexOf(this._speedMultiplier);
        this._speedMultiplier = speeds[(idx + 1) % speeds.length];
        EventBus.instance.emit(GameEvents.SPEED_CHANGED, this._speedMultiplier);
    }

    /** 伤害基地 */
    public damageBase(amount: number): void {
        this._baseHp = Math.max(0, this._baseHp - amount);
        EventBus.instance.emit(GameEvents.BASE_HP_CHANGED, this._baseHp);

        if (this._baseHp <= 0) {
            this._onGameLose();
        }
    }

    /** 应用增益buff */
    private _onBuffApplied(type: string, value: number): void {
        switch (type) {
            case 'attack':
                this._bonusAttack += value;
                break;
            case 'fireRate':
                this._bonusFireRate *= value;
                break;
            case 'bulletCount':
                this._bonusBulletCount += value;
                break;
            case 'roleCount':
                this._bonusRoleCount += value;
                EventBus.instance.emit(GameEvents.ROLE_COUNT_CHANGED);
                break;
            case 'penetration':
                this._bonusPenetration += value;
                break;
            case 'critRate':
                this._bonusCritRate += value;
                break;
            case 'critDamage':
                this._bonusCritDamage += value;
                break;
        }
        EventBus.instance.emit(GameEvents.PLAYER_ATTR_CHANGED);
    }

    private _onEnemyReachedLine(damage: number): void {
        this.damageBase(damage);
    }

    private _onEnemyKilled(): void {
        this._totalKills++;
    }

    private _onMovingItemTriggered(type: string, value: number): void {
        this._onBuffApplied(type, value);
    }

    private _onMovingItemPenalty(amount: number): void {
        this.damageBase(amount);
    }

    /** 游戏胜利 */
    public onGameWin(): void {
        this._coins += 100 + this._currentLevel * 20;
        if (this._currentLevel < 8) {
            this._unlockedLevels.add(this._currentLevel + 1);
        }
        this._save();
        this.changeState(GameState.RESULT_WIN);
    }

    private _onGameLose(): void {
        this._coins += Math.floor(this._totalKills * 0.5);
        this._save();
        this.changeState(GameState.RESULT_LOSE);
    }

    /** 返回主菜单 */
    public backToMenu(): void {
        director.loadScene('MenuScene', () => {
            this.changeState(GameState.MENU);
        });
    }

    /** 进入关卡选择 */
    public goToLevelSelect(): void {
        this.changeState(GameState.LEVEL_SELECT);
    }

    /** 重新挑战当前关卡 */
    public retryLevel(): void {
        this.startLevel(this._currentLevel);
    }

    /** 获取关卡是否已解锁 */
    public isLevelUnlocked(levelId: number): boolean {
        return this._unlockedLevels.has(levelId);
    }

    // ========== 存档系统 ==========

    private _save(): void {
        try {
            const data = {
                unlockedLevels: Array.from(this._unlockedLevels),
                coins: this._coins,
                totalKills: this._totalKills,
            };
            wx?.setStorageSync('bullet_lane_save', JSON.stringify(data));
        } catch (e) {
            console.warn('存档保存失败:', e);
        }
    }

    private _loadSave(): void {
        try {
            const raw = wx?.getStorageSync('bullet_lane_save');
            if (raw) {
                const data = JSON.parse(raw);
                this._unlockedLevels = new Set(data.unlockedLevels || [1]);
                this._coins = data.coins || 0;
                this._totalKills = data.totalKills || 0;
            }
        } catch (e) {
            console.warn('存档加载失败:', e);
        }
    }
}
