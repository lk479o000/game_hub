# 颜色分类 - 技术架构文档

## 1. 技术选型

| 技术 | 选择 | 理由 |
|------|------|------|
| 跨端框架 | Taro 4.1.9 | 微信小程序官方推荐 |
| UI 框架 | React 18 | 组件化 + Hooks |
| 样式 | SCSS Modules | 作用域隔离，750rpx适配 |
| 状态管理 | Zustand 4 | 轻量，适合游戏状态 |

## 2. 项目结构

```
color-sort-game/
├── src/
│   ├── components/
│   │   ├── TubeView/          # 试管组件（液体渲染、选中状态）
│   │   └── GameBoard/         # 棋盘组件（试管排列）
│   ├── pages/
│   │   ├── index/             # 首页 - 关卡选择
│   │   ├── game/              # 游戏页 - 主玩法
│   │   └── result/            # 结果页
│   ├── store/
│   │   └── gameStore.ts       # Zustand 状态管理
│   ├── utils/
│   │   ├── gameLogic.ts       # 核心逻辑
│   │   └── levelConfig.ts     # 关卡配置
│   └── styles/
│       ├── theme.scss         # 蓝绿主题色
│       └── variables.scss     # SCSS 变量
├── docs/
└── config/
```

## 3. 核心数据流

```
用户点击试管
    │
    ▼
gameStore.tapTube(tubeIndex)
    │
    ├── 未选中 → 选中当前试管（空管不可选）
    │
    ├── 点击同一试管 → 取消选中
    │
    └── 已选中其他试管 → 尝试倒入
         ├── canPour? → 执行 pour → checkWin/hasValidMove
         └── 不可倒入 → 切换选中/取消
```

## 4. 核心算法

### 棋盘生成
1. 创建颜色池：每种颜色 × tubeCapacity 个
2. Fisher-Yates 洗牌
3. 分配到试管 + 添加2个空试管

### 倒入判定
- 源试管非空
- 目标试管未满
- 目标为空 或 顶部颜色相同
- 不允许将已完整同色试管倒入空试管

### 胜利判定
所有试管要么为空，要么已完整（全部同色且满）

### 卡住判定
遍历所有试管对，检查是否存在合法倒入操作
