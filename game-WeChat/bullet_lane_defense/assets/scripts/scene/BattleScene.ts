import {
    _decorator,
    Component,
    Node,
    UITransform,
    Color,
    Vec3,
    Sprite,
    UIOpacity,
    tween,
    Label,
} from 'cc';

import { EventBus, GameEvents } from '../core/EventBus';
import { GameManager, GameState } from '../core/GameManager';
import { LevelManager } from '../core/LevelManager';
import { GameConfig } from '../config/GameConfig';
import { WaveManager } from '../system/WaveManager';
import { BulletManager } from '../entity/BulletManager';
import { ItemManager } from '../entity/ItemManager';
import { BarrierManager } from '../entity/BarrierManager';
import { PlayerController } from '../entity/PlayerController';
import { MovingItem } from '../entity/MovingItem';

const { ccclass, property } = _decorator;

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const { DESIGN_WIDTH, DESIGN_HEIGHT, LEFT_LANE_RATIO, CENTER_LANE_RATIO, RIGHT_LANE_RATIO, COLLISION_LINE_OFFSET } = GameConfig;

/** Lane boundary X positions (local-space relative to scene root) */
const LEFT_DIVIDER_X = DESIGN_WIDTH * LEFT_LANE_RATIO;                    // 150
const RIGHT_DIVIDER_X = DESIGN_WIDTH * (1 - RIGHT_LANE_RATIO);           // 600

/** Interval between moving item spawns (seconds) */
const MOVING_ITEM_SPAWN_INTERVAL = 4.0;

/** Height of the moving item spawn zone (top of screen) */
const MOVING_ITEM_SPAWN_Y = DESIGN_HEIGHT * 0.85;

/** Buff types available to randomly spawned moving items */
const MOVING_ITEM_TYPES = [
    'attack',
    'critRate',
    'critDamage',
    'bulletCount',
    'penetration',
    'fireRate',
] as const;

// ---------------------------------------------------------------------------
// BattleScene
// ---------------------------------------------------------------------------

/**
 * Main battle scene coordinator.
 *
 * Responsibilities:
 * - Sets up the visual scene layout (background, lanes, collision line, dividers)
 * - Initializes all subsystem managers from the level config
 * - Manages player node lifecycle (creation, removal on role-count change)
 * - Drives the moving-item spawner based on WaveManager wave configs
 * - Handles pause / resume when the game state changes
 * - Cleans up all resources on destroy
 *
 * BattleScene is a wiring/orchestration layer -- it contains no game logic
 * itself, delegating all behaviour to the specialised managers.
 */
@ccclass('BattleScene')
export class BattleScene extends Component {

    // ── Inspector references (assigned via Cocos Creator editor) ────────────

    /** The root node of the player(s) -- may contain multiple child PlayerController nodes */
    @property(Node)
    playerNode: Node | null = null;

    /** Manages pooled bullets, movement, and collision */
    @property(Node)
    bulletManagerNode: Node | null = null;

    /** Manages enemy spawning and lifecycle */
    @property(Node)
    enemyManagerNode: Node | null = null;

    /** Manages static left/right lane items */
    @property(Node)
    itemManagerNode: Node | null = null;

    /** Manages left/right barrier visuals and split logic */
    @property(Node)
    barrierManagerNode: Node | null = null;

    /** Manages wave progression and timing */
    @property(Node)
    waveManagerNode: Node | null = null;

    /** HUD overlay (score, base HP, wave indicator, etc.) */
    @property(Node)
    hudNode: Node | null = null;

    /** Container node for dynamically spawned MovingItem nodes */
    @property(Node)
    movingItemContainer: Node | null = null;

    // ── Runtime state ──────────────────────────────────────────────────────

    /** All dynamically created player nodes (for multi-role support) */
    private _playerNodes: Node[] = [];

    /** All live MovingItem nodes currently in the center lane */
    private _movingItemNodes: Node[] = [];

    /** Countdown for the next moving-item spawn (seconds) */
    private _movingItemTimer: number = 0;

    /** Whether the moving-item spawner is active */
    private _spawningMovingItems: boolean = false;

    /** Cached reference to the WaveManager component (avoids repeated getComponent) */
    private _waveManager: WaveManager | null = null;

    /** Cached reference to the BulletManager component */
    private _bulletManager: BulletManager | null = null;

    /** Cached reference to the BarrierManager component */
    private _barrierManager: BarrierManager | null = null;

    /** Cached reference to the ItemManager component */
    private _itemManager: ItemManager | null = null;

    // ── Lifecycle ──────────────────────────────────────────────────────────

