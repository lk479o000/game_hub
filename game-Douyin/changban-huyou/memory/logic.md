# memory / logic

## 已确认（汉字特效轮）

- `src/core.js` 只补齐事件标识，不参与表现：`companionShot` 增 `cid/targetId/tx/ty`，`damage`/`enemyDeath` 增 `eid`，`arrow` 增 `eid/enemyType`。
- `src/main.js`：`this.vfx = new VfxMod.GlyphFx()`；`handleEvents` 里一行 `this.vfx.handleEvents(events)` 消费契约；托盘点选发一条合成事件 `traySelected`。
- 帧循环：`tick()` 内 `this.vfx.update(dt)`（商店打开时按 0.25 倍慢放）；`beginRun` / `goHome` 调 `vfx.stopAll()`。
- 震屏通过 `vfx.onShake = n => fx.addShake(n)` 注入，vfx 不依赖 fx 模块。

## 本轮（出阵/护幼）

- 坐标唯一来源：`Config.ARENA` + `Config.BOARD`，`core.cellCenter/cellAt` 与 `Layout.boardCellRect/cellAt` 必须一致；单测 `出阵格命中` 防漂移。
- 放置入口只有 `core.placeCompanion(slot,col,row)`；`deployTray` 退化为「自动找营前两翼」，供旧接口与对照机器人使用。
- 职责由行号决定（`COMPANION.roleRows`）：0–1 陷阵、2 游骑、3–4 守营；前压距离在 `COMPANION.lunge`，用「营位到目标」的距离算，不要用当前位置反馈（会只走一半）。
- 挡刀 `guardIntercept` 需要 `stats.guardEnabled`（任意护幼牌置 true）；单测与 E2E 都锁了「无护幼牌不生效」。
- 挡刀后 `stagger` 期间不射击、不再挡；`adou.invuln` 补 0.5s，避免一波敌人瞬间耗光守军。
- 威喝在 `useSkill('taunt')` 内联动 `campVolley`，并给守营友军 `cd=0`；不要把这部分塞进渲染层。
- 营地守军优先 `targetIsAdou` 的敌人（射程 240），威震光环（`adouAuraBreak`）会让 170px 内的敌人改追赵云。

## 本轮（normal 加压 / 换位 / 友军血量）

- 难度加压只走 `WAVE_EXTRAS`（`EXTRA_NORMAL` + `HARD_ADD`）+ `gapMul` + `hunterChance`，`enemyHp` 保持 1.0；`expandWave(wave, diff)` 与 `waveComposition(index, diff)` 必须同时带难度，否则预告和实际出怪会不一致。
- `startWave` 现在按难度展开 `spawnPlan`；`waveComposition` 会合并追加组，E2E 依赖它。
- 换位：`moveCheck` 的判定顺序是 冷却 → 钱 → 格子；`moveCompanion` 成功后 `companionMoveCd = 9`，换行要重算 `role`。冷却在 `updatePlayer` 里递减。
- 友军血量：`damageCompanion` 有 0.25s 受击硬直，0 血进 `down=0.6`，`updateCompanions` 倒计时结束后 splice 并 emit `companionGone`；挡刀前把 `hitFlash` 清零才能保证代受必定扣血。
- `hitCompanions` 在 `updateEnemies` 末尾调用，共享敌人的 `contactCd`（贴身咬友军会顺带延后打玩家/阿斗的时间）。
- 单测里「原地敌人」仍然要用 `speedMul=0.0001`（0 会被当默认值）。
- 机器人策略 `tests/bot-lib.js` 与报告脚本共用，改平衡后先跑 `node scripts/bot-report.mjs` 看三线分布，别只看单线。

## 本轮（压 W3–W5 中段）

- 加压入口仍只有一个：`Config.WAVE_EXTRAS`。现在拆为 `EXTRA_BASE`（normal/hard 共用）+ `NORMAL_MID`（仅 normal）+ `HARD_ADD`（仅 hard），`mergeWaves` 合并；不要再往 `expandWave` 里塞难度分支。
- `hunter: true` 是**强制**猎幼：`expandWave` 写出 `hunter` 字段，`core.spawnEnemy(type, side, atX, atY, hunter)` 里 `preferAdou = !!hunter || rng < diff.hunterChance`，`updateSpawns` 必须把 `item.hunter` 透传下去，否则标记会静默丢失。
- 中段压力必须落在「猎幼」上而不是「更多普通兵」：单纯调密会被击杀经济反哺，实测更简单。
- 波次恢复走难度字段 `waveHeal` / `companionHeal`（easy 12/55、normal 6/35、hard 4/25），`startWave` 读 `this.difficulty.*`，不要再写死 12/55。
- `waveComposition(index, diff)` 与 `startWave` 必须共用同一份 `WAVE_EXTRAS`，否则预告与实际出怪会不一致（E2E 第 5 波断言依赖它）。
- 对照组要跑 `auto` 落位：中段压力落在站位上的证据是「进攻 auto 37.5% vs chosen 81.3%」，只看 chosen 会误以为只是变难。

