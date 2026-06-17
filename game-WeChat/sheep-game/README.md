# 羊了个羊 - 微信小程序

> 堆叠三消游戏，点击相同道具三个即可消除，消除全部道具即可过关！

## 技术栈

- **框架**: Taro 4.1.9 + React 18 + TypeScript
- **样式**: SCSS Modules (750rpx 设计稿)
- **状态管理**: Zustand 4
- **目标平台**: 微信小程序

## 快速开始

```bash
# 安装依赖
npm install --legacy-peer-deps

# 开发模式（微信小程序）
npm run dev:weapp

# 构建
npm run build:weapp
```

构建完成后，使用微信开发者工具打开项目目录，`dist/` 为小程序入口。

## 项目结构

```
sheep-game/
├── config/                    # Taro 构建配置
├── src/
│   ├── components/            # 通用组件
│   │   ├── GameBoard/         # 游戏棋盘（分层渲染）
│   │   ├── GameItem/          # 单个道具（emoji + 遮挡判定）
│   │   └── SlotBar/           # 底部7格槽位栏
│   ├── pages/                 # 页面
│   │   ├── index/             # 首页 - 关卡选择
│   │   ├── game/              # 游戏页 - 主玩法
│   │   └── result/            # 结果页 - 胜负展示
│   ├── store/                 # 状态管理
│   │   └── gameStore.ts       # Zustand 游戏状态
│   ├── styles/                # 全局样式
│   │   ├── theme.scss         # 暖橙可爱风主题色
│   │   └── variables.scss     # SCSS 变量 & Mixin
│   ├── utils/                 # 工具函数
│   │   ├── gameLogic.ts       # 核心逻辑（棋盘生成、遮挡、三消）
│   │   └── levelConfig.ts     # 关卡配置 & 道具类型
│   ├── app.config.ts          # 小程序全局配置
│   ├── app.scss               # 全局样式
│   └── app.tsx                # 应用入口
├── docs/                      # 项目文档
├── package.json
├── project.config.json        # 微信小程序项目配置
└── tsconfig.json
```

## 游戏玩法

1. 道具分层堆叠在棋盘上，上层遮挡下层
2. 只能点击未被遮挡的道具
3. 点击的道具进入底部7格槽位栏
4. 凑齐3个相同道具自动消除
5. 消除全部道具 = 胜利
6. 槽位满7个且无法消除 = 失败

## 关卡设计

| 关卡 | 名称 | 道具种类 | 层数 | 网格 |
|------|------|----------|------|------|
| 1 | 初级牧场 | 4种 | 2层 | 4×4 |
| 2 | 中级牧场 | 6种 | 3层 | 5×5 |
| 3 | 高级牧场 | 9种 | 4层 | 6×6 |

## 道具系统

- **撤回** (3次): 将最后放入槽位的道具退回棋盘
- **洗牌** (3次): 打乱棋盘上道具的类型（位置不变）
- **重来**: 重新开始当前关卡
