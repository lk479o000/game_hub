# 《墨战》参照包 `data/tables.json` / `data/cht.json` 完整 Schema

> 参照物：`game-Douyin/zi-bing-lin-cheng/assets_temp/`（只读）。本文只记录从包内还原出的事实，
> 不含参照包的任何代码/图集/音频拷贝。还原脚本等价实现见 `/tmp/ref/decode.py`（复刻 `cxo.lgl` + `cxo.zqo`）。
>
> 结论：两张表**不是明文 JSON**，但加载链、解密算法、列分隔、字段表、类型与默认值全部可 100% 还原。
> 第 3 轮已拿到未加密 bundle，`mode` / `extra` / 手牌两区 / 成片块 / 「按日覆盖」全部按代码复核过，见第 8.1 节。

## 0. 一句话链路

```
cache/<hash>  ──(allfiles.txt + filetable.txt 对齐)──▶  /data/tables.json
tables.json = JSON 数组，13 个元素，每个元素是一段密文
每个元素 ──cxo.lgl(密文, "dream")──▶ UTF-8 TSV 文本（第 1 行中文表头，第 2 行英文字段，第 3 行起数据）
TSV ──cxo.zqo(表下标, 文本)──▶ 按 window 里 vqb==下标 的类填充 items[] 与 wfs{id:行}
```

## 1. 容器与文件定位

| 事实 | 值 |
| --- | --- |
| 资源清单 | `cache/stand.alone.version/allfiles.txt`，1539 行，一行一个绝对路径 |
| 文件表 | `cache/stand.alone.version/filetable.txt`，1542 行（前 3 行是头部），第 `n+3` 行对应 `allfiles` 第 `n` 行 |
| 表文件哈希 | `/data/tables.json` → `98fdf16d`；`/data/cht.json` → `585ca73a`；`/assets/-info.json` → `4719855f` |
| 编码 | 无 BOM，UTF-8；TSV 用 `\t` 分列，`\n` 分行 |
| 单元 | 每张表第 1 行中文表头、第 2 行英文字段名、第 3 行起为数据；空行与以 `[` 开头的行被跳过 |

`allfiles.txt` 与 `filetable.txt` 的对齐关系已用 3 个已知项交叉验证：
`/assets/-info.json`→`4719855f`（第 1 行对第 4 行）、`/data/cht.json`→`585ca73a`、`/data/tables.json`→`98fdf16d`。

## 2. `tables.json` 容器格式

* 顶层是 **JSON 数组**，长度 **13**（下标 0–12 与 `vqb` 完全一致）。
* 每个元素是字符串密文；解密后是该表的 TSV 全文。
* 读取代码（`cxo.init` 内联）语义：

```js
const arr = JSON.parse(text);                 // 13 个密文字符串
for (let i = 0; i < arr.length; i++) {
  const plain = cxo.lgl(arr[i], "dream");     // 逐表解密
  cxo.zqo(i, plain);                          // 按下标填充对应表类
}
```

## 3. 解密函数 `cxo.lgl(s, key)`（已 1:1 复刻）

```
i = escape(key)                       // 非 ASCII 转 %XX / %uXXXX
e = 每个字符的十进制 charCode 直接拼接
t = floor(len(i)/5)
h = int(e[t] + e[2t] + e[3t] + e[4t] + e[5t])     // 1 起始的第 t/2t/3t/4t/5t 位
a = round(len(i)/2)                   // 注意 JS Math.round(2.5)=3，Python round 会错
n = 2^31 - 1
tail = int(s.slice(-8), 16)           // 末 8 位十六进制
s = s.slice(0, -8)
e = e + str(tail); while (len(e) > 10) e = str(int(e[:10]) + int(e[10:]))
e = (h * int(e) + a) % n
for (每 2 个十六进制字符 -> 1 字节) {
   byte = int(hexPair, 16) ^ floor(e / n * 255)
   e = (h * e + a) % n
}
return unescape(bytes)
```

