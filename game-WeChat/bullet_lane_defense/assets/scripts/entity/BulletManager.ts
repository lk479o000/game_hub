import {
    _decorator,
    Component,
    Node,
    Prefab,
    instantiate,
    UITransform,
    Vec3,
    v3,
    Sprite,
    Color,
    math,
} from 'cc';

import { EventBus, GameEvents } from '../core/EventBus';
import { GameManager } from '../core/GameManager';
import { GameConfig } from '../config/GameConfig';

const { ccclass, property } = _decorator;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const POOL_SIZE = GameConfig.POOL_BULLET;

/** Default sinusoidal curve amplitude (pixels) for bullet wobble */
const CURVE_AMPLITUDE_DEFAULT = 20;

/** How fast the sinusoidal wobble oscillates (radians per 100 px traveled) */
const CURVE_FREQUENCY = 1.5;

/** Extra bullets spawned per split level beyond 1 */
const SPLIT_SPREAD_DEG = 12;

/** Half-size used for AABB collision (bullets are small squares) */
const BULLET_HALF_SIZE = 5;

// ---------------------------------------------------------------------------
// Runtime data attached to every active bullet
// ---------------------------------------------------------------------------

interface BulletData {
    node: Node;
    /** Normalised direction X */
    dirX: number;
    /** Normalised direction Y */
    dirY: number;
    /** Base speed (pixels / sec) — multiplied by GameManager.speedMultiplier at runtime */
    speed: number;
    /** Damage dealt on collision */
    damage: number;
    /** Cumulative world-space distance traveled */
    distance: number;
    /** Remaining penetration charges (bullet passes through enemies while > 0) */
    penetration: number;
    /** Sinusoidal curve amplitude */
    curveAmp: number;
    /** Spawn position (world) — serves as origin for the curve offset */
    originX: number;
    originY: number;
    /** Tracks whether this bullet already consumed a barrier-hit this frame */
    barrierCooldown: boolean;
}

// ---------------------------------------------------------------------------
// BulletManager
// ---------------------------------------------------------------------------

@ccclass('BulletManager')
export class BulletManager extends Component {

    // ---- Inspector --------------------------------------------------------

    @property(Prefab)
    bulletPrefab: Prefab | null = null;

    @property(Node)
    bulletParent: Node | null = null;

    /** Reference to the EnemyManager node (to iterate active enemy nodes) */
    @property(Node)
    enemyContainer: Node | null = null;

    /** Reference to the static-item container node (left/right lanes) */
    @property(Node)
    itemContainer: Node | null = null;

    /** Reference to the barrier container node (barriers that split bullets) */
    @property(Node)
    barrierContainer: Node | null = null;

    // ---- Private state ----------------------------------------------------

    /** Simple node pool (reuses our own ObjectPool concept) */
    private _pool: Node[] = [];

    /** Currently in-flight bullets */
    private _active: BulletData[] = [];

    /** UITransform cached per active bullet node to avoid repeated getComponent */
    private _uiTransformCache: WeakMap<Node, UITransform> = new WeakMap();

    // ---- Lifecycle --------------------------------------------------------

    onLoad(): void {
        // Pre-warm pool
        for (let i = 0; i < POOL_SIZE; i++) {
            const node = this._createPooledNode();
            this._pool.push(node);
        }

        // Subscribe to wave start — clear every bullet
        EventBus.instance.on(GameEvents.WAVE_START, this._onWaveStart, this);
    }

    onDestroy(): void {
        EventBus.instance.off(GameEvents.WAVE_START, this._onWaveStart, this);
        this._pool.forEach(n => { if (n.isValid) n.destroy(); });
        this._pool = [];
        this._active.length = 0;
    }

