type Callback = (...args: any[]) => void;

export class EventBus {
    private static _instance: EventBus;
    private _listeners: Map<string, Set<Callback>> = new Map();

    static get instance(): EventBus {
        if (!this._instance) {
            this._instance = new EventBus();
        }
        return this._instance;
    }

    on(event: string, callback: Callback): void {
        if (!this._listeners.has(event)) {
            this._listeners.set(event, new Set());
        }
        this._listeners.get(event)!.add(callback);
    }

    off(event: string, callback: Callback): void {
        this._listeners.get(event)?.delete(callback);
    }

    emit(event: string, ...args: any[]): void {
        this._listeners.get(event)?.forEach(cb => {
            try { cb(...args); } catch (e) { console.error(`EventBus error on "${event}":`, e); }
        });
    }

    clear(): void {
        this._listeners.clear();
    }
}

/** 事件名称常量 */
export const GameEvents = {
    // 游戏状态
    GAME_STATE_CHANGED: 'game:stateChanged',
    GAME_START: 'game:start',
    GAME_PAUSE: 'game:pause',
    GAME_RESUME: 'game:resume',
    GAME_OVER: 'game:over',
    GAME_WIN: 'game:win',

    // 战斗
    WAVE_START: 'battle:waveStart',
    WAVE_CLEAR: 'battle:waveClear',
    ENEMY_SPAWNED: 'battle:enemySpawned',
    ENEMY_KILLED: 'battle:enemyKilled',
    ENEMY_REACHED_LINE: 'battle:enemyReachedLine',

    // 玩家
    PLAYER_SHOOT: 'player:shoot',

    // 玩家属性
    PLAYER_ATTR_CHANGED: 'player:attrChanged',
    BASE_HP_CHANGED: 'player:baseHpChanged',
    ROLE_COUNT_CHANGED: 'player:roleCountChanged',
    BULLET_COUNT_CHANGED: 'player:bulletCountChanged',

    // 道具
    STATIC_ITEM_DESTROYED: 'item:staticDestroyed',
    MOVING_ITEM_REVEALED: 'item:movingItemRevealed',
    MOVING_ITEM_TRIGGERED: 'item:movingItemTriggered',
    MOVING_ITEM_PENALTY: 'item:movingItemPenalty',
    BUFF_APPLIED: 'item:buffApplied',

    // UI
    SHOW_DAMAGE: 'ui:showDamage',
    SHOW_TOAST: 'ui:showToast',
    SPEED_CHANGED: 'ui:speedChanged',
    LEVEL_SELECTED: 'ui:levelSelected',
};
