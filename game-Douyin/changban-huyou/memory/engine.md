# memory / engine

## 接口
- `Renderer.prototype.drawUnitTile(x, y, size, glyph, opt)` 新增 `opt.key` / `opt.unit`：
  - `opt.key` → `vfx.sample(key, unit)`，渲染层据此做 translate(dx,dy) / scale / rotate / 颜色 / 描边；
  - 字形压缩只作用于 `fillText` 前的 `ctx.scale(glyphScaleX, glyphScaleY)`，字块不变形。
- `Renderer.render(app)` 开头注入 `this.vfx = app.vfx`；`drawProjectiles` 之后调用 `vfx.drawWorld(ctx)` 画箭/墨/尘。
- key 约定：`player`、`adou`、`e<id>`（敌人）、`c<id>`（友军）、`t<slot>`（兵营托盘）。
- 兵营托盘的汉字也用 `sample('t'+i)`，选中反馈与战场同一套契约。

## 坑
- 敌人 `e.id` 早已存在，友军 `c.id` 是本轮新增（`core.companionSeq`），漏了 key 就只有 `cundefined`。
- 菜单/引导 `app.vfx` 为空，`drawUnitTile` 必须判空，否则主菜单直接报错。
- `ctx.globalAlpha *= alpha` 用于死亡淡出，必须在 `ctx.save()` 之后、画字块之前。
- 浏览器脚本顺序：`spec/vfx-contract.js` → `src/vfx.js` → `src/main.js`；`vfx.js` 顶部读全局 `CBH_VFX_CONTRACT`。
