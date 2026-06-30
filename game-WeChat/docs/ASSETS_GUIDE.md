# game-WeChat 资源规格指南

> 本文档描述 `color-sort-game`、`sheep-game` 与 `arrow-game` 三个小程序游戏推荐使用的图标/图片资源规格。
>
> 当前三个游戏均使用 emoji 与 CSS 色值绘制界面，**没有任何图片资源**。本文档为后续图片资源替换、视觉升级提供统一规格参考。

---

## 1. 小程序图标规格

### 1.1 TabBar 图标
- **尺寸**：建议 81×81px（@3x）
- **格式**：PNG（支持透明通道）
- **数量**：每个 Tab 需要 2 套
  - 未选中状态：`tabbar_{name}_normal.png`
  - 选中状态：`tabbar_{name}_active.png`
- **颜色建议**：
  - 未选中：灰色系（如 `#80CBC4` / `#BCAAA4`）
  - 选中：主题色（参考各游戏 `theme.scss` 中的 `$color-primary`）

### 1.2 导航栏 Logo
- **尺寸**：建议 200×200px
- **格式**：PNG 或 SVG
- **用途**：首页顶部品牌展示、分享卡片头像

### 1.3 favicon
- **尺寸**：32×32px
- **格式**：PNG / ICO
- **用途**：浏览器标签页图标（H5 端使用）

---

## 2. 游戏内资源规格

### 2.1 color-sort-game（颜色分类）

| 资源 | 当前实现 | 推荐规格 | 说明 |
|------|----------|----------|------|
| 试管图标 | CSS `border` 绘制 | 100×280rpx（约 50×140px @2x） | 包含试管轮廓与底部圆弧 |
| 液体颜色色块 | CSS `background-color` | 92×40rpx | 如需纹理质感可替换为图片 |
| 关卡选择缩略图 | 纯文字卡片 | 200×200rpx（约 100×100px @2x） | 展示该关卡试管布局预览 |
| 结果页图标（胜利/失败） | emoji | 120×120rpx | 胜利奖杯、失败重试图标 |
| 工具栏图标（撤回/重来/加试管） | emoji | 48×48rpx | 线性图标，统一描边粗细 |

### 2.2 sheep-game（羊了个羊）

| 资源 | 当前实现 | 推荐规格 | 说明 |
|------|----------|----------|------|
| 道具图标 | emoji（🐑🌸🍎等 12 种） | 86×86rpx（约 43×43px @2x） | 需保持视觉风格统一 |
| 槽位栏背景 | CSS 渐变 | 750×100rpx | 全宽背景，可含两端圆角 |
| 关卡选择缩略图 | 纯文字卡片 | 200×200rpx | 展示该关卡棋盘布局预览 |
| 结果页图标（胜利/失败） | emoji | 120×120rpx | 胜利奖杯、失败重试图标 |
| 工具栏图标（撤回/洗牌/移出） | emoji | 48×48rpx | 线性图标，统一描边粗细 |

### 2.3 arrow-game（箭头解谜）

| 资源 | 当前实现 | 推荐规格 | 说明 |
|------|----------|----------|------|
| 箭头图标 | emoji（↑↓←→） | 80×80rpx（约 40×40px @2x） | 四方向箭头，可添加方向指示效果 |
| 单元格背景 | CSS `background-color` | 88×88rpx | 圆角卡片，可替换为带纹理的背景图 |
| 关卡选择缩略图 | 纯文字卡片 | 200×200rpx | 展示该关卡箭头布局预览 |
| 结果页图标（胜利/失败） | emoji | 120×120rpx | 胜利奖杯、失败重试图标 |
| 工具栏图标（撤回/提示/重置） | emoji | 48×48rpx | 线性图标，统一描边粗细 |

---

## 3. 设计规范

### 3.1 设计稿基准
- **宽度**：750rpx（对应 iPhone 6/7/8 的 375pt 屏幕）
- **栅格**：8rpx 网格系统（参考 `variables.scss` 中的 `$spacing-*`）
- **安全边距**：左右各 32rpx（参考 `$page-padding`）

### 3.2 图片格式
| 用途 | 推荐格式 | 说明 |
|------|----------|------|
| 图标 / 透明元素 | PNG | 支持透明通道，避免锯齿 |
| 全屏背景 | JPG / WebP | 体积更小，WebP 需确认小程序兼容性 |
| 动效序列帧 | PNG 序列 / APNG | 序列帧便于控制播放进度 |

