# Roguelike 射击生存游戏 — 完整设计方案

> 项目代号：`survivor-game`
> 技术栈：Taro 4 + React 18 + TypeScript + Zustand + Canvas 2D
> 平台：微信小程序
> 参考原型：弓箭传说 (Archero) / 弹壳特攻队 (Survivor.io)

---

## 一、游戏核心玩法设计

### 1.1 核心循环

```
选择关卡 → 进入战斗 → 自动射击 + 手动移动走位
    ↓
击杀敌人 → 掉落经验宝石 → 升级时选择随机技能
    ↓
拾取道具箱 → 打破保护层获得增益
    ↓
存活并清理所有波次 → 击败 Boss → 结算奖励
    ↓
返回大厅 → 强化/换装 → 挑战下一关
```

### 1.2 核心机制

| 机制 | 说明 |
|------|------|
| **自动射击** | 角色自动向最近敌人发射弹幕，无需玩家操作攻击 |
| **移动走位** | 玩家通过虚拟摇杆/触屏拖拽控制角色移动，躲避弹幕和敌人碰撞 |
| **Roguelike 升级** | 每次升级从 3 个随机技能中选择 1 个，当局内有效 |
| **道具箱** | 场地随机刷新道具箱，需攻击打破保护层后拾取 |
| **波次生存** | 每关分为多个小卡（波次），难度递增，最后为 Boss 战 |
| **永久成长** | 金币/材料用于局外永久升级（基础属性、解锁皮肤等） |

### 1.3 操作方式

- **单指拖拽**：在屏幕任意位置拖拽控制角色移动（虚拟摇杆隐藏式）
- **自动射击**：角色朝最近敌人方向自动开火，射击间隔由攻速决定
- **技能选择**：升级时暂停游戏，弹出 3 选 1 技能面板
- **道具交互**：角色靠近道具箱自动攻击，打破保护层后自动拾取

---

## 二、主角和皮肤系统设计

### 2.1 角色基础属性

```typescript
interface CharacterStats {
  maxHp: number;        // 生命值
  moveSpeed: number;    // 移动速度
  attackDamage: number; // 基础攻击力
  attackSpeed: number;  // 攻击速度（次/秒）
  critRate: number;     // 暴击率 (0-1)
  critDamage: number;   // 暴击倍率
  bulletCount: number;  // 基础弹幕数量
  bulletSpeed: number;  // 子弹飞行速度
  armor: number;        // 护甲（减伤）
}
```

### 2.2 皮肤系统

#### 皮肤分类

| 品质 | 颜色 | 属性加成 | 获取难度 |
|------|------|---------|---------|
| 普通 (N) | 白色 | 无 | 默认 / 关卡掉落 |
| 稀有 (R) | 蓝色 | +2% 某属性 | 关卡掉落 / 商城 |
| 史诗 (E) | 紫色 | +5% 某属性 + 特效 | 活动奖励 / 商城 |
| 传说 (L) | 金色 | +8% 某属性 + 独特特效 | 限时活动 / 成就解锁 |

#### 皮肤数据结构

```typescript
interface SkinConfig {
  id: string;
  name: string;
  species: 'human' | 'animal' | 'robot' | 'alien' | 'fantasy';
  quality: 'N' | 'R' | 'E' | 'L';
  description: string;
  // 外观
  sprite: string;           // 精灵图资源 key
  bulletSprite: string;     // 子弹外观
  deathEffect: string;      // 死亡特效
  // 属性加成（百分比，基于基础值）
  statBonus: Partial<CharacterStats>;
  // 特殊被动（可选）
  passive?: {
    type: string;
    value: number;
  };
  // 获取条件
  source: 'default' | 'drop' | 'shop' | 'event' | 'achievement';
  sourceParam?: any;
}
```

#### 示例皮肤列表

| ID | 名称 | 物种 | 品质 | 属性加成 | 获取方式 |
|----|------|------|------|---------|---------|
| skin_001 | 新手猎人 | 人类 | N | 无 | 默认 |
| skin_002 | 森林狼 | 动物 | N | 移速+3% | 森林关卡掉落 |
| skin_003 | 铁甲卫士 | 机器人 | R | 护甲+5% | 商城购买 |
| skin_004 | 暗影刺客 | 幻想 | R | 暴击+4% | 废墟关卡掉落 |
| skin_005 | 炎龙骑士 | 幻想 | E | 攻击+6%, 火焰弹特效 | 限时活动 |
| skin_006 | 星际指挥官 | 外星人 | E | 攻速+5%, 护盾特效 | 成就解锁 |
| skin_007 | 死亡收割者 | 幻想 | L | 全属性+3%, 死亡爆炸特效 | 传说转盘 |