* `key` 固定为 `"dream"`（长度 5 → `a=3`）。
* 该算法是 **LCG + 单字节流异或**，同一 key 下按表顺序解密，无表间状态。

## 4. 反序列化函数 `cxo.zqo(vqb, text)`（已 1:1 复刻）

```js
let cls = null;
for (const k in window) { const c = window[k]; if (c && c.vqb === vqb) { cls = c; break; } }
const items = cls.items = [];          // 有序数组
const wfs = cls.wfs = {};              // id -> 行对象（字符串建索引）
const igc = cls.igc;                   // 字段表，见下
for (let r = 2; r < rows.length; r++) {
  const cols = rows[r].split("\t");
  const idText = cols[0];
  if (idText === "" || idText.startsWith("[")) continue;
  const obj = new cls(); wfs[idText] = obj;
  for (let c = 0; c < igc.length; c++) {
    let f = igc[c], type = "number";
    if (f.startsWith("(")) type = "string";
    if (f.startsWith("[")) type = "any[]";
    f = f.replace(/[\(\)\<\>\[\]]/g, "");
    let v = cols[c] || "";
    if (type === "any[]") {
      if (v.startsWith("[")) { try { v = JSON.parse(v); } catch (e) {} }
      if (typeof v === "string") v = null;         // 非 JSON 或空 -> null
    } else if (type === "number") {
      v = (v === "" || isNaN(v)) ? 0 : +v;         // 空/非数字 -> 0
    }
    obj[f] = v;                                    // string 空值保留 ""
  }
  if (!isNaN(obj.id) && obj.id > 0) items.push(obj);  // id<=0 的车轮行不进入 items
}
```

**类型标记与默认值**

| `igc` 写法 | 类型 | 空单元格默认 | 非空但非法 |
| --- | --- | --- | --- |
| `id` / `wt` … | number | `0` | `0`（`isNaN` 拦截） |
| `(name)` / `(desc)` | string | `""` | 原样 |
| `[data]` / `[values]` | any[] | `null` | JSON 解析失败 → `null` |

> 行首不是数字（如空行、`[set]` 这类数组行）一律跳过；`id` 非数字或 `<=0` 的行保留在 `wfs` 但**不进 `items`**。

## 5. 13 张表的完整字段表

字段名有两套：`igc` 里的混淆名（运行时真名）与表头英文语义名。下表给出「下标 / 类名 / vqb / 混淆名 ↔ 语义名 / 类型 / 默认值」。

### t0 `sll`（vqb=0）常量表

* 无 `igc`、不走 `zqo`，`sll` 的静态字段按行序 1:1 赋值。
* 列：`关键字(key) | 名称(name) | 值(value) | 多项值(values) | 说明`。
* 类型：`value` number（空=0）、`values` any[]（空=null）。共 **45** 行，见第 6 节。

### t1 `dns`（vqb=1）地图表

| # | 混淆名 | 语义名 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 0 | id | 地图 id | number | 0 | 段位分组：1–3 新手、101–120、301–320、401–421、501–509、601–613、1201–1208、1301–1307、1401–1408、1501–1506 |
| 1 | data | 地图数据 | any[] | null | 见下 |

`data` 元素结构（数组）：

```
[ "set", themeId, zoom ]                       // 必须第 0 个；themeId 十位=主题家族 1–4，个位=缩放档 1–4
[ cityId, kind, mode, ...extra ]               // cityId 为 4 位网格编码（见下）
```

* `cityId` 编码：`x = digit(id,4,2)*25 + 12.5`，`y = digit(id,2,2)*25 + 12.5`，`digit` 为十进制窗口取位（`plo.kti = 25` 格宽）。
  实测 x∈[62.5, 937.5]、y∈[287.5, 1812.5]，即 40×73 格的竖屏棋盘。
