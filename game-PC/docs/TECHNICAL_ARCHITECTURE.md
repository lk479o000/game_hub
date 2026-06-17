# Game Hub PC Web - 技术架构文档

## 1. 技术选型

### 1.1 前端框架
| 技术 | 选择 | 理由 |
|------|------|------|
| 构建工具 | **Vite 6** | 极速 HMR，原生 ESM，零配置开箱即用 |
| UI 框架 | **React 18** | 组件化开发，生态丰富，游戏容器管理方便 |
| 样式方案 | **Tailwind CSS 3** | 原子化 CSS，快速构建响应式界面 |
| 状态管理 | **Zustand 5** | 轻量、简洁，适合游戏状态管理 |
| 路由 | **React Router 7** | 声明式路由，懒加载支持 |
| 动画 | **Framer Motion** | 流畅的页面过渡和微交互动画 |

### 1.2 游戏引擎
| 游戏类型 | 渲染方案 | 理由 |
|----------|----------|------|
| DOM 游戏（2048、扫雷、数独等） | React + CSS | DOM 操作更直观，样式灵活 |
| Canvas 2D 游戏（贪吃蛇、打砖块等） | 原生 Canvas API | 性能足够，无需引入重型引擎 |
| 物理游戏（跳一跳、弹球等） | Canvas + 简易物理 | 自实现轻量物理，避免依赖 |

> **不使用 Phaser/PixiJS 等游戏引擎**：我们的游戏都是轻量级的，原生 Canvas + React 完全胜任，避免引入不必要的依赖和包体积。

### 1.3 数据存储
| 存储 | 方案 | 用途 |
|------|------|------|
| 本地存储 | localStorage | 排行榜、游戏记录、用户偏好 |
| 会话存储 | sessionStorage | 临时游戏状态 |
| 离线缓存 | Service Worker (PWA) | 核心资源离线可用 |

### 1.4 部署方案
| 方案 | 选择 | 理由 |
|------|------|------|
| 托管 | **Vercel** | 免费、全球 CDN、自动部署 |
| 域名 | 自定义域名 | 品牌化 |
| CI/CD | GitHub Actions | 自动构建、测试、部署 |

---

## 2. 项目结构

```
game-PC/
├── .trae/
│   └── documents/                # Trae 文档配置
├── docs/                         # 项目文档
├── public/                       # 静态资源
├── src/
│   ├── components/               # 通用组件
│   │   ├── CategoryFilter.tsx    # 分类筛选
│   │   ├── GameCard.tsx          # 游戏卡片
│   │   ├── GameContainer.tsx     # 游戏运行容器
│   │   ├── NavBar.tsx            # 导航栏
│   │   ├── ScoreBoard.tsx        # 分数面板
│   │   └── SearchBar.tsx         # 搜索栏
│   ├── games/                    # 游戏实现（核心）
│   │   ├── types.ts              # 游戏接口定义
│   │   ├── registry.ts           # 游戏配置注册表
│   │   ├── index.ts              # 动态加载器 + 占位游戏
│   │   ├── snake.ts              # 贪吃蛇
│   │   ├── g2048.ts              # 2048
│   │   ├── minesweeper.ts        # 扫雷
│   │   ├── sudoku.ts             # 数独
│   │   ├── match3.ts             # 消消乐
│   │   ├── memory.ts             # 记忆翻牌
│   │   ├── flappy.ts             # Flappy Bird
│   │   ├── breakout.ts           # 打砖块
│   │   ├── tetris.ts             # 俄罗斯方块
│   │   ├── gomoku.ts             # 五子棋
│   │   ├── pong.ts               # 弹球对战
│   │   └── whack.ts              # 打地鼠
│   ├── lib/                      # 工具函数
│   │   └── utils.ts              # 通用工具
│   ├── pages/                    # 页面组件
│   │   ├── Home.tsx              # 首页（游戏大厅）
│   │   ├── GameDetail.tsx        # 游戏详情页
│   │   ├── Leaderboard.tsx       # 排行榜
│   │   └── Play.tsx              # 游戏运行页
│   ├── store/                    # 状态管理
│   │   ├── gameStore.ts          # 游戏状态
│   │   ├── scoreStore.ts         # 分数/排行
│   │   └── themeStore.ts         # 主题状态
│   ├── App.tsx                   # 应用入口
│   ├── index.css                 # 全局样式
│   ├── main.tsx                  # 入口文件
│   └── vite-env.d.ts             # Vite 类型声明
├── package.json
├── vite.config.ts
├── tailwind.config.js
└── tsconfig.json
```

