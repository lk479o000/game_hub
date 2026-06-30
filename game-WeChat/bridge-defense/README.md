# 守桥射击 Bridge Defense

参考 survivor-game 架构，基于 Taro + React + Canvas 2D 的守桥射击过关游戏。

## 玩法

- **左右滑动**控制道士小队水平位置
- **自动射击**黄色符咒子弹
- **左侧宝箱**：打爆后三选一道具（攻速/伤害/加人/修桥等）
- **右侧倍增门**：x2/x10 增强，÷9 等陷阱门削弱属性
- **僵尸群**从上方逼近，越过防线会扣桥梁 HP
- **20 关**递进难度，金币升级永久属性

## 运行

```bash
cd game-WeChat/bridge-defense
npm install
npm run dev:h5      # H5 浏览器调试
npm run dev:weapp   # 微信小程序
```

## 目录

```
src/
  engine/GameEngine.ts   # 核心游戏引擎
  config/levels.ts       # 关卡与道具配置
  pages/index/           # 关卡选择 + 升级
  pages/game/            # 战斗页面
```