    onLoad(): void {
        const gm = GameManager.instance;
        if (!gm) {
            console.error('[BattleScene] GameManager not found');
            return;
        }

        const lm = LevelManager.instance;
        if (lm) {
            lm.initLevel(gm.currentLevel);
        }

        // Build all visual elements and containers programmatically
        this._setupScene();

        // Resolve manager component references from the scene hierarchy
        this._cacheManagerRefs();

        // Wire up every subsystem (barriers, items, players, events)
        this._initGame();

        // Listen for role-count changes so we can add/remove player nodes
        EventBus.instance.on(GameEvents.ROLE_COUNT_CHANGED, this._onRoleCountChanged, this);

        // Listen for state changes to pause/resume the entire battle
        EventBus.instance.on(GameEvents.GAME_STATE_CHANGED, this._onGameStateChanged, this);
    }

    onDestroy(): void {
        EventBus.instance.off(GameEvents.ROLE_COUNT_CHANGED, this._onRoleCountChanged, this);
        EventBus.instance.off(GameEvents.GAME_STATE_CHANGED, this._onGameStateChanged, this);

        this._cleanup();
    }

    update(dt: number): void {
        if (this._spawningMovingItems) {
            this._updateMovingItemSpawner(dt);
        }
    }

    // ── Scene visual layout ────────────────────────────────────────────────

    /**
     * Create the entire visual scene hierarchy:
     *   Background -> Left Lane -> Right Lane -> Center Lane -> Dividers -> Collision Line
     */
    private _setupScene(): void {
        // -- Background --
        this._createBackground();

        // -- Left lane zone (20% width, slightly tinted) --
        this._createLaneZone(
            'LeftLane',
            0,
            LEFT_LANE_RATIO * DESIGN_WIDTH,
            DESIGN_HEIGHT * 0.5,
            new Color(25, 30, 45, 255),
        );

        // -- Right lane zone (20% width, slightly tinted) --
        this._createLaneZone(
            'RightLane',
            RIGHT_DIVIDER_X,
            RIGHT_LANE_RATIO * DESIGN_WIDTH,
            DESIGN_HEIGHT * 0.5,
            new Color(25, 30, 45, 255),
        );

        // -- Center lane zone (60% width, darker) --
        this._createLaneZone(
            'CenterLane',
            LEFT_DIVIDER_X,
            CENTER_LANE_RATIO * DESIGN_WIDTH,
            DESIGN_HEIGHT * 0.5,
            new Color(15, 18, 28, 255),
        );

        // -- Divider lines between lanes --
        this._createDividerLine('LeftDivider', LEFT_DIVIDER_X);
        this._createDividerLine('RightDivider', RIGHT_DIVIDER_X);

        // -- Collision line (semi-transparent flashing) --
        this._createCollisionLine();
    }

    /**
     * Dark full-screen background.
     */
    private _createBackground(): void {
        const node = this._createVisualNode(
            'Background',
            DESIGN_WIDTH,
            DESIGN_HEIGHT,
            new Vec3(0, 0, 0),
            new Color(10, 12, 20, 255),
        );
        this.node.addChild(node);
    }

    /**
     * A rectangular lane zone stretching from top to bottom.
     * @param anchorX  Left edge X in local-space
     * @param width    Width of the zone
     */
    private _createLaneZone(
        name: string,
        anchorX: number,
        width: number,
        centerY: number,
        color: Color,
    ): void {
        const centerX = anchorX + width * 0.5;
        const node = this._createVisualNode(
            name,
            width,
            DESIGN_HEIGHT,
            new Vec3(centerX, centerY, 0),
            color,
        );
        this.node.addChild(node);
    }

    /**
     * Vertical divider line between lanes.
     */
    private _createDividerLine(name: string, xPos: number): void {
        const node = this._createVisualNode(
            name,
            2,
            DESIGN_HEIGHT,
            new Vec3(xPos, DESIGN_HEIGHT * 0.5, 0),
            new Color(60, 65, 80, 200),
        );
        this.node.addChild(node);
    }

    /**
     * Horizontal collision line at COLLISION_LINE_OFFSET from the bottom.
     * Pulses between two opacity levels for visibility.
     */
    private _createCollisionLine(): void {
        const node = this._createVisualNode(
            'CollisionLine',
            DESIGN_WIDTH,
            3,
            new Vec3(0, COLLISION_LINE_OFFSET, 0),
            new Color(255, 255, 255, 100),
        );

        // Ensure UIOpacity is present for the pulsing tween
        let opacity = node.getComponent(UIOpacity);
        if (!opacity) {
            opacity = node.addComponent(UIOpacity);
        }
        opacity.opacity = 100;

        this.node.addChild(node);

        // Pulsing tween: opacity oscillates 60 <-> 160 over 1.2 seconds, forever
        tween(opacity)
            .to(0.6, { opacity: 160 })
            .to(0.6, { opacity: 60 })
            .union()
            .repeatForever()
            .start();
    }