### 2.3 皮肤资源管理

- 皮肤精灵图使用 **图集 (Sprite Atlas)** 打包，减少请求次数
- 不同皮肤复用相同的动画帧数（idle/run/attack/death 各 4-8 帧）
- 微信小程序 Canvas 绘制时使用 `drawImage` 从图集裁剪

---

## 三、敌人系统设计

### 3.1 敌人类型

| 类型 | 代号 | 特点 | 行为模式 |
|------|------|------|---------|
| **普通型** | `normal` | 匀速直线追击玩家 | 基础敌人，无特殊能力 |
| **速度型** | `fast` | 高速低血，成群出现 | 快速接近，碰撞伤害低 |
| **肉盾型** | `tank` | 高血低速，体积大 | 缓慢推进，阻挡弹幕 |
| **远程型** | `ranged` | 保持距离射击 | 与玩家保持安全距离，发射弹幕 |
| **自爆型** | `exploder` | 死亡时范围爆炸 | 接近后自爆，需要远程击杀 |
| **召唤型** | `summoner` | 召唤小怪 | 定期召唤普通敌人 |
| **分裂型** | `splitter` | 死后分裂为小怪 | 击杀后分裂为 2-4 个小型敌人 |
| **Boss** | `boss` | 高血多技能 | 多阶段战斗，释放弹幕+召唤 |

### 3.2 敌人数据结构

```typescript
interface EnemyConfig {
  id: string;
  name: string;
  type: 'normal' | 'fast' | 'tank' | 'ranged' | 'exploder' | 'summoner' | 'splitter' | 'boss';
  health: number;
  speed: number;
  damage: number;         // 碰撞伤害
  reward: number;         // 击杀掉落经验
  sprite: string;
  // 远程型专用
  attackRange?: number;
  attackSpeed?: number;
  bulletType?: string;
  // 自爆型专用
  explosionRadius?: number;
  explosionDamage?: number;
  // 召唤型专用
  summonType?: string;
  summonInterval?: number;
  // 分裂型专用
  splitType?: string;
  splitCount?: number;
  // Boss 专用
  phases?: BossPhase[];
}
```

### 3.3 Boss 设计模板

```typescript
interface BossPhase {
  hpThreshold: number;    // 触发血量百分比
  pattern: string;        // 攻击模式
  duration: number;       // 持续时间
  summonWave?: string;    // 召唤波次配置
}
```

#### 示例 Boss：森林关卡 Boss — "古树守卫"

| 阶段 | 血量 | 行为 |
|------|------|------|
| 阶段 1 | 100%-60% | 缓慢移动 + 周期性释放圆形弹幕 |
| 阶段 2 | 60%-30% | 加速 + 召唤树根（固定陷阱） + 弹幕变密 |
| 阶段 3 | 30%-0% | 狂暴：移速翻倍 + 全屏弹幕 + 召唤小树人 |

### 3.4 敌人缩放公式

```
实际属性 = 基础属性 × (1 + 关卡系数 × 0.15) × 波次倍率
波次倍率 = 1 + (当前波次 - 1) × 0.08
```

---

## 四、关卡和地图设计

### 4.1 关卡结构

```
章节 (Chapter)
  └── 关卡 (Stage) × 20
        └── 小卡 (Wave) × 5-8
              ├── 普通波次 × (N-1)
              ├── 小 Boss 波次 × 1 (倒数第 2 波)
              └── 大 Boss 波次 × 1 (最后一波)
```

### 4.2 章节设计

| 章节 | 主题 | 地图场景 | 解锁条件 | Boss |
|------|------|---------|---------|------|
| Ch.1 森林 | 自然 | 绿色树林、草地、溪流 | 默认 | 古树守卫 |
| Ch.2 废墟 | 末日 | 断壁残垣、废弃车辆、锈蚀 | 通关 Ch.1-10 | 钢铁巨像 |
| Ch.3 实验室 | 科幻 | 培养槽、电路板、全息屏 | 通关 Ch.2-10 | 异变体 0 号 |
| Ch.4 地狱 | 暗黑 | 岩浆、骨骸、暗红天空 | 通关 Ch.3-10 | 冥焰领主 |
| Ch.5 太空 | 星际 | 星云、陨石、空间站 | 通关 Ch.4-10 | 虚空吞噬者 |

