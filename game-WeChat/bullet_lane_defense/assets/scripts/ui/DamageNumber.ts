import {
    _decorator, Component, Node, Label, UITransform,
    Color, v3, Vec3, Sprite, SpriteFrame, Texture2D,
} from 'cc';
import { EventBus, GameEvents } from '../core/EventBus';

const { ccclass, property } = _decorator;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const POOL_SIZE = 20;
const FLOAT_DISTANCE = 60;      // px upward
const ANIM_DURATION = 0.8;      // seconds
const SCALE_START = 1.5;
const SCALE_END = 1.0;

/** Colors per damage type */
const TYPE_COLORS: Record<string, Color> = {
    normal: new Color(255, 255, 255),
    crit: new Color(255, 230, 0),
    heal: new Color(76, 217, 100),
    kill: new Color(255, 59, 48),
    penalty: new Color(255, 59, 48),
};

/** Font sizes per type */
const TYPE_SIZES: Record<string, number> = {
    normal: 28,
    crit: 34,
    heal: 28,
    kill: 32,
    penalty: 28,
};

// ---------------------------------------------------------------------------
// Floating number state
// ---------------------------------------------------------------------------

interface FloatingState {
    node: Node;
    label: Label;
    /** Remaining animation time (countdown) */
    timer: number;
    /** Start position (world-like local pos) */
    startY: number;
    /** Current position Y offset from startY */
    offsetX: number;
    offsetY: number;
    /** Whether actively animating */
    active: boolean;
}

// ---------------------------------------------------------------------------
// DamageNumber Component
// ---------------------------------------------------------------------------

@ccclass('DamageNumber')
export class DamageNumber extends Component {

    private _pool: FloatingState[] = [];
    private _active: FloatingState[] = [];
    private _parentNode!: Node;

    // ===================== Lifecycle =====================

    onLoad(): void {
        // Parent for all floating numbers – should sit at high z-index
        this._parentNode = this.node;

        // Pre-populate pool
        for (let i = 0; i < POOL_SIZE; i++) {
            this._pool.push(this._createFloatingNode());
        }

        EventBus.instance.on(GameEvents.SHOW_DAMAGE, this._onShowDamage, this);
    }

    onDestroy(): void {
        EventBus.instance.off(GameEvents.SHOW_DAMAGE, this._onShowDamage, this);

        // Clean up
        for (const s of this._pool) {
            if (s.node.isValid) s.node.destroy();
        }
        for (const s of this._active) {
            if (s.node.isValid) s.node.destroy();
        }
        this._pool = [];
        this._active = [];
    }

    update(dt: number): void {
        // Animate active floating numbers
        for (let i = this._active.length - 1; i >= 0; i--) {
            const s = this._active[i];
            s.timer -= dt;

            const progress = 1.0 - Math.max(0, s.timer / ANIM_DURATION);

            // Float upward
            const y = s.startY + FLOAT_DISTANCE * progress;
            s.node.setPosition(v3(s.offsetX, y, 0));

            // Scale: 1.5 -> 1.0 (ease out)
            const scale = SCALE_START + (SCALE_END - SCALE_START) * progress;
            s.node.setScale(v3(scale, scale, 1));

            // Alpha: 255 -> 0 (fade in last 40% of duration)
            const alpha = progress < 0.6 ? 255 : Math.round(255 * (1.0 - (progress - 0.6) / 0.4));
            s.label.color = new Color(
                s.label.color.r,
                s.label.color.g,
                s.label.color.b,
                alpha,
            );

            // Done
            if (s.timer <= 0) {
                this._recycle(s);
                this._active.splice(i, 1);
            }
        }
    }

    // ===================== Event handler =====================

    private _onShowDamage(payload: { x: number; y: number; value: number; type: string }): void {
        this.showDamage(payload.x, payload.y, payload.value, payload.type);
    }

    // ===================== Public API =====================

    /**
     * Spawn a floating damage number at (x, y).
     * @param x Local X position
     * @param y Local Y position
     * @param value Numeric value to display
     * @param type 'normal' | 'crit' | 'heal' | 'kill' | 'penalty'
     */
    public showDamage(x: number, y: number, value: number, type: string): void {
        const state = this._acquire();
        if (!state) return;

        // Determine display string
        let displayText: string;
        let color: Color;
        let fontSize: number;

        if (type === 'heal') {
            displayText = `+${Math.abs(value)}`;
            color = TYPE_COLORS.heal.clone();
            fontSize = TYPE_SIZES.heal;
        } else if (value < 0) {
            // Penalty
            displayText = `${value}`;
            color = TYPE_COLORS.penalty.clone();
            fontSize = TYPE_SIZES.penalty;
            type = 'penalty';
        } else {
            displayText = `${value}`;
            color = (TYPE_COLORS[type] || TYPE_COLORS.normal).clone();
            fontSize = TYPE_SIZES[type] || TYPE_SIZES.normal;
        }

        // Configure label
        state.label.string = displayText;
        state.label.fontSize = fontSize;
        state.label.color = color;

        // Bold for kill type
        if (type === 'kill') {
            state.label.isBold = true;
        } else {
            state.label.isBold = type === 'crit';
        }

        // Position
        state.offsetX = x;
        state.startY = y;
        state.node.setPosition(v3(x, y, 0));
        state.node.setScale(v3(SCALE_START, SCALE_START, 1));
        state.node.active = true;

        // Reset timer
        state.timer = ANIM_DURATION;
        state.active = true;

        this._active.push(state);
    }

    // ===================== Pool management =====================

    private _createFloatingNode(): FloatingState {
        const node = new Node('DmgNum');
        const ut = node.addComponent(UITransform);
        ut.setContentSize(120, 40);
        ut.setAnchorPoint(0.5, 0.5);

        const label = node.addComponent(Label);
        label.string = '';
        label.fontSize = 28;
        label.color = Color.WHITE;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.NONE;

        node.setParent(this._parentNode);
        node.active = false;

        return {
            node,
            label,
            timer: 0,
            startY: 0,
            offsetX: 0,
            offsetY: 0,
            active: false,
        };
    }

    private _acquire(): FloatingState {
        if (this._pool.length > 0) {
            return this._pool.pop()!;
        }
        // Pool exhausted – create a new one
        return this._createFloatingNode();
    }

    private _recycle(state: FloatingState): void {
        state.node.active = false;
        state.node.setPosition(v3(9999, 9999, 0));
        state.active = false;
        state.label.isBold = false;
        this._pool.push(state);
    }
}
