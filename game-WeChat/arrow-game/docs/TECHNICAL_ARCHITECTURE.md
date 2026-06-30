# 箭头解谜 - 技术架构文档

## 1. 技术选型

| 技术 | 选择 | 理由 |
|------|------|------|
| 跨端框架 | **Taro 4.1.9** | 微信小程序官方推荐，React 语法，生态成熟 |
| UI 框架 | **React 18** | 组件化开发，Hooks 简洁 |
| 样式方案 | **SCSS Modules** | 作用域隔离，750rpx 适配 |
| 状态管理 | **Zustand 4** | 轻量、简洁，适合游戏状态 |
| 构建工具 | **Webpack 5** (Taro 内置) | 小程序构建优化 |

---

## 2. 项目结构

```
arrow-game/
├── config/                        # Taro 构建配置
│   ├── index.ts                   # 主配置
│   ├── dev.ts                     # 开发环境
│   └── prod.ts                    # 生产环境
├── src/
│   ├── components/                # 通用组件
│   │   ├── GameBoard/             # 游戏棋盘
│   │   │   ├── index.tsx          # 网格渲染、滑出动画
│   │   │   └── index.module.scss
│   │   └── ArrowCell/             # 单个箭头
│   │       ├── index.tsx          # 方向图标、可移动提示、点击
│   │       └── index.module.scss
│   ├── pages/                     # 页面
│   │   ├── index/                 # 首页 - 关卡选择
│   │   ├── game/                  # 游戏页 - 主玩法
│   │   └── result/                # 结果页 - 胜负展示
│   ├── store/
│   │   └── gameStore.ts           # Zustand 游戏状态管理
│   ├── styles/
│   │   ├── theme.scss             # 主题色（紫靛神秘风）
│   │   ├── variables.scss         # SCSS 变量 & Mixin
│   │   └── compat.scss            # 兼容性样式
│   ├── utils/
│   │   ├── gameLogic.ts           # 核心逻辑（滑出判定、卡住检测）
│   │   └── levelConfig.ts         # 关卡配置 & 布局
│   ├── app.config.ts              # 小程序全局配置
│   ├── app.scss                   # 全局样式
│   └── app.tsx                    # 应用入口
├── types/
│   └── global.d.ts                # 全局类型声明
├── docs/                          # 项目文档
├── package.json
├── project.config.json            # 微信小程序项目配置
└── tsconfig.json
```

---

## 3. 架构设计

### 3.1 整体架构
```
┌──────────────────────────────────────┐
│           微信小程序运行时             │
├──────────────────────────────────────┤
│           Taro Framework             │
│  ┌──────────┐  ┌──────────────────┐ │
│  │  Pages    │  │   Components     │ │
│  │ index     │  │ GameBoard        │ │
│  │ game      │  │ ArrowCell        │ │
│  │ result    │  │                  │ │
│  └─────┬────┘  └────────┬─────────┘ │
│        └────────┬───────┘            │
│            ┌────┴─────┐              │
│            │  Store   │              │
│            │(Zustand) │              │
│            └────┬─────┘              │
│                 │                     │
│  ┌──────────────┴──────────────────┐ │
│  │         Game Logic              │ │
│  │  canExit │ checkWin │ isStuck   │ │
│  │  removeArrow │ cloneGrid        │ │
│  └─────────────────────────────────┘ │
│                 │                     │
│  ┌──────────────┴──────────────────┐ │
│  │         Level Config            │ │
│  │  LEVELS │ Grid │ 常量           │ │
│  └─────────────────────────────────┘ │
└──────────────────────────────────────┘
```

### 3.2 核心数据流
```
用户点击箭头
    │
    ▼
GameBoard.onCellTap(row, col)
    │
    ▼
gameStore.fireArrow(row, col)
    │
    ├── canExit? → 否: 忽略（箭头不动）
    │
    └── 是: 保存撤销记录 → 移除箭头
             ├── checkWin? → won
             ├── isStuck? → stuck
             └── 否 → playing
```

---

## 4. 状态管理

```typescript
interface GameState {
  currentLevel: number;
  grid: Grid;                    // 网格布局
  arrowsRemaining: number;       // 剩余箭头数
  moves: number;                 // 步数
  gameStatus: 'idle' | 'playing' | 'won' | 'stuck';
  undoStack: Grid[];             // 撤销历史
  lastFired: FiredArrow | null;  // 动画触发

  startGame: (level: number) => void;
  fireArrow: (row: number, col: number) => void;
  undoMove: () => void;
  resetGame: () => void;
  clearLastFired: () => void;
}
```

---

## 5. 样式系统

### 5.1 主题色
```scss
$color-primary: #7C4DFF;       // 紫靛主色
$color-primary-light: #B388FF;
$color-primary-dark: #651FFF;
$color-bg-page: #F3E5F5;       // 淡紫背景
$color-text-primary: #311B92;  // 深紫文字
```

### 5.2 设计规范
- 设计稿宽度：750rpx
- 8rpx 网格系统
- 圆角：4/8/12/16/20rpx
- 按钮高度：64/80/96rpx
- 字号：22-40rpx

---

## 6. 性能优化

- **React.memo**: ArrowCell、GameBoard 纯组件缓存
- **useMemo**: 适用于网格尺寸计算
- **CSS 动画**: 使用 CSS keyframes 实现滑出动画，避免 JS 动画
- **按需渲染**: 仅渲染非空格子
- **包体积**: 无第三方 UI 库依赖，纯手写组件