## 本轮（路线质变 / 首领读招）

- 质变判定只在 `core.chooseUpgrade` → `checkEvolution(cat)`：以 `buildTags[cat] >= 3` 为条件、`evolutions[cat]` 幂等，别在 `applyUpgrade`（调试后门）里补，否则 E2E 与真实链路会不一致。
- 三套质变都只是往 `stats` 写字段（`splashMul/splashRadius`、`shieldBurst`、`campArrows/campFireMul/companionFireMul`），消费点在 `performAttack`、`damagePlayer`、`updateCamp`、`updateCompanions`；不要在渲染层做效果。
- 溅射走 `splashDamage(center, amount, radius)`，只打「被命中目标周围」其他人，不回溅、不递归。
- 护盾冲击波写在 `damagePlayer` 的 `shieldHp <= 0` 分支，且要在置零之后取 `stats.shieldBurst`，否则会重复触发。
- 首领出招表在 `Config.ENEMIES.boss.phasePatterns`（按阶段数组），间隔倍率 `phaseCdMul` 由 `bossCdMul(e)` 统一乘；不要在 `executeBossPattern` 里写死 3.6/3.4/3.2。
- `phaseStop` 期间 `updateBoss` 直接 return（不动、不出招、不接触伤害），这是「读招窗口」，也是唯一能让大字横幅看清的时间；改动时要同步 `bossBanner` 时长。
- `bossBanner / bossBannerText` 由 core 维护、renderer 只读，`getSnapshot` 已暴露；别在渲染层自己计时。
- 质变播报必须独占：`main.js` 的 `chooseUpgrade` 分支会在 `handleEvents` 之后重新播一次 `evolutionToast`，否则会被同帧的 `waveStart` 波次提示盖掉（这个坑踩过一次）。

## 坑

- `damage` 事件原本没有敌人 id，补 id 前所有受击特效只能落在玩家/阿斗身上。
- QA 需要可复现时间轴：`debug.setManual(true)` 后 `frame()` 只渲染不推进；`debug.step(t)` 按 1/240 切片推进，保证 0.08/0.18/0.25 读数精确。
- `e.speedMul = 0` 会被 `(e.speedMul || 1)` 当成 1；测试里要「原地敌人」得用 `0.0001`。
- 营地格 = `core.campCell()`（阿斗站位所在格），出阵要判非法；不要用固定 `(2,4)` 写死。
- 机器人经营策略必须和测试共用 `tests/bot-lib.js`，否则「路线对比」会混入操作差异。

## 已确认（动作/手感轮）

- 移动状态机：`core.setMotion(unit, next)` 只做「立即切换 + 重置 motionT/stepPhase」，不做插值；`core.advanceMotion(unit, dt)` 负责推进 motionT 并在走/跑的第 N 步发 `footstep`。
- 玩家状态在 `updatePlayer` 里按「突刺 > 重击 > 转身 > 走/跑/待机」的优先级落定；转身 0.14s 后必须自动回退，否则会卡在转身姿势。
- 重击：`autoAttack` 里 `attackSeq % heavy.every === 0` 时只发 `heavyWindup` 并挂 `p.heavy`，真正伤害在 `executeHeavy`；`p.heavy` 存在期间 `updatePlayer` 不再调用 `autoAttack`（读招不能出手，但可以走位）。
- 眩晕：`applyStun` 只改 `e.stun/stunMax` 并打断 windup/chargeWindup；`updateEnemies` 在推进 AI 前 `if (e.stun > 0) continue`，所以眩晕天然「不动不出招」，不需要在各 AI 函数里各加一份判断。
- `hitStop` 是 `update()` 开头的早退（整场冻结 3~4 帧），只在重击真的命中时设置。
- 稀有度：`rarityRng` 独立随机流；`RARITY` 只改友军伤害/血量与出阵军功，不碰赵云；合成取 `max(rarity)`。

## 已确认（督战旗轮）

- 旗放在 `this.banners`（不塞进 `enemies`），因此不影响 `checkProgress` 的清波判定与敌军 AI；伤害从 `autoAttack` / `executeHeavy` 里通过 `hitBanners` 打。
- 督战圈用 `bannerNear(e)` 在 `updateEnemies` 里写 `e.dmgMul`，所以圈外自动恢复；所有接触/箭矢伤害都读 `e.dmgMul`，不需要改伤害公式。
- 齐射角度在「抬旗瞬间」锁定（`b.aimAngle`），这是「看到扇面侧移就能躲」的前提；不要改成实时追踪。
- 战鼓调兵挂在 `updateBoss` 的阶段切换分支里，条件 `bannerAlive()`——破旗即断链，这是它的反制点。
