import {
    _decorator,
    Component,
    Node,
    UITransform,
    Vec3,
    Vec2,
    view,
} from 'cc';
import { EventBus, GameEvents } from '../core/EventBus';
import { GameManager } from '../core/GameManager';
import { GameConfig } from '../config/GameConfig';

const { ccclass, property } = _decorator;

const { DESIGN_WIDTH, BULLET_BASE_SPEED, BULLET_BASE_INTERVAL, DRAG_MARGIN } = GameConfig;

/** Bullet spawn callback signature */
export type BulletSpawnCallback = (
    position: Vec3,
    direction: Vec2,
    speed: number,
    curveFactor: number,
) => void;

@ccclass('PlayerController')
export class PlayerController extends Component {

    // ── Inspector ──────────────────────────────────────────────────────────────

    @property(Node)
    bulletSpawnPoint: Node | null = null;

    // ── Runtime state ──────────────────────────────────────────────────────────

    /** 0-based role index. 0 = centre for single-role setups. */
    private _roleIndex: number = 0;

    /** Total number of roles currently active. */
    private _roleCount: number = 1;

    /** Horizontal position the player was first placed at (for boundary calc). */
    private _originX: number = 0;

    /** Whether touch-drag input is active. */
    private _touching: boolean = false;

    /** Accumulated time since the last shot was fired (seconds). */
    private _fireTimer: number = 0;

    /** World-space X range [min, max] for drag boundaries. */
    private _dragBoundsMinX: number = 0;
    private _dragBoundsMaxX: number = 0;

    /** Curve offset sent with every SHOOT event so BulletManager can bend trajectories. */
    private _shootCurveOffset: number = 0;

    /** Optional direct callback – when set, bullets are spawned via this instead of the event bus. */
    private _spawnCallback: BulletSpawnCallback | null = null;

    /** Shoot direction unit vector (upwards + horizontal curve offset). */
    private readonly _shootDirection: Vec2 = new Vec2(0, 1);

    /** Whether the component is allowed to update (false while paused or in menu). */
    private _active: boolean = false;

    // ── Public read-only accessors ─────────────────────────────────────────────

    /** The horizontal curve offset applied to the most recent salvo. */
    public get shootCurveOffset(): number { return this._shootCurveOffset; }

    /** Unit shoot direction (read-only snapshot). */
    public get shootDirection(): Readonly<Vec2> { return this._shootDirection; }

    /** True while the player is actively dragging. */
    public get isTouching(): boolean { return this._touching; }

    // ── Lifecycle ──────────────────────────────────────────────────────────────

    onLoad(): void {
        // Ensure we have a UITransform for position calculations
        if (!this.node.getComponent(UITransform)) {
            this.node.addComponent(UITransform);
        }

        // Ensure there is a bulletSpawnPoint child
        if (!this.bulletSpawnPoint) {
            const sp = new Node('BulletSpawnPoint');
            sp.setPosition(0, -this.node.getComponent(UITransform)!.height * 0.5, 0);
            this.node.addChild(sp);
            this.bulletSpawnPoint = sp;
        }
    }

    onEnable(): void {
        const bus = EventBus.instance;
        bus.on(GameEvents.GAME_START, this._onGameStart, this);
        bus.on(GameEvents.ROLE_COUNT_CHANGED, this._onRoleCountChanged, this);
        bus.on(GameEvents.PLAYER_ATTR_CHANGED, this._onAttrChanged, this);
        bus.on(GameEvents.GAME_STATE_CHANGED, this._onGameStateChanged, this);
    }

    onDisable(): void {
        const bus = EventBus.instance;
        bus.off(GameEvents.GAME_START, this._onGameStart, this);
        bus.off(GameEvents.ROLE_COUNT_CHANGED, this._onRoleCountChanged, this);
        bus.off(GameEvents.PLAYER_ATTR_CHANGED, this._onAttrChanged, this);
        bus.off(GameEvents.GAME_STATE_CHANGED, this._onGameStateChanged, this);

        this._removeTouchListeners();
        this._active = false;
    }

    update(dt: number): void {
        if (!this._active) return;

        // Accumulate time and fire when the interval elapses
        this._fireTimer += dt;
        const interval = this._getFireInterval();
        if (this._fireTimer >= interval) {
            this._fireTimer -= interval;
            // Clamp so a long pause doesn't cause a burst of shots
            if (this._fireTimer > interval) {
                this._fireTimer = 0;
            }
            this._shoot();
        }
    }

    // ── Initialisation (called by BattleManager or level loader) ────────────────

