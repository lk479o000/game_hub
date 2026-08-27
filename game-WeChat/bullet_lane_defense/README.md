# 弹道通道防御 (Bullet Lane Defense)

> 微信小游戏 · 竖版自动射击 + 塔防放置 + 肉鸽成长

## 游戏简介

一款融合自动射击、塔防放置和肉鸽成长元素的休闲小游戏。玩家操控防御角色，通过拖动调整火力方向，利用倍增屏障翻倍子弹，征服差异化的双通道道具系统。

### 核心玩法

- **三通道布局**：左侧道具通道(20%) + 中央敌人通道(60%) + 右侧道具通道(20%)
- **子弹倍增**：子弹穿过×2/×3屏障后分裂翻倍
- **差异化双通道**：左侧高收益高成本 vs 右侧低收益快节奏
- **隐藏上限道具**：移动道具仅显示击打需求，击满后才揭示真实增益

## 技术架构

- **引擎**：Cocos Creator 3.8+
- **语言**：TypeScript
- **平台**：微信小游戏 / H5
- **存储**：微信 Storage API

## 项目结构

```
assets/
├── scripts/
│   ├── config/          # 游戏配置数据
│   │   ├── GameConfig.ts        # 全局常量
│   │   ├── LevelData.ts         # 8关难度配置
│   │   ├── EnemyData.ts         # 敌人类型数据
│   │   ├── StaticItemConfig.ts  # 静态道具增益池
│   │   └── MovingItemConfig.ts  # 移动道具配置
│   ├── core/            # 核心系统
│   │   ├── EventBus.ts          # 事件总线
│   │   ├── GameManager.ts       # 游戏管理器
│   │   ├── LevelManager.ts      # 关卡管理器
│   │   ├── AudioManager.ts      # 音频管理器
│   │   └── ObjectPool.ts        # 对象池
│   ├── entity/          # 游戏实体组件
│   │   ├── PlayerController.ts  # 角色控制
│   │   ├── BulletManager.ts     # 子弹管理
│   │   ├── EnemyManager.ts      # 敌人管理
│   │   ├── ItemManager.ts       # 静态道具管理
│   │   ├── BarrierManager.ts    # 倍增屏障
│   │   └── MovingItem.ts        # 移动道具
│   ├── scene/           # 场景管理
│   │   └── BattleScene.ts       # 战斗场景协调器
│   ├── system/          # 游戏系统
│   │   └── WaveManager.ts       # 波次调度
│   └── ui/              # UI组件
│       ├── HUD.ts               # 战斗HUD
│       ├── DamageNumber.ts      # 飘字伤害
│       ├── MenuScene.ts         # 主菜单
│       ├── LevelSelectScene.ts  # 关卡选择
│       └── ResultUI.ts          # 结算界面
└── scenes/              # Cocos Creator场景文件
    ├── MenuScene.scene
    ├── LevelSelectScene.scene
    └── BattleScene.scene
```

## 开发指南

### 环境准备

1. 安装 [Cocos Creator 3.8+](https://www.cocos.com/creator)
2. 用 Cocos Creator 打开本项目目录
3. 在编辑器中创建场景文件并配置节点层级

### 场景搭建

在 Cocos Creator 编辑器中创建3个场景：

1. **MenuScene** - 挂载 `MenuScene.ts` 组件到根节点
2. **LevelSelectScene** - 挂载 `LevelSelectScene.ts` 组件到根节点
3. **BattleScene** - 挂载 `BattleScene.ts` 组件到根节点，该组件会自动创建所有子系统

### BattleScene 节点层级

```
BattleScene (挂载 BattleScene.ts)
├── Canvas
│   ├── Background
│   ├── LeftLaneZone
│   ├── CenterLaneZone
│   ├── RightLaneZone
│   ├── CollisionLine
│   ├── BarrierManager (挂载 BarrierManager.ts)
│   │   ├── LeftBarrier
│   │   └── RightBarrier
│   ├── EnemyManager (挂载 EnemyManager.ts)
│   ├── ItemManager (挂载 ItemManager.ts)
│   │   ├── LeftContainer
│   │   └── RightContainer
│   ├── BulletManager (挂载 BulletManager.ts)
│   ├── PlayerNode (挂载 PlayerController.ts)
│   │   └── BulletSpawnPoint
│   ├── WaveManager (挂载 WaveManager.ts)
│   ├── MovingItemContainer
│   ├── HUD (挂载 HUD.ts)
│   ├── DamageNumber (挂载 DamageNumber.ts)
│   └── ResultUI (挂载 ResultUI.ts)
```

### 微信小游戏构建

1. 在 Cocos Creator 中选择 **项目 → 构建发布**
2. 平台选择 **微信小游戏**
3. 填写 AppID（在微信公众平台注册获取）
4. 构建后用微信开发者工具预览

## 设计文档

详见 [游戏设计文档](docs/游戏设计文档.md)

## 许可证

MIT
