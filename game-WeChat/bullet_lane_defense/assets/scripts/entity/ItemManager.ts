import {
    _decorator,
    Component,
    Node,
    Prefab,
    instantiate,
    Label,
    UITransform,
    Color,
    Sprite,
    Vec3,
    Tween,
    tween,
    UIOpacity,
} from 'cc';

const { ccclass, property } = _decorator;

// ──────────────────────────────────────────────────────────────
// Inline config constants (matches GameConfig values)
// ──────────────────────────────────────────────────────────────
const DESIGN_WIDTH = 750;
const DESIGN_HEIGHT = 1334;
const LEFT_LANE_RATIO = 0.20;
const RIGHT_LANE_RATIO = 0.20;
const COLLISION_LINE_OFFSET = 200; // Y offset from bottom where collision zone starts

// ──────────────────────────────────────────────────────────────
// Buff type definitions
// ──────────────────────────────────────────────────────────────
type BuffType =
    | 'attack'
    | 'critRate'
    | 'critDamage'
    | 'bulletCount'
    | 'penetration'
    | 'fireRate';

const LEFT_BUFF_POOL: { type: BuffType; baseValue: number; suffix: string }[] = [
    { type: 'attack', baseValue: 1999, suffix: 'ATK' },
    { type: 'critDamage', baseValue: 80, suffix: '%' },
    { type: 'bulletCount', baseValue: 2, suffix: '' },
    { type: 'penetration', baseValue: 1, suffix: '' },
    { type: 'fireRate', baseValue: 15, suffix: '%' },
    { type: 'attack', baseValue: 2999, suffix: 'ATK' }, // duplicate for higher weight
];

const RIGHT_BUFF_POOL: { type: BuffType; baseValue: number; suffix: string }[] = [
    { type: 'attack', baseValue: 999, suffix: 'ATK' },
    { type: 'critRate', baseValue: 20, suffix: '%' },
    { type: 'bulletCount', baseValue: 1, suffix: '' },
    { type: 'penetration', baseValue: 1, suffix: '' },
    { type: 'fireRate', baseValue: 10, suffix: '%' },
    { type: 'attack', baseValue: 1499, suffix: 'ATK' }, // duplicate for higher weight
];

// ──────────────────────────────────────────────────────────────
// Visual constants
// ──────────────────────────────────────────────────────────────
const ITEM_WIDTH = 100;
const ITEM_HEIGHT = 80;
const GOLD_BORDER = new Color(255, 215, 0, 255);
const SILVER_BORDER = new Color(192, 192, 192, 255);
const HP_BAR_HEIGHT = 6;
const FLASH_COLOR = new Color(255, 80, 80, 255);
const SPARKLE_COLOR = new Color(255, 255, 100, 255);

// ──────────────────────────────────────────────────────────────
// External singletons expected to exist at runtime
// ──────────────────────────────────────────────────────────────
declare const GameManager: {
    instance: {
        bonusAttack: number;
        bonusBulletCount: number;
        bonusRoleCount: number;
        bonusPenetration: number;
        bonusCritRate: number;
        bonusCritDamage: number;
    };
};

declare const EventBus: {
    emit: (event: string, ...args: any[]) => void;
    on: (event: string, callback: (...args: any[]) => void, target?: any) => void;
    off: (event: string, callback: (...args: any[]) => void, target?: any) => void;
};

declare const GameEvents: {
    BUFF_APPLIED: string;
    STATIC_ITEM_DESTROYED: string;
    SHOW_DAMAGE: string;
};

declare const LevelManager: {
    instance: {
        getLeftItemConfig: () => {
            count: number;
            hpMin: number;
            hpMax: number;
            barrierMultiplier: number;
        };
        getRightItemConfig: () => {
            count: number;
            hpMin: number;
            hpMax: number;
            barrierMultiplier: number;
        };
    };
};

