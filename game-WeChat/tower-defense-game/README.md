# 阴镇守塔

暗黑国风塔防微信小程序，参考 `survivor-game` 架构，使用 Taro + React + TypeScript + Canvas 2D 开发。

## 玩法特色

- **阴钞经济**：击杀恶鬼获得阴钞，战斗中每秒被动产钞（类似参考图中的 idle 机制）
- **四种法器塔**：符咒塔、冰符塔、鬼火炮、雷法塔，各有升级与特殊效果
- **法阵增幅**：部分关卡有法阵地块，塔建在上面伤害 ×1.5～×2
- **主动道法**：天雷轰击、冰封万里、引魂超度（带冷却）
- **5 个关卡**：练气期 2 关 + 筑基期 3 关，逐关解锁

## 运行

```bash
cd game-WeChat/tower-defense-game
npm install --legacy-peer-deps

# H5 预览
npm run dev:h5

# 微信小程序
npm run dev:weapp
```

微信开发者工具导入 `dist` 目录即可预览。

## 操作

1. 选关 → 准备阶段建造塔 → 点击「开始波次」
2. 底部选择塔类型，点击绿色可建造格子放置
3. 点击已有塔可升级/出售
4. 技能栏释放道法，右上角可暂停/2 倍速

## 目录

```
src/
├── pages/index/     # 选关
├── pages/game/      # 战斗
├── pages/result/    # 结算
├── store/           # Zustand 状态
├── utils/
│   ├── gameEngine.ts
│   └── config/      # 塔、敌人、关卡、技能
└── types/
```