* `kind < 100`：十位 = **势力编号 0–6**（0 中立，1 玩家，2–6 AI），个位 = **城池当前等级 1–5**。
  `kind == 9` 是特例：**齿轮机关**（`lku`，`scene/base/gear.png`），不是城池。
  代码证据：`awt.create(int(kind,2), int(kind,1))` → `bkc(势力)` + `wcb(等级)`，`wcb` 里 `this.wml = 等级`
  并取 `this.phr = kzv.wfs[等级]`（t6 行）。
* `kind >= 100`：成片城池块，`[id, kind, rows, cols, extra]` 由 `Scene.createMap` 展开：
  ```js
  for (k = 0; k < rows*cols; k++) push([id + 100*Math.floor(k/cols) + (k%cols), kind, null, null, extra])
  ```
  即 **每行 +100（x 挪 1 格）、每列 +1（y 挪 1 格）**，随后 `wzb.create(int(kind,3), int(kind,2,2), extra)`
  （百位 = 势力，后两位 = mode）。当前 115 张数据里没有这种条目，但展开公式已按此实现并单测。
* `mode` = `10*wjx + hew`，由 `gla.gjy(mode)` 拆位，**两位都是"上限/外观"，不是初始兵力**：
  * `hew = digit(mode,1)` = **城池等级上限 1–5**。`wcb(t)` 里 `this.hew < t && (this.hew = t)`，
    `bck()` 升级条件 `this.wml >= this.hew` 即封顶；「连营」类卡 `i.hew = min(i.hew+1, 5)` 抬高上限。
    实测 5 级城 9/9 全部 `hew=5`，4 级城 16/17 为 `hew=4`，1 级城多为 1–3。
  * `wjx = digit(mode,2)` = **满员图标帧 0–2**，`gjy` 里 `new ftn("editor/base/icon-full-1.png"); this.iev.frame = wjx`，
    `0` 表示不显示。实测只有 0/1/2 三档，0 占 1200+ 城。
* `extra` = **该城预置附属塔 id 列表**，不是任意脚本参数。`jjj()` 对每个值执行 `vbx.create(e)`，
  `vbx` 的 11 个分支正好对应 t7 的 10 行塔（`1..10`）+ 运行时追加的 `99`（我方主城标志）。
  实测 196 座城共 253 条，值域恰为 1–10；城等级越高越多（1 级城均 1.01 座 → 5 级城均 3.89 座）。

### t2 `exy`（vqb=2）天数 × 局数

| # | 混淆名 | 语义名 | 类型 | 默认 |
| --- | --- | --- | --- | --- |
| 0 | id | 序号 | number | 0 |
| 1 | jkp | day 天数 | number | 0 |
| 2 | epk | rounds 局数区间 | any[] | null |
| 3 | eqv | wts 权重 | any[] | null |

### t3 `fze`（vqb=3）卡牌表（58 行）

| # | 混淆名 | 语义名 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 0 | id | 卡 id | number | 0 | 101–110 塔、201–209 兵、3011–3193 技 |
| 1 | name | 卡名 | string | "" | 技卡按 `FFF+tier` 命名 |
| 2 | owj | unlockDay 解锁天数 | number | 0 | 基本为空 |
| 3 | wml | level 等级 | number | 0 | 1–5，用于解锁/强度 |
| 4 | rxt | price 价格 | number | 0 | **只有 10/20/50/100/200 五档** |
| 5 | gtk | vip 付费标记 | number | 0 | 1 = 高级卡（`holdHighCards`） |
| 6 | wt | 权重 | number | 0 | 塔 1/5/9/13，兵 5/9/12/13/20，技 0–80 |
| 7 | maxNum | 数量上限 | number | 0 | 塔 10，兵 5/10/12/20，技多为空 |
| 8 | zef | castTime 施法时间 | number | 0 | 秒；>0 走「读条」分支 |
| 9 | rate | 几率 | number | 0 | 0.05–1 |
| 10 | ktf | power 力量 | number | 0 | 技卡多为空 |
| 11 | ame | desc 描述 | string | "" | `|` 为换行 |

### t4 `nym`（vqb=4）军神表（14 行）