// ──────────────────────────────────────────────────────────────
// Helper: random int in [min, max]
// ──────────────────────────────────────────────────────────────
function randomInt(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

// ──────────────────────────────────────────────────────────────
// ItemManager
// ──────────────────────────────────────────────────────────────
@ccclass('ItemManager')
export class ItemManager extends Component {
    @property(Prefab)
    itemPrefab: Prefab | null = null;

    @property(Node)
    leftContainer: Node | null = null;

    @property(Node)
    rightContainer: Node | null = null;

    /** Internal bookkeeping for every live item node */
    private _leftItems: Node[] = [];
    private _rightItems: Node[] = [];

    // ──────────────── Lifecycle ────────────────

    onLoad(): void {
        this._leftItems = [];
        this._rightItems = [];
    }

    onDestroy(): void {
        this._leftItems = [];
        this._rightItems = [];
    }

    // ──────────────── Public API ───────────────

    /**
     * Initialise both item lanes from the level config.
     * Call once after the scene loads and LevelManager is ready.
     */
    initLanes(): void {
        const leftCfg = LevelManager.instance.getLeftItemConfig();
        const rightCfg = LevelManager.instance.getRightItemConfig();

        this._clearContainer(this.leftContainer!);
        this._clearContainer(this.rightContainer!);
        this._leftItems = [];
        this._rightItems = [];

        this._spawnLane('left', leftCfg.count, leftCfg.hpMin, leftCfg.hpMax);
        this._spawnLane('right', rightCfg.count, rightCfg.hpMin, rightCfg.hpMax);
    }

    /**
     * Called by BulletManager (or collision system) when a bullet hits an item.
     * Returns true if the item was destroyed.
     */
    onHit(itemNode: Node): boolean {
        if (!itemNode || !itemNode.isValid) return false;

        const hp = itemNode.getData<number>('hp');
        if (hp === undefined || hp <= 0) return false;

        const newHp = hp - 1;
        itemNode.setData('hp', newHp);

        // ── Visual: damage flash ──
        this._flashDamage(itemNode);

        // ── Emit damage number ──
        const worldPos = itemNode.worldPosition.clone();
        EventBus.emit(GameEvents.SHOW_DAMAGE, {
            x: worldPos.x,
            y: worldPos.y,
            value: 1,
            isCrit: false,
        });

        // ── Update HP bar ──
        this._updateHpBar(itemNode);

        // ── Destroy if depleted ──
        if (newHp <= 0) {
            this._destroyItem(itemNode);
            return true;
        }

        return false;
    }

    // ──────────────── Private: Spawning ────────

    private _spawnLane(
        side: 'left' | 'right',
        count: number,
        hpMin: number,
        hpMax: number,
    ): void {
        const container = side === 'left' ? this.leftContainer! : this.rightContainer!;
        const pool = side === 'left' ? LEFT_BUFF_POOL : RIGHT_BUFF_POOL;

        // Vertical layout constants
        const laneCenterX =
            side === 'left'
                ? DESIGN_WIDTH * LEFT_LANE_RATIO * 0.5
                : DESIGN_WIDTH * (1 - RIGHT_LANE_RATIO * 0.5);

        const layoutTop = DESIGN_HEIGHT - 100; // top padding
        const layoutBottom = COLLISION_LINE_OFFSET + 100; // bottom padding
        const usableHeight = layoutTop - layoutBottom;
        const spacing = count > 1 ? usableHeight / (count - 1) : 0;

        for (let i = 0; i < count; i++) {
            const node = this._createItemNode(side, i, count, pool, hpMin, hpMax);
            const yPos = layoutTop - i * spacing;
            node.setPosition(new Vec3(laneCenterX, yPos, 0));
            container.addChild(node);

            if (side === 'left') {
                this._leftItems.push(node);
            } else {
                this._rightItems.push(node);
            }
        }
    }

    private _createItemNode(
        side: 'left' | 'right',
        index: number,
        totalCount: number,
        pool: { type: BuffType; baseValue: number; suffix: string }[],
        hpMin: number,
        hpMax: number,
    ): Node {
        // ── If a prefab is provided, instantiate it; otherwise build inline ──
        let node: Node;
        if (this.itemPrefab) {
            node = instantiate(this.itemPrefab);
        } else {
            node = this._buildInlineItemNode();
        }

        // ── Determine buff ──
        const buffEntry = pool[index % pool.length];
        const scalingFactor = side === 'left'
            ? this._exponentialScale(index, totalCount) // later = stronger (exponential)
            : this._linearScale(index, totalCount);     // later = stronger (linear)

        const hp = randomInt(hpMin, hpMax);
        const buffValue = Math.round(buffEntry.baseValue * scalingFactor);

        // Store data on the node for later retrieval
        node.setData('hp', hp);
        node.setData('maxHp', hp);
        node.setData('buffType', buffEntry.type);
        node.setData('buffValue', buffValue);
        node.setData('buffSuffix', buffEntry.suffix);
        node.setData('lane', side);
        node.setData('itemIndex', index);

        // ── Visual: border colour ──
        const borderColor = side === 'left' ? GOLD_BORDER : SILVER_BORDER;
        const borderSprite = node.getChildByName('Border')?.getComponent(Sprite);
        if (borderSprite) {
            borderSprite.color = borderColor;
        }

        // ── Visual: buff label ──
        const buffLabel = node.getChildByName('BuffLabel')?.getComponent(Label);
        if (buffLabel) {
            buffLabel.string = `+${buffValue}${buffEntry.suffix}`;
        }

        // ── Visual: buff type icon label ──
        const iconLabel = node.getChildByName('IconLabel')?.getComponent(Label);
        if (iconLabel) {
            iconLabel.string = this._buffTypeIcon(buffEntry.type);
        }

        // ── Visual: HP bar ──
        this._createHpBar(node, hp);

        return node;
    }

    /**
     * Builds a simple item node inline when no prefab is assigned.
     * Structure:
     *   Node (UITransform + Sprite bg)
     *     ├─ Border  (Sprite - colored border)
     *     ├─ IconLabel (Label - buff icon)
     *     ├─ BuffLabel (Label - value text)
     *     └─ HpBar    (Node)
     *          └─ HpFill (Sprite)
     */
    private _buildInlineItemNode(): Node {
        const node = new Node('Item');
        const uiTrans = node.addComponent(UITransform);
        uiTrans.setContentSize(ITEM_WIDTH, ITEM_HEIGHT);

        const bgSprite = node.addComponent(Sprite);
        bgSprite.color = new Color(40, 40, 50, 220);

        // Border child
        const border = new Node('Border');
        const borderTrans = border.addComponent(UITransform);
        borderTrans.setContentSize(ITEM_WIDTH - 4, ITEM_HEIGHT - 4);
        const borderSprite = border.addComponent(Sprite);
        borderSprite.color = GOLD_BORDER;
        border.setPosition(new Vec3(0, 0, 0));
        node.addChild(border);

        // Icon label
        const iconNode = new Node('IconLabel');
        const iconTrans = iconNode.addComponent(UITransform);
        iconTrans.setContentSize(ITEM_WIDTH, 30);
        const iconLabel = iconNode.addComponent(Label);
        iconLabel.string = '?';
        iconLabel.fontSize = 22;
        iconLabel.color = Color.WHITE;
        iconNode.setPosition(new Vec3(0, 12, 0));
        node.addChild(iconNode);

        // Buff value label
        const buffNode = new Node('BuffLabel');
        const buffTrans = buffNode.addComponent(UITransform);
        buffTrans.setContentSize(ITEM_WIDTH, 24);
        const buffLabel = buffNode.addComponent(Label);
        buffLabel.string = '+0';
        buffLabel.fontSize = 16;
        buffLabel.color = new Color(180, 255, 180, 255);
        buffNode.setPosition(new Vec3(0, -10, 0));
        node.addChild(buffNode);

        // HP bar background
        const hpBarNode = new Node('HpBar');
        const hpBarTrans = hpBarNode.addComponent(UITransform);
        hpBarTrans.setContentSize(ITEM_WIDTH - 16, HP_BAR_HEIGHT);
        const hpBarBg = hpBarNode.addComponent(Sprite);
        hpBarBg.color = new Color(60, 60, 60, 200);
        hpBarNode.setPosition(new Vec3(0, -(ITEM_HEIGHT * 0.5) + HP_BAR_HEIGHT + 4, 0));
        node.addChild(hpBarNode);

        // HP bar fill
        const hpFill = new Node('HpFill');
        const hpFillTrans = hpFill.addComponent(UITransform);
        hpFillTrans.setContentSize(ITEM_WIDTH - 16, HP_BAR_HEIGHT);
        const hpFillSprite = hpFill.addComponent(Sprite);
        hpFillSprite.color = new Color(80, 220, 80, 255);
        hpFill.setPosition(new Vec3(0, 0, 0));
        hpBarNode.addChild(hpFill);

        return node;
    }

    // ──────────────── Private: HP Bar ─────────

    private _createHpBar(node: Node, hp: number): void {
        // HP bar is built inline; just set initial fill
        this._updateHpBar(node);
    }

    private _updateHpBar(itemNode: Node): void {
        const hp = itemNode.getData<number>('hp') ?? 0;
        const maxHp = itemNode.getData<number>('maxHp') ?? 1;
        const ratio = Math.max(0, hp / maxHp);

        const hpBarNode = itemNode.getChildByName('HpBar');
        if (!hpBarNode) return;

        const hpFill = hpBarNode.getChildByName('HpFill');
        if (!hpFill) return;

        // Scale fill to represent remaining HP
        hpFill.setScale(new Vec3(ratio, 1, 1));

        // Colour shifts: green -> yellow -> red
        const fillSprite = hpFill.getComponent(Sprite);
        if (fillSprite) {
            if (ratio > 0.5) {
                fillSprite.color = new Color(80, 220, 80, 255);
            } else if (ratio > 0.25) {
                fillSprite.color = new Color(255, 220, 50, 255);
            } else {
                fillSprite.color = new Color(220, 60, 60, 255);
            }
        }
    }

    // ──────────────── Private: Destroy ────────

    private _destroyItem(itemNode: Node): void {
        const lane = itemNode.getData<string>('lane') as 'left' | 'right';
        const buffType = itemNode.getData<BuffType>('buffType');
        const buffValue = itemNode.getData<number>('buffValue');

        // ── Sparkle effect before removal ──
        this._sparkleEffect(itemNode, () => {
            // ── Apply buff ──
            this._applyBuff(buffType, buffValue);

            // ── Emit destroy event ──
            EventBus.emit(GameEvents.STATIC_ITEM_DESTROYED, {
                lane,
                buffType,
                buffValue,
                x: itemNode.worldPosition.x,
                y: itemNode.worldPosition.y,
            });

            // ── Remove from tracking array ──
            if (lane === 'left') {
                const idx = this._leftItems.indexOf(itemNode);
                if (idx !== -1) this._leftItems.splice(idx, 1);
            } else {
                const idx = this._rightItems.indexOf(itemNode);
                if (idx !== -1) this._rightItems.splice(idx, 1);
            }

            // ── Remove from scene ──
            const container = lane === 'left' ? this.leftContainer : this.rightContainer;
            if (container && itemNode.isValid) {
                itemNode.removeFromParent();
                itemNode.destroy();
            }
        });
    }

    // ──────────────── Private: Buff Application ──

    private _applyBuff(type: BuffType, value: number): void {
        const gm = GameManager.instance;

        switch (type) {
            case 'attack':
                gm.bonusAttack += value;
                break;
            case 'critRate':
                gm.bonusCritRate += value;
                break;
            case 'critDamage':
                gm.bonusCritDamage += value;
                break;
            case 'bulletCount':
                gm.bonusBulletCount += value;
                break;
            case 'penetration':
                gm.bonusPenetration += value;
                break;
            case 'fireRate':
                // fireRate is a percentage reduction applied elsewhere
                gm.bonusAttack += 0; // no direct stat; handled by GameManager via event
                break;
        }

        EventBus.emit(GameEvents.BUFF_APPLIED, { type, value });
    }

    // ──────────────── Private: Visual Effects ──

    private _flashDamage(itemNode: Node): void {
        const sprite = itemNode.getComponent(Sprite);
        if (!sprite) return;

        const originalColor = sprite.color.clone();
        sprite.color = FLASH_COLOR;

        // Tween back after brief flash
        const opacity = itemNode.getComponent(UIOpacity) ?? itemNode.addComponent(UIOpacity);
        tween(opacity)
            .to(0.08, { opacity: 180 })
            .to(0.08, { opacity: 255 })
            .call(() => {
                sprite.color = originalColor;
            })
            .start();
    }

    private _sparkleEffect(itemNode: Node, onDone: () => void): void {
        // Simple scale-up + fade-out sparkle before destruction
        const opacity = itemNode.getComponent(UIOpacity) ?? itemNode.addComponent(UIOpacity);

        tween(itemNode)
            .to(0.15, { scale: new Vec3(1.3, 1.3, 1) })
            .to(0.15, { scale: new Vec3(0.0, 0.0, 1) })
            .start();

        tween(opacity)
            .to(0.3, { opacity: 0 })
            .call(onDone)
            .start();
    }

    // ──────────────── Private: Scaling ─────────

    /**
     * Left lane: exponential scaling so later items are significantly stronger.
     * scale = 1 + (index / total)^2 * 1.5
     */
    private _exponentialScale(index: number, total: number): number {
        const t = total > 1 ? index / (total - 1) : 0;
        return 1 + t * t * 1.5;
    }

    /**
     * Right lane: linear scaling so items gradually increase in value.
     * scale = 1 + (index / total) * 0.8
     */
    private _linearScale(index: number, total: number): number {
        const t = total > 1 ? index / (total - 1) : 0;
        return 1 + t * 0.8;
    }

    // ──────────────── Private: Utilities ──────

    private _buffTypeIcon(type: BuffType): string {
        switch (type) {
            case 'attack':      return '⚔'; // crossed swords
            case 'critRate':    return '⚡'; // lightning
            case 'critDamage':  return '🔥'; // fire
            case 'bulletCount': return '•'; // bullet
            case 'penetration': return '➳'; // arrow
            case 'fireRate':    return '⏱'; // stopwatch
            default:            return '?';
        }
    }

    private _clearContainer(container: Node): void {
        container.removeAllChildren();
    }

    // ──────────────── Debug / Utility ─────────

    /** Get count of remaining items on a side */
    getItemCount(side: 'left' | 'right'): number {
        return side === 'left' ? this._leftItems.length : this._rightItems.length;
    }

    /** Get all live item nodes on a side */
    getItems(side: 'left' | 'right'): readonly Node[] {
        return side === 'left' ? this._leftItems : this._rightItems;
    }
}