### 4.3 地图数据结构

```typescript
interface StageConfig {
  stageId: string;
  chapterId: number;
  stageIndex: number;
  name: string;
  // 地图
  mapTheme: string;           // 地图主题资源 key
  mapSize: { width: number; height: number };
  obstacles: Obstacle[];      // 障碍物配置
  // 波次
  waves: WaveConfig[];
  // 奖励
  rewards: {
    firstClear: RewardItem[];   // 首通奖励
    normalDrop: RewardItem[];   // 普通掉落
  };
  // 难度
  difficulty: number;         // 1-10
  recommendedPower: number;   // 推荐战力
}

interface WaveConfig {
  waveIndex: number;
  duration: number;           // 波次持续时间（秒）
  spawns: SpawnConfig[];      // 敌人刷新配置
  isBossWave: boolean;
  bossId?: string;
}

interface SpawnConfig {
  enemyType: string;
  count: number;
  spawnInterval: number;      // 刷新间隔（秒）
  spawnDelay: number;         // 首次刷新延迟
  spawnArea: 'all' | 'left' | 'right' | 'top' | 'bottom';
}
```

### 4.4 难度曲线

```
关卡难度 = 基础系数 × (1 + 章节 × 0.3) × (1 + 关卡序号 × 0.05)
波次难度 = 关卡难度 × (1 + 波次序号 × 0.1)
Boss 难度 = 波次难度 × 3.0
```

---

## 五、道具掉落系统设计

### 5.1 道具箱机制

道具箱在战斗中随机刷新，玩家需攻击打破保护层后拾取。

```typescript
interface LootBox {
  id: string;
  position: Point;           // 刷新位置
  type: 'normal' | 'rare' | 'epic';
  shieldLayers: number;      // 保护层数（1-3 层）
  shieldHp: number;          // 每层血量
  currentShieldHp: number;   // 当前层血量
  currentLayer: number;      // 当前所在层 (0 = 已完全打开)
  item: PowerUpConfig;       // 内含道具
}
```

### 5.2 保护层视觉效果

| 层级 | 视觉表现 |
|------|---------|
| 第 3 层（满层） | 不透明金属箱，完全遮挡内容物 |
| 第 2 层 | 金属箱出现裂纹，隐约透出光芒 |
| 第 1 层 | 箱体半透明，可看清道具轮廓 |
| 第 0 层（打开） | 箱体碎裂动画，道具弹出并发光 |

### 5.3 掉落规则

```typescript
interface DropRule {
  stageId: string;           // 关卡 ID
  dropPool: LootBoxConfig[]; // 掉落池
  dropInterval: number;      // 刷新间隔（秒）
  maxBoxes: number;          // 场上最大道具箱数量
  guaranteedDrops: number;   // 保底掉落次数（每 N 波必掉）
}
```

### 5.4 道具类型

#### 增益类 (PowerUps)

| ID | 名称 | 效果 | 持续 | 稀有度 |
|----|------|------|------|--------|
| `pu_atk_up` | 攻击强化 | 攻击力 +20% | 整局 | N |
| `pu_spd_up` | 攻速提升 | 攻击速度 +25% | 整局 | N |
| `pu_crit_up` | 暴击增幅 | 暴击率 +15% | 整局 | N |
| `pu_bullet_add` | 弹幕扩展 | 子弹数量 +1 | 整局 | R |
| `pu_pierce` | 穿透弹 | 子弹穿透 +1 个敌人 | 整局 | R |
| `pu_slow aura` | 减速光环 | 周围敌人移速 -30% | 整局 | R |
| `pu_shield` | 护盾 | 获得 3 点护盾值 | 单次 | N |
| `pu_heal` | 治疗 | 恢复 20% 最大生命 | 即时 | N |
| `pu_meteor` | 流星雨 | 范围伤害（对全屏敌人造成 500% 攻击力伤害） | 即时 | E |
| `pu_summon_drone` | 召唤无人机 | 召唤 1 个辅助攻击单位 | 30 秒 | E |

#### 特殊技能类 (Skills)

