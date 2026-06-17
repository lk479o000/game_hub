## 1. 架构设计

```mermaid
flowchart TB
    subgraph Frontend["前端应用 (React + Vite)"]
        Pages["页面层: Home / GameDetail / Play / Leaderboard"]
        Components["组件层: GameCard / GameContainer / NavBar / ScoreBoard"]
        Store["状态层: Zustand (gameStore / scoreStore / themeStore)"]
        Engine["引擎层: GameBase / CanvasGame / DOMGame / InputManager / SoundManager"]
        Games["游戏层: Snake / 2048 / Minesweeper / Sudoku / Match3 / Memory / Flappy / Breakout / Tetris / Gomoku / Pong / Whack"]
    end

    subgraph Storage["存储层"]
        LS["localStorage: 排行榜/收藏/偏好"]
        SW["Service Worker: PWA离线缓存"]
    end

    Pages --> Components
    Components --> Store
    Components --> Engine
    Engine --> Games
    Store --> LS
    Frontend --> SW
```

## 2. 技术说明
- 前端: React@19 + TypeScript + Tailwind CSS@4 + Zustand + React Router@7
- 构建工具: Vite@6
- 初始化工具: vite-init (react-ts 模板)
- 后端: 无（纯前端项目）
- 数据库: 无（localStorage 存储）
- 游戏渲染: 原生 Canvas 2D + React DOM，不使用重型游戏引擎
- 图标: lucide-react

## 3. 路由定义
| 路由 | 用途 |
|------|------|
| / | 首页游戏大厅 |
| /game/:id | 游戏详情页 |
| /play/:id | 游戏运行页 |
| /leaderboard | 排行榜页 |

## 4. 游戏引擎架构

### 4.1 核心接口
```typescript
interface GameConfig {
  id: string;
  name: string;
  category: 'puzzle' | 'casual' | 'action' | 'strategy';
  thumbnail: string;
  description: string;
  controls: string;
}

abstract class GameBase {
  abstract init(container: HTMLElement): void;
  abstract start(): void;
  abstract pause(): void;
  abstract resume(): void;
  abstract destroy(): void;
  abstract getScore(): number;
  onGameOver(callback: (score: number) => void): void;
}
```

### 4.2 游戏加载
每个游戏独立 chunk，按需懒加载：
```typescript
const gameRegistry: Record<string, () => Promise<GameBase>> = {
  'snake': () => import('../games/snake').then(m => new m.SnakeGame()),
  '2048': () => import('../games/2048').then(m => new m.Game2048()),
  // ...
};
```

## 5. 状态管理
```typescript
// 游戏状态
interface GameStore {
  currentGame: string | null;
  isPlaying: boolean;
  startGame: (id: string) => void;
  stopGame: () => void;
}

// 分数状态
interface ScoreStore {
  scores: Record<string, number[]>;
  addScore: (gameId: string, score: number) => void;
  getHighScore: (gameId: string) => number;
}

// 主题状态
interface ThemeStore {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
}
```