    update(dt: number): void {
        const gm = GameManager.instance;
        if (!gm) return;

        const speedMult = gm.speedMultiplier;
        const halfW = GameConfig.DESIGN_WIDTH / 2;
        const topY = GameConfig.DESIGN_HEIGHT / 2;
        const margin = 60; // small buffer beyond screen edge

        for (let i = this._active.length - 1; i >= 0; i--) {
            const b = this._active[i];
            if (!b.node || !b.node.isValid) {
                this._active.splice(i, 1);
                continue;
            }

            // -- Movement --------------------------------------------------
            const frameSpeed = b.speed * speedMult;
            const dx = b.dirX * frameSpeed * dt;
            const dy = b.dirY * frameSpeed * dt;
            const stepDist = Math.sqrt(dx * dx + dy * dy);
            b.distance += stepDist;

            // Sinusoidal curve perpendicular to the direction of travel.
            // Perpendicular vector to (dirX, dirY) is (-dirY, dirX).
            const curveOffset = Math.sin(b.distance * CURVE_FREQUENCY * 0.01) * b.curveAmp;
            const perpX = -b.dirY;
            const perpY = b.dirX;

            const worldX = b.originX + b.dirX * b.distance + perpX * curveOffset;
            const worldY = b.originY + b.dirY * b.distance + perpY * curveOffset;

            b.node.setPosition(worldX, worldY, 0);

            // -- Off-screen cleanup ----------------------------------------
            if (worldY > topY + margin || worldY < -topY - margin ||
                worldX < -halfW - margin || worldX > halfW + margin) {
                this._returnToPool(b, i);
                continue;
            }

            // -- Barrier collision (center lane) ---------------------------
            if (!b.barrierCooldown && this.barrierContainer) {
                const hitBarrier = this._checkBarrierCollision(b, worldX, worldY);
                if (hitBarrier) {
                    b.barrierCooldown = true; // prevent re-triggering same frame
                    // barrier hit handled inside (bullet kept, split happens)
                    continue;
                }
            }

            // -- Item collision at COLLISION_LINE_OFFSET -------------------
            this._checkItemCollision(b, worldX, worldY);

            // -- Enemy collision -------------------------------------------
            this._checkEnemyCollision(b, worldX, worldY);
        }
    }

    // =========================================================================
    // Public API
    // =========================================================================

    /**
     * Spawn a bullet from the pool.
     *
     * @param originX  World X start position
     * @param originY  World Y start position
     * @param dirX     Direction X (will be normalised internally)
     * @param dirY     Direction Y (will be normalised internally)
     * @param speed    Pixel-per-second travel speed
     * @param damage   Damage per hit
     * @param penetration  Number of enemies the bullet can pass through (default 0)
     */
    public spawnBullet(
        originX: number,
        originY: number,
        dirX: number,
        dirY: number,
        speed: number,
        damage: number,
        penetration: number = 0,
    ): void {
        // Normalise direction
        const len = Math.sqrt(dirX * dirX + dirY * dirY);
        if (len < 0.0001) return;
        dirX /= len;
        dirY /= len;

        const node = this._getNodeFromPool();
        node.setPosition(originX, originY, 0);

        const data: BulletData = {
            node,
            dirX,
            dirY,
            speed,
            damage,
            distance: 0,
            penetration,
            curveAmp: CURVE_AMPLITUDE_DEFAULT,
            originX,
            originY,
            barrierCooldown: false,
        };

        this._active.push(data);
    }

    /**
     * Split a bullet into `multiplier` copies spread around the original direction.
     * Called externally when a bullet hits a barrier whose multiplier is > 1.
     * The original bullet is NOT removed — it continues on its path.
     *
     * @param source     The BulletData that hit the barrier
     * @param multiplier How many total bullets there should be (2 = 1 extra, 3 = 2 extra…)
     */
    public bulletSplit(source: BulletData, multiplier: number): void {
        if (multiplier <= 1) return;

        const extraCount = multiplier - 1;
        const spreadRad = math.toRadian(SPLIT_SPREAD_DEG);
        const baseAngle = Math.atan2(source.dirY, source.dirX);

        for (let i = 0; i < extraCount; i++) {
            // Distribute extra bullets evenly across the spread cone
            // [-spread/2 … +spread/2] around base angle
            const t = extraCount === 1 ? 0 : (i / (extraCount - 1) - 0.5) * 2;
            const angle = baseAngle + t * spreadRad;

            const newDirX = Math.cos(angle);
            const newDirY = Math.sin(angle);

            this.spawnBullet(
                source.node.position.x,
                source.node.position.y,
                newDirX,
                newDirY,
                source.speed,
                source.damage,
                source.penetration,
            );
        }
    }

    /**
     * Immediately return every in-flight bullet to the pool.
     */
    public clearAllBullets(): void {
        for (let i = this._active.length - 1; i >= 0; i--) {
            this._returnToPool(this._active[i], i);
        }
    }