| ID | 名称 | 效果 |
|----|------|------|
| `sk_split_shot` | 分裂弹 | 子弹命中后分裂为 2 发 |
| `sk_bounce` | 反弹弹 | 子弹可反弹 1 次 |
| `sk_chain` | 连锁闪电 | 攻击有 20% 概率触发链式闪电 |
| `sk_poison` | 毒液弹 | 命中后附加持续伤害 |
| `sk_frozen` | 冰冻弹 | 命中后冻结敌人 1.5 秒 |

### 5.5 道具数据结构

```typescript
interface PowerUpConfig {
  id: string;
  name: string;
  description: string;
  type: 'stat_buff' | 'instant' | 'skill' | 'summon';
  rarity: 'N' | 'R' | 'E' | 'L';
  icon: string;
  // 属性增益
  statEffect?: {
    stat: keyof CharacterStats;
    value: number;
    isPercentage: boolean;
  };
  // 即时效果
  instantEffect?: {
    type: string;
    value: number;
  };
  // 技能效果
  skillEffect?: {
    type: string;
    params: Record<string, number>;
  };
}
```

---

## 六、战斗系统设计

### 6.1 伤害公式

```
最终伤害 = 攻击力 × (1 + 增伤%) × 暴击倍率 × (100 / (100 + 护甲))
暴击判定 = random() < 暴击率
暴击倍率 = 基础暴击伤害 (1.5x) + 暴击伤害加成
```

### 6.2 弹幕系统

```typescript
interface Bullet {
  id: string;
  ownerId: string;       // 发射者 ID
  position: Point;
  velocity: Point;
  damage: number;
  pierce: number;        // 穿透次数
  bounces: number;       // 反弹次数
  effects: BulletEffect[];
  alive: boolean;
}

interface BulletEffect {
  type: 'slow' | 'poison' | 'freeze' | 'burn' | 'stun';
  value: number;
  duration: number;
}
```

### 6.3 碰撞检测

- 使用 **AABB 矩形碰撞** 检测子弹与敌人、玩家与敌人
- 空间分区：将地图分为 **64×64 像素** 的格子，仅检测同格子内对象
- 每帧检测前更新对象所在格子

```typescript
class SpatialGrid {
  private cellSize: number = 64;
  private grid: Map<string, Set<string>> = new Map();

  insert(id: string, pos: Point) {
    const key = `${Math.floor(pos.x / this.cellSize)},${Math.floor(pos.y / this.cellSize)}`;
    if (!this.grid.has(key)) this.grid.set(key, new Set());
    this.grid.get(key)!.add(id);
  }

  query(pos: Point, radius: number): string[] {
    // 返回附近对象 ID 列表
  }
}
```

### 6.4 技能叠加规则

- 同类属性增益采用 **加法叠加**（如两个 +20% 攻击 → 总共 +40%）
- 不同类增益采用 **乘法叠加**（如攻击增伤 × 暴击增伤）
- 技能效果上限：子弹数量上限 10、穿透上限 5、反弹上限 3

### 6.5 局内升级技能池

升级时从技能池随机抽取 3 个供选择：

```typescript
interface LevelUpChoice {
  skillId: string;
  name: string;
  description: string;
  icon: string;
  // 效果
  effect: {
    type: 'stat_add' | 'stat_pct' | 'skill';
    stat?: keyof CharacterStats;
    value: number;
  };
  // 稀有度权重（越高越容易出现）
  weight: number;
  // 前置条件（需要已有某技能）
  requires?: string[];
}
```

---

## 七、后端服务架构设计

### 7.1 架构概览

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────┐
│  微信小程序客户端  │────▶│  NestJS API 服务   │────▶│  MySQL 数据库 │
│  (Taro + React)  │◀────│  (已有 server)    │◀────│  (Prisma)    │
└─────────────────┘     └──────────────────┘     └─────────────┘
                              │
                              ▼
                        ┌──────────────┐
                        │  Redis 缓存   │
                        │  排行榜/会话   │
                        └──────────────┘
```

### 7.2 游戏专用模块（新增）

在现有 `server/src/modules/` 下新增以下模块：

```
modules/
  ├── survivor/              # 生存模式核心模块
  │   ├── survivor.module.ts
  │   ├── survivor.controller.ts
  │   ├── survivor.service.ts
  │   └── dto/
  │       ├── battle-result.dto.ts
  │       └── skin.dto.ts
  ├── skins/                 # 皮肤系统
  │   ├── skins.module.ts
  │   ├── skins.controller.ts
  │   └── skins.service.ts
  └── battle-log/            # 战斗日志
      ├── battle-log.module.ts
      ├── battle-log.controller.ts
      └── battle-log.service.ts
