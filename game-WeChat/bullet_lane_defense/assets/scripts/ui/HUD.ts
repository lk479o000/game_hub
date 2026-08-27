import {
    _decorator, Component, Node, Label, Sprite, Color,
    UITransform, SpriteFrame, Texture2D, Canvas, Size,
    Widget, v3, Vec3, UITransformOptions, LabelOutline,
} from 'cc';
import { EventBus, GameEvents } from '../core/EventBus';
import { GameManager } from '../core/GameManager';
import { LevelManager } from '../core/LevelManager';

const { ccclass, property } = _decorator;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Create a solid-color SpriteFrame (1x1 px texture) */
function makeSolidSprite(color: Color): SpriteFrame {
    const tex = new Texture2D();
    tex.reset({ width: 1, height: 1, format: Texture2D.PixelFormat.RGBA8888 });
    const pixels = new Uint8Array([color.r, color.g, color.b, color.a]);
    tex.uploadData(pixels);
    return SpriteFrame.createWithTexture(tex);
}

/** Shorthand to set UITransform size */
function setSize(node: Node, w: number, h: number): void {
    const ut = node.getComponent(UITransform) || node.addComponent(UITransform);
    ut.setContentSize(w, h);
}

/** Shorthand to create a child Node with UITransform */
function makeNode(name: string, w: number, h: number, parent?: Node): Node {
    const node = new Node(name);
    setSize(node, w, h);
    if (parent) node.setParent(parent);
    return node;
}

// ---------------------------------------------------------------------------
// HUD Component
// ---------------------------------------------------------------------------

@ccclass('HUD')
export class HUD extends Component {

    // ---- cached UI refs ----
    private _hpBarFill!: Node;
    private _hpLabel!: Label;
    private _waveLabel!: Label;
    private _speedLabel!: Label;
    private _toastLabel!: Label;
    private _toastNode!: Node;
    private _statsNode!: Node;
    private _statsLabels: { [key: string]: Label } = {};
    private _hpBarWidth: number = 260;
    private _maxHp: number = 20;

    // toast fade
    private _toastTimer: number = 0;
    private _toastDuration: number = 2.0;
    private _statsVisible: boolean = false;

    // ===================== Lifecycle =====================

    onLoad(): void {
        this._buildAllUI();
        this._bindEvents();
        this._refreshHpDisplay(GameManager.instance?.baseHp ?? this._maxHp);
        this._refreshWaveDisplay();
        this._refreshSpeedDisplay();
    }

    onDestroy(): void {
        this._unbindEvents();
    }

    update(dt: number): void {
        // Toast countdown
        if (this._toastTimer > 0) {
            this._toastTimer -= dt;
            if (this._toastTimer <= 0) {
                this._toastTimer = 0;
                this._toastNode.active = false;
            }
        }
    }

    // ===================== Event binding =====================

    private _bindEvents(): void {
        const bus = EventBus.instance;
        bus.on(GameEvents.BASE_HP_CHANGED, this._onHpChanged, this);
        bus.on(GameEvents.SHOW_TOAST, this._onShowToast, this);
        bus.on(GameEvents.PLAYER_ATTR_CHANGED, this._onAttrChanged, this);
        bus.on(GameEvents.SPEED_CHANGED, this._onSpeedChanged, this);
        bus.on(GameEvents.WAVE_START, this._onWaveStart, this);
    }

    private _unbindEvents(): void {
        const bus = EventBus.instance;
        bus.off(GameEvents.BASE_HP_CHANGED, this._onHpChanged, this);
        bus.off(GameEvents.SHOW_TOAST, this._onShowToast, this);
        bus.off(GameEvents.PLAYER_ATTR_CHANGED, this._onAttrChanged, this);
        bus.off(GameEvents.SPEED_CHANGED, this._onSpeedChanged, this);
        bus.off(GameEvents.WAVE_START, this._onWaveStart, this);
    }

    // ===================== Event handlers =====================

    private _onHpChanged(hp: number): void {
        this._refreshHpDisplay(hp);
    }

    private _onShowToast(msg: string): void {
        this._toastLabel.string = msg;
        this._toastNode.active = true;
        this._toastTimer = this._toastDuration;
    }

    private _onSpeedChanged(): void {
        this._refreshSpeedDisplay();
    }

    private _onWaveStart(): void {
        this._refreshWaveDisplay();
    }

    private _onAttrChanged(): void {
        this._refreshStatsDisplay();
    }

    // ===================== Display refresh =====================

    private _refreshHpDisplay(hp: number): void {
        const ratio = Math.max(0, hp / this._maxHp);
        this._hpBarFill.getComponent(UITransform)!.setContentSize(
            this._hpBarWidth * ratio, 16
        );
        this._hpLabel.string = `${hp} / ${this._maxHp}`;

        // Color: green > yellow > red
        const fill = this._hpBarFill.getComponent(Sprite)!;
        if (ratio > 0.5) {
            fill.color = new Color(76, 217, 100);      // green
        } else if (ratio > 0.25) {
            fill.color = new Color(255, 204, 0);        // yellow
        } else {
            fill.color = new Color(255, 59, 48);        // red
        }
    }

