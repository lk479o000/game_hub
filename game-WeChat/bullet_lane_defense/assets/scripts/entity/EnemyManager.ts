import {
    _decorator,
    Component,
    Node,
    UITransform,
    Color,
    Vec3,
    instantiate,
    Prefab,
    Label,
    director,
} from 'cc';

import { GameEvents } from './EventBus';
import { GameManager } from './GameManager';
import { LevelManager, WaveConfig } from './LevelManager';

const { ccclass, property } = _decorator;

/** Enemy type identifiers */
type EnemyType = 'normal' | 'elite' | 'miniBoss' | 'bigBoss';

/** Enemy stat bundle returned by ENEMY_DATA lookups */
interface EnemyEntry {
    baseHp: number;
    baseSpeed: number;
    color: Color;
    size: number;
    damageToBase: number;
    hpMult: number;
}

/** Lightweight runtime record attached to each enemy node */
interface EnemyRuntime {
    type: EnemyType;
    hp: number;
    maxHp: number;
    speed: number;
    damageToBase: number;
    alive: boolean;
}

// ── Shared config ────────────────────────────────────────────────────────────
const DESIGN_WIDTH = 750;
const DESIGN_HEIGHT = 1334;
const COLLISION_LINE_OFFSET = 120;
const CENTER_LANE_RATIO = 0.60;

const LANE_LEFT = DESIGN_WIDTH * (1 - CENTER_LANE_RATIO) / 2;   // 150
const LANE_RIGHT = DESIGN_WIDTH * (1 + CENTER_LANE_RATIO) / 2;  // 600
const SPAWN_Y = DESIGN_HEIGHT + 60; // just above the visible area

const POOL_SIZE = 30;

// ── Enemy data table ─────────────────────────────────────────────────────────
const ENEMY_DATA: Record<EnemyType, EnemyEntry> = {
    normal: {
        baseHp: 30,
        baseSpeed: 120,
        color: new Color(200, 60, 60, 255),
        size: 50,
        damageToBase: 1,
        hpMult: 1.0,
    },
    elite: {
        baseHp: 80,
        baseSpeed: 90,
        color: new Color(180, 30, 180, 255),
        size: 64,
        damageToBase: 2,
        hpMult: 1.3,
    },
    miniBoss: {
        baseHp: 200,
        baseSpeed: 60,
        color: new Color(255, 140, 0, 255),
        size: 80,
        damageToBase: 5,
        hpMult: 1.6,
    },
    bigBoss: {
        baseHp: 500,
        baseSpeed: 40,
        color: new Color(180, 0, 0, 255),
        size: 110,
        damageToBase: 10,
        hpMult: 2.0,
    },
};

// ── Internal object pool ─────────────────────────────────────────────────────
class ObjectPool {
    private _pool: Node[] = [];

    constructor(
        private _template: Node,
        private _maxSize: number,
    ) {
        // Pre-warm
        for (let i = 0; i < _maxSize; i++) {
            const node = instantiate(_template);
            node.active = false;
            this._pool.push(node);
        }
    }

    get(): Node | null {
        // Recycle from pool first
        if (this._pool.length > 0) {
            return this._pool.pop()!;
        }
        // Overflow: instantiate one more (keeps the game running)
        return instantiate(this._template);
    }

    put(node: Node): void {
        node.active = false;
        if (this._pool.length < this._maxSize) {
            this._pool.push(node);
        } else {
            // Pool full – destroy the extra node
            node.destroy();
        }
    }

    putAll(nodes: Node[]): void {
        for (const n of nodes) {
            this.put(n);
        }
    }

    get size(): number {
        return this._pool.length;
    }
}

// ── EnemyManager component ───────────────────────────────────────────────────
@ccclass('EnemyManager')
export class EnemyManager extends Component {
    // ---- Inspector fields ---------------------------------------------------

    @property(Prefab)
    enemyPrefab: Prefab | null = null;

    @property(Node)
    enemyContainer: Node | null = null;

    // ---- Private state ------------------------------------------------------

    private _pool!: ObjectPool;
    private _activeEnemies: Node[] = [];
    private _spawnQueue: WaveConfig['enemies'] = [];
    private _currentSpawnIndex = 0;
    private _spawnTimer = 0;
    private _spawnInterval = 0;
    private _spawning = false;

    // ---- Lifecycle ----------------------------------------------------------