```

### 7.3 新增数据库表

在现有 Prisma schema 基础上扩展：

```prisma
// ========= 生存模式专用 =========

// 玩家存档（当局战斗状态）
model SurvivorSave {
  saveId      String   @id @db.Char(36)
  gameCode    String   @db.VarChar(64)
  userId      String   @db.Char(36)
  chapterId   Int
  stageId     String   @db.VarChar(32)
  saveData    Json     // 当局状态快照
  version     Int      @default(0)
  createdAt   DateTime @default(now()) @db.DateTime(3)
  updatedAt   DateTime @updatedAt @db.DateTime(3)

  user        User     @relation(fields: [userId], references: [userId])

  @@unique([gameCode, userId], map: "uk_survivor_save")
  @@map("g_survivor_saves")
}

// 玩家皮肤收集
model UserSkin {
  id          String   @id @db.Char(36)
  gameCode    String   @db.VarChar(64)
  userId      String   @db.Char(36)
  skinId      String   @db.VarChar(64)
  unlockedAt  DateTime @default(now()) @db.DateTime(3)
  isEquipped  Int      @default(0) @db.TinyInt

  user        User     @relation(fields: [userId], references: [userId])

  @@unique([gameCode, userId, skinId], map: "uk_user_skin")
  @@map("g_user_skins")
}

// 玩家永久升级
model UserUpgrade {
  id          String   @id @db.Char(36)
  gameCode    String   @db.VarChar(64)
  userId      String   @db.Char(36)
  upgradeType String   @db.VarChar(32)  // hp / atk / spd / crit / armor
  level       Int      @default(1)
  createdAt   DateTime @default(now()) @db.DateTime(3)
  updatedAt   DateTime @updatedAt @db.DateTime(3)

  user        User     @relation(fields: [userId], references: [userId])

  @@unique([gameCode, userId, upgradeType], map: "uk_user_upgrade")
  @@map("g_user_upgrades")
}

// 战斗日志（详细）
model BattleLog {
  logId       String   @id @db.Char(36)
  gameCode    String   @db.VarChar(64)
  userId      String   @db.Char(36)
  battleId    String   @db.VarChar(36)
  stageId     String   @db.VarChar(32)
  result      String   @db.VarChar(16)  // win / lose / quit
  duration    Int      // 战斗时长（秒）
  kills       Int      @default(0)
  damage      BigInt   @default(0)
  score       Int      @default(0)
  skillsUsed  Json     // 选择的技能列表
  stats       Json     // 详细统计
  createdAt   DateTime @default(now()) @db.DateTime(3)

  user        User     @relation(fields: [userId], references: [userId])

  @@index([gameCode, userId, createdAt], map: "idx_battle_user")
  @@index([gameCode, stageId, createdAt], map: "idx_battle_stage")
  @@map("g_battle_logs")
}
```

### 7.4 API 接口设计

#### 生存模式接口

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/api/survivor/stages` | 获取关卡列表及进度 |
| `GET` | `/api/survivor/stage/:id/config` | 获取关卡配置（波次、敌人等） |
| `POST` | `/api/survivor/battle/start` | 开始战斗（服务端校验体力/门票） |
| `POST` | `/api/survivor/battle/result` | 提交战斗结果 |
| `GET` | `/api/survivor/battle/save` | 获取存档（断线重连） |
| `POST` | `/api/survivor/battle/save` | 保存战斗存档 |

#### 皮肤接口

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/api/survivor/skins` | 获取已收集皮肤列表 |
| `GET` | `/api/survivor/skins/shop` | 获取皮肤商城列表 |
| `POST` | `/api/survivor/skins/equip` | 装备皮肤 |
| `POST` | `/api/survivor/skins/unlock` | 解锁皮肤（购买/兑换） |

#### 升级接口

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/api/survivor/upgrades` | 获取永久升级等级 |
| `POST` | `/api/survivor/upgrades/levelup` | 永久升级（消耗金币） |

