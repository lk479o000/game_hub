# 守塔游戏（Tower Defense）设计方案

## 项目概述

基于微信小程序平台的轻量级守塔游戏，使用 Taro + React + TypeScript + Zustand 技术栈开发。

### 技术栈确认
- 框架：Taro 4.1.9
- UI 库：React 18
- 语言：TypeScript 5.1+
- 状态管理：Zustand 4.5+
- 样式：Sass
- 渲染：Canvas 2D（微信小程序原生 Canvas）

### 平台限制与优化策略
- 包体大小：主包 ≤ 2MB，分包 ≤ 20MB
- 渲染方式：使用 Canvas 2D API，避免 WebGL
- 内存控制：对象池复用，减少 GC
- 触摸操作：单指点击/长按，适配小程序手势

---

## 1. 游戏核心玩法设计

### 1.1 基本规则
- **目标**：阻止敌人沿路径到达终点（基地）
- **资源**：金币（击杀敌人获得）用于建造/升级防御塔
- **生命**：基地有初始生命值，敌人到达扣减生命
- **波次**：每波敌人间隔准备时间，玩家可建造防御塔

### 1.2 游戏流程
```
选择关卡 → 准备阶段 → 战斗阶段（多波次） → 胜利/失败 → 结算
```

### 1.3 核心机制
1. **建造系统**：点击空地块选择塔类型建造
2. **升级系统**：点击已有塔进行升级（3级上限）
3. **出售系统**：长按防御塔可出售回收部分金币
4. **加速系统**：1x/2x 加速游戏进程
5. **技能系统**：主动技能（全屏伤害/减速/治疗等）

### 1.4 操作方式
- **单指点击**：选择地块/防御塔
- **长按**：出售防御塔
- **滑动**：拖动视角（大地图时）
- **双指缩放**：缩放地图（可选）

---

## 2. 地图和关卡设计

### 2.1 地图结构
- **网格系统**：8×8 或 10×10 网格
- **路径类型**：单路径/分叉路径/环形路径
- **地块类型**：
  - 草地（可建造）
  - 路径（敌人行走）
  - 水面（不可建造）
  - 基地（终点）

### 2.2 关卡配置结构
```typescript
interface MapConfig {
  id: number;
  name: string;
  gridSize: { rows: number; cols: number };
  path: Point[];           // 敌人路径点
  buildableTiles: Point[]; // 可建造地块
  startSpawn: Point;       // 敌人出生点
  basePosition: Point;     // 基地位置
  waves: WaveConfig[];     // 波次配置
  starThresholds: {        // 星级评价
    threeStars: number;    // 3星：无伤
    twoStars: number;      // 2星：损失≤X生命
    oneStar: number;       // 1星：存活
  };
}
```

### 2.3 关卡进度系统
- **章节1**：森林（1-10关）- 教学关卡
- **章节2**：沙漠（11-20关）- 引入飞行敌人
- **章节3**：冰原（21-30关）- 减速地形
- **章节4**：火山（31-40关）- 高难度关卡
- **章节5**：天空之城（41-50关）- 终极挑战

### 2.4 关卡示例（第1关：森林入口）
```typescript
const level1: MapConfig = {
  id: 1,
  name: '森林入口',
  gridSize: { rows: 8, cols: 8 },
  path: [
    { x: 0, y: 3 },
    { x: 2, y: 3 },
    { x: 2, y: 1 },
    { x: 5, y: 1 },
    { x: 5, y: 5 },
    { x: 7, y: 5 },
  ],
  buildableTiles: [
    { x: 1, y: 2 }, { x: 1, y: 4 },
    { x: 3, y: 2 }, { x: 3, y: 4 },
    { x: 4, y: 2 }, { x: 4, y: 4 },
    { x: 6, y: 4 }, { x: 6, y: 6 },
  ],
  startSpawn: { x: 0, y: 3 },
  basePosition: { x: 7, y: 5 },
  waves: [...],
  starThresholds: {
    threeStars: 0,   // 无伤
    twoStars: 5,     // 损失≤5生命
    oneStar: 1,      // 存活
  },
};
```