---

## 3. 架构设计

### 3.1 整体架构图

```
┌─────────────────────────────────────────────┐
│                  Browser                     │
├─────────────────────────────────────────────┤
│              React Application               │
│  ┌─────────┐ ┌──────────┐ ┌──────────────┐ │
│  │  Pages   │ │Components│ │   Hooks      │ │
│  └────┬────┘ └────┬─────┘ └──────┬───────┘ │
│       └──────────┬─┴──────────────┘         │
│            ┌─────┴──────┐                   │
│            │   Store    │                   │
│            │ (Zustand)  │                   │
│            └─────┬──────┘                   │
│                  │                           │
│  ┌───────────────┴───────────────────────┐  │
│  │          Game Engine Layer            │  │
│  │  ┌──────────┐ ┌────────┐ ┌────────┐  │  │
│  │  │GameBase  │ │Input   │ │Sound   │  │  │
│  │  │(Lifecycle│ │Manager │ │Manager │  │  │
│  │  │ Control) │ │(K/M/T) │ │(SFX)   │  │  │
│  │  └────┬─────┘ └────────┘ └────────┘  │  │
│  │       │                                │  │
│  │  ┌────┴─────────────────────────────┐  │  │
│  │  │     Individual Games             │  │  │
│  │  │  Snake | 2048 | Minesweeper ...  │  │  │
│  │  └──────────────────────────────────┘  │  │
│  └───────────────────────────────────────┘  │
│                  │                           │
│  ┌───────────────┴───────────────────────┐  │
│  │          Storage Layer                │  │
│  │  localStorage │ ServiceWorker │ PWA   │  │
│  └───────────────────────────────────────┘  │
└─────────────────────────────────────────────┘
```

### 3.2 游戏引擎层设计

#### GameBase 抽象基类
```typescript
interface GameConfig {
  id: string;
  name: string;
  category: 'puzzle' | 'casual' | 'action' | 'strategy';
  thumbnail: string;
  description: string;
  controls: string;          // 操作说明
  maxPlayers?: number;
  hasAi?: boolean;
}

interface GameState {
  score: number;
  level: number;
  isPlaying: boolean;
  isPaused: boolean;
  isGameOver: boolean;
  highScore: number;
}

abstract class GameBase {
  protected container: HTMLElement;
  protected state: GameState;
  protected config: GameConfig;
  protected animFrameId: number | null;

  // 生命周期
  abstract init(container: HTMLElement, options?: Partial<GameConfig>): void;
  abstract start(): void;
  abstract pause(): void;
  abstract resume(): void;
  abstract destroy(): void;

  // 游戏循环
  protected abstract update(deltaTime: number): void;
  protected abstract render(): void;

  // 公共方法
  getScore(): number;
  getState(): GameState;
  onGameOver(callback: (score: number) => void): void;

  // 游戏循环控制
  protected gameLoop(timestamp: number): void;
  protected startLoop(): void;
  protected stopLoop(): void;
}
```

#### Canvas 游戏子类
```typescript
abstract class CanvasGame extends GameBase {
  protected canvas: HTMLCanvasElement;
  protected ctx: CanvasRenderingContext2D;
  protected inputManager: InputManager;

  init(container: HTMLElement): void {
    // 创建 Canvas，设置尺寸，初始化输入
  }

  protected render(): void {
    // 清屏 + 绘制
  }
}
```

#### DOM 游戏子类
```typescript
abstract class DOMGame extends GameBase {
  protected root: HTMLElement;

  init(container: HTMLElement): void {
    // 创建 DOM 结构
  }

  protected render(): void {
    // 更新 DOM 状态
  }
}
```

