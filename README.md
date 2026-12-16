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
│   ├── beacon-merge-defense/  # 烽火·赤壁（汉字合成塔防）
│   ├── changban-huyou/        # 长坂护幼（动作护送）
│   ├── ember-watch/           # 篝火守夜人（巡逻符印守城）
│   ├── slap-storm/            # 巴掌风暴（放置拍打）
│   └── ink-three-lanes/       # 墨守三路（三路塔防射击）
└── .gitignore
```

## 设计知识库

[design/knowledge-base](design/knowledge-base/README.md) 沉淀抖音竖屏小游戏的机制结论：72 张机制卡、7 套立项模板（汉字合成塔防 / 动作护送 / 巡逻符印守城 / Roguelite 自动割草 / 背包构筑 / 放置经营 / 卡牌构筑）、选择索引与文档生成清单。证据分两层：`game-Douyin` 三款切片的实测，以及 15 款商业/独立作品的公开资料对照（无实测的卡标为实验性）。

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
- 烽火·赤壁 (Beacon Merge Defense)：三国汉字合成塔防，位于 `game-Douyin/beacon-merge-defense`
- 长坂护幼 (Changban Huyou)：竖屏动作护送，位于 `game-Douyin/changban-huyou`
- 篝火守夜人 (Ember Watch)：竖屏 3×3 合成守夜塔防，六波夜袭，程序化绘制美术，位于 `game-Douyin/ember-watch`
- 巴掌风暴 (Palm Storm)：竖屏放置拍打，小人刷新、巴巴掌落下拍成金币，五条升级线、连击/暴击/离线收益，透视地台 + Canvas 程序化美术，位于 `game-Douyin/slap-storm`
- 墨临城下 (Ink Siege)：水墨多人夺城，地图中间具名城池、2~5 势力同场，城池产兵、人口占城与 a~d 升级、圈选下令，12 张 I/II/III 分级卡牌与看广告得卡，10 关 AI 同权限，位于 `game-Douyin/ink-siege`
- 墨守三路 (Ink Three Lanes)：竖屏三路塔防射击，英雄底部横滑自动开火，中路守怪、两侧抢增益；30 关 / 6 章、Boss 后三选一奇遇、铜钱修炼存档、三套严格同尺寸国风皮肤、Web Audio 合成音效、双 Mock/真实激励视频位，位于 `game-Douyin/ink-three-lanes`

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

使用抖音开发者工具以「小游戏」项目导入对应目录（详见各目录 README）。本地浏览器预览：

```bash
# 烽火·赤壁
cd game-Douyin/beacon-merge-defense
python3 -m http.server 5173

# 长坂护幼
cd game-Douyin/changban-huyou
python3 -m http.server 8090

# 篝火守夜人
cd game-Douyin/ember-watch
python3 -m http.server 8123
# http://127.0.0.1:8123/preview/index.html

# 巴掌风暴
cd game-Douyin/slap-storm
python3 -m http.server 8136
# http://127.0.0.1:8136/index.html

# 墨临城下
cd game-Douyin/ink-siege
python3 -m http.server 8158
# http://127.0.0.1:8158/index.html
```

## 技术栈

- **PC端**: React + TypeScript + Vite + TailwindCSS
- **小程序**: TypeScript + SCSS + Taro

## 许可证

MIT License
