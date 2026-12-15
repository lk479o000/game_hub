---
id: UI05
name: 设备适配：安全区 / 刘海 / 触控原点
category: UI反馈
status: 实验性
templates: [T1, T2, T3, T4, T5, T6, T7, T8, T9, T10]
source_games: [烽火合成守城, 长坂护幼, 篝火守夜人]
summary: 设计稿的 pt 不是设备像素；用 safeArea + 等比留边 + 触控坐标反算，三种屏幕比例先过一遍。
---

# UI05 设备适配：安全区 / 刘海 / 触控原点

## 解决的问题

v0 的三款切片都在桌面浏览器/headless 通过，但都承认真机适配未完成：烽火没有读取 `tt.getSystemInfoSync().safeArea`，长坂没有单独适配安全区，篝火的出生环安全区是内部坐标断言。竖屏小游戏一旦上刘海屏/挖孔屏，HUD、暂停、底部按钮会被遮住；触控坐标如果按页面坐标算，会整体偏移。

## 规则与可调参数

| 项 | 基线 | 说明 |
| --- | --- | --- |
| 设计分辨率 | 720×1280 或 480×854 | 先定逻辑分辨率，再等比缩放 |
| 缩放 | `min(vw/720, vh/1280)`，留边 | 不要拉伸；留边用背景色填 |
| 安全区 | 读 `safeArea` 的 top/bottom/left/right | HUD 与主按钮放在安全区内 |
| 触控 | 用 canvas `getBoundingClientRect()` 反算 | 不要直接用 `clientX/clientY` 当逻辑坐标 |
| DPR | `min(devicePixelRatio, 2)` | 超过 2 对性能收益低 |
| 测试比例 | 16:9 / 19.5:9 / 20:9（含刘海） | 至少 3 种 |
| 热区 | 主操作 ≥44pt | 见 UI01 |

可调参数：**安全区边距**（顶部 44–59pt、底部 34pt 是常见区间，最终以真机为准）、**DPR 上限**（2）、**最小可玩宽**（360pt）。

## 表现与反馈

- 开发期加一个可开关的「安全区调试层」：画出 safeArea 边框、当前触控点、逻辑坐标。
- HUD 顶部信息放安全区内；底部按钮下沿不低于 safeArea.bottom。
- 刘海/挖孔屏上不要放关键计时、暂停、生命值；可以放纯装饰。

## 代价 / 反例

- **等比留边会缩小可玩区域**：7 列 ×45pt 在 360pt 宽已经很挤；再加左右安全区，单格可能低于 44pt。要么减列，要么把棋盘缩到安全区内并接受更小格。
- **DPR 封顶 2 会让高分屏变糊**：但比掉帧好；文字/汉字棋子可以单独提高清晰度，不要全局 DPR 3。
- **只测一种比例会漏掉底部遮挡**：16:9 没有刘海，19.5:9/20:9 才有；必须至少三种。
- **安全区不是安全距离**：圆角屏的圆角区域也不能放可点元素，需在 safeArea 外再留 4–8pt。

## 证据

- 烽火合成守城 · `game-Douyin/beacon-merge-defense/README.md:741`：画布按 `min(vw/720, vh/1280)` 等比留边，**未读取** `tt.getSystemInfoSync().safeArea`；`:737`：低端机帧率只有桌面基准。
- 长坂护幼 · `game-Douyin/changban-huyou/README.md:834`：不同机型的安全区未单独适配；`:820`：appid 为占位符，未在抖音开发者工具/真机验证。
- 篝火守夜人 · `game-Douyin/ember-watch/README.md:567-568`：出生环整圈落在安全区 `y ∈ [148, 700]`、`x ∈ [0, 480]`，测试断言 `cell ≥ 44px`；`:671`：真机 GPU 仍需复测。
- 公开资料：[抖音小游戏 tt.getSystemInfo](https://developer.open-douyin.com/docs/resource/zh-CN/mini-game/develop/api/device/system-information/tt-get-system-info)（`safeArea`/`screenWidth`/`pixelRatio` 字段）；[Apple HIG Layout](https://developer.apple.com/design/human-interface-guidelines/layout)（安全区与可点尺寸）。
- 三款游戏都没有真机安全区实测，因此本卡状态为 **实验性**，不能把内部坐标断言当成真机通过。

## 适配模板

- **T1/T2/T3 必选（上线前）**：三套模板都要过设备矩阵；首版原型可先用桌面，但上线门槛必须包含真机。
- T1 重点：7 列 + 顶部 HUD；T2 重点：5×5 棋盘 + 摇杆热区；T3 重点：3×3 大格 + 底部补给按钮。

## 验证方式

1. 在 16:9 / 19.5:9 / 20:9 三种视口（含刘海模拟）截图，断言 HUD/按钮都在 safeArea 内。
2. 点击四个角与中心，断言触控点到逻辑坐标的误差 <2pt。
3. 真机清单：安全区、触控原点、DPR、低端机 p95 帧时间、音频通道、后台恢复；缺一项即未验证。
