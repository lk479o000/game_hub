import {
    _decorator,
    Component,
    Node,
    Label,
    UITransform,
    Color,
    Sprite,
    Vec3,
    UIOpacity,
    tween,
} from 'cc';

const { ccclass, property } = _decorator;

// ──────────────────────────────────────────────────────────────
// Inline config constants (matches GameConfig values)
// ──────────────────────────────────────────────────────────────
const DESIGN_WIDTH = 750;
const DESIGN_HEIGHT = 1334;
const LEFT_LANE_RATIO = 0.20;
const CENTER_LANE_RATIO = 0.60;
const RIGHT_LANE_RATIO = 0.20;
const BARRIER_WIDTH = 12;
const COLLISION_LINE_OFFSET = 200;

// ──────────────────────────────────────────────────────────────
// External singletons expected to exist at runtime
// ──────────────────────────────────────────────────────────────
declare const EventBus: {
    emit: (event: string, ...args: any[]) => void;
    on: (event: string, callback: (...args: any[]) => void, target?: any) => void;
    off: (event: string, callback: (...args: any[]) => void, target?: any) => void;
};

declare const GameEvents: {
    BARRIER_HIT: string;
    BULLET_SPLIT: string;
};

// ──────────────────────────────────────────────────────────────
// Barrier colour palette
// ──────────────────────────────────────────────────────────────
const BARRIER_COLORS: Record<number, Color> = {
    2: new Color(60, 200, 120, 160), // green for x2
    3: new Color(70, 130, 230, 160), // blue for x3
    4: new Color(200, 80, 220, 160), // purple for x4
};

const DEFAULT_BARRIER_COLOR = new Color(100, 100, 100, 120);

// ──────────────────────────────────────────────────────────────
// BarrierManager
// ──────────────────────────────────────────────────────────────
@ccclass('BarrierManager')
export class BarrierManager extends Component {
    @property(Node)
    leftBarrier: Node | null = null;

    @property(Node)
    rightBarrier: Node | null = null;

    /** Runtime multiplier values (0 = no barrier active) */
    private _leftMultiplier: number = 0;
    private _rightMultiplier: number = 0;

    /** Position X for each barrier (computed from lane ratios) */
    private _leftBarrierX: number = 0;
    private _rightBarrierX: number = 0;

    /** Whether each barrier is active */
    private _leftActive: boolean = false;
    private _rightActive: boolean = false;

    // ──────────────── Lifecycle ────────────────

    onLoad(): void {
        this._leftBarrierX = DESIGN_WIDTH * LEFT_LANE_RATIO;
        this._rightBarrierX = DESIGN_WIDTH * (1 - RIGHT_LANE_RATIO);
    }

    onDestroy(): void {
        this._leftActive = false;
        this._rightActive = false;
    }

    // ──────────────── Public API ───────────────

    /**
     * Initialise barriers from the level config.
     * @param config - { leftMultiplier, rightMultiplier }
     *   multiplier 0 = no barrier (hidden)
     *   multiplier 2 = double bullets
     *   multiplier 3 = triple bullets, etc.
     */
    initBarriers(config: { leftMultiplier: number; rightMultiplier: number }): void {
        this._leftMultiplier = config.leftMultiplier;
        this._rightMultiplier = config.rightMultiplier;

        this._setupBarrierNode(
            this.leftBarrier!,
            this._leftMultiplier,
            this._leftBarrierX,
            'Left',
        );
        this._setupBarrierNode(
            this.rightBarrier!,
            this._rightMultiplier,
            this._rightBarrierX,
            'Right',
        );

        this._leftActive = this._leftMultiplier > 0;
        this._rightActive = this._rightMultiplier > 0;
    }

    /**
     * Called by BulletManager to check if a bullet at (bulletX, bulletY)
     * collides with either barrier.
     *
     * Uses a simple vertical-strip AABB test: if the bullet's X falls
     * within the barrier strip and Y is within the play area, it's a hit.
     *
     * @returns `{ hit, multiplier, side }`
     */
    checkCollision(bulletX: number, bulletY: number): {
        hit: boolean;
        multiplier: number;
        side: 'left' | 'right';
    } {
        // Check Y is within the play area
        if (bulletY < 0 || bulletY > DESIGN_HEIGHT) {
            return { hit: false, multiplier: 0, side: 'left' };
        }

        // ── Left barrier ──
        if (this._leftActive) {
            const halfW = BARRIER_WIDTH * 0.5;
            if (
                bulletX >= this._leftBarrierX - halfW &&
                bulletX <= this._leftBarrierX + halfW
            ) {
                return {
                    hit: true,
                    multiplier: this._leftMultiplier,
                    side: 'left',
                };
            }
        }

        // ── Right barrier ──
        if (this._rightActive) {
            const halfW = BARRIER_WIDTH * 0.5;
            if (
                bulletX >= this._rightBarrierX - halfW &&
                bulletX <= this._rightBarrierX + halfW
            ) {
                return {
                    hit: true,
                    multiplier: this._rightMultiplier,
                    side: 'right',
                };
            }
        }

        return { hit: false, multiplier: 0, side: 'left' };
    }