    private _refreshWaveDisplay(): void {
        const gm = GameManager.instance;
        const lm = LevelManager.instance;
        if (!gm || !lm) return;
        const cur = gm.currentWave + 1; // 0-based -> display 1-based
        const total = lm.totalWaves;
        this._waveLabel.string = `第${cur}波 / 共${total}波`;
    }

    private _refreshSpeedDisplay(): void {
        const gm = GameManager.instance;
        this._speedLabel.string = `x${gm?.speedMultiplier ?? 1}`;
    }

    private _refreshStatsDisplay(): void {
        const gm = GameManager.instance;
        if (!gm) return;
        this._statsLabels['attack'].string = `攻击力: ${1 + gm.bonusAttack}`;
        this._statsLabels['bullet'].string = `子弹数: ${1 + gm.bonusBulletCount}`;
        this._statsLabels['penetration'].string = `穿透: ${gm.bonusPenetration}`;
        this._statsLabels['roleCount'].string = `角色数: ${1 + gm.bonusRoleCount}`;
    }

    // ===================== UI Construction =====================

    private _buildAllUI(): void {
        const canvas = this.node.getComponentInChildren(Canvas);
        const root = canvas ? canvas.node : this.node;
        const cw = 750;
        const ch = 1334;

        // Make sure root has UITransform
        if (!root.getComponent(UITransform)) root.addComponent(UITransform).setContentSize(cw, ch);

        // --- Top HUD panel ---
        this._buildTopPanel(root, cw);

        // --- Speed button (top-right area) ---
        this._buildSpeedButton(root, cw);

        // --- Pause button ---
        this._buildPauseButton(root, cw);

        // --- Stats toggle button ---
        this._buildStatsToggle(root, cw);

        // --- Stats panel (hidden by default) ---
        this._buildStatsPanel(root, cw, ch);

        // --- Toast overlay ---
        this._buildToastOverlay(root, cw, ch);
    }

    // ---- Top bar (HP + wave) ----
    private _buildTopPanel(root: Node, cw: number): void {
        // Dark semi-transparent panel
        const panel = makeNode('HUDPanel', cw - 20, 80, root);
        panel.setPosition(v3(0, chHalf(80) - 10, 0));
        const panelSprite = panel.addComponent(Sprite);
        panelSprite.spriteFrame = makeSolidSprite(new Color(0, 0, 0, 160));
        panelSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        panel.addComponent(UITransform);

        // --- HP label ---
        const hpTitleNode = makeNode('HpTitle', 100, 30, panel);
        hpTitleNode.setPosition(v3(-cw / 2 + 80, 20, 0));
        const hpTitleLabel = hpTitleNode.addComponent(Label);
        hpTitleLabel.string = '基地HP';
        hpTitleLabel.fontSize = 22;
        hpTitleLabel.color = new Color(200, 200, 200);

        // --- HP bar background ---
        this._hpBarWidth = 260;
        const hpBg = makeNode('HpBarBg', this._hpBarWidth, 16, panel);
        hpBg.setPosition(v3(-cw / 2 + 80, -4, 0));
        const hpBgSprite = hpBg.addComponent(Sprite);
        hpBgSprite.spriteFrame = makeSolidSprite(new Color(60, 60, 60, 200));
        hpBgSprite.sizeMode = Sprite.SizeMode.CUSTOM;

        // --- HP bar fill ---
        this._hpBarFill = makeNode('HpBarFill', this._hpBarWidth, 16, hpBg);
        this._hpBarFill.setPosition(v3(0, 0, 0));
        this._hpBarFill.addComponent(UITransform).setContentSize(this._hpBarWidth, 16);
        const hpFillSprite = this._hpBarFill.addComponent(Sprite);
        hpFillSprite.spriteFrame = makeSolidSprite(new Color(76, 217, 100));
        hpFillSprite.sizeMode = Sprite.SizeMode.CUSTOM;

        // Anchor left for HP bar fill
        this._hpBarFill.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
        this._hpBarFill.setPosition(v3(-this._hpBarWidth / 2, 0, 0));

        // --- HP text ---
        const hpTextNode = makeNode('HpText', 140, 30, panel);
        hpTextNode.setPosition(v3(-cw / 2 + 80 + this._hpBarWidth / 2, -4, 0));
        this._hpLabel = hpTextNode.addComponent(Label);
        this._hpLabel.string = '20 / 20';
        this._hpLabel.fontSize = 20;
        this._hpLabel.color = Color.WHITE;

        // --- Wave counter (right side) ---
        const waveNode = makeNode('WaveLabel', 220, 40, panel);
        waveNode.setPosition(v3(cw / 2 - 140, 0, 0));
        this._waveLabel = waveNode.addComponent(Label);
        this._waveLabel.string = '第1波 / 共10波';
        this._waveLabel.fontSize = 24;
        this._waveLabel.color = new Color(255, 204, 0);
    }

