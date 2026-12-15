/**
 * 长坂护幼 · 美术方案（3 套可切换视觉语言）
 *
 * 每套不只是换色：色板、线条与材质、字标处理、兵符/槽位、按钮面板、
 * 命中与重击特效的参数都在这里，渲染层按 Theme.art() 取值。
 *
 *   ?art=ink|cel|neon        启动参数切换（默认 ink）
 *   __CBH_DEBUG__.setArt(id) 调试切换
 *   CBH.Theme.apply(id)      程序内切换（会就地改写 Config.COLORS）
 */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Theme = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var hasNode = typeof module === 'object' && module.exports && typeof require === 'function';
  var Config = hasNode ? require('./config.js') : root.CBH.Config;

  var SERIF = '"Noto Serif CJK SC", "Noto Serif SC", "Songti SC", "STSong", serif';
  var SANS = '"Noto Sans CJK SC", "PingFang SC", "Source Han Sans SC", sans-serif';
  var MONO = '"DejaVu Sans Mono", "Noto Sans Mono CJK SC", monospace';

  var DEFS = {
    /* ---------------------------------------------------------------- 墨卷 */
    ink: {
      id: 'ink',
      name: '墨卷',
      tag: '宣纸 · 朱砂 · 细笔',
      stance: '水墨手卷的克制感，笔触细、留白多，红色只给「危险与杀意」',
      use: '长线卷轴叙事、需要「古意」的品牌图与商店头图',
      cost: '低：现有画面即此套，只补材质与字标细节',
      colors: {
        ink: '#241c17', inkSoft: '#4a3a2d',
        paper: '#f2e6cd', paperDeep: '#e3d0aa', paperShade: '#cbb185',
        red: '#a3342a', redDeep: '#7d2119',
        gold: '#c6973f', goldLight: '#e8c878',
        blue: '#3d6484', blueDeep: '#27465f',
        white: '#f8f1de', jade: '#5f8068',
        hp: '#b6402f', hpBack: '#3a2620'
      },
      tile: { radius: 7, border: '#4a3327', inner: 'rgba(90,64,42,0.35)', glyph: '#2a1d14', glyphFont: SERIF, glow: 0, thick: 3 },
      panel: { top: 'rgba(250,242,224,0.92)', bottom: 'rgba(232,214,182,0.92)', primaryTop: '#3d2b20', primaryBottom: '#241a13', border: 'rgba(90,66,44,0.55)' },
      type: { title: SERIF, size: 82, spacing: 0, stroke: 0, sub: SERIF, number: SERIF },
      material: 'grain',
      fx: { heavyRing: '#c6973f', hitSpark: '#a3342a', numberFill: '#f8f1de' }
    },

    /* ---------------------------------------------------------------- 剪纸 */
    cel: {
      id: 'cel',
      name: '剪纸',
      tag: '青底 · 纸白 · 硬投影',
      stance: '层叠剪纸：粗黑描边 + 硬投影 + 圆角纸片，颜色少而饱和，远看轮廓最清楚',
      use: '信息流小图与竖屏封面（缩略图辨识度最高），适合投放素材',
      cost: '中：需要给兵符/按钮加一层硬投影与更粗描边',
      colors: {
        ink: '#12232b', inkSoft: '#294450',
        paper: '#f7f1e2', paperDeep: '#e6d9c0', paperShade: '#b9a887',
        red: '#c2452f', redDeep: '#8e2a1c',
        gold: '#d99a3c', goldLight: '#f0c778',
        blue: '#2f6f8f', blueDeep: '#1b4a63',
        white: '#fffaf0', jade: '#3f7f6a',
        hp: '#c2452f', hpBack: '#173039'
      },
      tile: { radius: 13, border: '#12232b', inner: 'rgba(18,35,43,0.18)', glyph: '#12232b', glyphFont: SANS, glow: 0, thick: 5 },
      panel: { top: '#fffaf0', bottom: '#eadcc2', primaryTop: '#1b4a63', primaryBottom: '#12232b', border: '#12232b' },
      type: { title: SANS, size: 78, spacing: 4, stroke: 6, sub: SANS, number: SANS },
      material: 'cutout',
      fx: { heavyRing: '#d99a3c', hitSpark: '#c2452f', numberFill: '#12232b' }
    },

    /* ------------------------------------------------------------ 烽火霓虹 */
    neon: {
      id: 'neon',
      name: '烽火霓虹',
      tag: '夜底 · 火光 · 冷光边',
      stance: '夜战烽火：深底 + 火橙主光 + 青蓝冷边，细亮描边与外发光，命中反馈最「炸」',
      use: '短平快投放与直播间切片，需要强刺激的年轻向素材',
      cost: '中高：发光要额外绘制两遍（外发光 + 本体），低端机需降级',
      colors: {
        ink: '#0d0a12', inkSoft: '#2a2333',
        paper: '#171226', paperDeep: '#211a33', paperShade: '#3a2f4d',
        red: '#ff5a3c', redDeep: '#c02a12',
        gold: '#ffb347', goldLight: '#ffd98a',
        blue: '#3fd0ff', blueDeep: '#1b7fa8',
        white: '#f2ecff', jade: '#3fe0b0',
        hp: '#ff5a3c', hpBack: '#241c33'
      },
      tile: { radius: 4, border: '#3fd0ff', inner: 'rgba(63,208,255,0.35)', glyph: '#f2ecff', glyphFont: MONO, glow: 14, thick: 2 },
      panel: { top: 'rgba(33,26,51,0.94)', bottom: 'rgba(13,10,18,0.94)', primaryTop: '#ff5a3c', primaryBottom: '#c02a12', border: 'rgba(63,208,255,0.55)' },
      type: { title: SANS, size: 86, spacing: 8, stroke: 0, sub: MONO, number: MONO },
      material: 'scan',
      fx: { heavyRing: '#ffb347', hitSpark: '#ff5a3c', numberFill: '#ffd98a' }
    }
  };

  var ORDER = ['ink', 'cel', 'neon'];
  var current = 'neon';

  /* -------------------- 颜色重映射：一处拦截，全画面生效 --------------------
   * 渲染层大量使用字面量色值，逐处替换不可维护。这里按方案对颜色做解析式变换，
   * 再通过 Proxy 包一层 ctx：fillStyle / strokeStyle / 渐变加色都走同一条通道。
   */
  var cache = Object.create(null);

  function parseColor(v) {
    if (typeof v !== 'string') return null;
    var m;
    if (v.charAt(0) === '#') {
      var h = v.slice(1);
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      if (h.length !== 6) return null;
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 1];
    }
    m = /^rgba?\(([^)]+)\)$/.exec(v);
    if (!m) return null;
    var p = m[1].split(',').map(function (x) { return parseFloat(x); });
    if (p.length < 3) return null;
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }

  function toHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var l = (max + min) / 2, h = 0, s = 0;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    return [h, s, l];
  }

  function toRgb(h, s, l) {
    function f(n) {
      var k = (n + h * 12) % 12;
      var a = s * Math.min(l, 1 - l);
      return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    }
    return [f(0), f(8), f(4)];
  }

  /** 三套方案的色彩变换：墨卷=原样；剪纸=高饱和低层次（纸片平涂）；霓虹=夜底反相 */
  function transform(rgb, id) {
    var hsl = toHsl(rgb[0], rgb[1], rgb[2]);
    var h = hsl[0], sat = hsl[1], l = hsl[2];
    if (id === 'cel') {
      // 剪纸：保留纸白，压掉中间层次做阶梯平涂，靠深色粗边拉轮廓
      if (l > 0.62) { sat = sat * 0.5; l = 0.93; }        // 纸白：几乎无色，留白干净
      else { sat = Math.min(1, sat * 1.5); l = l * 0.55; } // 其余压成深墨蓝块
      l = Math.round(l * 5) / 5 * 0.96 + 0.02;
      h = (h + 0.02) % 1;
    } else if (id === 'neon') {
      // 霓虹：亮度反相（纸→夜底、墨→冷光字），亮部转冷、暗部转火
      var wasDark = l < 0.45;
      sat = Math.min(1, sat * 1.25 + 0.10);
      l = Math.max(0.06, Math.min(0.92, 0.88 - l * 0.74));
      h = (h + (wasDark ? 0.05 : 0.55)) % 1;
    }
    var out = toRgb(h, sat, l);
    return 'rgba(' + out[0] + ',' + out[1] + ',' + out[2] + ',' + rgb[3] + ')';
  }

  function remap(color) {
    if (typeof color !== 'string') return color;
    var key = current + '|' + color;
    var hit = cache[key];
    if (hit !== undefined) return hit;
    if (current === 'ink') { cache[key] = color; return color; }
    var rgb = parseColor(color);
    if (!rgb) { cache[key] = color; return color; }
    var out = transform(rgb, current);
    cache[key] = out;
    return out;
  }

  /** 用 Proxy 包住 2d context：所有着色点统一走 remap，渲染层不用改 */
  function wrapCtx(ctx) {
    if (!ctx || ctx.__cbhThemed) return ctx;
    var proxy = new Proxy(ctx, {
      get: function (t, k) {
        var v = t[k];
        if (typeof v !== 'function') return v;
        if (k === 'createLinearGradient' || k === 'createRadialGradient') {
          return function () {
            var g = v.apply(t, arguments);
            if (!g.__cbhThemed) {
              var add = g.addColorStop.bind(g);
              g.addColorStop = function (stop, color) { return add(stop, remap(color)); };
              g.__cbhThemed = true;
            }
            return g;
          };
        }
        return v.bind(t);
      },
      set: function (t, k, val) {
        if (k === 'fillStyle' || k === 'strokeStyle' || k === 'shadowColor') t[k] = remap(val);
        else t[k] = val;
        return true;
      }
    });
    proxy.__cbhThemed = true;
    return proxy;
  }
  var baseColors = null;   // 原始色板，切回时用

  function snapshotBase() {
    if (baseColors) return;
    baseColors = {};
    for (var k in Config.COLORS) {
      if (Object.prototype.hasOwnProperty.call(Config.COLORS, k)) baseColors[k] = Config.COLORS[k];
    }
  }

  function apply(id) {
    if (!DEFS[id]) id = 'ink';
    snapshotBase();
    for (var k in baseColors) {
      if (Object.prototype.hasOwnProperty.call(baseColors, k)) Config.COLORS[k] = baseColors[k];
    }
    var c = DEFS[id].colors;
    for (var key in c) {
      if (Object.prototype.hasOwnProperty.call(c, key)) Config.COLORS[key] = c[key];
    }
    current = id;
    return DEFS[id];
  }

  function art() { return DEFS[current]; }
  function colorOf(token) { return Config.COLORS[token]; }
  function ids() { return ORDER.slice(); }
  function normalize(id) { return DEFS[id] ? id : 'ink'; }

  // 用户实机看完三套后定版：默认「烽火霓虹」，ink / cel 仍可用 ?art= 切换
  snapshotBase();
  apply('neon');

  return {
    DEFS: DEFS, ORDER: ORDER, apply: apply, art: art, ids: ids, normalize: normalize,
    current: function () { return current; }, remap: remap, wrapCtx: wrapCtx, colorOf: colorOf
  };
});