| # | 混淆名 | 语义名 | 类型 | 默认 |
| --- | --- | --- | --- | --- |
| 0 | id | 序号 | number | 0 |
| 1 | name | 名称 | string | "" |
| 2 | wt | 权重 | number | 0 |
| 3 | awd | numWts 数量权重 | any[] | null |
| 4 | time | 持续时间 | number | 0 |
| 5 | ktf | power 力量 | number | 0 |
| 6 | ame | desc 描述 | string | "" |

### t5 `odn`（vqb=5）AI 行为权重（15 行）

| # | 混淆名 | 语义名 | 类型 | 默认 |
| --- | --- | --- | --- | --- |
| 0 | id | 行为 id | number | 0 |
| 1 | name | 名称（空闲/攻打/升级/支援/助攻） | string | "" |
| 2 | wt | 权重 | number | 0 |

### t6 `kzv`（vqb=6）城池等级（5 行）

| # | 混淆名 | 语义名 | 类型 | 默认 | 说明 |
| --- | --- | --- | --- | --- | --- |
| 0 | id | 等级 1–5 | number | 0 | |
| 1 | jly | createTime 造兵间隔 | number | 0 | 2 / 1.6 / 1.28 / 1.024 / 0.8192（每级 ×0.8） |
| 2 | mp | 驻军上限 | number | 0 | 8 / 20 / 40 / 60 / 80 |
| 3 | azi | layerNums 轨道兵数 | any[] | null | 长度 = 等级：`[12]`、`[14,22]`…`[23,32,40,46,52]` |

### t7 `wdj`（vqb=7）塔（10 行）

| # | 混淆名 | 语义名 | 类型 | 默认 |
| --- | --- | --- | --- | --- |
| 0 | id | 塔 id 1–10 | number | 0 |
| 1 | name | 名称 | string | "" |
| 2 | rcx | atk 攻击力 | number | 0 |
| 3 | range | 射程（格） | number | 0 |
| 4 | jqp | shootTime 发射间隔 | number | 0 |
| 5 | ame | desc 描述 | string | "" |

### t8 `ujy`（vqb=8）兵种（12 行）

| # | 混淆名 | 语义名 | 类型 | 默认 |
| --- | --- | --- | --- | --- |
| 0 | id | 兵种 id | number | 0 |
| 1 | name | 名称 | string | "" |
| 2 | hp | 血量 | number | 0 |
| 3 | hjs | atkTime 攻击间隔 | number | 0 |
| 4 | rcx | atk 攻击力 | number | 0 |
| 5 | range | 射程 | number | 0 |

### t9 `wbd`（vqb=9）国名（24 行，四套 6 国）

| # | 混淆名 | 语义名 | 类型 | 默认 |
| --- | --- | --- | --- | --- |
| 0 | id | `家族*10 + 序` | number | 0 |
| 1 | name | 国名 | string | "" |

### t10 `mwj`（vqb=10）军衔（20 行）

| # | 混淆名 | 语义名 | 类型 | 默认 |
| --- | --- | --- | --- | --- |
| 0 | id | 1–20 级 | number | 0 |
| 1 | name | 军衔名 | string | "" |
| 2 | wqw | score 升级积分 | number | 0 |
| 3 | aug | gold 胜利额外金币 | number | 0 |

### t11 `hzc`（vqb=11）昵称库（100 行）

| # | 混淆名 | 语义名 | 类型 | 默认 |
| --- | --- | --- | --- | --- |
| 0 | id | 1–100 | number | 0 |
| 1 | name | 昵称 | string | "" |

### t12 `arq`（vqb=12）表情（23 行）

| # | 混淆名 | 语义名 | 类型 | 默认 |
| --- | --- | --- | --- | --- |
| 0 | id | 1–23 | number | 0 |
| 1 | name | 表情名 | string | "" |
| 2 | yev | iconName 图标名 | string | "" |
| 3 | wt | 权重 | number | 0 |
| 4 | num | 数量 | number | 0 |