    /**
     * Initialise this controller for a specific role slot.
     * @param index     0-based role index. Determines horizontal offset.
     * @param total     Total number of roles to position across the screen.
     * @param onSpawn   Optional direct callback for bullet creation.
     */
    public init(index: number, total: number, onSpawn?: BulletSpawnCallback): void {
        this._roleIndex = index;
        this._roleCount = Math.max(1, total);
        this._spawnCallback = onSpawn ?? null;
        this._fireTimer = 0;

        this._applyRolePosition();
        this._applyDragBounds();
        this._addTouchListeners();

        // Emit SHOOT event for bullet count calculation so BulletManager can prepare
        this._emitShootEvent();

        // Activate
        this._active = true;
    }

    /**
     * Force an immediate position re-calculation.
     * Call after the canvas layout has settled (e.g. on `resize`).
     */
    public reposition(): void {
        this._applyRolePosition();
        this._applyDragBounds();
    }

    /**
     * Suspend shooting and drag input.
     */
    public pause(): void {
        this._active = false;
    }

    /**
     * Resume shooting and drag input.
     */
    public resume(): void {
        this._active = true;
    }

    /**
     * Reset fire timer so the first shot fires immediately after resume.
     */
    public resetFireTimer(): void {
        this._fireTimer = this._getFireInterval();
    }

    // ── Event handlers ─────────────────────────────────────────────────────────

    private _onGameStart(): void {
        this._fireTimer = 0;
        this._active = true;
        this._applyDragBounds();
    }

    private _onRoleCountChanged(): void {
        const gm = GameManager.instance;
        if (!gm) return;
        const newTotal = GameConfig.BASE_ROLE_COUNT + gm.bonusRoleCount;
        if (newTotal !== this._roleCount) {
            this._roleCount = newTotal;
            this._applyRolePosition();
            this._applyDragBounds();
        }
    }

    private _onAttrChanged(): void {
        // Fire rate or bullet count may have changed; recalculate on next shoot
    }

    private _onGameStateChanged(state: string): void {
        if (state === 'battle') {
            this._active = true;
            this._applyDragBounds();
        } else {
            this._active = false;
        }
    }

    // ── Touch input ────────────────────────────────────────────────────────────

