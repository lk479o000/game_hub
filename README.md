# Game Hub

一个游戏合集项目，包含多种经典游戏的实现。

## 项目结构

```
game_hub/
├── game-PC/              # PC端网页游戏
│   ├── src/
│   │   ├── games/        # 游戏实现
│   │   ├── components/   # UI组件
│   │   └── pages/        # 页面
│   └── ...
├── game-WeChat/          # 微信小程序游戏
│   ├── color-sort-game/  # 颜色分类游戏
│   └── sheep-game/       # 羊了个羊游戏
├── game-Douyin/          # 抖音小游戏
│   └── ember-watch/      # 篝火守夜人（3×3 合成守夜塔防）
└── .gitignore
```

## 游戏列表

### PC 端游戏
- 贪吃蛇 (Snake)
- 俄罗斯方块 (Tetris)
- 2048
- 扫雷 (Minesweeper)
- 数独 (Sudoku)
- 五子棋 (Gomoku)
- 连连看 (Match 3)
- 记忆翻牌 (Memory)
- 打地鼠 (Whack-a-mole)
- 乒乓球 (Pong)
- 飞行鸟 (Flappy Bird)
- 打砖块 (Breakout)

### 微信小程序游戏
- 颜色分类游戏 (Color Sort)
- 羊了个羊 (Sheep Game)

### 抖音小游戏
- 篝火守夜人 (Ember Watch)：竖屏 3×3 合成守夜塔防，六波夜袭，程序化绘制美术

## 开发

### PC 端

```bash
cd game-PC
npm install
npm run dev
```

### 微信小程序

使用微信开发者工具打开对应项目文件夹。

### 抖音小游戏

使用抖音开发者工具以「小游戏」项目导入 `game-Douyin/ember-watch`（详见该目录 README）。本地浏览器预览：

```bash
cd game-Douyin/ember-watch
python3 -m http.server 8123
# http://127.0.0.1:8123/preview/index.html
```

## 技术栈

- **PC端**: React + TypeScript + Vite + TailwindCSS
- **小程序**: TypeScript + SCSS + Taro

## 许可证

MIT License
