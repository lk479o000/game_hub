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
    uiOpacity,
    Button,
} from 'cc';

const { ccclass, property } = _decorator;

// ---------------------------------------------------------------------------
// External references (must exist elsewhere in the project)
// ---------------------------------------------------------------------------
// GameManager provides:
//   static instance: GameManager
//   state: number            -- RESULT_WIN or RESULT_LOSE
//   currentLevel: number
//   coins: number
//   coinsEarned: number      -- coins earned this run
//   enemiesKilled: number
//   wavesCleared: number
//   totalWaves: number
//   retryLevel(): void
//   backToMenu(): void
//
// EventBus / GameEvents:
//   GAME_STATE_CHANGED = 'game-state-changed'
// ---------------------------------------------------------------------------

const RESULT_WIN = 1;
const RESULT_LOSE = 2;

// ---------------------------------------------------------------------------
// Color palette
// ---------------------------------------------------------------------------
const COLOR_BG_DEFAULT = new Color(20, 20, 35, 255);

// Win theme
const COLOR_WIN_BG = new Color(25, 30, 15, 255);
const COLOR_WIN_HEADER = new Color(255, 210, 50, 255);
const COLOR_WIN_ACCENT = new Color(255, 180, 30, 255);
const COLOR_GOLD = new Color(255, 215, 0, 255);
const COLOR_GOLD_DARK = new Color(200, 160, 0, 255);

// Lose theme
const COLOR_LOSE_BG = new Color(35, 15, 15, 255);
const COLOR_LOSE_HEADER = new Color(220, 80, 70, 255);
const COLOR_LOSE_ACCENT = new Color(180, 60, 50, 255);

// Shared
const COLOR_WHITE = new Color(255, 255, 255, 255);
const COLOR_LIGHT_GRAY = new Color(200, 200, 210, 255);
const COLOR_BTN_PRIMARY = new Color(50, 140, 230, 255);
const COLOR_BTN_PRIMARY_HOVER = new Color(70, 160, 250, 255);
const COLOR_BTN_SECONDARY = new Color(80, 80, 100, 255);
const COLOR_PANEL_BG = new Color(40, 40, 60, 230);
const COLOR_ENCOURAGE = new Color(255, 180, 160, 255);
const COLOR_STAT_LABEL = new Color(160, 165, 185, 255);
const COLOR_STAT_VALUE = new Color(255, 255, 255, 255);

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function makeNode(name: string, parent?: Node): Node {
    const n = new Node(name);
    n.addComponent(UITransform);
    if (parent) n.parent = parent;
    return n;
}

function makeSprite(node: Node, color: Color, w: number, h: number): Sprite {
    const sp = node.addComponent(Sprite);
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    node.getComponent(UITransform)!.setContentSize(new Size(w, h));
    sp.color = color;
    return sp;
}

function makeLabel(
    node: Node,
    text: string,
    fontSize: number,
    color: Color,
    overflow: Label.Overflow = Label.Overflow.NONE,
): Label {
    const lbl = node.addComponent(Label);
    lbl.string = text;
    lbl.fontSize = fontSize;
    lbl.color = color;
    lbl.lineHeight = fontSize + 4;
    lbl.overflow = overflow;
    lbl.horizontalAlign = Label.HorizontalAlign.CENTER;
    lbl.verticalAlign = Label.VerticalAlign.CENTER;
    lbl.useSystemFont = true;
    return lbl;
}

// ---------------------------------------------------------------------------
// ResultUI
// ---------------------------------------------------------------------------
@ccclass('ResultUI')
export class ResultUI extends Component {
    // ── Runtime refs ──────────────────────────────────────────────────────
    private _isWin = false;
    private _panel!: Node;
    private _headerLabel!: Node;
    private _statsContainer!: Node;
    private _coinLabel!: Node;
    private _killLabel!: Node;
    private _waveLabel!: Node;
    private _encourageLabel!: Node;
    private _bgSprite!: Sprite;
    private _coinAnimating = false;

    // =======================================================================
    // Lifecycle
    // =======================================================================
    onLoad() {
        this._detectResult();
        this._buildUI();
    }

