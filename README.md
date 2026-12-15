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
├── game-Douyin/          # 抖音小游戏（长坂护幼 / changban-huyou）
└── .gitignore
```

## 设计知识库

[design/knowledge-base](design/knowledge-base/README.md) 沉淀抖音竖屏小游戏的机制结论：36 张机制卡、3 套立项模板（汉字合成塔防 / 动作护送 / 巡逻符印守城）、选择索引与文档生成清单，证据来自 `game-Douyin` 三款切片。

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

- 抖音小游戏：烽火·赤壁（三国汉字合成塔防，位于 `game-Douyin/beacon-merge-defense`）

## 开发

### PC 端

```bash
cd game-PC
npm install
npm run dev
```

### 微信小程序

使用微信开发者工具打开对应项目文件夹。

## 技术栈

- **PC端**: React + TypeScript + Vite + TailwindCSS
- **小程序**: TypeScript + SCSS + Taro

## 许可证

MIT License