## 6. t0 常量表全文（45 条）

| key | 名称 | value | values |
| --- | --- | --- | --- |
| ai_time | AI 思考一次的时间 | 8 | |
| gear_time | 齿轮伤害时间 | 0.3 | |
| gear_atk | 齿轮伤害力 | 10 | |
| gear_send_ratio | 齿轮方向出兵概率 | 0.3 | |
| tower_build_ratio | 升塔基础概率 | 0.1 | |
| ending_scores | 游戏结算得分 | | [5,2,-1,-2] |
| ending_boss_scores | 斗地主结算得分 | | [10,5,3,1] |
| magic_sets | 军神设置 | | [1,1,9,30,45] |
| ai_magic_sets | AI 军神设置 | | [80,20,0.3] |
| ai_magic_rounds | AI 军神局数 | | [4,1] |
| ai_magic_num_wts | AI 军神每局数量权重 | | [[8,3,2,1],[5,3,2,1],[3,3,2,1]] |
| ai_think_sets | AI 加快思考设置 | | [10,150] |
| ai_mad_time | AI 全力进攻开始时间 | 150 | |
| ai_assist_rounds | AI 发动助攻局数 | | [10,4,9,3] |
| ai_focus_rounds | 针对玩家 AI 局数 | | [9,4,6,4] |
| ai_focus_ratio | 针对玩家出兵概率 | 0.8 | |
| ai_focus_time | 针对玩家开始时间 | 60 | |
| ai_support_rounds | 扶持一家 AI 局数 | | [9,3,7,3] |
| ai_terminate_time | AI 终结者开始时间 | 180 | |
| ai_terminate_ratio | AI 终结者出兵概率 | 0.9 | |
| ai_add_single_rounds | AI 额外加次卡局数 | | [8,3] |
| ai_add_day_rounds | AI 额外加日卡局数 | | [7,3] |
| ai_add_day_nums | AI 额外加日卡数量 | | [4,7,10,15,20,30] |
| ai_reinforce_rounds | AI 援助几率加倍关卡 | | [9,4,8,3] |
| ai_attention_rounds | AI 再次打同一个城关卡 | | [10,3,7,3,99] |
| role_grade_matches | 对手官阶匹配权重 | | [1,2,3,4,5,6,7,8,9,9,9,9,9,8,7,6,5,4,3,2,1] |
| desk_rewards | 添加到桌面奖励 | | [3082] |
| follow_rewards | 关注奖励 | | [3171] |
| sidebar_rewards | 侧边栏奖励 | | [3012,3032] |
| record_rewards | 分享录屏奖励 | | [3063,3112] |
| skin_rounds | 皮肤投放的局数 | | [3,3] |
| skin_ai_grade | AI 拥有皮肤的起始官阶 | 3 | |
| skin_ai_ratio | AI 拥有皮肤的概率 | 0.3 | |
| beast_paw_ratio | 神兽被俘概率 | 0.1 | |
| lottery_rounds | 抽奖投放的局数 | | [2,3] |
| ghost_num_wts | 白鬼夜行目标数量权重 | | [5,3,2] |
| first_day_maps | 指定首日地图列表 | | [301,302,303,304,305] |
| ending_gain_golds | 结算时获得蜜獾币 | | [10,3] |
| increase_man_1 | 玩家前两日造兵增速 | | [0.3,0.2,0.1,0.2,0.1,0.2,0.1,0.1] |
| increase_man_2 | 玩家后期造兵增速 | | [0.3,0.3,0.2,0.3,0.2,0.2,0.2,0.1] |
| shop_god_nums | 商店神卡数量 | | [1,2,6,12] |
| shop_god_prices | 商店神卡价格 | | [100,150,300,500] |
| shop_god_wts | 商店神卡出现权重 | | [10,5,0.5,0.1] |
| suprise_wts | 惊喜奖励出现权重 | | [3,5,2] |
| suprise_quick | 惊喜奖励后下一局造兵增速 | 0.3 | |