    start() {
        this._animateEntrance();
        if (this._isWin) {
            this._animateCoinCount();
        }
    }

    // =======================================================================
    // Detect win / lose from GameManager
    // =======================================================================
    private _detectResult() {
        try {
            const gm = (window as any).__GameManager || (globalThis as any).__GameManager;
            if (gm && gm.instance) {
                this._isWin = gm.instance.state === RESULT_WIN;
            }
        } catch (_) {
            // ignore
        }
    }

    // =======================================================================
    // Build UI
    // =======================================================================
    private _buildUI() {
        const root = this.node;
        const rootUT = root.getComponent(UITransform) || root.addComponent(UITransform);
        rootUT.setContentSize(new Size(720, 1280));
        root.addComponent(uiOpacity);

        // Background
        this._bgSprite = makeSprite(
            root,
            this._isWin ? COLOR_WIN_BG : COLOR_LOSE_BG,
            720,
            1280,
        );

        // Decorative top glow for win
        if (this._isWin) {
            const glow = makeNode('Glow', root);
            glow.setPosition(new Vec3(0, 500, 0));
            makeSprite(glow, new Color(255, 215, 0, 40), 600, 200);
            glow.addComponent(uiOpacity);
            tween(glow.getComponent(uiOpacity)!)
                .repeatForever(
                    tween(glow.getComponent(uiOpacity)!)
                        .to(1.2, { opacity: 15 })
                        .to(1.2, { opacity: 50 }),
                )
                .start();
        }

        // Header (win/lose title)
        this._headerLabel = makeNode('Header', root);
        this._headerLabel.setPosition(new Vec3(0, 460, 0));
        this._headerLabel.addComponent(uiOpacity);
        makeLabel(
            this._headerLabel,
            this._isWin ? '胜利' : '失败',
            80,
            this._isWin ? COLOR_WIN_HEADER : COLOR_LOSE_HEADER,
        );

        // Level info subtitle
        const subNode = makeNode('Subtitle', root);
        subNode.setPosition(new Vec3(0, 395, 0));
        const lvlId = this._getLevelId();
        makeLabel(subNode, `第 ${lvlId} 关`, 30, COLOR_LIGHT_GRAY);

        // Stats panel
        this._panel = makeNode('Panel', root);
        this._panel.setPosition(new Vec3(0, 140, 0));
        this._panel.addComponent(uiOpacity);
        const panelUT = this._panel.getComponent(UITransform)!;
        panelUT.setContentSize(new Size(560, 380));
        makeSprite(this._panel, COLOR_PANEL_BG, 560, 380);

        // Stats container inside panel
        this._statsContainer = makeNode('Stats', this._panel);
        this._statsContainer.setPosition(new Vec3(0, 0, 0));
        const statsUT = this._statsContainer.getComponent(UITransform)!;
        statsUT.setContentSize(new Size(480, 320));

        // Stat rows
        const statY = [100, 20, -60];
        const labels = ['获得金币', '击杀敌人', '通关波次'];
        const valueRefs: Node[] = [];

        for (let i = 0; i < 3; i++) {
            // Label row
            const row = makeNode(`Row_${i}`, this._statsContainer);
            row.setPosition(new Vec3(0, statY[i], 0));
            const rowUT = row.getComponent(UITransform)!;
            rowUT.setContentSize(new Size(480, 50));

            const lbl = makeNode('Label', row);
            lbl.setPosition(new Vec3(-160, 0, 0));
            makeLabel(lbl, labels[i], 30, COLOR_STAT_LABEL);

            const val = makeNode('Value', row);
            val.setPosition(new Vec3(160, 0, 0));
            makeLabel(val, this._getStatValue(i), 34, COLOR_STAT_VALUE);
            valueRefs.push(val);

            // Separator line (except after last)
            if (i < 2) {
                const sep = makeNode('Sep', this._statsContainer);
                sep.setPosition(new Vec3(0, statY[i] - 42, 0));
                makeSprite(sep, new Color(255, 255, 255, 20), 440, 1);
            }
        }

        this._coinLabel = valueRefs[0];
        this._killLabel = valueRefs[1];
        this._waveLabel = valueRefs[2];

        // Encouraging message (lose) or celebration (win)
        this._encourageLabel = makeNode('Encourage', root);
        this._encourageLabel.setPosition(new Vec3(0, -80, 0));
        this._encourageLabel.addComponent(uiOpacity);
        const encourageText = this._isWin
            ? '太棒了！继续前进！'
            : '别气馗，下次一定能行！';
        const encourageColor = this._isWin ? COLOR_GOLD : COLOR_ENCOURAGE;
        makeLabel(this._encourageLabel, encourageText, 32, encourageColor);

        // Button row
        this._createButtons(root);

        // Coin animation particles (win only)
        if (this._isWin) {
            this._spawnCoinParticles(root);
        }
    }

