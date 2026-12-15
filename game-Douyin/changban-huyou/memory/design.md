# memory / design

## 已确认
- 视觉：黑白水墨 + 朱红（`#C0392B`），汉字即单位，不出现小人；与现有棋盘 UI 的纸色/木框保持一致。
- 单位为兵符：枪/刀/弓/骑；赵云=云、阿斗=斗、敌盾卫=盾、首领=督，共 8 个单位共用一套五状态。
- 状态只做 idle/selected/attack/hit/death；`merge`/`skill` 复用兵营 selected 与 `src/fx.js` 的既有特效，不进字形状态机。
- 1v1 对战不硬加，保留 `bindings.events` 扩展位，后续模式再挂。

## 约束
- 玩家可见变化必须能被 `sample(key)` 读出来（scale/scaleX/scaleY/glyphScaleX/glyphScaleY/color/stroke/dx/dy/rot/alpha）。
- 同一 key 同时只播放一个状态，后到者抢占，避免缩放叠乘导致读数不确定。
- 设计文档只写“应该发生什么”，数值落在契约里。