    // ── Game initialisation ────────────────────────────────────────────────

    /**
     * Resolve all manager component references and initialise game systems.
     * Called once from onLoad, after _setupScene has built the visual hierarchy.
     */
    private _initGame(): void {
        const gm = GameManager.instance;
        const lm = LevelManager.instance;
        if (!gm || !lm) return;

        // -- Barriers (from level config) --
        this._barrierManager?.initBarriers(lm.levelConfig.barrier);

        // -- Static items (left / right lanes) --
        this._itemManager?.initLanes();

        // -- Players --
        this._createPlayers();

        // -- Listen for GAME_START (emitted by GameManager.loadScene callback) --
        EventBus.instance.on(GameEvents.GAME_START, this._onGameStart, this);
    }

    /**
     * Cache getComponent results for every manager node.
     * Avoids repeated getComponent calls during gameplay.
     */
    private _cacheManagerRefs(): void {
        this._waveManager = this.waveManagerNode?.getComponent(WaveManager) ?? null;
        this._bulletManager = this.bulletManagerNode?.getComponent(BulletManager) ?? null;
        this._barrierManager = this.barrierManagerNode?.getComponent(BarrierManager) ?? null;
        this._itemManager = this.itemManagerNode?.getComponent(ItemManager) ?? null;
    }

    /**
     * Create the player node(s) for the current role count.
     *
     * When bonusRoleCount increases, additional player nodes are added.
     * Each PlayerController receives a spawn callback that directly
     * feeds into BulletManager.spawnBullet (no event indirection).
     */
    private _createPlayers(): void {
        // Clear any existing player nodes
        for (const n of this._playerNodes) {
            if (n && n.isValid) {
                n.removeFromParent();
                n.destroy();
            }
        }
        this._playerNodes = [];

        const gm = GameManager.instance;
        if (!gm) return;

        const totalRoles = GameConfig.BASE_ROLE_COUNT + gm.bonusRoleCount;
        for (let i = 0; i < totalRoles; i++) {
            const player = this._addSinglePlayer(i, totalRoles);
            this._playerNodes.push(player);
        }
    }

    /**
     * Instantiate a single player node with a PlayerController component.
     *
     * @param index      0-based role slot index
     * @param totalRoles Total number of active roles (for positioning spread)
     * @returns          The newly created player node
     */
    private _addSinglePlayer(index: number, totalRoles: number): Node {
        const playerNode = new Node(`Player_${index}`);

        // UITransform is required for touch drag and world-position calculations
        let uiTrans = playerNode.getComponent(UITransform);
        if (!uiTrans) {
            uiTrans = playerNode.addComponent(UITransform);
        }
        uiTrans.setContentSize(60, 60);

        // Visual: small coloured square representing the player
        const sprite = playerNode.addComponent(Sprite);
        sprite.color = new Color(80, 200, 255, 255);

        this.node.addChild(playerNode);

        // Add and configure the PlayerController component
        let ctrl = playerNode.getComponent(PlayerController);
        if (!ctrl) {
            ctrl = playerNode.addComponent(PlayerController);
        }

        // The spawn callback directly wires to BulletManager -- no event hop.
        ctrl.init(index, totalRoles, this.onBulletSpawn);

        return playerNode;
    }

    /**
     * Direct bullet-spawn callback passed to every PlayerController.
     * This is the preferred path: it avoids the PLAYER_SHOOT event overhead
     * while still letting HUD/achievement systems subscribe to the event.
     */
    private onBulletSpawn = (
        position: Vec3,
        direction: { x: number; y: number },
        speed: number,
        _curveFactor: number,
    ): void => {
        const gm = GameManager.instance;
        const penetration = GameConfig.BASE_PENETRATION + (gm?.bonusPenetration ?? 0);

        this._bulletManager?.spawnBullet(
            position.x,
            position.y,
            direction.x,
            direction.y,
            speed,
            GameConfig.BULLET_BASE_DAMAGE_ENEMY,
            penetration,
        );
    };

    // ── GAME_START handler ─────────────────────────────────────────────────