> 运行时这些值以混淆名挂在 `sll` 静态字段上（如 `sll.odu=8` 即 `ai_time`、`sll.rqb=0.3` 即 `gear_time`、
> `sll.yib=180` 即 `ai_terminate_time`、`sll.cts=[5,2,-1,-2]` 即 `ending_scores`），与行序严格 1:1。

## 7. `cht.json` 结构

* 同样是 `cxo.lgl(元素, "dream")` 解密，但内容是一段 JSON；读取代码：

```js
const t = JSON.parse(plain);
const simp = t[0], trad = t[1];          // 两个等长字符串数组
for (let i = 0; i < simp.length; i++) mof.kai[simp[i]] = trad[i];
```

* 即：**`[简体字符串数组, 繁体字符串数组]`，逐位对齐**，运行时只用于把 UI 文案从简体转成繁体（`mof.kai[简]=繁`）。
* 不是游戏文案表；包内 1539 个 UI 文案以位图字库渲染，所以 `cht.json` 里只有字→字映射。

## 8. 引用关系与仍无法考据的点

**可确认的引用**

1. `t3.id` 段位：`101–110` 塔 / `201–209` 兵 / `3011–3193` 技（族 = `id/10` 取整，级 = 个位）。
2. `t0` 的奖励常量直接引用卡 id：`desk_rewards=[3082]`（射手营）、`follow_rewards=[3171]`（防护火坑）、
   `sidebar_rewards=[3012,3032]`、`record_rewards=[3063,3112]`。
3. `t1` 的 `set.themeId` 对应 `/photo/ground/{1..4}1.jpg` 与 `{1..4}2.png` 两套图集帧；
   `zoom` 对应 `plo.ubw=[1,.85,.7,.6,.5]`。
4. `t1` 的 `kind` 个位 = `t6.id`（城池等级），十位 = 势力编号 = `scene/city/0..6.png` 七个外观。
5. `t10` 20 级军衔与 `t0.role_grade_matches`（21 档）配合做对手匹配。
6. `t2` 的 `day` 决定当日可选 `rounds` 与 `wts`；`t0.first_day_maps` 指定首日地图。

**仍无法 100% 考据（如实标注）**

| 项 | 现状 | 影响 |
| --- | --- | --- |
| ~~`mode` 个位 `hew`~~ | **已考据**：等级上限，见第 5 节与「代码级复核」 | — |
| ~~`kind>=100` 成片块~~ | **已考据**：展开公式见上，数据里 0 条 | — |
| `t7` 塔的逐塔特殊机制 | `vbx` 分支能看出来（5 鬼爪标记目标、6 升星全向索敌、4 炮塔全向、9/10 转向瞄准），但具体数值效果仍要录屏 | 中，预置塔先按 atk/射程/射速实装，atk=0 的两座跳过 |
| 单位换算 | 塔射程是格（1 格 = 25px），兵 hp=10、塔 atk 3–10；我方按「塔 atk × 平均墨量/10」换算 | 低 |
| 服务器下发 | **已排除**："按日覆盖表"实际是本地地图编辑器：`wzl.zxb = app_isPlayEditor` 时用 `app_editorData`（`wzl.lne`）覆盖 `dns.wfs[id].data`。按日的是开服天数 `wzl.jkp`（首登日起算），控制卡牌解锁日 `owj` 与新手前两天 `ank = jkp<=2` | — |

## 8.1 代码级复核（第 3 轮：直接读反编译 bundle）

包内 `assets_temp/cache/stand.alone.version/162524a4` 是**未加密的游戏 bundle 明文**
（Laya 引擎 + 业务代码，297KB，单行 JS）。不需要 `cxo.lgl` 解密，直接 `grep` 即可核对字段语义：