### 3.3 @2x / @3x 适配
- **@2x**：用于普通分辨率屏幕（iPhone 6/7/8 等设备像素比 2）
- **@3x**：用于高分辨率屏幕（iPhone 15 Pro 等设备像素比 3）
- **导出原则**：以 @2x 为基准设计，@3x 等比放大 1.5 倍
- **小程序适配**：在 `image` 组件上设置 `mode="aspectFit"` 或 `widthFix`，配合 rpx 单位自适应

### 3.4 颜色体系
参考各游戏 `src/styles/theme.scss` 中的色值定义：

#### color-sort-game（蓝绿色系）
- 主色：`#00BFA5`（`$color-primary`）
- 浅主色：`#4DD0B8`（`$color-primary-light`）
- 深主色：`#00897B`（`$color-primary-dark`）
- 页面背景：`#E0F2F1`（`$color-bg-page`）
- 主文本：`#004D40`（`$color-text-primary`）

#### sheep-game（暖色可爱风）
- 主色：`#FF6E40`（`$color-primary`）
- 浅主色：`#FF8A65`（`$color-primary-light`）
- 深主色：`#E64A19`（`$color-primary-dark`）
- 页面背景：`#FFF8E1`（`$color-bg-page`）
- 主文本：`#5D4037`（`$color-text-primary`）

#### arrow-game（紫靛神秘风）
- 主色：`#7C4DFF`（`$color-primary`）
- 浅主色：`#B388FF`（`$color-primary-light`）
- 深主色：`#651FFF`（`$color-primary-dark`）
- 页面背景：`#F3E5F5`（`$color-bg-page`）
- 主文本：`#311B92`（`$color-text-primary`）

---

## 4. 资源命名规范

### 4.1 通用规则
- 全部使用小写字母 + 下划线 `_` 分隔
- 不使用中文、空格、特殊字符
- 多倍图通过 `@2x` / `@3x` 后缀区分

### 4.2 命名模板

#### 图标类
```
icon_{name}@2x.png
icon_{name}@3x.png
```
示例：`icon_undo@2x.png`、`icon_shuffle@3x.png`

#### 背景类
```
bg_{scene}@2x.jpg
bg_{scene}@3x.jpg
```
示例：`bg_home@2x.jpg`、`bg_slotbar@3x.png`

#### TabBar 类
```
tabbar_{name}_normal.png
tabbar_{name}_active.png
```
示例：`tabbar_home_normal.png`、`tabbar_home_active.png`

#### 道具类（sheep-game 专用）
```
item_{name}@2x.png
item_{name}@3x.png
```
示例：`item_sheep@2x.png`、`item_flower@3x.png`

#### 箭头图标类（arrow-game 专用）
```
arrow_{direction}@2x.png
arrow_{direction}@3x.png
```
示例：`arrow_up@2x.png`、`arrow_right@3x.png`

---

## 5. 目录结构建议

```
game-WeChat/
├── ASSETS_GUIDE.md          # 本文档
├── color-sort-game/
│   └── src/
│       └── assets/
│           ├── icons/       # icon_*.png
│           ├── backgrounds/ # bg_*.jpg
│           └── tabbar/      # tabbar_*.png
├── sheep-game/
│   └── src/
│       └── assets/
│           ├── icons/       # icon_*.png
│           ├── items/       # item_*.png（道具图标）
│           ├── backgrounds/ # bg_*.jpg
│           └── tabbar/      # tabbar_*.png
└── arrow-game/
    └── src/
        └── assets/
            ├── icons/       # icon_*.png
            ├── arrows/      # arrow_*.png（箭头图标）
            ├── backgrounds/ # bg_*.jpg
            └── tabbar/      # tabbar_*.png
```

---

## 6. 资源体积控制

| 类型 | 单文件建议上限 |
|------|----------------|
| TabBar 图标 | ≤ 5 KB |
| 工具栏图标 | ≤ 3 KB |
| 道具图标 | ≤ 5 KB |
| 箭头图标 | ≤ 5 KB |
| 关卡缩略图 | ≤ 15 KB |
| 全屏背景 | ≤ 80 KB |
| 整包图片资源 | ≤ 500 KB |

> 小程序主包限制为 2MB，建议图片资源压缩后再引入，必要时使用分包加载或 CDN。