import {
    _decorator,
    Component,
    Node,
    UITransform,
    Sprite,
    Color,
    Label,
    SpriteFrame,
} from 'cc';

import { EventBus, GameEvents } from '../core/EventBus';
import { GameManager } from '../core/GameManager';
import { GameConfig } from '../config/GameConfig';

const { ccclass, property } = _decorator;

// ---------------------------------------------------------------------------
// Visual constants
// ---------------------------------------------------------------------------

const COLOR_BORDER_REVEALED = new Color(255, 200, 50, 255);
const COLOR_BORDER_UNREVEALED = new Color(220, 60, 60, 255);
const COLOR_BG_REVEALED = new Color(40, 100, 40, 255);
const COLOR_BG_UNREVEALED = new Color(80, 30, 30, 255);
const COLOR_TEXT_REVEALED = new Color(255, 255, 100, 255);
const COLOR_TEXT_UNREVEALED = new Color(255, 180, 180, 255);

const ITEM_SIZE = 48;
const BORDER_WIDTH = 4;

// ---------------------------------------------------------------------------
// MovingItem component
// ---------------------------------------------------------------------------

/**
 * A single moving item that falls through the center lane.
 *
 * Lifecycle:
 * 1. Spawned above screen with a negative demand number (e.g. -10).
 * 2. Player shoots it with bullets, incrementing demand toward 0.
 * 3. When demand reaches 0 the item is "revealed" and shows its hidden bonus.
 * 4. The item continues falling until it crosses the collision line:
 *    - Revealed: emit MOVING_ITEM_TRIGGERED (apply buff).
 *    - Still unrevealed: emit MOVING_ITEM_PENALTY (deal damage to base).
 * 5. Destroy self.
 */
@ccclass('MovingItem')
export class MovingItem extends Component {

    // ---- Inspector fields ---------------------------------------------------

    @property(Node)
    borderNode: Node | null = null;

    @property(Node)
    backgroundNode: Node | null = null;

    @property(Node)
    labelNode: Node | null = null;

    // ---- Private state ------------------------------------------------------

    /** Current demand (negative number, e.g. -10). Increments toward 0 on each hit. */
    private _demand: number = 0;

    /** Maximum bonus value, hidden until reveal (1 or 2). */
    private _bonusMax: number = 1;

    /** Buff type string (e.g. 'attack', 'fireRate', 'bulletCount', etc.). */
    private _type: string = 'attack';

    /** Whether the item has been fully satisfied (demand == 0) and is now visible. */
    private _isRevealed: boolean = false;

    /** Falling speed in pixels per second. */
    private _speed: number = 100;

    /** Total HP accumulated for bullet targeting (tracks how many hits remain). */
    private _itemHp: number = 0;

    /** Cached label component */
    private _label: Label | null = null;

    /** Cached UITransform for collision */
    private _uiTransform: UITransform | null = null;

    /** Whether this item has already been triggered at the collision line. */
    private _triggered: boolean = false;

    // ---- Public getters (for BulletManager targeting) ------------------------

    /** Expose itemHp so BulletManager can read it via node property convention. */
    public get itemHp(): number { return this._itemHp; }
    public set itemHp(value: number) { this._itemHp = value; }

    public get isRevealed(): boolean { return this._isRevealed; }
    public get demand(): number { return this._demand; }
    public get bonusMax(): number { return this._bonusMax; }
    public get type(): string { return this._type; }

    // ---- Lifecycle ----------------------------------------------------------

    onLoad(): void {
        this._uiTransform = this.node.getComponent(UITransform);
        if (!this._uiTransform) {
            this._uiTransform = this.node.addComponent(UITransform);
        }
        this._uiTransform.setContentSize(ITEM_SIZE, ITEM_SIZE);

        // Resolve child references if not assigned in inspector
        if (!this.borderNode) {
            this.borderNode = this.node.getChildByName('Border') ?? this.node;
        }
        if (!this.backgroundNode) {
            this.backgroundNode = this.node.getChildByName('Background') ?? this.node;
        }
        if (!this.labelNode) {
            this.labelNode = this.node.getChildByName('Label') ?? this.node;
        }

        this._label = this.labelNode!.getComponent(Label);
    }

