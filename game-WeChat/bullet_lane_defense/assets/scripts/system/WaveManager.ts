import { _decorator, Component } from 'cc';

import { EventBus, GameEvents } from '../core/EventBus';
import { GameManager } from '../core/GameManager';
import { LevelManager } from '../core/LevelManager';
import { EnemyManager } from '../entity/EnemyManager';

const { ccclass, property } = _decorator;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Delay (seconds) between clearing a wave and starting the next one */
const WAVE_CLEAR_DELAY = 2.0;

// ---------------------------------------------------------------------------
// WaveManager component
// ---------------------------------------------------------------------------

/**
 * Manages the wave-spawning flow for a single battle session.
 *
 * Responsibilities:
 * - Listens for GAME_START and kicks off wave 0 after a short delay.
 * - On each wave: emits WAVE_START, delegates spawning to EnemyManager,
 *   and tracks how many enemies are still alive.
 * - When all enemies are dead (or have reached the collision line), triggers
 *   a wave-clear delay, then either starts the next wave or declares victory.
 * - Provides reset() for retrying the level.
 */
@ccclass('WaveManager')
export class WaveManager extends Component {

    // ---- Private state ------------------------------------------------------

    /** Whether a wave is currently active (enemies spawning / alive) */
    private _waveInProgress: boolean = false;

    /** Number of enemies currently alive (spawned but not killed or reached line) */
    private _enemiesAlive: number = 0;

    /** Whether we are in the delay between waves */
    private _waitingForNextWave: boolean = false;

    /** Countdown timer for the inter-wave delay */
    private _waveCountdown: number = 0;

    /** The wave index we are about to start (0-based) */
    private _nextWaveIndex: number = 0;

    /** Whether the initial battle start has been triggered */
    private _battleStarted: boolean = false;

    // ---- Lifecycle ----------------------------------------------------------

    onLoad(): void {
        const bus = EventBus.instance;

        // Game start signal
        bus.on(GameEvents.GAME_START, this._onGameStart, this);

        // Enemy lifecycle events
        bus.on(GameEvents.ENEMY_KILLED, this._onEnemyKilled, this);
        bus.on(GameEvents.ENEMY_REACHED_LINE, this._onEnemyReachedLine, this);
    }

    onDestroy(): void {
        const bus = EventBus.instance;
        bus.off(GameEvents.GAME_START, this._onGameStart, this);
        bus.off(GameEvents.ENEMY_KILLED, this._onEnemyKilled, this);
        bus.off(GameEvents.ENEMY_REACHED_LINE, this._onEnemyReachedLine, this);
    }

    update(dt: number): void {
        // Handle inter-wave countdown
        if (this._waitingForNextWave) {
            this._waveCountdown -= dt;

            if (this._waveCountdown <= 0) {
                this._waitingForNextWave = false;
                this._waveCountdown = 0;
                this._startNextWave();
            }
            return;
        }

        // Check if the current wave is complete
        if (this._waveInProgress && this._enemiesAlive <= 0) {
            this._onWaveCleared();
        }
    }

    // ---- Public API ---------------------------------------------------------

    /**
     * Called when the game enters battle state. Begins the wave sequence
     * after a brief delay so the scene has time to finish loading.
     */
    public startBattle(): void {
        if (this._battleStarted) return;
        this._battleStarted = true;

        this._nextWaveIndex = 0;
        this._enemiesAlive = 0;
        this._waveInProgress = false;
        this._waitingForNextWave = false;

        // Small initial delay before wave 0 starts
        this._waitingForNextWave = true;
        this._waveCountdown = 1.0;
    }

    /**
     * Reset all state for retrying the level.
     */
    public reset(): void {
        this._waveInProgress = false;
        this._enemiesAlive = 0;
        this._waitingForNextWave = false;
        this._waveCountdown = 0;
        this._nextWaveIndex = 0;
        this._battleStarted = false;
    }

    // ---- Private — wave flow ------------------------------------------------

    /**
     * Start the next wave: emit WAVE_START, increment wave counter, and let
     * EnemyManager pick up the event to spawn enemies.
     */
    private _startNextWave(): void {
        const gm = GameManager.instance;
        const lm = LevelManager.instance;

        if (!gm || !lm) {
            console.error('[WaveManager] GameManager or LevelManager not available');
            return;
        }

        // Advance the wave counter in both GameManager and LevelManager
        gm.nextWave();
        const allDone = lm.advanceWave();

        // Emit wave start so EnemyManager can spawn
        EventBus.instance.emit(GameEvents.WAVE_START, this._nextWaveIndex);

        // Count enemies that will be spawned this wave
        const waveConfig = lm.getCurrentWaveConfig();
        let enemyCount = 0;
        if (waveConfig && waveConfig.enemies) {
            for (const entry of waveConfig.enemies) {
                enemyCount += entry.count;
            }
        }
        this._enemiesAlive = enemyCount;
        this._waveInProgress = true;

        // Show toast with wave number
        const waveNum = this._nextWaveIndex + 1;
        EventBus.instance.emit(GameEvents.SHOW_TOAST, `第${waveNum}波`);

        this._nextWaveIndex++;
    }

    /**
     * Called when all enemies in the current wave are dead.
     * Triggers the clear delay, then advances or declares victory.
     */
    private _onWaveCleared(): void {
        this._waveInProgress = false;

        // Emit wave clear event
        EventBus.instance.emit(GameEvents.WAVE_CLEAR);

        const lm = LevelManager.instance;
        const gm = GameManager.instance;

        if (!lm || !gm) return;

        // Check if this was the last wave
        if (lm.isLastWave || this._nextWaveIndex >= lm.totalWaves) {
            // All waves cleared -- victory!
            gm.onGameWin();
            return;
        }

        // Start countdown to next wave
        this._waitingForNextWave = true;
        this._waveCountdown = WAVE_CLEAR_DELAY;
    }

    // ---- Event handlers -----------------------------------------------------

    private _onGameStart(): void {
        this.startBattle();
    }

    /**
     * An enemy was killed -- decrement alive count.
     * The event may carry (enemyNode, enemyType, reward) but we only need the count.
     */
    private _onEnemyKilled(): void {
        if (!this._waveInProgress) return;
        this._enemiesAlive = Math.max(0, this._enemiesAlive - 1);
    }

    /**
     * An enemy reached the collision line -- decrement alive count.
     * The event carries (damage) but we only need the count.
     */
    private _onEnemyReachedLine(): void {
        if (!this._waveInProgress) return;
        this._enemiesAlive = Math.max(0, this._enemiesAlive - 1);
    }
}