### 3.3 输入管理器
```typescript
class InputManager {
  // 键盘
  onKeyDown(key: string, callback: () => void): void;
  onKeyUp(key: string, callback: () => void): void;

  // 触摸
  onTouchStart(callback: (x: number, y: number) => void): void;
  onTouchMove(callback: (x: number, y: number) => void): void;
  onTouchEnd(callback: () => void): void;

  // 滑动手势
  onSwipe(direction: 'up'|'down'|'left'|'right', callback: () => void): void;

  // 鼠标
  onClick(callback: (x: number, y: number) => void): void;

  // 清理
  destroy(): void;
}
```

### 3.4 游戏加载策略

采用**按需加载（Lazy Loading）**策略，每个游戏独立打包为 chunk：

```typescript
// 游戏注册表
const gameRegistry: Record<string, () => Promise<GameBase>> = {
  'snake': () => import('../games/snake').then(m => new m.SnakeGame()),
  '2048': () => import('../games/2048').then(m => new m.Game2048()),
  'minesweeper': () => import('../games/minesweeper').then(m => new m.MinesweeperGame()),
  // ...
};
```

只有用户点击"开始游戏"时才加载对应游戏代码，首屏不加载任何游戏逻辑。

---

## 4. 性能优化策略

### 4.1 加载优化
- **代码分割**：每个游戏独立 chunk，按需加载
- **资源预加载**：首页预加载前3个热门游戏的缩略图
- **图片优化**：WebP 格式，懒加载
- **字体优化**：系统字体栈，避免自定义字体加载
- **Gzip/Brotli**：Vercel 默认开启

### 4.2 运行时优化
- **requestAnimationFrame**：所有 Canvas 游戏使用 rAF 驱动
- **对象池**：频繁创建销毁的对象使用对象池（子弹、粒子等）
- **离屏 Canvas**：复杂背景使用离屏 Canvas 缓存
- **事件委托**：DOM 游戏使用事件委托减少监听器
- **React.memo/useMemo**：避免不必要的重渲染

### 4.3 包体积控制
| 依赖 | 预估大小 (gzip) |
|------|-----------------|
| React + ReactDOM | ~45KB |
| React Router | ~12KB |
| Zustand | ~2KB |
| Tailwind (purged) | ~15KB |
| Framer Motion | ~30KB |
| 游戏引擎公共层 | ~8KB |
| 单个游戏 (平均) | ~5-15KB |
| **首屏总大小** | **< 120KB** |

---

## 5. 主题系统

```typescript
// 主题定义
const themes = {
  light: {
    bg: '#f8fafc',
    card: '#ffffff',
    text: '#1e293b',
    accent: '#6366f1',     // Indigo
    success: '#22c55e',
    warning: '#f59e0b',
    danger: '#ef4444',
  },
  dark: {
    bg: '#0f172a',
    card: '#1e293b',
    text: '#f1f5f9',
    accent: '#818cf8',
    success: '#4ade80',
    warning: '#fbbf24',
    danger: '#f87171',
  }
};
```

游戏内部颜色也跟随主题变化，通过 CSS 变量注入。

---

## 6. PWA 配置

```json
{
  "name": "Game Hub",
  "short_name": "GameHub",
  "description": "即开即玩的网页游戏中心",
  "start_url": "/",
  "display": "standalone",
  "background_color": "#0f172a",
  "theme_color": "#6366f1",
  "icons": [
    { "src": "/icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "/icons/icon-512.png", "sizes": "512x512", "type": "image/png" }
  ]
}
```

Service Worker 策略：
- **App Shell**：Cache First，缓存 HTML/CSS/JS
- **游戏资源**：Cache First + 后台更新
- **音效**：Cache First
- **图片**：Cache First + 过期清理

---

## 7. 测试策略

| 测试类型 | 工具 | 覆盖范围 |
|----------|------|----------|
| 单元测试 | Vitest | 游戏逻辑、工具函数 |
| 组件测试 | React Testing Library | UI 组件 |
| E2E 测试 | Playwright | 核心用户流程 |
| 性能测试 | Lighthouse CI | 性能指标回归 |
| 视觉回归 | Chromatic (可选) | UI 一致性 |

---

## 8. 安全考虑

- **XSS 防护**：React 默认转义，游戏容器使用 iframe sandbox 隔离
- **CSP 策略**：限制脚本来源
- **输入校验**：排行榜数据校验，防止篡改
- **无外部 API 调用**：纯前端，无数据泄露风险