    onLoad(): void {
        // Create pool from the prefab (or fall back to an empty node template)
        const template = this.enemyPrefab
            ? instantiate(this.enemyPrefab)
            : this._buildFallbackTemplate();

        this._pool = new ObjectPool(template, POOL_SIZE);

        // Ensure a container exists
        if (!this.enemyContainer) {
            this.enemyContainer = this.node;
        }

        // Wire up game events
        this.node.on(GameEvents.WAVE_START, this._onWaveStart, this);
    }

    onDestroy(): void {
        this.node.off(GameEvents.WAVE_START, this._onWaveStart, this);
    }

    update(dt: number): void {
        // ── Handle ongoing wave spawning ──────────────────────────────────
        if (this._spawning && this._currentSpawnIndex < this._spawnQueue.length) {
            this._spawnTimer += dt;
            const cfg = this._spawnQueue[this._currentSpawnIndex];
            if (this._spawnTimer >= cfg.spawnInterval) {
                this._spawnTimer -= cfg.spawnInterval;
                this._spawnBatch(cfg);
                this._currentSpawnIndex++;

                if (this._currentSpawnIndex >= this._spawnQueue.length) {
                    this._spawning = false;
                }
            }
        }

        // ── Move all active enemies downward ──────────────────────────────
        const gm = GameManager.instance;
        const speedMult = gm ? gm.speedMultiplier : 1;
        const lineY = COLLISION_LINE_OFFSET;

        for (let i = this._activeEnemies.length - 1; i >= 0; i--) {
            const enemyNode = this._activeEnemies[i];
            if (!enemyNode || !enemyNode.isValid) {
                this._activeEnemies.splice(i, 1);
                continue;
            }

            const runtime = enemyNode.getComponent(EnemyRuntimeComp);
            if (!runtime || !runtime.alive) {
                this._returnToPool(enemyNode);
                this._activeEnemies.splice(i, 1);
                continue;
            }

            const pos = enemyNode.position;
            const moveDelta = runtime.speed * speedMult * dt;
            const newY = pos.y - moveDelta;

            // ── Reached the collision line ────────────────────────────────
            if (newY <= lineY) {
                this.node.emit(
                    GameEvents.ENEMY_REACHED_LINE,
                    runtime.damageToBase,
                );
                // Apply base damage via GameManager
                if (gm) {
                    gm.damageBase(runtime.damageToBase);
                }
                this._returnToPool(enemyNode);
                this._activeEnemies.splice(i, 1);
                continue;
            }

            // Still on screen – update position
            enemyNode.setPosition(pos.x, newY, pos.z);
        }
    }

    // ---- Public API ---------------------------------------------------------

    /**
     * Spawn a single enemy of the given type at (x, y) with overridden stats.
     * Used by external systems (e.g. moving items) to place enemies directly.
     */
    public spawnEnemy(
        type: EnemyType,
        x: number,
        y: number,
        hp?: number,
        speed?: number,
    ): Node | null {
        const data = ENEMY_DATA[type];
        if (!data) {
            console.warn(`[EnemyManager] Unknown enemy type: ${type}`);
            return null;
        }

        const poolNode = this._pool.get();
        if (!poolNode) return null;

        // Configure visual properties
        this._configureEnemyVisual(poolNode, type, data);

        // Attach or update runtime component
        let runtime = poolNode.getComponent(EnemyRuntimeComp);
        if (!runtime) {
            runtime = poolNode.addComponent(EnemyRuntimeComp);
        }

        const finalHp = hp ?? data.baseHp;
        runtime.type = type;
        runtime.hp = finalHp;
        runtime.maxHp = finalHp;
        runtime.speed = speed ?? data.baseSpeed;
        runtime.damageToBase = data.damageToBase;
        runtime.alive = true;

        // Position & activate
        poolNode.setPosition(x, y, 0);
        poolNode.active = true;

        // Ensure the node lives in the container
        if (poolNode.parent !== this.enemyContainer) {
            this.enemyContainer!.addChild(poolNode);
        }

        this._activeEnemies.push(poolNode);

        // Notify listeners
        this.node.emit(GameEvents.ENEMY_SPAWNED, poolNode, type);

        return poolNode;
    }