    private _addTouchListeners(): void {
        this.node.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
        this.node.on(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
        this.node.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.node.on(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    }

    private _removeTouchListeners(): void {
        this.node.off(Node.EventType.TOUCH_START, this.onTouchStart, this);
        this.node.off(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
        this.node.off(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.node.off(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    }

    onTouchStart(): void {
        this._touching = true;
    }

    onTouchMove(event: any): void {
        if (!this._touching || !this._active) return;

        const delta = event.getDelta();
        if (!delta) return;

        const pos = this.node.position;
        let newX = pos.x + delta.x;

        // Clamp inside drag boundaries (screen edges minus margin)
        newX = Math.max(this._dragBoundsMinX, Math.min(this._dragBoundsMaxX, newX));

        this.node.setPosition(newX, pos.y, pos.z);

        // Update curve factor: distance from centre, normalised to [-1, 1]
        this._updateCurveOffset(newX);
    }

    onTouchEnd(): void {
        this._touching = false;
    }

    // ── Positioning ────────────────────────────────────────────────────────────

    /**
     * Calculate and apply world position for this role based on _roleIndex.
     *
     * Multi-role layout:
     *   - When there are multiple roles, they are spread evenly across the
     *     full screen width (minus margins) to maximise lane coverage.
     *   - When there is only one role, it sits at the centre of the screen.
     */
    private _applyRolePosition(): void {
        const y = GameConfig.PLAYER_AREA_HEIGHT;

        let x: number;
        if (this._roleCount <= 1) {
            x = 0; // center of screen (local origin)
        } else {
            const usableWidth = DESIGN_WIDTH - DRAG_MARGIN * 2;
            const spacing = usableWidth / (this._roleCount - 1);
            x = -usableWidth / 2 + this._roleIndex * spacing;
        }

        this._originX = x;
        this.node.setPosition(x, y, 0);

        // Recalculate curve factor at initial position
        this._updateCurveOffset(x);
    }

    /**
     * Compute and cache drag boundaries in world-space X.
     * Uses screen pixel size converted to design coordinates for reliability.
     */
    private _applyDragBounds(): void {
        const visibleSize = view.getVisibleSize();
        const halfWidth = visibleSize.width * 0.5;

        this._dragBoundsMinX = -halfWidth + DRAG_MARGIN;
        this._dragBoundsMaxX = halfWidth - DRAG_MARGIN;
    }

    // ── Curve calculation ──────────────────────────────────────────────────────

    /**
     * Update the curve offset based on the player's horizontal position.
     *
     * The offset is a normalised value in [-1, 1]:
     *   -  1.0  at the far-right edge -> bullets curve strongly to the right
     *   - -1.0  at the far-left edge  -> bullets curve strongly to the left
     *   -  0.0  at the screen centre  -> bullets fly straight up
     *
     * BulletManager reads this value from the SHOOT event payload and uses
     * it to set the lateral velocity component on each bullet.
     */
    private _updateCurveOffset(x: number): void {
        const usableHalf = (this._dragBoundsMaxX - this._dragBoundsMinX) * 0.5;
        this._shootCurveOffset = usableHalf > 0
            ? Math.max(-1, Math.min(1, x / usableHalf))
            : 0;
    }

    // ── Shooting ───────────────────────────────────────────────────────────────

    /**
     * Compute the effective fire interval (seconds) between individual bullets.
     *
     * Formula: BULLET_BASE_INTERVAL / bonusFireRate
     * `bonusFireRate` is a multiplicative factor starting at 1.0.
     * A value of 2.0 means twice as fast (0.5 s between shots).
     */
    private _getFireInterval(): number {
        const gm = GameManager.instance;
        const rate = gm ? gm.bonusFireRate : 1;
        // Guard against zero or negative rate
        return BULLET_BASE_INTERVAL / Math.max(0.01, rate);
    }

    /**
     * Compute the number of bullets fired per salvo.
     *
     * Formula: BASE_BULLET_COUNT + bonusBulletCount
     */
    private _getBulletCount(): number {
        const gm = GameManager.instance;
        const bonus = gm ? gm.bonusBulletCount : 0;
        return Math.max(1, GameConfig.BASE_BULLET_COUNT + bonus);
    }

    /**
     * Perform a single salvo: spawn bullets and emit the SHOOT event.
     *
     * Each bullet in the salvo is slightly offset in time (staggered by
     * `salvoDelay`) to create a visible stream rather than a simultaneous
     * burst.
     */
    private _shoot(): void {
        if (!this.bulletSpawnPoint) return;

        const count = this._getBulletCount();
        const worldPos = new Vec3();
        this.bulletSpawnPoint.getWorldPosition(worldPos);

        // Build the direction vector: upward + horizontal curve
        // The horizontal component scales with curveOffset for a parabolic feel
        this._shootDirection.set(this._shootCurveOffset * 0.6, 1);
        this._shootDirection.normalize();

        const speed = BULLET_BASE_SPEED;

        for (let i = 0; i < count; i++) {
            // Stagger spawn position slightly for multi-bullet salvo visual clarity
            const offsetX = (count > 1)
                ? (i - (count - 1) * 0.5) * 12
                : 0;

            const spawnPos = new Vec3(
                worldPos.x + offsetX,
                worldPos.y,
                worldPos.z,
            );

            if (this._spawnCallback) {
                // Direct spawn via callback (preferred path when BulletManager is wired)
                this._spawnCallback(
                    spawnPos,
                    this._shootDirection,
                    speed,
                    this._shootCurveOffset,
                );
            }
        }

        // Always emit the event so any other listener (HUD, achievements, etc.) can react.
        // BulletManager subscribes to this event and spawns pooled bullet nodes.
        this._emitShootEvent();
    }

    /**
     * Emit the SHOOT event with full payload for BulletManager.
     */
    private _emitShootEvent(): void {
        if (!this.bulletSpawnPoint) return;

        const worldPos = new Vec3();
        this.bulletSpawnPoint.getWorldPosition(worldPos);

        const count = this._getBulletCount();

        EventBus.instance.emit(
            GameEvents.PLAYER_SHOOT,
            {
                position: worldPos,
                direction: this._shootDirection,
                speed: BULLET_BASE_SPEED,
                curveOffset: this._shootCurveOffset,
                bulletCount: count,
                roleIndex: this._roleIndex,
                penetration: GameConfig.BASE_PENETRATION + (GameManager.instance?.bonusPenetration ?? 0),
                critRate: GameManager.instance?.bonusCritRate ?? 0,
                critDamage: GameManager.instance?.bonusCritDamage ?? 0,
                attack: GameConfig.BULLET_BASE_DAMAGE_ENEMY + (GameManager.instance?.bonusAttack ?? 0),
            },
        );
    }
}