---

## 3. 防御塔类型和升级系统

### 3.1 塔类型定义

```typescript
interface TowerType {
  id: string;
  name: string;
  emoji: string;          // 用 emoji 代替图片资源
  description: string;
  baseCost: number;
  damage: number;
  range: number;          // 格子数
  attackSpeed: number;    // 次/秒
  special?: string;       // 特殊效果
  upgrades: TowerUpgrade[];
}

interface TowerUpgrade {
  level: number;
  cost: number;
  damageBonus: number;
  rangeBonus: number;
  speedBonus: number;
  special?: string;
}
```

### 3.2 塔类型配置

#### 基础塔（弓箭塔）
```typescript
const ArcherTower: TowerType = {
  id: 'archer',
  name: '弓箭塔',
  emoji: '🏹',
  description: '基础远程攻击，攻速快',
  baseCost: 50,
  damage: 10,
  range: 2,
  attackSpeed: 1.5,
  upgrades: [
    { level: 2, cost: 40, damageBonus: 8, rangeBonus: 0.5, speedBonus: 0.3 },
    { level: 3, cost: 80, damageBonus: 15, rangeBonus: 1, speedBonus: 0.5, special: '穿透' },
  ],
};
```

#### 法术塔（冰冻塔）
```typescript
const IceTower: TowerType = {
  id: 'ice',
  name: '冰冻塔',
  emoji: '❄️',
  description: '减速敌人，范围攻击',
  baseCost: 80,
  damage: 5,
  range: 2,
  attackSpeed: 0.8,
  special: '减速30%',
  upgrades: [
    { level: 2, cost: 60, damageBonus: 4, rangeBonus: 0.5, speedBonus: 0.2, special: '减速45%' },
    { level: 3, cost: 120, damageBonus: 8, rangeBonus: 1, speedBonus: 0.3, special: '冻结2秒' },
  ],
};
```

#### 炮塔（火焰塔）
```typescript
const CannonTower: TowerType = {
  id: 'cannon',
  name: '火焰塔',
  emoji: '🔥',
  description: '范围伤害，对群体敌人有效',
  baseCost: 100,
  damage: 25,
  range: 1.5,
  attackSpeed: 0.5,
  special: '范围伤害',
  upgrades: [
    { level: 2, cost: 80, damageBonus: 20, rangeBonus: 0.5, speedBonus: 0.1 },
    { level: 3, cost: 160, damageBonus: 35, rangeBonus: 1, speedBonus: 0.2, special: '燃烧' },
  ],
};
```

#### 特殊塔（雷电塔）
```typescript
const LightningTower: TowerType = {
  id: 'lightning',
  name: '雷电塔',
  emoji: '⚡',
  description: '链式闪电，攻击多个敌人',
  baseCost: 150,
  damage: 18,
  range: 2.5,
  attackSpeed: 1,
  special: '链式攻击3个目标',
  upgrades: [
    { level: 2, cost: 120, damageBonus: 15, rangeBonus: 0.5, speedBonus: 0.2, special: '链式4个目标' },
    { level: 3, cost: 240, damageBonus: 25, rangeBonus: 1, speedBonus: 0.3, special: '眩晕' },
  ],
};
```

### 3.3 升级系统
- **等级上限**：3级
- **升级费用**：基础费用 × (1 + 0.8 × 当前等级)
- **属性成长**：线性增长，高级别提供特殊效果
- **出售规则**：回收总投入的 60%

### 3.4 防御塔平衡数据

| 塔类型 | 成本 | 伤害 | 射程 | 攻速 | DPS | 特殊 |
|--------|------|------|------|------|-----|------|
| 弓箭塔 | 50   | 10   | 2    | 1.5  | 15  | 无   |
| 冰冻塔 | 80   | 5    | 2    | 0.8  | 4   | 减速 |
| 火焰塔 | 100  | 25   | 1.5  | 0.5  | 12.5| 范围 |
| 雷电塔 | 150  | 18   | 2.5  | 1    | 18  | 链式 |