#### 排行榜接口

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/api/survivor/rank/score` | 积分排行榜 |
| `GET` | `/api/survivor/rank/stage` | 关卡进度排行榜 |
| `GET` | `/api/survivor/rank/weekly` | 周排行榜 |

### 7.5 反作弊策略

1. **服务端权威计算**：伤害公式、掉落概率、技能效果由服务端计算
2. **战斗日志校验**：客户端提交战斗日志，服务端重放验证
3. **时间校验**：战斗时长与预期波次时长偏差超过阈值则标记
4. **数据一致性**：金币/经验变动必须与击杀数匹配
5. **频率限制**：提交结果接口限制每分钟最多 5 次

---

## 八、UI/界面设计

### 8.1 页面结构

```
首页 (index)
  ├── 主界面（角色展示 + 关卡入口 + 商城入口）
  ├── 关卡选择页
  │     ├── 章节选择
  │     └── 关卡选择（带星级显示）
  ├── 战斗页 (game)
  │     ├── Canvas 游戏画面
  │     ├── HUD（血量/经验/技能图标）
  │     ├── 升级选择面板（3选1）
  │     └── 暂停/结算面板
  ├── 结算页 (result)
  │     ├── 胜利/失败动画
  │     ├── 战斗统计
  │     └── 奖励展示
  ├── 商城页
  │     ├── 皮肤商城
  │     └── 道具商城
  └── 个人中心
        ├── 皮肤收藏
        ├── 永久升级
        └── 成就/任务
```

### 8.2 战斗 HUD 布局

```
┌─────────────────────────────────────┐
│ ❤️ 100/100    ⭐ Lv.5    ⏱️ 02:35  │  ← 顶部状态栏
├─────────────────────────────────────┤
│                                     │
│                                     │
│           Canvas 游戏区域            │  ← 主画面（角色+敌人+弹幕）
│                                     │
│                                     │
├─────────────────────────────────────┤
│ ████████░░░░░░░░░░░░  EXP: 45/100  │  ← 经验条
├─────────────────────────────────────┤
│  [🔥]  [❄️]  [⚡]  [🛡️]           │  ← 已获得技能图标（最多显示 6 个）
└─────────────────────────────────────┘
```

### 8.3 升级选择面板

```
┌─────────────────────────────────────┐
│          ⬆️ 等级提升！              │
│                                     │
│  ┌───────────┐ ┌───────────┐ ┌───────────┐
│  │   🔥      │ │   ❄️      │ │   ⚡      │
│  │ 攻击强化  │ │ 冰冻弹    │ │ 连锁闪电  │
│  │ 攻击+20%  │ │ 冻结1.5s  │ │ 20%链式   │
│  │   [选择]  │ │   [选择]  │ │   [选择]  │
│  └───────────┘ └───────────┘ └───────────┘
│                                     │
│           ⏭️ 跳过 (5s)             │
└─────────────────────────────────────┘
```

### 8.4 结算页面

```
┌─────────────────────────────────────┐
│                                     │
│           🎉 胜利！                 │
│                                     │
│      ⭐⭐⭐  三星通关               │
│                                     │
│  ┌─────────────────────────────────┐
│  │  击杀数        156             │
│  │  战斗时长      03:42           │
│  │  造成伤害      125,800         │
│  │  获得金币      320             │
│  │  获得经验      1,200           │
│  └─────────────────────────────────┘
│                                     │
│  获得奖励:                          │
│  [💰 x320] [⭐ x150] [🧪 x3]      │
│                                     │
│  [重玩]    [下一关]    [返回大厅]    │
└─────────────────────────────────────┘
```

---

## 九、技术实现方案

### 9.1 项目结构

```
survivor-game/
├── config/                      # Taro 构建配置
├── src/
│   ├── app.config.ts            # 路由配置
│   ├── app.tsx                  # 入口
│   ├── app.scss                 # 全局样式
│   ├── pages/
│   │   ├── index/               # 首页
│   │   ├── game/                # 战斗页
│   │   ├── result/              # 结算页
│   │   ├── shop/                # 商城
│   │   └── profile/             # 个人中心
│   ├── components/
│   │   ├── Joystick/            # 虚拟摇杆组件
│   │   ├── HUD/                 # 战斗 HUD
│   │   ├── LevelUpPanel/        # 升级选择面板
│   │   ├── SkinCard/            # 皮肤卡片
│   │   └── LootBox/             # 道具箱动画
│   ├── engine/                  # 游戏引擎核心
│   │   ├── GameEngine.ts        # 主引擎（游戏循环+渲染）
│   │   ├── EntityManager.ts     # 实体管理
│   │   ├── PhysicsSystem.ts     # 碰撞检测
│   │   ├── BulletSystem.ts      # 弹幕系统
│   │   ├── SpawnSystem.ts       # 刷新系统
│   │   ├── ObjectPool.ts        # 对象池
│   │   ├── SpatialGrid.ts       # 空间分区
│   │   └── Renderer.ts          # Canvas 渲染器
│   ├── config/                  # 配置数据
│   │   ├── characters.ts        # 角色基础属性
│   │   ├── skins.ts             # 皮肤配置
│   │   ├── enemies.ts           # 敌人配置
│   │   ├── stages.ts            # 关卡配置
│   │   ├── powerups.ts          # 道具配置
│   │   └── skills.ts            # 升级技能配置
│   ├── store/                   # Zustand 状态管理
│   │   ├── playerStore.ts       # 玩家数据（金币/皮肤/升级）
│   │   ├── gameStore.ts         # 战斗状态
│   │   └── uiStore.ts           # UI 状态
│   ├── services/                # API 调用
│   │   ├── api.ts               # 请求封装
│   │   ├── authService.ts       # 登录鉴权
│   │   ├── stageService.ts      # 关卡接口
│   │   ├── skinService.ts       # 皮肤接口
│   │   └── battleService.ts     # 战斗接口
│   ├── utils/                   # 工具函数
│   │   ├── math.ts              # 数学工具
│   │   ├── collision.ts         # 碰撞检测工具
│   │   └── random.ts            # 随机数工具（含种子）
│   └── types/                   # TypeScript 类型
│       ├── game.ts              # 游戏相关类型
│       ├── entity.ts            # 实体类型
│       ├── skin.ts              # 皮肤类型
│       └── api.ts               # API 类型
├── package.json
├── tsconfig.json
└── project.config.json          # 微信小程序配置
```

### 9.2 游戏引擎架构

```typescript
// engine/GameEngine.ts
export class GameEngine {
  private canvas: any;
  private ctx: any;
  private isRunning = false;
  private lastTimestamp = 0;