    update(dt: number): void {
        const gm = GameManager.instance;
        if (!gm || gm.state !== 'battle') return;

        const speedMult = gm.speedMultiplier;
        const pos = this.node.position;
        const moveDelta = this._speed * speedMult * dt;
        const newY = pos.y - moveDelta;

        this.node.setPosition(pos.x, newY, pos.z);

        // ---- Collision line check -------------------------------------------
        if (newY <= GameConfig.COLLISION_LINE_OFFSET && !this._triggered) {
            this._triggered = true;

            if (this._isRevealed) {
                // Apply the hidden bonus buff
                EventBus.instance.emit(GameEvents.MOVING_ITEM_TRIGGERED, this._type, this._bonusMax);
            } else {
                // Still negative -- deal penalty damage
                const penaltyDamage = Math.abs(this._demand);
                EventBus.instance.emit(GameEvents.MOVING_ITEM_PENALTY, penaltyDamage);
            }

            // Destroy self after triggering
            this.node.destroy();
        }
    }

    // ---- Public API ---------------------------------------------------------

    /**
     * Initialize the moving item with its demand, hidden bonus, and buff type.
     *
     * @param demand   Negative number representing required hits (e.g. -10).
     * @param bonusMax Hidden bonus value revealed at demand == 0 (1 or 2).
     * @param type     Buff type string applied on trigger.
     */
    public init(demand: number, bonusMax: number, type: string): void {
        this._demand = demand;
        this._bonusMax = bonusMax;
        this._type = type;
        this._isRevealed = false;
        this._triggered = false;

        // itemHp equals the absolute demand so BulletManager can iterate hits
        this._itemHp = Math.abs(demand);

        this._refreshVisuals();
    }

    /**
     * Called by BulletManager when a bullet collides with this item.
     * Returns true if the bullet was absorbed, false if it should pass through.
     */
    public onHit(): boolean {
        // Already revealed -- bullet passes through (no effect)
        if (this._isRevealed) {
            return false;
        }

        // Increment demand (e.g. -10 -> -9)
        this._demand++;

        // Emit damage display event
        EventBus.instance.emit(GameEvents.SHOW_DAMAGE, this.node, 1);

        // Check if demand has been fully satisfied
        if (this._demand >= 0) {
            this._demand = 0;
            this._isRevealed = true;
            this._refreshVisuals();

            // Notify systems that this item has been revealed
            EventBus.instance.emit(GameEvents.MOVING_ITEM_REVEALED, this.node, this._type, this._bonusMax);
        }

        return true;
    }

    // ---- Private helpers ----------------------------------------------------

    /**
     * Refresh the visual appearance based on current reveal state.
     * Before reveal: red border, shows demand number (e.g. "-10").
     * After reveal: gold border, shows "+X MAX" text.
     */
    private _refreshVisuals(): void {
        // -- Update border color --
        if (this.borderNode) {
            const sprite = this.borderNode.getComponent(Sprite);
            if (sprite) {
                sprite.color = this._isRevealed ? COLOR_BORDER_REVEALED : COLOR_BORDER_UNREVEALED;
            }
        }

        // -- Update background color --
        if (this.backgroundNode) {
            const sprite = this.backgroundNode.getComponent(Sprite);
            if (sprite) {
                sprite.color = this._isRevealed ? COLOR_BG_REVEALED : COLOR_BG_UNREVEALED;
            }
        }

        // -- Update label text and color --
        if (!this._label) {
            this._label = this.labelNode?.getComponent(Label) ?? null;
        }

        if (this._label) {
            if (this._isRevealed) {
                this._label.string = `+${this._bonusMax} MAX`;
                this._label.color = COLOR_TEXT_REVEALED;
                this._label.fontSize = 14;
            } else {
                this._label.string = `${this._demand}`;
                this._label.color = COLOR_TEXT_UNREVEALED;
                this._label.fontSize = 18;
            }
        }
    }
}