---

## 4. 敌人类型和波次设计

### 4.1 敌人类型定义

```typescript
interface EnemyType {
  id: string;
  name: string;
  emoji: string;
  health: number;
  speed: number;          // 格子/秒
  reward: number;         // 击杀金币
  damage: number;         // 到达基地扣血
  special?: string;
}

interface WaveConfig {
  enemies: {
    type: string;
    count: number;
    spawnInterval: number; // 秒
    spawnDelay: number;    // 波次开始延迟
  }[];
}
```

### 4.2 敌人类型配置

#### 基础敌人
```typescript
const BasicEnemy: EnemyType = {
  id: 'basic',
  name: '史莱姆',
  emoji: '🟢',
  health: 50,
  speed: 1,
  reward: 10,
  damage: 1,
};
```

#### 快速敌人
```typescript
const FastEnemy: EnemyType = {
  id: 'fast',
  name: '蝙蝠',
  emoji: '🦇',
  health: 30,
  speed: 2,
  reward: 15,
  damage: 1,
};
```

#### 坦克敌人
```typescript
const TankEnemy: EnemyType = {
  id: 'tank',
  name: '石头人',
  emoji: '🗿',
  health: 200,
  speed: 0.5,
  reward: 30,
  damage: 3,
};
```

#### 飞行敌人
```typescript
const FlyingEnemy: EnemyType = {
  id: 'flying',
  name: '幽灵',
  emoji: '👻',
  health: 40,
  speed: 1.5,
  reward: 20,
  damage: 2,
  special: '无视地形',
};
```

#### Boss敌人
```typescript
const BossEnemy: EnemyType = {
  id: 'boss',
  name: '巨龙',
  emoji: '🐉',
  health: 500,
  speed: 0.3,
  reward: 100,
  damage: 10,
  special: '召唤小怪',
};
```

### 4.3 波次配置示例（第1关）

```typescript
const level1Waves: WaveConfig[] = [
  {
    enemies: [
      { type: 'basic', count: 5, spawnInterval: 1.5, spawnDelay: 0 },
    ],
  },
  {
    enemies: [
      { type: 'basic', count: 8, spawnInterval: 1.2, spawnDelay: 5 },
    ],
  },
  {
    enemies: [
      { type: 'basic', count: 6, spawnInterval: 1, spawnDelay: 5 },
      { type: 'fast', count: 3, spawnInterval: 2, spawnDelay: 8 },
    ],
  },
  {
    enemies: [
      { type: 'fast', count: 10, spawnInterval: 0.8, spawnDelay: 5 },
    ],
  },
  {
    enemies: [
      { type: 'basic', count: 8, spawnInterval: 1, spawnDelay: 5 },
      { type: 'tank', count: 2, spawnInterval: 3, spawnDelay: 10 },
      { type: 'boss', count: 1, spawnInterval: 0, spawnDelay: 15 },
    ],
  },
];
```

### 4.4 敌人平衡数据

| 敌人类型 | 生命 | 速度 | 奖励 | 伤害 | 特殊 |
|----------|------|------|------|------|------|
| 史莱姆   | 50   | 1    | 10   | 1    | 无   |
| 蝙蝠     | 30   | 2    | 15   | 1    | 快速 |
| 石头人   | 200  | 0.5  | 30   | 3    | 坦克 |
| 幽灵     | 40   | 1.5  | 20   | 2    | 飞行 |
| 巨龙     | 500  | 0.3  | 100  | 10   | Boss |

---

## 5. 技术实现方案

