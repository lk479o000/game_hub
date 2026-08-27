import {
    _decorator,
    Component,
    Node,
    Label,
    Sprite,
    Color,
    UITransform,
    Vec3,
    Size,
    tween,
    easing,
    Canvas,
    Widget,
    Button,
    SpriteFrame,
    SpriteAtlas,
    uiOpacity,
} from 'cc';

const { ccclass, property } = _decorator;

// ---------------------------------------------------------------------------
// External references (must exist elsewhere in the project)
// ---------------------------------------------------------------------------
// GameManager provides:
//   static instance: GameManager
//   isLevelUnlocked(id: number): boolean
//   isLevelCompleted(id: number): boolean
//   getLevelStars(id: number): number
//   startLevel(id: number): void
//   backToMenu(): void
//
// LEVEL_DATA: { id: number; name: string; ... }[]
// ---------------------------------------------------------------------------

/** Level metadata used by the scene. */
interface LevelInfo {
    id: number;
    name: string;
}

/** Pre-defined level names (8 levels). */
const LEVEL_NAMES: string[] = [
    '新手通道',
    '初级防御',
    '双重屏障',
    '强化攻势',
    '精英挑战',
    '三倍裂变',
    '最终试炼',
    '终极防线',
];

const LEVEL_DATA: LevelInfo[] = LEVEL_NAMES.map((name, i) => ({
    id: i + 1,
    name,
}));

// ---------------------------------------------------------------------------
// Color palette
// ---------------------------------------------------------------------------
const COLOR_BG_DARK = new Color(25, 25, 40, 255);
const COLOR_LOCKED_BG = new Color(60, 60, 80, 200);
const COLOR_UNLOCKED_BG = new Color(45, 120, 220, 255);
const COLOR_UNLOCKED_HOVER = new Color(70, 150, 245, 255);
const COLOR_COMPLETED_BG = new Color(40, 180, 100, 255);
const COLOR_LOCKED_TEXT = new Color(120, 120, 140, 255);
const COLOR_WHITE = new Color(255, 255, 255, 255);
const COLOR_GOLD = new Color(255, 215, 0, 255);
const COLOR_BACK_BTN = new Color(80, 80, 100, 255);
const COLOR_LOCK_ICON = new Color(160, 160, 180, 255);
const COLOR_TITLE = new Color(255, 220, 100, 255);

// ---------------------------------------------------------------------------
// Helper: create a node with required default components
// ---------------------------------------------------------------------------
function makeNode(name: string, parent?: Node): Node {
    const n = new Node(name);
    n.addComponent(UITransform);
    if (parent) {
        n.parent = parent;
    }
    return n;
}

function makeSprite(node: Node, color: Color, width: number, height: number): Sprite {
    const sprite = node.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    node.getComponent(UITransform)!.setContentSize(new Size(width, height));
    // Use a plain white sprite frame (the built-in DEFAULT_SPRITE produces a white quad)
    sprite.color = color;
    return sprite;
}

function makeLabel(
    node: Node,
    text: string,
    fontSize: number,
    color: Color,
    overflow: Label.Overflow = Label.Overflow.NONE,
): Label {
    const label = node.addComponent(Label);
    label.string = text;
    label.fontSize = fontSize;
    label.color = color;
    label.lineHeight = fontSize + 4;
    label.overflow = overflow;
    label.horizontalAlign = Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    label.useSystemFont = true;
    return label;
}

// ---------------------------------------------------------------------------
// LevelSelectScene
// ---------------------------------------------------------------------------
@ccclass('LevelSelectScene')
export class LevelSelectScene extends Component {
    // ── Layout constants ──────────────────────────────────────────────────
    private readonly COLS = 2;
    private readonly ROWS = 4;
    private readonly CELL_W = 300;
    private readonly CELL_H = 200;
    private readonly GAP_X = 30;
    private readonly GAP_Y = 24;
    private readonly GRID_TOP = -120; // offset from center

    private _buttons: Node[] = [];

    // =======================================================================
    // Lifecycle
    // =======================================================================
    onLoad() {
        this._buildUI();
    }

    start() {
        this._animateEntrance();
    }

    // =======================================================================
    // Public refresh (call after level completion / unlock changes)
    // =======================================================================
    public refresh() {
        this._buttons.forEach((btn, idx) => {
            const info = LEVEL_DATA[idx];
            if (!info) return;
            const unlocked = this._isUnlocked(info.id);
            const completed = this._isCompleted(info.id);
            this._updateButtonVisuals(btn, unlocked, completed);
        });
    }