  // 子系统
  private entityManager: EntityManager;
  private physicsSystem: PhysicsSystem;
  private bulletSystem: BulletSystem;
  private spawnSystem: SpawnSystem;
  private renderer: Renderer;

  // 状态
  private player: Player;
  private enemies: Map<string, Enemy>;
  private bullets: Map<string, Bullet>;
  private lootBoxes: Map<string, LootBox>;

  init(canvas: any) { /* ... */ }
  start() { /* ... */ }
  stop() { /* ... */ }

  private gameLoop(timestamp: number) {
    const dt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;

    this.update(dt);
    this.render();

    requestAnimationFrame((t) => this.gameLoop(t));
  }

  private update(dt: number) {
    this.spawnSystem.update(dt);        // 刷新敌人
    this.entityManager.update(dt);      // 更新位置
    this.bulletSystem.update(dt);       // 更新弹幕
    this.physicsSystem.collide();       // 碰撞检测
    this.checkLootBoxes();              // 道具箱交互
    this.checkWaveComplete();           // 波次完成检测
  }

  private render() {
    this.renderer.clear();
    this.renderer.drawMap();            // 背景地图
    this.renderer.drawLootBoxes();      // 道具箱（含保护层动画）
    this.renderer.drawEnemies();        // 敌人
    this.renderer.drawBullets();        // 弹幕
    this.renderer.drawPlayer();         // 玩家
    this.renderer.drawEffects();        // 特效（伤害数字、爆炸等）
  }
}
```

### 9.3 Canvas 渲染优化

1. **离屏 Canvas 缓存**：地图背景、精灵图预渲染到离屏 Canvas
2. **脏矩形渲染**：仅重绘变化区域（适用于静态背景）
3. **对象池复用**：子弹、伤害数字、特效粒子使用对象池
4. **帧率控制**：目标 30fps，低端设备自动降至 20fps
5. **Canvas 2D 降级**：使用 `wx.createOffscreenCanvas()` 兼容低版本

### 9.4 性能优化策略

| 策略 | 说明 |
|------|------|
| **对象池** | 子弹、敌人、特效粒子复用，减少 GC |
| **空间分区** | 碰撞检测从 O(n²) 降至 O(n) |
| **批量绘制** | 相同类型敌人合并 drawImage 调用 |
| **纹理复用** | 不同皮肤使用同一图集不同区域 |
| **按需加载** | 每章资源按需下载，减少首包大小 |
| **WebGL 降级** | 高端设备可选 WebGL 渲染（需适配） |

### 9.5 资源管理

```
assets/
├── sprites/           # 精灵图
│   ├── characters/    # 角色动画帧
│   ├── enemies/       # 敌人动画帧
│   ├── bullets/       # 子弹图
│   └── effects/       # 特效帧
├── maps/              # 地图背景
│   ├── forest/
│   ├── ruins/
│   └── lab/
├── ui/                # UI 素材
│   ├── icons/
│   ├── panels/
│   └── buttons/
└── atlas/             # 图集配置
    └── sprites.json