### 5.1 项目结构
```
tower-defense-game/
├── src/
│   ├── app.config.ts          # 小程序配置
│   ├── app.tsx                # 应用入口
│   ├── app.scss               # 全局样式
│   ├── components/
│   │   ├── GameCanvas/        # 游戏画布组件
│   │   ├── TowerPanel/        # 防御塔选择面板
│   │   ├── WaveInfo/          # 波次信息显示
│   │   └── GameHUD/           # 游戏界面UI
│   ├── pages/
│   │   ├── index/             # 首页（关卡选择）
│   │   ├── game/              # 游戏页面
│   │   └── result/            # 结算页面
│   ├── store/
│   │   ├── gameStore.ts       # 游戏状态管理
│   │   ├── towerStore.ts      # 防御塔状态
│   │   └── enemyStore.ts      # 敌人状态
│   ├── utils/
│   │   ├── gameEngine.ts      # 游戏引擎核心
│   │   ├── pathfinding.ts     # 路径计算
│   │   ├── collision.ts       # 碰撞检测
│   │   ├── objectPool.ts      # 对象池
│   │   └── config/
│   │       ├── towers.ts      # 防御塔配置
│   │       ├── enemies.ts     # 敌人配置
│   │       └── levels.ts      # 关卡配置
│   └── styles/
│       └── variables.scss     # 样式变量
├── config/                    # Taro配置
├── project.config.json        # 微信小程序配置
└── package.json
```

### 5.2 状态管理设计（Zustand）

#### 游戏状态（gameStore.ts）
```typescript
interface GameState {
  // 游戏状态
  status: 'idle' | 'preparing' | 'playing' | 'paused' | 'won' | 'lost';
  currentLevel: number;
  currentWave: number;
  lives: number;
  gold: number;
  score: number;
  gameTime: number;
  
  // 地图状态
  grid: GridCell[][];
  path: Point[];
  
  // 游戏循环
  lastTimestamp: number;
  deltaTime: number;
  
  // Actions
  startGame: (levelId: number) => void;
  pauseGame: () => void;
  resumeGame: () => void;
  resetGame: () => void;
  addGold: (amount: number) => void;
  spendGold: (amount: number) => boolean;
  loseLife: (amount: number) => void;
  startWave: () => void;
  completeWave: () => void;
}
```

#### 防御塔状态（towerStore.ts）
```typescript
interface TowerState {
  towers: Map<string, Tower>;
  selectedTowerType: string | null;
  selectedTower: Tower | null;
  
  // Actions
  placeTower: (position: Point, towerType: string) => void;
  upgradeTower: (towerId: string) => void;
  sellTower: (towerId: string) => void;
  selectTower: (towerId: string) => void;
  deselectTower: () => void;
}
```

#### 敌人状态（enemyStore.ts）
```typescript
interface EnemyState {
  enemies: Map<string, Enemy>;
  spawnQueue: SpawnConfig[];
  
  // Actions
  spawnEnemy: (type: string, position: Point) => void;
  removeEnemy: (enemyId: string) => void;
  damageEnemy: (enemyId: string, damage: number) => void;
  updateEnemies: (deltaTime: number) => void;
}
```

### 5.3 游戏引擎核心（gameEngine.ts）

```typescript
class GameEngine {
  private canvas: CanvasRenderingContext2D;
  private gameState: GameState;
  private towerState: TowerState;
  private enemyState: EnemyState;
  private animationFrameId: number;
  
  constructor(canvas: CanvasRenderingContext2D) {
    this.canvas = canvas;
    this.animationFrameId = 0;
  }
  
  // 游戏主循环
  gameLoop(timestamp: number) {
    const deltaTime = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;
    
    // 更新敌人位置
    this.enemyState.updateEnemies(deltaTime);
    
    // 防御塔攻击
    this.towerState.towers.forEach(tower => {
      tower.update(deltaTime, this.enemyState.enemies);
    });
    
    // 碰撞检测
    this.checkCollisions();
    
    // 渲染
    this.render();
    
    // 继续循环
    this.animationFrameId = requestAnimationFrame(this.gameLoop.bind(this));
  }
  
  // 渲染函数
  render() {
    this.clearCanvas();
    this.drawGrid();
    this.drawPath();
    this.drawTowers();
    this.drawEnemies();
    this.drawUI();
  }
  
  // 清理
  destroy() {
    cancelAnimationFrame(this.animationFrameId);
  }
}
```