| 结论 | 代码位置（bundle 内符号） | 证据 |
| --- | --- | --- |
| `mode` 拆位 | `class gla.gjy(t)` | `this.hew=int(t,1), this.wjx=int(t,2)`；`wcb` 里 `this.hew<t&&(this.hew=t)`；`bck()` 里 `this.wml>=this.hew` 禁止再升 |
| `wjx` 是图标帧 | `gjy` 内 `new ftn("editor/base/icon-full-1.png")` + `this.iev.frame=this.wjx` | 0 时移除图标 |
| `hew` 可被卡抬高 | `class ltq.gos()` / `fsy()` | `i.wml>=i.hew&&(i.hew=Math.min(i.hew+1,5))`；援军卡 `r.hew=Math.min(r.hew+int(a,1))` |
| 城池当前等级 | `awt.create(t,s){ bkc(t); wcb(s); }` | `wcb` 里 `this.wml=t`、`this.phr=kzv.wfs[t]`、`this.leq=this.phr.mp` |
| 升级阈值 | `awt.wcb` | `this.szb=this.leq+(this.oyu?this.oyu.mp-this.phr.mp:0)`（填到下一级上限） |
| `layerNums` = 轨道分环 | `awt.hby(t)` / `hby` 里 `e=this.phr.azi` | 出兵时按 `azi` 累计找到所在环，用角度把兵摆到环上 |
| `extra` = 预置塔 | `awt.jjj(s)` | 对每个值 `vbx.create(e)` → `ncm` 构造里 `this.mode=int(t,2,2)`、`this.phr=wdj.wfs[this.mode]`（t7 塔表） |
| `vbx` 类型常量 | 静态赋值块 | `vbx.bqk=1 … vbx.nrj=10, vbx.quq=99`（99 = 我方主城标志，`jjj` 里对本地玩家 push） |
| 成片块展开 | `Scene.createMap` | 见第 5 节公式 |
| `holdHighCards` = 已解锁高级卡 | 存档字段映射 `mof.cow`（`"holdHighCards","hal"`）+ 解锁弹窗 | `uyr.start("解锁高级卡", gys.hal)` 后 `erz.hal.push(...)`；t3 的 `gtk=1` 就是高级卡标记 |
| `holdTowerCards` = 塔卡使用记录 | `msp()` | 遍历 `player.qbe`，`-1==erz.klu.indexOf(h)` 才选，选中后 `erz.klu.push(n)` 并给城挂 `int(n,2,2)` 号塔 |
| **手牌不分两区** | `xdm.gyi` / `xdm.initData` | 手牌是 `qbe` 单池随机抽（按 `wt` 权重与 `wzl.jkp` 解锁日过滤），没有"高级卡区/塔卡区" |
| "服务器按日覆盖表"是误判 | `wzl.start` / `Scene.ndh` | `wzl.zxb = app_isPlayEditor`，`wzl.lne = JSON.parse(app_editorData)`；`s = wzl.zxb ? wzl.lne : dns.wfs[t].data` |
| 开服天数 | `wzl.initData` | `wzl.jkp = (今天0点 - 首登0点)/86400 + 1`；`wzl.ank = jkp<=2` 新手期 |
| 盘面常量 | `plo` | `kti=25`（格）、`jgm=50`（城径）、`ubw=[1,.85,.7,.6,.5]`、势力色 7 档 |

> 仍未核到的：`vbx` 10 种塔的逐塔数值（部分在 `ywb/ovg/zkk` 里按 `this.mode` 分支），
> 以及服务器是否会在首包后覆盖 `dns`/`fze`（代码里只找到 `app_editorData` 一条覆盖路径，没有远端拉表逻辑）。

## 9. 与 `ink-siege` 的对应

* `data/tables.json`：按本文 Schema 落地 13 张表（真值优先，缺项按 t0/t6 公式推演，见 `data/tables.json` 的 `meta.sources`）。
* `data/maps.json`：`t1` 的 115 张地图逐城坐标，见 [参照地图坐标.md](./参照地图坐标.md)。
* 差异对照与实施顺序见 [assets-temp-对照.md](./assets-temp-对照.md)。
