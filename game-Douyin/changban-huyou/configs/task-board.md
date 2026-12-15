# Task Board

## 当前任务（本轮：压 W3–W5 中段）

- [x] #design 复现问题：normal 翻车全在 W6（进攻 W6×2 / 生存 W6×3 / 护幼 W6×1），W1–W5 零失败
- [x] #design 定位三个原因：追加组只有普通兵、猎幼靠 38% 随机、波次恢复 12/55 把中段失误抹平
- [x] #logic 新增 `NORMAL_MID`：W3–W5 各补「成簇远程 + 强制猎幼小队」，只 normal 生效
- [x] #logic `hunter: true` 强制猎幼（`expandWave` → `spawnEnemy` 直接 `preferAdou`），不在概率上加码
- [x] #logic 追加组拆 `EXTRA_BASE` / `NORMAL_MID` / `HARD_ADD` + `mergeWaves`，预告与出怪同源
- [x] #logic 波次恢复按难度分档：`waveHeal` 12/6/4、`companionHeal` 55/35/25（easy 保持 12/55）
- [x] #qa 单元：`normal 用出怪构成与节奏加压` 覆盖 W3/W4/W5 密度、`hunter` 数量、easy 不受影响
- [x] #qa E2E：第 5 波预告构成断言 + 截图 `22-wave5-composition.png`（54 项）
- [x] #qa 机器人重测（同一 16 种子）：normal 失败分布摊到 W3/W4/W5，W6 仍最高；easy 逐项不变

## 阻塞

- 无（0 轮打回）

## 最近通过

- 三线 W3–W5 均有失败样本：进攻 W3+W5、生存 W3、护幼 W4+W5
- W6 仍是最终考验：护幼 4 局失败里 2 局在 W6，三线 W6 合计 4 局为单波最高
- easy 未被误伤：胜率/阿斗/时间与本轮开工前逐项相同（93.8/100/100，97.6/106.4/135.9s）
- hard 因 `waveHeal/companionHeal` 收紧而变难一档（75/62.5/62.5），出怪构成未变
- 单元 63 项、E2E 54 项、汉字特效 21 项全通过

## 备注

- VFX、单位种类、5×5 棋盘、合成/征兵/商人主循环结构均未改；未加 1v1。
- 敌人血量与敌人属性本轮一个没动。
- `WAVE_EXTRAS` 是唯一加压入口；改平衡先跑 `node scripts/bot-report.mjs` 看 `failHist` 分布。