### 5.4 对象池实现（objectPool.ts）

```typescript
class ObjectPool<T> {
  private pool: T[] = [];
  private createFn: () => T;
  private resetFn: (obj: T) => void;
  
  constructor(createFn: () => T, resetFn: (obj: T) => void, initialSize: number = 10) {
    this.createFn = createFn;
    this.resetFn = resetFn;
    
    // 预创建对象
    for (let i = 0; i < initialSize; i++) {
      this.pool.push(this.createFn());
    }
  }
  
  get(): T {
    if (this.pool.length > 0) {
      return this.pool.pop()!;
    }
    return this.createFn();
  }
  
  release(obj: T) {
    this.resetFn(obj);
    this.pool.push(obj);
  }
}
```

### 5.5 Canvas 渲染优化

1. **分层渲染**：背景层、游戏层、UI层 分离
2. **脏矩形**：只重绘变化区域
3. **帧率控制**：目标 30fps，低端设备降级
4. **内存管理**：对象池复用，及时释放

### 5.6 性能优化策略

```typescript
// 帧率控制
class FrameRateController {
  private targetFPS: number = 30;
  private frameInterval: number = 1000 / this.targetFPS;
  private lastFrameTime: number = 0;
  
  shouldRender(timestamp: number): boolean {
    if (timestamp - this.lastFrameTime >= this.frameInterval) {
      this.lastFrameTime = timestamp;
      return true;
    }
    return false;
  }
}

// 内存监控
const checkMemory = () => {
  const memory = wx.getPerformance().memory;
  if (memory && memory.usedJSHeapSize > 50 * 1024 * 1024) {
    console.warn('Memory usage high, triggering cleanup');
    objectPool.cleanup();
  }
};
```

---

## 6. UI/界面设计

### 6.1 界面流程

```
首页（关卡选择）
    ↓
游戏页面
├── 顶部HUD：金币、生命、波次、分数
├── 中间Canvas：游戏画面
├── 底部面板：防御塔选择
└── 右侧按钮：加速、暂停、技能
    ↓
结算页面：星级评价、奖励、重玩/下一关
```

### 6.2 首页设计

```typescript
// 首页组件结构
const IndexPage: React.FC = () => {
  return (
    <View className={styles.container}>
      {/* 标题区域 */}
      <View className={styles.header}>
        <Text className={styles.title}>🏰 守塔英雄</Text>
        <Text className={styles.subtitle}>保卫王国，消灭入侵者！</Text>
      </View>
      
      {/* 章节列表 */}
      <ScrollView className={styles.chapterList}>
        {chapters.map(chapter => (
          <ChapterCard key={chapter.id} chapter={chapter} />
        ))}
      </ScrollView>
      
      {/* 底部导航 */}
      <View className={styles.footer}>
        <Button className={styles.startBtn}>开始冒险</Button>
      </View>
    </View>
  );
};
```

### 6.3 游戏页面设计

