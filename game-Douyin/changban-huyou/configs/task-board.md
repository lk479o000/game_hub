# Task Board

## 当前任务（本轮：对标动作肉鸽 + 路线质变 + 首领读招）

- [x] #design 对标 3 款可核验作品（Vampire Survivors / Brotato / Archero），提炼 5 条可迁移优点并附公开链接
- [x] #design 量化三个问题：build 无收尾节点、首领阶段反馈弱、护幼「阿斗 100% 但赵云 hp=0」
- [x] #design 选 2 条落地：收尾质变、读招与阶段反馈（含阶段换招）
- [x] #logic `Config.EVOLUTIONS` + `core.checkEvolution`：同线 3 张、每线一次、广播 `evolution`
- [x] #logic 破阵溅射 / 铁壁盾爆 / 护幼双箭三套质变效果接入 `performAttack`、`damagePlayer`、`updateCamp`、`updateCompanions`
- [x] #logic 首领 `phasePatterns` / `phaseCdMul` / `phaseStop`：阶段换招 + 0.4s 亮相暂停 + 横幅
- [x] #engine 卡面质变进度、顶栏金色路线、阶段大字横幅、血条 60%/30% 刻度、读招招名
- [x] #audio 新增 `evolve` / `phase` 程序化音效
- [x] #qa 单测 3 项（质变幂等/溅射/盾爆/阶段出招表）、E2E 6 项（假进度→质变→播报→阶段横幅→失败重试）
- [x] #qa 机器人三档 × 两策略 × 三路线 × 16 种子，产出 baseline / 只加质变 / 最终 三份数据
- [x] #qa 检查 UI 提示、音效开关、失败重试、规则层性能

## 阻塞

- 无（0 轮打回）

## 最近通过

- 护幼线 75% → 87.5%，阿斗仍 100%，斩敌 98.6 → 101.2（补输出而不是苟活）
- normal 三线合计仍 81.3%，W3–W5 各有失败样本，W6 仍是单波最高
- easy 三线 93.8 / 100 / 100，出怪与恢复参数未改
- hard 合计 66.7% → 75%（质变收益），首领换招把进攻/生存压回 81.3 / 62.5
- 单测 66 项、E2E 60 项、汉字特效 21 项全通过

## 备注

- 5×5 棋盘、换位、友军血条、VFX 契约与单位种类均未改；未加 1v1。
- 质变不消耗资源，只由「同线 3 张」触发；如需削弱，先调 `Config.EVOLUTIONS[cat].apply` 的倍率，不要动触发条件。
- hard 护幼现在偏松（81.3%），下一轮收紧优先动 `WAVE_EXTRAS.hard`，不要再加强质变。