    /**
     * Spawn an entire wave from a WaveConfig.
     * Enemies are enqueued and spawned sequentially at their spawnInterval.
     */
    public spawnWave(waveConfig: WaveConfig): void {
        this.clearAllEnemies();

        this._spawnQueue = waveConfig.enemies ?? [];
        this._currentSpawnIndex = 0;
        this._spawnTimer = 0;
        this._spawning = true;

        // Immediately spawn the first enemy so there's no initial delay
        if (this._spawnQueue.length > 0) {
            const cfg = this._spawnQueue[0];
            this._spawnBatch(cfg);
            this._currentSpawnIndex++;
            if (this._currentSpawnIndex >= this._spawnQueue.length) {
                this._spawning = false;
            }
        }
    }

    /**
     * Apply damage to a specific enemy node.
     * Reduces HP; if the enemy dies, emits ENEMY_KILLED and returns it to pool.
     */
    public takeDamage(enemyNode: Node, damage: number): void {
        const runtime = enemyNode.getComponent(EnemyRuntimeComp);
        if (!runtime || !runtime.alive) return;

        runtime.hp -= damage;

        // Show floating damage number
        this.node.emit(GameEvents.SHOW_DAMAGE, enemyNode, damage);

        if (runtime.hp <= 0) {
            runtime.alive = false;
            const enemyType = runtime.type;
            const reward = ENEMY_DATA[enemyType]?.damageToBase ?? 1;
            this.node.emit(GameEvents.ENEMY_KILLED, enemyNode, enemyType, reward);
            this._returnToPool(enemyNode);
            const idx = this._activeEnemies.indexOf(enemyNode);
            if (idx !== -1) this._activeEnemies.splice(idx, 1);
        }
    }

    /**
     * Immediately return every active enemy to the pool.
     */
    public clearAllEnemies(): void {
        for (const n of this._activeEnemies) {
            if (n && n.isValid) {
                this._returnToPool(n);
            }
        }
        this._activeEnemies.length = 0;

        this._spawning = false;
        this._spawnQueue = [];
        this._currentSpawnIndex = 0;
        this._spawnTimer = 0;
    }

    /**
     * Returns the count of enemies currently on screen.
     */
    public get activeCount(): number {
        return this._activeEnemies.length;
    }

    // ---- Private helpers ----------------------------------------------------

    private _onWaveStart(): void {
        const waveCfg = LevelManager.instance?.getCurrentWaveConfig();
        if (waveCfg) {
            this.spawnWave(waveCfg);
        }
    }

    /**
     * Spawn all enemies in a single batch entry (type x count) immediately.
     * They are spread across the lane with slight random offsets.
     */
    private _spawnBatch(cfg: { type: string; count: number; hp: number; speed: number }): void {
        for (let i = 0; i < cfg.count; i++) {
            const x = this._randomLaneX();
            const jitter = (Math.random() - 0.5) * 40; // small horizontal jitter per unit
            this.spawnEnemy(
                cfg.type as EnemyType,
                x + jitter,
                SPAWN_Y + i * 30, // stack vertically above screen
                cfg.hp,
                cfg.speed,
            );
        }
    }

    /** Random X within the center lane bounds. */
    private _randomLaneX(): number {
        return LANE_LEFT + Math.random() * (LANE_RIGHT - LANE_LEFT);
    }

    /** Configure node size and colour to match ENEMY_DATA. */
    private _configureEnemyVisual(
        node: Node,
        type: EnemyType,
        data: EnemyEntry,
    ): void {
        const uiTransform = node.getComponent(UITransform);
        if (uiTransform) {
            uiTransform.setContentSize(data.size, data.size);
        }

        // Apply colour through the node's Sprite if present; otherwise tint the UITransform
        const sprite = node.getComponent(_decorator.Sprite);
        if (sprite && sprite.color) {
            sprite.color = data.color;
        }
    }

    /** Return an enemy node to the pool. */
    private _returnToPool(node: Node): void {
        const runtime = node.getComponent(EnemyRuntimeComp);
        if (runtime) {
            runtime.alive = false;
        }
        this._pool.put(node);
    }

    /** Build a minimal fallback template when no prefab is assigned. */
    private _buildFallbackTemplate(): Node {
        const node = new Node('EnemyFallback');
        const uiTransform = node.addComponent(UITransform);
        uiTransform.setContentSize(50, 50);
        return node;
    }
}

// ── Runtime component attached to every pooled enemy node ────────────────────
@ccclass('EnemyRuntimeComp')
export class EnemyRuntimeComp extends Component {
    type: EnemyType = 'normal';
    hp = 0;
    maxHp = 0;
    speed = 0;
    damageToBase = 0;
    alive = false;
}