    // =======================================================================
    // UI Construction
    // =======================================================================
    private _buildUI() {
        // Root background covers the full screen
        const root = this.node;
        const rootUT = root.getComponent(UITransform) || root.addComponent(UITransform);
        rootUT.setContentSize(new Size(720, 1280));
        makeSprite(root, COLOR_BG_DARK, 720, 1280);

        // Title
        this._createTitle(root);

        // Scrollable grid area (simple masked container)
        const scrollRoot = makeNode('ScrollRoot', root);
        scrollRoot.setPosition(new Vec3(0, 0, 0));
        const scrollUT = scrollRoot.addComponent(UITransform);
        scrollUT.setContentSize(new Size(720, 900));
        scrollRoot.addComponent(uiOpacity);

        // Grid
        const gridContainer = makeNode('Grid', scrollRoot);
        const totalW = this.COLS * this.CELL_W + (this.COLS - 1) * this.GAP_X;
        const totalH = this.ROWS * this.CELL_H + (this.ROWS - 1) * this.GAP_Y;
        gridContainer
            .getComponent(UITransform)!
            .setContentSize(new Size(totalW, totalH));
        gridContainer.setPosition(new Vec3(0, this.GRID_TOP, 0));

        for (let i = 0; i < LEVEL_DATA.length; i++) {
            const info = LEVEL_DATA[i];
            const col = i % this.COLS;
            const row = Math.floor(i / this.COLS);

            const cellNode = this._createLevelCell(info, gridContainer);

            const x =
                -totalW / 2 + this.CELL_W / 2 + col * (this.CELL_W + this.GAP_X);
            const y =
                totalH / 2 -
                this.CELL_H / 2 -
                row * (this.CELL_H + this.GAP_Y);
            cellNode.setPosition(new Vec3(x, y, 0));

            this._buttons.push(cellNode);
        }

        // Back button
        this._createBackButton(root);

        // Initial visual state
        this.refresh();
    }

    // ── Title ─────────────────────────────────────────────────────────────
    private _createTitle(parent: Node) {
        const titleNode = makeNode('Title', parent);
        titleNode.setPosition(new Vec3(0, 530, 0));
        makeLabel(titleNode, '关卡选择', 52, COLOR_TITLE);
    }

    // ── Level cell ────────────────────────────────────────────────────────
    private _createLevelCell(info: LevelInfo, parent: Node): Node {
        const cell = makeNode(`Level_${info.id}`, parent);
        const cellUT = cell.getComponent(UITransform)!;
        cellUT.setContentSize(new Size(this.CELL_W, this.CELL_H));
        cell.addComponent(uiOpacity);

        // Background
        const bg = makeNode('Bg', cell);
        bg.setPosition(Vec3.ZERO);
        makeSprite(bg, COLOR_UNLOCKED_BG, this.CELL_W, this.CELL_H);

        // Rounded look via corner decorations (optional simple overlay)
        const overlay = makeNode('Overlay', cell);
        overlay.setPosition(new Vec3(0, this.CELL_H / 2 - 8, 0));
        makeSprite(overlay, new Color(255, 255, 255, 30), this.CELL_W - 20, 6);

        // Level number
        const numNode = makeNode('Num', cell);
        numNode.setPosition(new Vec3(0, 36, 0));
        makeLabel(numNode, `${info.id}`, 56, COLOR_WHITE);

        // Level name
        const nameNode = makeNode('Name', cell);
        nameNode.setPosition(new Vec3(0, -20, 0));
        makeLabel(nameNode, info.name, 28, COLOR_WHITE);

        // Lock icon (text-based, initially hidden)
        const lockNode = makeNode('Lock', cell);
        lockNode.setPosition(new Vec3(0, 0, 0));
        lockNode.addComponent(uiOpacity);
        const lockLabel = makeLabel(lockNode, '🔒', 40, COLOR_LOCK_ICON);
        // semi-transparent background behind lock
        const lockBg = makeNode('LockBg', cell);
        lockBg.setPosition(Vec3.ZERO);
        makeSprite(lockBg, new Color(0, 0, 0, 120), this.CELL_W, this.CELL_H);
        lockBg.addComponent(uiOpacity);
        lockBg.setSiblingIndex(1); // above main bg
        lockNode.setSiblingIndex(2);

        // Completed checkmark (hidden by default)
        const checkNode = makeNode('Check', cell);
        checkNode.setPosition(new Vec3(this.CELL_W / 2 - 28, this.CELL_H / 2 - 28, 0));
        checkNode.addComponent(uiOpacity);
        makeLabel(checkNode, '✔', 36, COLOR_GOLD);

        // Stars indicator (hidden by default)
        const starsNode = makeNode('Stars', cell);
        starsNode.setPosition(new Vec3(0, -54, 0));
        starsNode.addComponent(uiOpacity);
        makeLabel(starsNode, '', 24, COLOR_GOLD);

        // Store refs on node for later access
        cell['_levelId'] = info.id;
        cell['_bgNode'] = bg;
        cell['_lockNode'] = lockNode;
        cell['_lockBg'] = lockBg;
        cell['_checkNode'] = checkNode;
        cell['_starsNode'] = starsNode;
        cell['_nameNode'] = nameNode;
        cell['_numNode'] = numNode;
        cell['_overlay'] = overlay;

        return cell;
    }