```typescript
// 游戏页面组件结构
const GamePage: React.FC = () => {
  return (
    <View className={styles.gameContainer}>
      {/* 顶部HUD */}
      <View className={styles.hud}>
        <View className={styles.hudItem}>
          <Text className={styles.hudIcon}>💰</Text>
          <Text className={styles.hudValue}>{gold}</Text>
        </View>
        <View className={styles.hudItem}>
          <Text className={styles.hudIcon}>❤️</Text>
          <Text className={styles.hudValue}>{lives}</Text>
        </View>
        <View className={styles.hudItem}>
          <Text className={styles.hudIcon}>🌊</Text>
          <Text className={styles.hudValue}>{wave}/{totalWaves}</Text>
        </View>
      </View>
      
      {/* 游戏画布 */}
      <Canvas 
        type="2d"
        className={styles.gameCanvas}
        onReady={initGame}
      />
      
      {/* 底部塔面板 */}
      <View className={styles.towerPanel}>
        {availableTowers.map(tower => (
          <TowerButton 
            key={tower.id}
            tower={tower}
            canAfford={gold >= tower.cost}
            onSelect={() => selectTower(tower.id)}
          />
        ))}
      </View>
      
      {/* 右侧控制按钮 */}
      <View className={styles.controlButtons}>
        <TouchableOpacity onPress={togglePause}>
          <Text>{isPaused ? '▶️' : '⏸️'}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={toggleSpeed}>
          <Text>{speed}x</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};
```

### 6.4 结算页面设计

```typescript
const ResultPage: React.FC = () => {
  return (
    <View className={styles.container}>
      {/* 结果标题 */}
      <Text className={styles.resultTitle}>
        {isVictory ? '🎉 胜利！' : '💔 失败...'}
      </Text>
      
      {/* 星级评价 */}
      <View className={styles.stars}>
        {[1, 2, 3].map(star => (
          <Text key={star} className={styles.star}>
            {star <= earnedStars ? '⭐' : '☆'}
          </Text>
        ))}
      </View>
      
      {/* 统计信息 */}
      <View className={styles.stats}>
        <StatItem label="击杀数" value={kills} />
        <StatItem label="获得金币" value={goldEarned} />
        <StatItem label="用时" value={formatTime(time)} />
      </View>
      
      {/* 操作按钮 */}
      <View className={styles.buttons}>
        <Button onClick={replay}>重玩</Button>
        <Button onClick={nextLevel}>下一关</Button>
        <Button onClick={backToMenu}>返回菜单</Button>
      </View>
    </View>
  );
};
```

### 6.5 样式设计

```scss
// variables.scss
$primary-color: #4CAF50;
$secondary-color: #FF9800;
$danger-color: #F44336;
$background-color: #1a1a2e;
$card-background: #16213e;
$text-primary: #ffffff;
$text-secondary: #b8b8b8;

// 游戏画布样式
.gameCanvas {
  width: 100%;
  height: 60vh;
  background: $background-color;
}

// HUD样式
.hud {
  display: flex;
  justify-content: space-around;
  padding: 10px;
  background: $card-background;
  
  &Item {
    display: flex;
    align-items: center;
    
    &Icon {
      font-size: 20px;
      margin-right: 5px;
    }
    
    &Value {
      color: $text-primary;
      font-size: 16px;
      font-weight: bold;
    }
  }
}

// 塔面板样式
.towerPanel {
  display: flex;
  justify-content: space-around;
  padding: 10px;
  background: $card-background;
  
  &Button {
    width: 60px;
    height: 60px;
    border-radius: 10px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    
    &.disabled {
      opacity: 0.5;
    }
    
    &Cost {
      font-size: 12px;
      color: $secondary-color;
    }
  }
}
```

---

## 7. 社交功能设计

### 7.1 微信分享
- **分享关卡**：分享当前关卡给好友
- **分享成绩**：分享通关成绩和星级
- **分享邀请**：邀请好友一起游戏

```typescript
// 分享配置
wx.showShareMenu({
  withShareTicket: true,
  menus: ['shareAppMessage', 'shareTimeline'],
});

wx.onShareAppMessage(() => ({
  title: `我通过了「${levelName}」关卡，获得${stars}星！`,
  path: `/pages/index/index?level=${levelId}`,
  imageUrl: shareImageUrl,
}));
```

### 7.2 排行榜系统
- **关卡排行榜**：每关最佳成绩
- **总分排行榜**：累计得分排名
- **好友排行榜**：微信好友间比较

