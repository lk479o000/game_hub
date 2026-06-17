# 羊了个羊 - 技术架构文档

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
sheep-game/
├── config/                        # Taro 构建配置
│   ├── index.ts                   # 主配置
│   ├── dev.ts                     # 开发环境
│   └── prod.ts                    # 生产环境
├── src/
│   ├── components/                # 通用组件
│   │   ├── GameBoard/             # 游戏棋盘
│   │   │   ├── index.tsx          # 分层渲染、排序
│   │   │   └── index.module.scss
│   │   ├── GameItem/              # 单个道具
│   │   │   ├── index.tsx          # emoji渲染、遮挡判定、点击
│   │   │   └── index.module.scss
│   │   └── SlotBar/               # 底部槽位栏
│   │       ├── index.tsx          # 7格槽位、三消动画
│   │       └── index.module.scss
│   ├── pages/                     # 页面
│   │   ├── index/                 # 首页 - 关卡选择
│   │   ├── game/                  # 游戏页 - 主玩法
│   │   └── result/                # 结果页 - 胜负展示
│   ├── store/
│   │   └── gameStore.ts           # Zustand 游戏状态管理
│   ├── styles/
│   │   ├── theme.scss             # 主题色（暖橙可爱风）
│   │   ├── variables.scss         # SCSS 变量 & Mixin
│   │   └── compat.scss            # 兼容性样式
│   ├── utils/
│   │   ├── gameLogic.ts           # 核心逻辑
│   │   └── levelConfig.ts         # 关卡配置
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
│  │ game      │  │ GameItem         │ │
│  │ result    │  │ SlotBar          │ │
│  └─────┬────┘  └────────┬─────────┘ │
│        └────────┬───────┘            │
│            ┌────┴─────┐              │
│            │  Store   │              │
│            │(Zustand) │              │
│            └────┬─────┘              │
│                 │                     │
│  ┌──────────────┴──────────────────┐ │
│  │         Game Logic              │ │
│  │  generateBoard │ isBlocked      │ │
│  │  addToSlots    │ checkWin       │ │
│  │  shuffleItems  │ getDimensions  │ │
│  └─────────────────────────────────┘ │
│                 │                     │
│  ┌──────────────┴──────────────────┐ │
│  │         Level Config            │ │
│  │  LEVELS │ ITEM_TYPES │ 常量     │ │
│  └─────────────────────────────────┘ │
└──────────────────────────────────────┘
```

### 3.2 核心数据流

```
用户点击道具
    │
    ▼
GameItem.onTap(itemId)
    │
    ▼
gameStore.tapItem(itemId)
    │
    ├── isBlocked? → 忽略
    │
    ├── 槽位中同类型 ≥ 2?
    │   └── 是 → 凑齐3个，移除同类型
    │            └── checkWin? → won/playing
    │
    └── 否 → 加入槽位
             └── 槽位满7个且无法消除? → lost
```

### 3.3 棋盘生成算法

```
1. 根据关卡配置确定道具种类数和组数
2. 创建类型池（每种类型 × groupsPerType × 3）
3. Fisher-Yates 洗牌
4. 逐层放置道具:
   - 每层网格尺寸递减
   - 奇数层偏移半格（交错堆叠）
   - 随机选择位置放置
   - 底层多、顶层少
5. 返回 BoardItem[]
```

### 3.4 遮挡判定算法

```
对道具A，检查是否存在道具B满足:
1. B.layer > A.layer (B在A上方)
2. B 未被移除
3. A和B的矩形区域有交集

交集判定:
  A.right > B.left && A.left < B.right
  && A.bottom > B.top && A.top < B.bottom
```

---

## 4. 状态管理

```typescript
interface GameState {
  currentLevel: number;          // 当前关卡
  items: BoardItem[];            // 棋盘道具
  slots: SlotItem[];             // 槽位栏
  gameStatus: 'idle' | 'playing' | 'won' | 'lost';
  score: number;                 // 分数
  moves: number;                 // 步数
  shuffleCount: number;          // 剩余洗牌次数
  undoCount: number;             // 剩余撤回次数

  startGame: (level: number) => void;
  tapItem: (itemId: number) => void;
  resetGame: () => void;
  shuffleBoard: () => void;
  undoMove: () => void;
}
```

---

## 5. 样式系统

### 5.1 主题色
```scss
$color-primary: #FF6E40;       // 暖橙主色
$color-primary-light: #FF8A65;
$color-primary-dark: #E64A19;
$color-bg-page: #FFF8E1;       // 暖黄背景
$color-text-primary: #5D4037;  // 深棕文字
```

### 5.2 设计规范
- 设计稿宽度：750rpx
- 8rpx 网格系统
- 圆角：4/8/12/16/20rpx
- 按钮高度：64/80/96rpx
- 字号：22-40rpx

---

## 6. 性能优化

- **React.memo**: GameItem、SlotBar 纯组件缓存
- **useMemo**: 棋盘尺寸、排序计算缓存
- **按需渲染**: 仅渲染未移除的道具
- **CSS 动画**: 使用 CSS transition/animation 替代 JS 动画
- **包体积**: 无第三方 UI 库依赖，纯手写组件
