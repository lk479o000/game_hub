# beacon-duel — 交接说明（给下一个 AI / 开发者）

> **不要凭常识改玩法**；规则只认 `docs/reference/`。

## 这是什么

抖音小游戏 **烽火对垒**：汉字合成 + 守塔对战（人机 / 无尽 / 联机）。  
参考只读：`../beacon-merge-defense/temp/zyyad/`。自研 Canvas；禁止搬商业二进制。

## 先读

1. [reference/00-索引与工作约定.md](./reference/00-索引与工作约定.md)  
2. [与参考差异.md](./与参考差异.md)  
3. [DESIGN.md](./DESIGN.md) → `reference/01`…`16`

## 当前进度（build `20260317n`）

### 已有

| 能力 | 说明 |
|------|------|
| 核心对局 | 双阿斗、沿道出怪、征召/放置/合成、四图 |
| 出怪 | Ci/Ni/Fi/Gi；Boss Xi MVP；降妖符可反噬 |
| 无尽 | 入口；单边；禁 AI；wave tick OK |
| 段位 | 星→地图 + **reward 胜场金币** |
| 道具 | 见 `reference/15`（毛笔/洛铲/陨石/降妖/齐头/摸金/行军等） |
| 武将 | 满级3、可布可合成 |
| 测试 | `npm test` + `npm run audit` |

### 下一批建议

1. 武将碎片解锁链 + 专属技能  
2. rank `weapon0..4` / `addHp6/10` 完整读入  
3. Boss/道具数值与私服并排打磨  
4. UI + Spine 占位替换  
5. 大厅道具 loadout 选择 UI（现仅默认/ALT 配置）  

## 接手

```bash
cd game-Douyin/beacon-duel
npm test && npm run audit
npm start
```

改玩法先改 `docs/reference/`，再改 `src/`，补测试。

## 易错点

- 阵营 tile `_0`/`_1`；士兵禁对方格  
- `bossFail` 是 `{chance,reflect}` 对象  
- 行军丹体力在**结算**写入 meta（`staminaBonus`）  