```typescript
// 排行榜数据
interface RankData {
  openid: string;
  nickname: string;
  avatarUrl: string;
  score: number;
  level: number;
  timestamp: number;
}

// 获取排行榜
const getRankList = async (type: 'score' | 'level') => {
  const res = await wx.cloud.callFunction({
    name: 'getRankList',
    data: { type, limit: 100 },
  });
  return res.result;
};
```

### 7.3 成就系统

```typescript
const achievements = [
  { id: 'first_win', name: '初战告捷', description: '通过第一关', icon: '🏆' },
  { id: 'perfect_10', name: '完美防御', description: '10关获得3星', icon: '⭐' },
  { id: 'kill_1000', name: '千人斩', description: '击杀1000个敌人', icon: '⚔️' },
  { id: 'no_upgrade', name: '朴素无华', description: '不升级通关', icon: '🛡️' },
  { id: 'speed_run', name: '闪电战', description: '3分钟内通关', icon: '⚡' },
];
```

### 7.4 每日挑战
- **每日关卡**：每天随机生成特殊关卡
- **挑战规则**：限定塔类型/限定时间/特殊敌人
- **排行奖励**：每日挑战独立排行

---

## 8. 难度平衡和玩家体验

### 8.1 难度曲线设计

```typescript
// 难度系数计算
const calculateDifficulty = (level: number, wave: number): DifficultyConfig => {
  const baseDifficulty = 1 + (level - 1) * 0.1;
  const waveMultiplier = 1 + wave * 0.05;
  
  return {
    enemyHealthMultiplier: baseDifficulty * waveMultiplier,
    enemySpeedMultiplier: 1 + (level - 1) * 0.02,
    goldRewardMultiplier: 1 + (level - 1) * 0.05,
    spawnInterval: Math.max(0.5, 1.5 - (level - 1) * 0.05),
  };
};
```

### 8.2 经济平衡

| 关卡 | 初始金币 | 每波奖励 | 塔成本范围 | 期望塔数 |
|------|----------|----------|------------|----------|
| 1-10 | 150-200  | 50-100   | 50-150     | 3-5      |
| 11-20| 200-250  | 80-150   | 80-200     | 4-6      |
| 21-30| 250-300  | 100-200  | 100-250    | 5-7      |
| 31-40| 300-350  | 120-250  | 120-300    | 6-8      |
| 41-50| 350-400  | 150-300  | 150-350    | 7-9      |

### 8.3 玩家引导系统

```typescript
// 新手引导步骤
const tutorialSteps = [
  {
    id: 1,
    trigger: 'game_start',
    message: '点击空地块建造防御塔',
    highlight: 'buildableTiles',
    action: 'tap',
  },
  {
    id: 2,
    trigger: 'tower_placed',
    message: '选择弓箭塔进行建造',
    highlight: 'archerTower',
    action: 'select',
  },
  {
    id: 3,
    trigger: 'tower_built',
    message: '敌人来了！防御塔会自动攻击',
    highlight: null,
    action: 'wait',
  },
  {
    id: 4,
    trigger: 'wave_complete',
    message: '点击防御塔可以升级',
    highlight: 'existingTower',
    action: 'tap',
  },
];
```

### 8.4 难度调整机制

1. **动态难度调整**：
   - 连续失败3次：降低敌人属性 10%
   - 连续胜利3次：增加敌人属性 5%
   - 玩家可手动选择难度

2. **辅助功能**：
   - 建造提示：显示推荐建造位置
   - 路径预览：显示敌人行进路线
   - 伤害预览：显示防御塔攻击范围

3. **挫败感缓解**：
   - 失败后显示"差一点就赢了！"
   - 提供复活选项（观看广告）
   - 失败不扣除体力

### 8.5 数据埋点