    /**
     * Called once when GAME_START is emitted (after the scene has finished loading).
     * Kicks off the wave manager and arms the moving-item spawner.
     */
    private _onGameStart(): void {
        // Remove the one-shot listener to avoid double-firing on retry
        EventBus.instance.off(GameEvents.GAME_START, this._onGameStart, this);

        // Begin wave progression
        this._waveManager?.startBattle();

        // Arm the moving-item spawner
        this._armMovingItemSpawner();
    }

    // ── Moving-item spawner ────────────────────────────────────────────────

    /**
     * Start the spawner for the current wave if the wave config calls for it.
     */
    private _armMovingItemSpawner(): void {
        this._spawningMovingItems = false;
        this._movingItemTimer = 0;

        const wm = this._waveManager;
        if (!wm) return;

        // Read the current wave config from LevelManager
        const lm = LevelManager.instance;
        if (!lm) return;

        const waveCfg = lm.getCurrentWaveConfig();
        if (!waveCfg.hasMovingItem || waveCfg.movingItemCount <= 0) return;

        this._spawningMovingItems = true;

        // Use the itemSpawnDelay from the wave config as the initial delay
        this._movingItemTimer = waveCfg.itemSpawnDelay;
    }

    /**
     * Per-frame update for the moving-item spawner.
     * When the timer reaches zero, spawn one item and re-arm for the next interval.
     */
    private _updateMovingItemSpawner(dt: number): void {
        this._movingItemTimer -= dt;

        if (this._movingItemTimer <= 0) {
            this._spawnMovingItem();
            this._movingItemTimer = this._getNextMovingItemInterval();
        }
    }

    /**
     * Spawn a single MovingItem in the center lane.
     *
     * - Picks a random X position within the center lane bounds.
     * - Picks a random demand from LevelManager.getMovingItemDemand().
     * - Picks a random hidden bonus value (1 or 2, with rare chance for 2).
     * - Picks a random buff type from MOVING_ITEM_TYPES.
     */
    private _spawnMovingItem(): void {
        const lm = LevelManager.instance;
        if (!lm) return;

        const demandRange = lm.getMovingItemDemand();
        const demand = Math.floor(
            Math.random() * (demandRange.max - demandRange.min + 1)
        ) + demandRange.min;

        // Random X in center lane: [LEFT_DIVIDER_X, RIGHT_DIVIDER_X]
        const x = LEFT_DIVIDER_X + Math.random() * (RIGHT_DIVIDER_X - LEFT_DIVIDER_X);

        // Random bonus: 5% chance for rare (2), otherwise common (1)
        const isRare = Math.random() < GameConfig.MOVING_ITEM_RARE_CHANCE;
        const bonusMax = isRare
            ? GameConfig.MOVING_ITEM_BONUS_MAX_RARE
            : GameConfig.MOVING_ITEM_BONUS_MAX_NORMAL;

        // Random buff type
        const typeIdx = Math.floor(Math.random() * MOVING_ITEM_TYPES.length);
        const type = MOVING_ITEM_TYPES[typeIdx];

        // Build the node (fallback inline if no prefab)
        const node = this._buildMovingItemNode();

        // Position at spawn point
        node.setPosition(new Vec3(x, MOVING_ITEM_SPAWN_Y, 0));

        // Initialize the MovingItem component
        const item = node.getComponent(MovingItem);
        if (item) {
            item.init(demand, bonusMax, type);
        }

        // Add to the scene-managed container
        if (this.movingItemContainer) {
            this.movingItemContainer.addChild(node);
        } else {
            this.node.addChild(node);
        }

        this._movingItemNodes.push(node);
    }

    /**
     * Build a simple MovingItem node inline.
     * Falls back to a basic coloured square with a label when no prefab is available.
     */
    private _buildMovingItemNode(): Node {
        const node = new Node('MovingItem');

        const uiTrans = node.addComponent(UITransform);
        uiTrans.setContentSize(48, 48);

        // Background sprite
        const bgSprite = node.addComponent(Sprite);
        bgSprite.color = new Color(80, 30, 30, 255);

        // Border child
        const border = new Node('Border');
        const borderTrans = border.addComponent(UITransform);
        borderTrans.setContentSize(40, 40);
        const borderSprite = border.addComponent(Sprite);
        borderSprite.color = new Color(220, 60, 60, 255);
        border.setPosition(new Vec3(0, 0, 0));
        node.addChild(border);

        // Background child
        const bg = new Node('Background');
        const bgTrans = bg.addComponent(UITransform);
        bgTrans.setContentSize(36, 36);
        const bgChildSprite = bg.addComponent(Sprite);
        bgChildSprite.color = new Color(80, 30, 30, 255);
        bg.setPosition(new Vec3(0, 0, 0));
        node.addChild(bg);

        // Label child
        const labelNode = new Node('Label');
        const labelTrans = labelNode.addComponent(UITransform);
        labelTrans.setContentSize(48, 24);
        const label = labelNode.addComponent(Label);
        label.string = '?';
        label.fontSize = 18;
        label.color = Color.WHITE;
        labelNode.setPosition(new Vec3(0, 0, 0));
        node.addChild(labelNode);

        return node;
    }