    /**
     * Get the current multiplier for a given side.
     */
    getMultiplier(side: 'left' | 'right'): number {
        return side === 'left' ? this._leftMultiplier : this._rightMultiplier;
    }

    /**
     * Check if a barrier is active on a given side.
     */
    isActive(side: 'left' | 'right'): boolean {
        return side === 'left' ? this._leftActive : this._rightActive;
    }

    /**
     * Get the world X position of a barrier on a given side.
     */
    getBarrierX(side: 'left' | 'right'): number {
        return side === 'left' ? this._leftBarrierX : this._rightBarrierX;
    }

    /**
     * Set multiplier at runtime (e.g. after a buff changes barrier strength).
     */
    setMultiplier(side: 'left' | 'right', multiplier: number): void {
        if (side === 'left') {
            this._leftMultiplier = multiplier;
            this._setupBarrierNode(
                this.leftBarrier!,
                multiplier,
                this._leftBarrierX,
                'Left',
            );
            this._leftActive = multiplier > 0;
        } else {
            this._rightMultiplier = multiplier;
            this._setupBarrierNode(
                this.rightBarrier!,
                multiplier,
                this._rightBarrierX,
                'Right',
            );
            this._rightActive = multiplier > 0;
        }
    }

    // ──────────────── Private: Visual Setup ────

    private _setupBarrierNode(
        node: Node,
        multiplier: number,
        xPos: number,
        label: string,
    ): void {
        if (!node) return;

        if (multiplier <= 0) {
            // Hide the barrier entirely
            node.active = false;
            return;
        }

        node.active = true;

        // ── Position: vertical strip between lanes ──
        // Centered vertically on the play area
        const centerY = (COLLISION_LINE_OFFSET + DESIGN_HEIGHT) * 0.5;
        node.setPosition(new Vec3(xPos, centerY, 0));

        // ── Size: full height of play area ──
        const playHeight = DESIGN_HEIGHT - COLLISION_LINE_OFFSET;
        const uiTrans = node.getComponent(UITransform);
        if (uiTrans) {
            uiTrans.setContentSize(BARRIER_WIDTH, playHeight);
        }

        // ── Colour based on multiplier ──
        const barrierColor = BARRIER_COLORS[multiplier] ?? DEFAULT_BARRIER_COLOR;
        const sprite = node.getComponent(Sprite);
        if (sprite) {
            sprite.color = barrierColor;
        } else {
            // If no Sprite on the node itself, add one
            const newSprite = node.addComponent(Sprite);
            newSprite.color = barrierColor;
        }

        // ── Opacity for semi-transparent look ──
        let opacity = node.getComponent(UIOpacity);
        if (!opacity) {
            opacity = node.addComponent(UIOpacity);
        }
        opacity.opacity = 160;

        // ── Label child: "x2", "x3", etc. ──
        let labelNode = node.getChildByName('MultiplierLabel');
        if (!labelNode) {
            labelNode = new Node('MultiplierLabel');
            const lt = labelNode.addComponent(UITransform);
            lt.setContentSize(BARRIER_WIDTH + 40, 30);
            const lbl = labelNode.addComponent(Label);
            lbl.fontSize = 20;
            lbl.color = Color.WHITE;
            labelNode.setPosition(new Vec3(0, 0, 0));
            node.addChild(labelNode);
        }

        const lblComp = labelNode.getComponent(Label);
        if (lblComp) {
            lblComp.string = `x${multiplier}`;
            // Contrast colour: white text with dark shadow
            lblComp.color = Color.WHITE;
        }

        // ── Subtle pulsing animation to draw attention ──
        this._pulseBarrier(node);
    }

    /**
     * Subtle scale pulse so players notice the barrier.
     */
    private _pulseBarrier(node: Node): void {
        const uiOpacity = node.getComponent(UIOpacity);
        if (!uiOpacity) return;

        // Alternating opacity pulse (low-impact visual hint)
        const pulse = this.node
            .getComponent(UIOpacity) ?? this.node.addComponent(UIOpacity);

        // Stop any existing tween on this node
        const existingTween = (node as any)._barrierPulseTween;
        if (existingTween) {
            existingTween.stop();
        }

        const newTween = this.schedulePulse(node);
        (node as any)._barrierPulseTween = newTween;
    }

    private schedulePulse(node: Node): any {
        const opacity = node.getComponent(UIOpacity);
        if (!opacity) return null;

        // Pulse opacity between 120 and 200 over 1.5 seconds, looping
        const tw = tween(opacity)
            .to(0.75, { opacity: 200 })
            .to(0.75, { opacity: 120 })
            .union()
            .repeatForever()
            .start();
        return tw;
    }

    // ──────────────── Private: Collision Helpers ──

    /**
     * Approximate half-width used for collision detection.
     * Slightly larger than visual width to feel fair to the player.
     */
    private _collisionHalfWidth(): number {
        return BARRIER_WIDTH * 0.5 + 4; // 4px tolerance
    }

    /**
     * Returns the X bounds of a barrier for debug drawing or wider checks.
     */
    getBarrierBounds(side: 'left' | 'right'): { left: number; right: number } {
        const x = side === 'left' ? this._leftBarrierX : this._rightBarrierX;
        const hw = this._collisionHalfWidth();
        return { left: x - hw, right: x + hw };
    }
}