    // ---- Speed toggle button ----
    private _buildSpeedButton(root: Node, cw: number): void {
        const btn = makeNode('SpeedBtn', 70, 44, root);
        btn.setPosition(v3(cw / 2 - 50, chHalf(44) + 20, 0));

        const bg = btn.addComponent(Sprite);
        bg.spriteFrame = makeSolidSprite(new Color(40, 40, 40, 200));
        bg.sizeMode = Sprite.SizeMode.CUSTOM;

        const labelNode = makeNode('SpeedLabel', 70, 44, btn);
        this._speedLabel = labelNode.addComponent(Label);
        this._speedLabel.string = 'x1';
        this._speedLabel.fontSize = 26;
        this._speedLabel.color = new Color(0, 200, 255);

        // Click handler via touch event
        btn.on(Node.EventType.TOUCH_END, () => {
            GameManager.instance?.toggleSpeed();
        });
    }

    // ---- Pause button ----
    private _buildPauseButton(root: Node, cw: number): void {
        const btn = makeNode('PauseBtn', 44, 44, root);
        btn.setPosition(v3(cw / 2 - 130, chHalf(44) + 20, 0));

        const bg = btn.addComponent(Sprite);
        bg.spriteFrame = makeSolidSprite(new Color(40, 40, 40, 200));
        bg.sizeMode = Sprite.SizeMode.CUSTOM;

        const labelNode = makeNode('PauseLabel', 44, 44, btn);
        const lbl = labelNode.addComponent(Label);
        lbl.string = '| |';
        lbl.fontSize = 22;
        lbl.color = Color.WHITE;

        btn.on(Node.EventType.TOUCH_END, () => {
            const gm = GameManager.instance;
            if (!gm) return;
            // Toggle pause by switching state
            const { GameState } = require('../core/GameManager');
            if (gm.state === GameState.PAUSED) {
                gm.changeState(GameState.BATTLE);
                EventBus.instance.emit(GameEvents.GAME_RESUME);
            } else if (gm.state === GameState.BATTLE) {
                gm.changeState(GameState.PAUSED);
                EventBus.instance.emit(GameEvents.GAME_PAUSE);
            }
        });
    }

    // ---- Stats toggle button ----
    private _buildStatsToggle(root: Node, cw: number): void {
        const btn = makeNode('StatsToggle', 100, 36, root);
        btn.setPosition(v3(-cw / 2 + 60, chHalf(36) + 20, 0));

        const bg = btn.addComponent(Sprite);
        bg.spriteFrame = makeSolidSprite(new Color(40, 40, 40, 180));
        bg.sizeMode = Sprite.SizeMode.CUSTOM;

        const lblNode = makeNode('StatsToggleLabel', 100, 36, btn);
        const lbl = lblNode.addComponent(Label);
        lbl.string = '属性面板';
        lbl.fontSize = 20;
        lbl.color = new Color(180, 220, 255);

        btn.on(Node.EventType.TOUCH_END, () => {
            this._statsVisible = !this._statsVisible;
            this._statsNode.active = this._statsVisible;
            if (this._statsVisible) this._refreshStatsDisplay();
        });
    }

    // ---- Stats panel ----
    private _buildStatsPanel(root: Node, cw: number, ch: number): void {
        const panel = makeNode('StatsPanel', 240, 180, root);
        panel.setPosition(v3(-cw / 2 + 130, ch / 2 - 200, 0));
        panel.active = false;

        const bg = panel.addComponent(Sprite);
        bg.spriteFrame = makeSolidSprite(new Color(0, 0, 0, 200));
        bg.sizeMode = Sprite.SizeMode.CUSTOM;

        this._statsNode = panel;

        const attrs = [
            { key: 'attack', label: '攻击力: 1' },
            { key: 'bullet', label: '子弹数: 1' },
            { key: 'penetration', label: '穿透: 0' },
            { key: 'roleCount', label: '角色数: 1' },
        ];

        attrs.forEach((attr, i) => {
            const row = makeNode('Stat_' + attr.key, 220, 34, panel);
            row.setPosition(v3(0, 60 - i * 36, 0));
            const lbl = row.addComponent(Label);
            lbl.string = attr.label;
            lbl.fontSize = 22;
            lbl.color = new Color(220, 220, 220);
            this._statsLabels[attr.key] = lbl;
        });
    }

    // ---- Toast overlay ----
    private _buildToastOverlay(root: Node, cw: number, ch: number): void {
        this._toastNode = makeNode('ToastNode', 300, 50, root);
        this._toastNode.setPosition(v3(0, ch * 0.25, 0));
        this._toastNode.active = false;

        const bg = this._toastNode.addComponent(Sprite);
        bg.spriteFrame = makeSolidSprite(new Color(0, 0, 0, 180));
        bg.sizeMode = Sprite.SizeMode.CUSTOM;

        const lblNode = makeNode('ToastLabel', 300, 50, this._toastNode);
        this._toastLabel = lblNode.addComponent(Label);
        this._toastLabel.string = '';
        this._toastLabel.fontSize = 28;
        this._toastLabel.color = new Color(255, 230, 100);
    }
}

// ---- Module helper ----
function chHalf(h: number): number {
    return h / 2;
}
