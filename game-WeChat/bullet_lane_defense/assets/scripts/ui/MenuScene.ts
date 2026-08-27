import {
    _decorator, Component, Node, Label, Sprite, Color,
    UITransform, SpriteFrame, Texture2D, Canvas,
    v3, Vec3, director, UIOpacity, UITransformOptions,
} from 'cc';
import { GameManager } from '../core/GameManager';

const { ccclass, property } = _decorator;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function makeSolidSprite(color: Color): SpriteFrame {
    const tex = new Texture2D();
    tex.reset({ width: 1, height: 1, format: Texture2D.PixelFormat.RGBA8888 });
    const pixels = new Uint8Array([color.r, color.g, color.b, color.a]);
    tex.uploadData(pixels);
    return SpriteFrame.createWithTexture(tex);
}

function makeNode(name: string, w: number, h: number, parent?: Node): Node {
    const node = new Node(name);
    const ut = node.addComponent(UITransform);
    ut.setContentSize(w, h);
    if (parent) node.setParent(parent);
    return node;
}

// ---------------------------------------------------------------------------
// Particle / trajectory line data
// ---------------------------------------------------------------------------

interface TrajectoryParticle {
    node: Node;
    opacity: UIOpacity;
    /** Speed in px/sec downward */
    speedY: number;
    /** Horizontal drift */
    speedX: number;
    /** Current opacity value */
    alpha: number;
    /** Opacity decay rate */
    fadeRate: number;
    /** Starting Y position */
    startY: number;
}

// ---------------------------------------------------------------------------
// MenuScene Component
// ---------------------------------------------------------------------------

@ccclass('MenuScene')
export class MenuScene extends Component {

    private _particles: TrajectoryParticle[] = [];
    private _canvasWidth: number = 750;
    private _canvasHeight: number = 1334;

    // ===================== Lifecycle =====================

    onLoad(): void {
        this._buildMenuUI();
        this._spawnParticles();
    }

    update(dt: number): void {
        this._updateParticles(dt);
    }

    onDestroy(): void {
        this._particles = [];
    }

    // ===================== UI Construction =====================

    private _buildMenuUI(): void {
        const canvas = this.node.getComponentInChildren(Canvas);
        const root = canvas ? canvas.node : this.node;
        const cw = this._canvasWidth;
        const ch = this._canvasHeight;

        if (!root.getComponent(UITransform)) {
            root.addComponent(UITransform).setContentSize(cw, ch);
        }

        // --- Dark background ---
        const bg = makeNode('Bg', cw, ch, root);
        bg.setPosition(v3(0, 0, 0));
        bg.setSiblingIndex(0);
        const bgSprite = bg.addComponent(Sprite);
        bgSprite.spriteFrame = makeSolidSprite(new Color(12, 12, 28));
        bgSprite.sizeMode = Sprite.SizeMode.CUSTOM;

        // --- Title ---
        this._buildTitle(root, ch);

        // --- Subtitle ---
        this._buildSubtitle(root, ch);

        // --- Start button ---
        this._buildButton(root, '开始游戏', -60, new Color(0, 180, 255), () => {
            this._onStartGame();
        });

        // --- Level select button ---
        this._buildButton(root, '关卡选择', -130, new Color(100, 220, 100), () => {
            this._onLevelSelect();
        });

        // --- Decorative horizontal neon line ---
        this._buildNeonLine(root, cw, ch);

        // --- Bottom version text ---
        const versionNode = makeNode('Version', 200, 30, root);
        versionNode.setPosition(v3(0, -ch / 2 + 50, 0));
        const vLbl = versionNode.addComponent(Label);
        vLbl.string = 'v1.0.0  弹道通道防御';
        vLbl.fontSize = 18;
        vLbl.color = new Color(100, 100, 120);
    }

    // ---- Title text ----
    private _buildTitle(root: Node, ch: number): void {
        const titleNode = makeNode('Title', 500, 80, root);
        titleNode.setPosition(v3(0, ch * 0.22, 0));

        const title = titleNode.addComponent(Label);
        title.string = '弹道通道防御';
        title.fontSize = 56;
        title.color = new Color(255, 230, 100);
        title.isBold = true;

        // Neon glow outline effect
        const outline = titleNode.addComponent(LabelOutline);
        outline.color = new Color(255, 150, 0);
        outline.width = 3;
    }

    // ---- Subtitle ----
    private _buildSubtitle(root: Node, ch: number): void {
        const subNode = makeNode('Subtitle', 400, 40, root);
        subNode.setPosition(v3(0, ch * 0.16, 0));

        const sub = subNode.addComponent(Label);
        sub.string = '子弹 x 通道 x 道具 = 无限可能';
        sub.fontSize = 24;
        sub.color = new Color(160, 180, 200);
    }