    // ── Buttons ───────────────────────────────────────────────────────────
    private _createButtons(parent: Node) {
        // Retry button
        const retryNode = makeNode('RetryBtn', parent);
        retryNode.setPosition(new Vec3(-100, -280, 0));
        const retryUT = retryNode.getComponent(UITransform)!;
        retryUT.setContentSize(new Size(240, 72));
        makeSprite(retryNode, COLOR_BTN_PRIMARY, 240, 72);
        retryNode.addComponent(uiOpacity);
        const retryLbl = makeNode('Label', retryNode);
        retryLbl.setPosition(Vec3.ZERO);
        makeLabel(retryLbl, '再来一次', 32, COLOR_WHITE);

        const retryBtn = retryNode.addComponent(Button);
        retryBtn.transition = Button.Transition.SCALE;
        retryBtn.zoomScale = 0.9;
        retryBtn.duration = 0.08;
        retryNode.on('click', this._onRetryClick, this);

        // Back to menu button
        const backNode = makeNode('BackBtn', parent);
        backNode.setPosition(new Vec3(140, -280, 0));
        const backUT = backNode.getComponent(UITransform)!;
        backUT.setContentSize(new Size(240, 72));
        makeSprite(backNode, COLOR_BTN_SECONDARY, 240, 72);
        backNode.addComponent(uiOpacity);
        const backLbl = makeNode('Label', backNode);
        backLbl.setPosition(Vec3.ZERO);
        makeLabel(backLbl, '返回主菜单', 32, COLOR_WHITE);

        const backBtn = backNode.addComponent(Button);
        backBtn.transition = Button.Transition.SCALE;
        backBtn.zoomScale = 0.9;
        backBtn.duration = 0.08;
        backNode.on('click', this._onBackClick, this);
    }

    // =======================================================================
    // Stat values from GameManager
    // =======================================================================
    private _getStatValue(index: number): string {
        try {
            const gm = (window as any).__GameManager || (globalThis as any).__GameManager;
            if (gm && gm.instance) {
                switch (index) {
                    case 0:
                        return `${gm.instance.coinsEarned ?? 0}`;
                    case 1:
                        return `${gm.instance.enemiesKilled ?? 0}`;
                    case 2:
                        return `${gm.instance.wavesCleared ?? 0} / ${gm.instance.totalWaves ?? '?'}`;
                }
            }
        } catch (_) {
            // ignore
        }
        return '0';
    }

    private _getLevelId(): number {
        try {
            const gm = (window as any).__GameManager || (globalThis as any).__GameManager;
            if (gm && gm.instance) return gm.instance.currentLevel ?? 1;
        } catch (_) {
            // ignore
        }
        return 1;
    }