```

- 图集使用 TexturePacker 导出 JSON + PNG
- 小程序包内放置核心资源（< 2MB），其余走 CDN 按需加载
- 使用 Taro 的 `Taro.getImageInfo` 预加载图片

---

## 十、开发计划

### 10.1 里程碑划分

| 阶段 | 周期 | 交付物 |
|------|------|--------|
| **M1: 核心原型** | 3 周 | 基础战斗循环（移动+自动射击+敌人刷新+碰撞） |
| **M2: 关卡系统** | 2 周 | 波次系统、Boss 战、关卡选择、结算 |
| **M3: 技能系统** | 2 周 | Roguelike 升级、道具箱、技能效果 |
| **M4: 皮肤系统** | 1 周 | 皮肤解锁、装备、属性加成、商城 |
| **M5: 后端对接** | 2 周 | 用户系统、关卡进度、排行榜、战斗日志 |
| **M6: 内容填充** | 2 周 | 5 章节 × 20 关、敌人配置、皮肤数量 |
| **M7: 优化打磨** | 2 周 | 性能优化、UI 美化、音效、广告接入 |
| **M8: 测试上线** | 1 周 | 全量测试、灰度发布、正式上线 |

**总计：约 15 周**

### 10.2 M1 核心原型详细任务

```
第 1 周：
  □ 项目脚手架搭建（Taro + React + TS + Zustand）
  □ Canvas 2D 渲染框架
  □ 游戏主循环（requestAnimationFrame）
  □ 基础实体系统（位置、速度、生命值）
  □ 虚拟摇杆组件

第 2 周：
  □ 玩家移动控制
  □ 自动射击系统（最近敌人追踪）
  □ 敌人基础 AI（追击玩家）
  □ AABB 碰撞检测
  □ 伤害计算

第 3 周：
  □ 敌人刷新系统（定时+波次）
  □ 基础 HUD（血量、经验条）
  □ 死亡/胜利判定
  □ 基础结算页面
  □ 性能测试（目标：50+ 敌人不掉帧）
```

### 10.3 技术风险与应对

| 风险 | 影响 | 应对方案 |
|------|------|---------|
| Canvas 性能不足 | 敌人多时卡顿 | 对象池 + 空间分区 + 降帧 |
| 小程序包大小超限 | 无法发布 | CDN 按需加载 + 分包 |
| 低端机兼容 | 渲染异常 | 检测设备能力自动降级 |
| 内存泄漏 | 崩溃 | 严格对象池管理 + 页面 onUnload 清理 |
| 网络不稳定 | 数据丢失 | 本地缓存 + 断线重连存档 |

---

## 附录

### A. 关键配置参数

```typescript
// config/gameConfig.ts
export const GAME_CONFIG = {
  // 画布
  CANVAS_WIDTH: 750,
  CANVAS_HEIGHT: 1334,
  DESIGN_WIDTH: 750,
  DESIGN_HEIGHT: 1334,

  // 游戏
  TARGET_FPS: 30,
  MAX_ENEMIES: 80,
  MAX_BULLETS: 200,
  LOOT_BOX_MAX: 5,

  // 升级
  EXP_PER_LEVEL_BASE: 100,
  EXP_GROWTH_RATE: 1.2,

  // 道具箱
  LOOT_BOX_SPAWN_INTERVAL: 15,  // 秒
  LOOT_BOX_SHIELD_HP_BASE: 300,
  LOOT_BOX_SHIELD_LAYERS: 2,

  // 掉落
  DROP_RATE_NORMAL: 0.3,
  DROP_RATE_RARE: 0.15,
  DROP_RATE_EPIC: 0.05,
};
```

### B. gameCode 标识

本项目使用 `gameCode = 'survivor'` 标识所有数据，与现有 `arrow-game`、`color-sort-game`、`sheep-game` 共用同一后端服务和数据库，通过 `gameCode` 字段隔离数据。