    /**
     * Number of bullets currently in flight.
     */
    public get activeCount(): number {
        return this._active.length;
    }

    // =========================================================================
    // Private — Pool
    // =========================================================================

    private _createPooledNode(): Node {
        let node: Node;
        if (this.bulletPrefab) {
            node = instantiate(this.bulletPrefab);
        } else {
            // Fallback: tiny coloured square
            node = new Node('Bullet');
            const ui = node.addComponent(UITransform);
            ui.setContentSize(BULLET_HALF_SIZE * 2, BULLET_HALF_SIZE * 2);
            const sprite = node.addComponent(Sprite);
            sprite.color = new Color(255, 220, 60, 255);
        }
        node.active = false;
        if (this.bulletParent) {
            node.setParent(this.bulletParent);
        }
        return node;
    }

    private _getNodeFromPool(): Node {
        if (this._pool.length > 0) {
            return this._pool.pop()!;
        }
        // Pool exhausted — grow by one (should be rare)
        const node = this._createPooledNode();
        if (this.bulletParent) node.setParent(this.bulletParent);
        return node;
    }

    private _returnToPool(b: BulletData, activeIndex: number): void {
        if (b.node && b.node.isValid) {
            b.node.active = false;
            this._pool.push(b.node);
        }
        if (activeIndex !== undefined && activeIndex >= 0) {
            this._active.splice(activeIndex, 1);
        } else {
            const idx = this._active.indexOf(b);
            if (idx !== -1) this._active.splice(idx, 1);
        }
    }

    // =========================================================================
    // Private — Collision helpers
    // =========================================================================

    /**
     * Quick AABB overlap test between two axis-aligned rectangles.
     * Both rects are described by centre (cx, cy) and half-extents (hx, hy).
     */
    private _aabbOverlap(
        ax: number, ay: number, ahx: number, ahy: number,
        bx: number, by: number, bhx: number, bhy: number,
    ): boolean {
        return Math.abs(ax - bx) < ahx + bhx && Math.abs(ay - by) < ahy + bhy;
    }

    /** Get (or cache) the UITransform for a node. */
    private _getUITransform(node: Node): UITransform | null {
        let ut = this._uiTransformCache.get(node) ?? null;
        if (!ut && node.isValid) {
            ut = node.getComponent(UITransform);
            if (ut) this._uiTransformCache.set(node, ut);
        }
        return ut;
    }

    // ---- Barrier collision -------------------------------------------------

    /**
     * Check whether a bullet overlaps any barrier node.
     * If so, call bulletSplit and return true (bullet survives).
     */
    private _checkBarrierCollision(b: BulletData, wx: number, wy: number): boolean {
        if (!this.barrierContainer) return false;

        const bHalf = BULLET_HALF_SIZE;
        const children = this.barrierContainer.children;

        for (let c = 0; c < children.length; c++) {
            const barrier = children[c];
            if (!barrier.active) continue;

            const bPos = barrier.position;
            const bUt = this._getUITransform(barrier);
            if (!bUt) continue;

            const bhx = bUt.width / 2;
            const bhy = bUt.height / 2;

            if (this._aabbOverlap(wx, wy, bHalf, bHalf, bPos.x, bPos.y, bhx, bhy)) {
                // Read multiplier from the barrier node's custom data.
                // Convention: the multiplier is stored as a component property
                // named 'multiplier' or fallback to 2.
                const mult = (barrier as any).multiplier ?? 2;
                this.bulletSplit(b, mult);
                return true;
            }
        }
        return false;
    }

    // ---- Item collision (at COLLISION_LINE_OFFSET) -------------------------