    // =======================================================================
    // Entrance animation
    // =======================================================================
    private _animateEntrance() {
        const rootOpacity = this.node.getComponent(uiOpacity)!;
        rootOpacity.opacity = 0;
        tween(rootOpacity).to(0.4, { opacity: 255 }, { easing: easing.quadOut }).start();

        // Header scale-in
        const headerOpacity = this._headerLabel.addComponent(uiOpacity);
        headerOpacity.opacity = 0;
        const headerScale = this._headerLabel.scale.clone();
        this._headerLabel.setScale(new Vec3(0.5, 0.5, 1));
        tween(this._headerLabel)
            .delay(0.2)
            .parallel([
                tween(this._headerLabel)
                    .to(0.4, { scale: headerScale }, { easing: easing.backOut(1.6) }),
                tween(headerOpacity).to(0.35, { opacity: 255 }),
            ])
            .start();

        // Panel slide-up
        const panelOpacity = this._panel.getComponent(uiOpacity)!;
        const panelPos = this._panel.position.clone();
        this._panel.setPosition(new Vec3(panelPos.x, panelPos.y - 80, panelPos.z));
        panelOpacity.opacity = 0;
        tween(this._panel)
            .delay(0.35)
            .parallel([
                tween(this._panel)
                    .to(0.45, { position: panelPos }, { easing: easing.quadOut }),
                tween(panelOpacity).to(0.4, { opacity: 255 }),
            ])
            .start();

        // Encourage text
        const encOpacity = this._encourageLabel.getComponent(uiOpacity)!;
        encOpacity.opacity = 0;
        tween(this._encourageLabel)
            .delay(0.7)
            .to(0.3, { opacity: 255 }, { easing: easing.quadOut })
            .start();
    }

    // =======================================================================
    // Coin count animation (win only)
    // =======================================================================
    private _animateCoinCount() {
        try {
            const gm = (window as any).__GameManager || (globalThis as any).__GameManager;
            const target = gm?.instance?.coinsEarned ?? 0;
            if (target <= 0) return;

            let current = 0;
            const coinValue = this._coinLabel!.getComponent(Label)!;
            const duration = 1.0;
            const steps = Math.min(target, 60);
            const interval = duration / steps;

            tween({ val: 0 })
                .to(duration, { val: target }, {
                    easing: easing.quadOut,
                    onUpdate: (_target: any, ratio: number) => {
                        current = Math.round(target * ratio);
                        coinValue.string = `${current}`;
                    },
                })
                .start();
        } catch (_) {
            // ignore
        }
    }

    // =======================================================================
    // Decorative coin particles (win only)
    // =======================================================================
    private _spawnCoinParticles(parent: Node) {
        for (let i = 0; i < 12; i++) {
            const particle = makeNode(`Coin_${i}`, parent);
            const startX = -300 + Math.random() * 600;
            particle.setPosition(new Vec3(startX, 650, 0));
            const sp = makeSprite(particle, COLOR_GOLD_DARK, 16, 16);
            particle.addComponent(uiOpacity);

            const delay = i * 0.15 + Math.random() * 0.3;
            const endY = -700;
            const sway = (Math.random() - 0.5) * 100;

            tween(particle)
                .delay(delay)
                .parallel([
                    tween(particle)
                        .to(1.8 + Math.random(), {
                            position: new Vec3(startX + sway, endY, 0),
                        }, { easing: easing.quadIn }),
                    tween(particle.getComponent(uiOpacity)!)
                        .to(0.3, { opacity: 255 })
                        .to(1.2, { opacity: 120 }),
                ])
                .call(() => {
                    particle.destroy();
                })
                .start();
        }
    }

    // =======================================================================
    // Button handlers
    // =======================================================================
    private _onRetryClick() {
        this._animateOut(() => {
            try {
                const gm = (window as any).__GameManager || (globalThis as any).__GameManager;
                if (gm?.instance?.retryLevel) {
                    gm.instance.retryLevel();
                    return;
                }
            } catch (_) {
                // ignore
            }
        });
    }

    private _onBackClick() {
        this._animateOut(() => {
            try {
                const gm = (window as any).__GameManager || (globalThis as any).__GameManager;
                if (gm?.instance?.backToMenu) {
                    gm.instance.backToMenu();
                    return;
                }
            } catch (_) {
                // ignore
            }
        });
    }

    // =======================================================================
    // Outro animation
    // =======================================================================
    private _animateOut(onComplete: () => void) {
        const rootOpacity = this.node.getComponent(uiOpacity)!;
        tween(rootOpacity)
            .to(0.3, { opacity: 0 }, { easing: easing.quadIn })
            .call(onComplete)
            .start();
    }
}