    /**
     * Calculate the time (seconds) until the next moving item should spawn.
     */
    private _getNextMovingItemInterval(): number {
        return MOVING_ITEM_SPAWN_INTERVAL;
    }

    // ── Role-count change handler ──────────────────────────────────────────

    /**
     * When ROLE_COUNT_CHANGED fires, recalculate the target player count
     * and add or remove player nodes as needed.
     */
    private _onRoleCountChanged(): void {
        const gm = GameManager.instance;
        if (!gm) return;

        const targetCount = GameConfig.BASE_ROLE_COUNT + gm.bonusRoleCount;

        // Add extra players if needed
        while (this._playerNodes.length < targetCount) {
            const idx = this._playerNodes.length;
            const player = this._addSinglePlayer(idx, targetCount);
            this._playerNodes.push(player);
        }

        // Remove excess players if needed (remove from the end)
        while (this._playerNodes.length > targetCount) {
            const excess = this._playerNodes.pop();
            if (excess && excess.isValid) {
                excess.removeFromParent();
                excess.destroy();
            }
        }

        // Re-init all surviving players with their updated index and total
        for (let i = 0; i < this._playerNodes.length; i++) {
            const ctrl = this._playerNodes[i].getComponent(PlayerController);
            if (ctrl) {
                ctrl.init(i, this._playerNodes.length, this.onBulletSpawn);
            }
        }
    }

    // ── Game state change handler ──────────────────────────────────────────

    /**
     * React to game-state changes emitted by GameManager.
     * Handles pause, resume, win, and lose states.
     */
    private _onGameStateChanged(newState: GameState, _oldState: GameState): void {
        switch (newState) {
            case GameState.PAUSED:
                this._pauseAll();
                break;

            case GameState.BATTLE:
                this._resumeAll();
                break;

            case GameState.RESULT_WIN:
            case GameState.RESULT_LOSE:
                this._pauseAll();
                break;
        }
    }

    /**
     * Suspend all gameplay: player movement/shooting, moving-item spawner.
     */
    private _pauseAll(): void {
        for (const player of this._playerNodes) {
            const ctrl = player?.getComponent(PlayerController);
            if (ctrl) ctrl.pause();
        }
        this._spawningMovingItems = false;
    }

    /**
     * Resume all gameplay: player movement/shooting, moving-item spawner.
     */
    private _resumeAll(): void {
        for (const player of this._playerNodes) {
            const ctrl = player?.getComponent(PlayerController);
            if (ctrl) ctrl.resume();
        }
        this._spawningMovingItems = true;
    }

    // ── Cleanup ────────────────────────────────────────────────────────────

    /**
     * Destroy all dynamically created nodes and reset state.
     * Called from onDestroy; also used defensively on scene transitions.
     */
    private _cleanup(): void {
        // Player nodes
        for (const n of this._playerNodes) {
            if (n && n.isValid) {
                n.removeFromParent();
                n.destroy();
            }
        }
        this._playerNodes = [];

        // Moving item nodes
        for (const n of this._movingItemNodes) {
            if (n && n.isValid) {
                n.removeFromParent();
                n.destroy();
            }
        }
        this._movingItemNodes = [];

        // Reset timers
        this._movingItemTimer = 0;
        this._spawningMovingItems = false;

        // Clear cached references
        this._waveManager = null;
        this._bulletManager = null;
        this._barrierManager = null;
        this._itemManager = null;
    }

    // ── Utility ────────────────────────────────────────────────────────────

    /**
     * Create a basic node with UITransform, Sprite, and UIOpacity.
     * Used for all programmatically generated visual elements.
     */
    private _createVisualNode(
        name: string,
        width: number,
        height: number,
        position: Vec3,
        color: Color,
    ): Node {
        const node = new Node(name);

        const uiTrans = node.addComponent(UITransform);
        uiTrans.setContentSize(width, height);

        const sprite = node.addComponent(Sprite);
        sprite.color = color;

        const opacity = node.addComponent(UIOpacity);
        opacity.opacity = color.a;

        node.setPosition(position);
        return node;
    }
}