    // ── Update button visual state ────────────────────────────────────────
    private _updateButtonVisuals(btn: Node, unlocked: boolean, completed: boolean) {
        const bg: Sprite = btn['_bgNode']!.getComponent(Sprite)!;
        const lockNode: Node = btn['_lockNode']!;
        const lockBg: Node = btn['_lockBg']!;
        const checkNode: Node = btn['_checkNode']!;
        const starsNode: Node = btn['_starsNode']!;
        const nameNode: Node = btn['_nameNode']!;
        const numNode: Node = btn['_numNode']!;
        const overlay: Node = btn['_overlay']!;

        if (unlocked) {
            bg.color = completed ? COLOR_COMPLETED_BG : COLOR_UNLOCKED_BG;
            lockNode.active = false;
            lockBg.active = false;
            nameNode.getComponent(Label)!.color = COLOR_WHITE;
            numNode.getComponent(Label)!.color = COLOR_WHITE;

            if (completed) {
                checkNode.active = true;
                checkNode.getComponent(uiOpacity)!.opacity = 255;
                const stars = this._getStars(btn['_levelId'] as number);
                if (stars > 0) {
                    starsNode.active = true;
                    starsNode.getComponent(Label)!.string =
                        '★'.repeat(stars) + '☆'.repeat(3 - stars);
                    starsNode.getComponent(uiOpacity)!.opacity = 255;
                } else {
                    starsNode.active = false;
                }
            } else {
                checkNode.active = false;
                starsNode.active = false;
            }

            // Make clickable
            this._makeClickable(btn, true);
        } else {
            bg.color = COLOR_LOCKED_BG;
            lockNode.active = true;
            lockNode.getComponent(uiOpacity)!.opacity = 200;
            lockBg.active = true;
            lockBg.getComponent(uiOpacity)!.opacity = 120;
            checkNode.active = false;
            starsNode.active = false;
            nameNode.getComponent(Label)!.color = COLOR_LOCKED_TEXT;
            numNode.getComponent(Label)!.color = COLOR_LOCKED_TEXT;

            this._makeClickable(btn, false);
        }
    }

    // ── Make button clickable / not ───────────────────────────────────────
    private _makeClickable(node: Node, clickable: boolean) {
        if (clickable) {
            // Add Button component if not present
            let btn = node.getComponent(Button);
            if (!btn) {
                btn = node.addComponent(Button);
                btn.transition = Button.Transition.SCALE;
                btn.zoomScale = 0.92;
                btn.duration = 0.08;
            }
            // Register click handler via Cocos event system
            node.on('click', this._onLevelClick, this);
        } else {
            const btn = node.getComponent(Button);
            if (btn) {
                node.off('click', this._onLevelClick, this);
                btn.destroy();
            }
        }
    }

    // ── Level click ───────────────────────────────────────────────────────
    private _onLevelClick(event: any) {
        const btn: Node = event.target;
        const levelId: number = btn['_levelId'];
        if (!levelId || !this._isUnlocked(levelId)) return;

        // Press animation then transition
        const opacity = btn.getComponent(uiOpacity)!;
        tween(opacity)
            .to(0.12, { opacity: 150 }, { easing: easing.quadIn })
            .to(0.15, { opacity: 255 }, { easing: easing.quadOut })
            .call(() => {
                this._startLevel(levelId);
            })
            .start();
    }