    // ---- Generic button ----
    private _buildButton(
        root: Node, label: string, yOffset: number,
        accentColor: Color, onClick: () => void
    ): void {
        const btnW = 320;
        const btnH = 64;

        const btn = makeNode('Btn_' + label, btnW, btnH, root);
        btn.setPosition(v3(0, yOffset, 0));

        // Button background
        const bg = btn.addComponent(Sprite);
        bg.spriteFrame = makeSolidSprite(new Color(25, 25, 50));
        bg.sizeMode = Sprite.SizeMode.CUSTOM;

        // Accent border (top edge glow)
        const border = makeNode('Border', btnW, 3, btn);
        border.setPosition(v3(0, btnH / 2 - 1.5, 0));
        const borderSprite = border.addComponent(Sprite);
        borderSprite.spriteFrame = makeSolidSprite(accentColor);
        borderSprite.sizeMode = Sprite.SizeMode.CUSTOM;

        // Label
        const lblNode = makeNode('Label', btnW, btnH, btn);
        const lbl = lblNode.addComponent(Label);
        lbl.string = label;
        lbl.fontSize = 30;
        lbl.color = Color.WHITE;
        lbl.isBold = true;

        // Touch interaction
        btn.on(Node.EventType.TOUCH_END, onClick);
    }

    // ---- Decorative neon line ----
    private _buildNeonLine(root: Node, cw: number, ch: number): void {
        const line = makeNode('NeonLine', cw - 80, 2, root);
        line.setPosition(v3(0, ch * 0.10, 0));
        const lineSprite = line.addComponent(Sprite);
        lineSprite.spriteFrame = makeSolidSprite(new Color(0, 150, 255, 120));
        lineSprite.sizeMode = Sprite.SizeMode.CUSTOM;
    }

    // ===================== Button actions =====================

    private _onStartGame(): void {
        const gm = GameManager.instance;
        if (!gm) return;

        // Load the battle scene for level 1 (or current level)
        const levelId = gm.currentLevel || 1;
        gm.startLevel(levelId);
    }

    private _onLevelSelect(): void {
        GameManager.instance?.goToLevelSelect();
    }

    // ===================== Background particles =====================

    private _spawnParticles(): void {
        const count = 25;
        const cw = this._canvasWidth;
        const ch = this._canvasHeight;

        const canvas = this.node.getComponentInChildren(Canvas);
        const root = canvas ? canvas.node : this.node;

        for (let i = 0; i < count; i++) {
            const w = Math.random() < 0.5 ? 2 : 1;
            const h = 20 + Math.random() * 40;

            const node = makeNode('Particle_' + i, w, h, root);

            // Random horizontal position
            const x = (Math.random() - 0.5) * cw;
            const y = Math.random() * ch - ch / 2;

            node.setPosition(v3(x, y, 0));
            node.setSiblingIndex(0); // Behind UI

            // Color: dim white or dim blue
            const isBlue = Math.random() < 0.3;
            const baseAlpha = 30 + Math.random() * 50;
            const color = isBlue
                ? new Color(80, 140, 255, baseAlpha)
                : new Color(180, 180, 200, baseAlpha);

            const sprite = node.addComponent(Sprite);
            sprite.spriteFrame = makeSolidSprite(color);
            sprite.sizeMode = Sprite.SizeMode.CUSTOM;

            const opacity = node.addComponent(UIOpacity);
            opacity.opacity = baseAlpha;

            this._particles.push({
                node,
                opacity,
                speedY: 80 + Math.random() * 200,
                speedX: (Math.random() - 0.5) * 30,
                alpha: baseAlpha,
                fadeRate: 5 + Math.random() * 15,
                startY: y,
            });
        }
    }

    private _updateParticles(dt: number): void {
        const ch = this._canvasHeight;
        const halfH = ch / 2;

        for (const p of this._particles) {
            // Move downward (bullet trajectory effect)
            const pos = p.node.position;
            let newY = pos.y - p.speedY * dt;
            let newX = pos.x + p.speedX * dt;

            // Reset when off screen bottom
            if (newY < -halfH - 50) {
                newY = halfH + 50;
                newX = (Math.random() - 0.5) * this._canvasWidth;
                p.alpha = 30 + Math.random() * 50;
            }

            p.node.setPosition(v3(newX, newY, 0));

            // Pulse alpha slightly
            p.alpha -= p.fadeRate * dt;
            if (p.alpha <= 10) {
                p.alpha = 30 + Math.random() * 50;
            }
            p.opacity.opacity = Math.max(0, Math.round(p.alpha));
        }
    }
}

// Re-use LabelOutline from cc import
import { LabelOutline } from 'cc';