    /**
     * When a bullet crosses the horizontal collision line, check whether it
     * overlaps any static item in the left or right lane.
     * Items deal fixed BULLET_BASE_DAMAGE_ITEM = 1 per hit.
     */
    private _checkItemCollision(b: BulletData, wx: number, wy: number): void {
        if (!this.itemContainer) return;

        const lineY = GameConfig.COLLISION_LINE_OFFSET;

        // Only check when the bullet is near the line (within one frame of travel)
        if (Math.abs(wy - lineY) > 30) return;

        const bHalf = BULLET_HALF_SIZE;
        const children = this.itemContainer.children;

        for (let c = 0; c < children.length; c++) {
            const item = children[c];
            if (!item.active) continue;

            const iPos = item.position;
            const iUt = this._getUITransform(item);
            if (!iUt) continue;

            const ihx = iUt.width / 2;
            const ihy = iUt.height / 2;

            if (this._aabbOverlap(wx, wy, bHalf, bHalf, iPos.x, iPos.y, ihx, ihy)) {
                // Fixed 1-point damage to items, unaffected by attack buffs or crit
                this._dealDamageToItem(item, GameConfig.BULLET_BASE_DAMAGE_ITEM);

                // Items are solid — bullet is consumed on hit
                this._returnToPool(b, this._active.indexOf(b));
                return;
            }
        }
    }

    // ---- Enemy collision ---------------------------------------------------

    /**
     * Check whether a bullet overlaps any active enemy in the container.
     * Applies attack-scaled damage with crit, handles penetration.
     */
    private _checkEnemyCollision(b: BulletData, wx: number, wy: number): void {
        if (!this.enemyContainer) return;

        const gm = GameManager.instance;
        const bHalf = BULLET_HALF_SIZE;
        const children = this.enemyContainer.children;

        for (let c = 0; c < children.length; c++) {
            const enemy = children[c];
            if (!enemy.active) continue;

            // Enemies use EnemyRuntimeComp but we avoid hard import —
            // access via the generic `alive` property set by EnemyManager.
            const runtime = enemy.getComponent('EnemyRuntimeComp') as any;
            if (!runtime || !runtime.alive) continue;

            const ePos = enemy.position;
            const eUt = this._getUITransform(enemy);
            if (!eUt) continue;

            const ehx = eUt.width / 2;
            const ehy = eUt.height / 2;

            if (this._aabbOverlap(wx, wy, bHalf, bHalf, ePos.x, ePos.y, ehx, ehy)) {
                // Calculate final damage (attack stat + crit)
                let finalDamage = b.damage;

                if (gm) {
                    // bonusAttack is additive to base damage
                    finalDamage += gm.bonusAttack;

                    // Crit roll
                    if (gm.bonusCritRate > 0 && Math.random() < gm.bonusCritRate) {
                        finalDamage *= (1 + gm.bonusCritDamage);
                    }
                }

                finalDamage = Math.max(1, Math.floor(finalDamage));

                // Apply damage to the enemy
                runtime.hp -= finalDamage;

                // Emit floating damage number
                EventBus.instance.emit(
                    GameEvents.SHOW_DAMAGE,
                    enemy,
                    finalDamage,
                );

                // Check if enemy died
                if (runtime.hp <= 0) {
                    runtime.alive = false;

                    // Notify game systems
                    EventBus.instance.emit(GameEvents.ENEMY_KILLED, enemy, runtime.type, runtime.damageToBase ?? 1);

                    // Return enemy to pool via its parent manager (convention:
                    // EnemyManager listens for ENEMY_KILLED and handles cleanup).
                    // Here we just deactivate so the next EnemyManager update
                    // picks it up. But to be safe, deactivate immediately.
                    enemy.active = false;
                }

                // Penetration logic
                if (b.penetration > 0) {
                    b.penetration--;
                    // Bullet continues — do NOT remove
                } else {
                    // Bullet is consumed
                    this._returnToPool(b, this._active.indexOf(b));
                    return;
                }
            }
        }
    }

    // ---- Item damage -------------------------------------------------------

    /**
     * Deal fixed damage to a static item node. When HP reaches zero, the item
     * is deactivated and the STATIC_ITEM_DESTROYED event is emitted.
     */
    private _dealDamageToItem(itemNode: Node, damage: number): void {
        // Items store HP in a custom component or as a node property.
        // Convention: itemNode._itemHp is set by the item spawner.
        let hp: number = (itemNode as any)._itemHp ?? 0;
        hp -= damage;
        (itemNode as any)._itemHp = hp;

        if (hp <= 0) {
            itemNode.active = false;
            EventBus.instance.emit(GameEvents.STATIC_ITEM_DESTROYED, itemNode);
        }
    }

    // =========================================================================
    // Event handlers
    // =========================================================================

    private _onWaveStart(): void {
        this.clearAllBullets();
    }
}