    // ── Back button ───────────────────────────────────────────────────────
    private _createBackButton(parent: Node) {
        const backNode = makeNode('BackBtn', parent);
        backNode.setPosition(new Vec3(-260, -560, 0));
        const backUT = backNode.getComponent(UITransform)!;
        backUT.setContentSize(new Size(120, 56));
        makeSprite(backNode, COLOR_BACK_BTN, 120, 56);

        const backLabel = makeNode('Label', backNode);
        backLabel.setPosition(Vec3.ZERO);
        makeLabel(backLabel, '< 返回', 28, COLOR_WHITE);

        const btn = backNode.addComponent(Button);
        btn.transition = Button.Transition.SCALE;
        btn.zoomScale = 0.9;
        btn.duration = 0.08;
        backNode.on('click', this._onBackClick, this);

        backNode.addComponent(uiOpacity);
    }

    private _onBackClick() {
        this._backToMenu();
    }

    // =======================================================================
    // Transition animations
    // =======================================================================
    private _animateEntrance() {
        // Fade in root
        const rootOpacity = this.node.getComponent(uiOpacity) || this.node.addComponent(uiOpacity);
        rootOpacity.opacity = 0;
        tween(rootOpacity).to(0.35, { opacity: 255 }, { easing: easing.quadOut }).start();

        // Stagger cell entrance
        this._buttons.forEach((btn, idx) => {
            const pos = btn.position.clone();
            const startY = pos.y - 60;
            btn.setPosition(new Vec3(pos.x, startY, pos.z));
            const cellOpacity = btn.getComponent(uiOpacity)!;
            cellOpacity.opacity = 0;

            const delay = idx * 0.06;
            tween(btn)
                .delay(delay)
                .parallel([
                    tween(btn).to(0.35, { position: pos }, { easing: easing.backOut(1.4) }),
                    tween(cellOpacity).to(0.25, { opacity: 255 }),
                ])
                .start();
        });
    }

    // =======================================================================
    // Delegate calls to GameManager
    // =======================================================================
    private _isUnlocked(id: number): boolean {
        // GameManager.instance?.isLevelUnlocked(id) ?? (id === 1);
        try {
            // Dynamic require to avoid circular issues at build time
            const gm = (window as any).__GameManager || (globalThis as any).__GameManager;
            if (gm && gm.instance && typeof gm.instance.isLevelUnlocked === 'function') {
                return gm.instance.isLevelUnlocked(id);
            }
        } catch (_) {
            // ignore
        }
        // Fallback: level 1 always unlocked
        return id === 1;
    }

    private _isCompleted(id: number): boolean {
        try {
            const gm = (window as any).__GameManager || (globalThis as any).__GameManager;
            if (gm && gm.instance && typeof gm.instance.isLevelCompleted === 'function') {
                return gm.instance.isLevelCompleted(id);
            }
        } catch (_) {
            // ignore
        }
        return false;
    }

    private _getStars(id: number): number {
        try {
            const gm = (window as any).__GameManager || (globalThis as any).__GameManager;
            if (gm && gm.instance && typeof gm.instance.getLevelStars === 'function') {
                return gm.instance.getLevelStars(id);
            }
        } catch (_) {
            // ignore
        }
        return 0;
    }

    private _startLevel(id: number) {
        try {
            const gm = (window as any).__GameManager || (globalThis as any).__GameManager;
            if (gm && gm.instance && typeof gm.instance.startLevel === 'function') {
                gm.instance.startLevel(id);
                return;
            }
        } catch (_) {
            // ignore
        }
    }

    private _backToMenu() {
        // Animate out then call
        const rootOpacity =
            this.node.getComponent(uiOpacity) || this.node.addComponent(uiOpacity);
        tween(rootOpacity)
            .to(0.25, { opacity: 0 }, { easing: easing.quadIn })
            .call(() => {
                try {
                    const gm = (window as any).__GameManager || (globalThis as any).__GameManager;
                    if (gm && gm.instance && typeof gm.instance.backToMenu === 'function') {
                        gm.instance.backToMenu();
                        return;
                    }
                } catch (_) {
                    // ignore
                }
            })
            .start();
    }
}