```typescript
// 埋点事件
const trackEvents = {
  // 游戏开始
  game_start: { levelId: number, timestamp: number },
  
  // 波次完成
  wave_complete: { levelId: number, wave: number, time: number },
  
  // 游戏结束
  game_end: { 
    levelId: number, 
    result: 'win' | 'lose', 
    stars: number,
    time: number,
    goldSpent: number,
    towersPlaced: number,
  },
  
  // 防御塔操作
  tower_action: { 
    action: 'place' | 'upgrade' | 'sell', 
    towerType: string, 
    level: number,
    position: Point,
  },
  
  // 功能使用
  feature_use: { 
    feature: 'share' | 'achievement' | 'daily_challenge',
    detail: any,
  },
};
```

---

## 9. 开发计划

### 9.1 开发阶段

| 阶段 | 任务 | 预计时间 |
|------|------|----------|
| 第一阶段 | 项目搭建、基础架构 | 3天 |
| 第二阶段 | 游戏引擎核心、Canvas渲染 | 5天 |
| 第三阶段 | 防御塔系统、敌人系统 | 5天 |
| 第四阶段 | 关卡配置、波次系统 | 4天 |
| 第五阶段 | UI界面、交互设计 | 4天 |
| 第六阶段 | 社交功能、排行榜 | 3天 |
| 第七阶段 | 测试、优化、上线 | 3天 |

**总计**：约 27 天

### 9.2 技术风险

| 风险 | 影响 | 应对策略 |
|------|------|----------|
| Canvas性能问题 | 游戏卡顿 | 分层渲染、对象池、帧率控制 |
| 内存溢出 | 游戏崩溃 | 内存监控、及时释放、对象复用 |
| 触摸延迟 | 操作不流畅 | 事件委托、防抖处理 |
| 包体过大 | 加载缓慢 | 资源压缩、分包加载 |

### 9.3 质量保证

1. **单元测试**：核心逻辑覆盖 ≥ 80%
2. **性能测试**：低端设备帧率 ≥ 25fps
3. **兼容性测试**：iOS/Android 主流机型
4. **用户体验测试**：新手引导完成率 ≥ 90%

---

## 附录

### A. 资源清单

| 类型 | 格式 | 数量 | 说明 |
|------|------|------|------|
| UI图标 | PNG | ~50 | 按钮、状态图标 |
| 敌人图标 | PNG | ~10 | 敌人类型 |
| 防御塔图标 | PNG | ~20 | 塔类型+等级 |
| 背景图 | PNG | ~10 | 关卡背景 |
| 音效 | MP3 | ~20 | 攻击、死亡、技能 |
| 背景音乐 | MP3 | 3-5 | 不同章节 |

**注意**：考虑使用 emoji 代替图片资源，减少包体大小。

### B. 微信小程序配置

```json
{
  "pages": [
    "pages/index/index",
    "pages/game/index",
    "pages/result/index"
  ],
  "window": {
    "backgroundTextStyle": "dark",
    "navigationBarBackgroundColor": "#1a1a2e",
    "navigationBarTitleText": "守塔英雄",
    "navigationBarTextStyle": "white"
  },
  "sitemapLocation": "sitemap.json"
}
```

### C. 性能监控

```typescript
// 性能监控工具
class PerformanceMonitor {
  private fps: number = 0;
  private memory: number = 0;
  private frameCount: number = 0;
  private lastTime: number = 0;
  
  start() {
    this.lastTime = Date.now();
    this.monitor();
  }
  
  private monitor() {
    this.frameCount++;
    const now = Date.now();
    
    if (now - this.lastTime >= 1000) {
      this.fps = this.frameCount;
      this.frameCount = 0;
      this.lastTime = now;
      
      // 检查性能
      if (this.fps < 25) {
        console.warn(`Low FPS: ${this.fps}`);
        this.optimizeForLowEnd();
      }
    }
    
    requestAnimationFrame(() => this.monitor());
  }
  
  private optimizeForLowEnd() {
    // 降低渲染质量
    // 减少粒子效果
    // 简化动画
  }
}
```

---

**文档版本**：v1.0  
**最后更新**：2026年6月30日  
**作者**：OpenCode AI
