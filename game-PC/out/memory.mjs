var __defProp = Object.defineProperty;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __publicField = (obj, key, value) => __defNormalProp(obj, typeof key !== "symbol" ? key + "" : key, value);

// ../../../../../private/tmp/loopcheck-pcA/env.ts
var now = 0;
var rafCbs = /* @__PURE__ */ new Map();
var rafSeq = 1;
var timers = /* @__PURE__ */ new Map();
var timerSeq = 1;
var realSetTimeout = globalThis.setTimeout.bind(globalThis);
var _Emitter = class _Emitter {
  constructor(label) {
    __publicField(this, "handlers", /* @__PURE__ */ new Map());
    __publicField(this, "label");
    this.label = label;
    _Emitter.all.push(this);
  }
  addEventListener(type, cb) {
    if (!cb) return;
    let s = this.handlers.get(type);
    if (!s) {
      s = /* @__PURE__ */ new Set();
      this.handlers.set(type, s);
    }
    s.add(typeof cb === "function" ? cb : cb.handleEvent ? cb.handleEvent.bind(cb) : cb);
  }
  removeEventListener(type, cb) {
    const s = this.handlers.get(type);
    if (s && typeof cb === "function") s.delete(cb);
  }
  dispatch(type, ev = {}) {
    const s = this.handlers.get(type);
    if (!s) return 0;
    for (const fn of [...s]) fn(ev);
    return s.size;
  }
  live() {
    let n = 0;
    for (const s of this.handlers.values()) n += s.size;
    return n;
  }
};
__publicField(_Emitter, "all", []);
var Emitter = _Emitter;
var windowEmitter = new Emitter("window");
var documentEmitter = new Emitter("document");
function liveListenerCount() {
  let n = windowEmitter.live() + documentEmitter.live();
  for (const e of Emitter.all) n += e.live();
  return n;
}
function makeCtx(w, h) {
  const noop = () => {
  };
  const backing = {
    canvas: { width: w, height: h },
    measureText: () => ({ width: 10 }),
    createLinearGradient: () => ({ addColorStop: noop }),
    createRadialGradient: () => ({ addColorStop: noop }),
    createPattern: () => null,
    getImageData: (_x, _y, ww, hh) => ({ data: new Uint8ClampedArray(Math.max(1, ww) * Math.max(1, hh) * 4) }),
    fillStyle: "#000",
    strokeStyle: "#000",
    font: "10px sans-serif",
    lineWidth: 1,
    globalAlpha: 1,
    textAlign: "left",
    textBaseline: "alphabetic",
    lineCap: "butt",
    lineJoin: "miter",
    shadowBlur: 0,
    shadowColor: "transparent"
  };
  return new Proxy(backing, {
    get(t, p) {
      return p in t ? t[p] : noop;
    },
    set(t, p, v) {
      t[p] = v;
      return true;
    }
  });
}
var idMap = /* @__PURE__ */ new Map();
function collectSubtree(root) {
  for (const e of root.walk()) {
    e.handlers.clear();
    const i = Emitter.all.indexOf(e);
    if (i >= 0) Emitter.all.splice(i, 1);
    if (e.id) idMap.delete(e.id);
  }
  root.handlers.clear();
  const ri = Emitter.all.indexOf(root);
  if (ri >= 0) Emitter.all.splice(ri, 1);
}
function matchOne(el, sel) {
  let rest = sel;
  const attrRe = /\[([\w-]+)(?:="([^"]*)")?\]/g;
  let m;
  const attrs = [];
  while (m = attrRe.exec(rest)) attrs.push([m[1], m[2] === void 0 ? null : m[2]]);
  rest = rest.replace(attrRe, "");
  const tag = rest.match(/^[a-zA-Z]+/)?.[0];
  const ids = [...rest.matchAll(/#([\w-]+)/g)].map((x) => x[1]);
  const classes = [...rest.matchAll(/\.([\w-]+)/g)].map((x) => x[1]);
  if (tag && el.tagName !== tag.toLowerCase()) return false;
  for (const i of ids) if (el.id !== i) return false;
  for (const c of classes) if (!el.classListContains(c)) return false;
  for (const [k, v] of attrs) {
    const actual = el[k] !== void 0 ? el[k] : el.dataset[k];
    if (v === null) {
      if (actual === void 0) return false;
    } else if (String(actual) !== v) return false;
  }
  return true;
}
var El = class _El extends Emitter {
  constructor(tag) {
    super("<" + tag + ">");
    __publicField(this, "tagName");
    __publicField(this, "id", "");
    __publicField(this, "cls", /* @__PURE__ */ new Set());
    __publicField(this, "dataset", {});
    __publicField(this, "style", {});
    __publicField(this, "children", []);
    __publicField(this, "parent", null);
    __publicField(this, "textContent", "");
    __publicField(this, "width", 0);
    __publicField(this, "height", 0);
    __publicField(this, "clientWidth", 0);
    __publicField(this, "clientHeight", 0);
    __publicField(this, "ctx", null);
    __publicField(this, "rect");
    this.tagName = tag.toLowerCase();
    this.rect = { left: 0, top: 0, width: 0, height: 0 };
  }
  get classList() {
    return {
      add: (c) => this.cls.add(c),
      remove: (c) => this.cls.delete(c),
      contains: (c) => this.cls.has(c),
      toggle: (c) => this.cls.has(c) ? (this.cls.delete(c), false) : (this.cls.add(c), true)
    };
  }
  classListContains(c) {
    return this.cls.has(c);
  }
  set className(v) {
    this.cls = new Set(String(v).split(/\s+/).filter(Boolean));
  }
  get className() {
    return [...this.cls].join(" ");
  }
  get parentElement() {
    return this.parent;
  }
  appendChild(c) {
    if (c.parent) c.parent.children.splice(c.parent.children.indexOf(c), 1);
    c.parent = this;
    this.children.push(c);
    if (c.id) idMap.set(c.id, c);
    return c;
  }
  removeChild(c) {
    const i = this.children.indexOf(c);
    if (i >= 0) this.children.splice(i, 1);
    c.parent = null;
    if (c.id) idMap.delete(c.id);
    collectSubtree(c);
    return c;
  }
  remove() {
    this.parent?.removeChild(this);
  }
  getContext(_t) {
    if (!this.ctx) this.ctx = makeCtx(this.width, this.height);
    return this.ctx;
  }
  getBoundingClientRect() {
    return this.rect;
  }
  set innerHTML(v) {
    this.children.forEach((c) => {
      c.parent = null;
      collectSubtree(c);
    });
    this.children = [];
    this.textContent = "";
    const tagRe = /<([a-zA-Z][\w-]*)((?:[^<>"']|"[^"]*"|'[^']*')*)>/g;
    let m;
    while (m = tagRe.exec(v)) {
      const el = new _El(m[1]);
      const attrs = m[2] || "";
      const idm = attrs.match(/\bid="([^"]+)"/);
      if (idm) el.id = idm[1];
      const cm = attrs.match(/\bclass="([^"]+)"/);
      if (cm) el.className = cm[1];
      for (const d of attrs.matchAll(/\bdata-([\w-]+)="([^"]*)"/g)) el.dataset[d[1]] = d[2];
      const stm = attrs.match(/\bstyle="([^"]*)"/);
      if (stm) el.style.cssText = stm[1];
      const txt = v.slice(m.index + m[0].length).match(/^([^<]*)</);
      if (txt) el.textContent = txt[1].trim();
      this.children.push(el);
      el.parent = this;
      if (el.id) idMap.set(el.id, el);
    }
  }
  get innerHTML() {
    return "";
  }
  walk(out = []) {
    for (const c of this.children) {
      out.push(c);
      c.walk(out);
    }
    return out;
  }
  querySelector(sel) {
    for (const one of sel.split(",").map((s) => s.trim())) {
      const hit = this.walk().find((e) => matchOne(e, one));
      if (hit) return hit;
    }
    return null;
  }
  querySelectorAll(sel) {
    const all = [];
    for (const one of sel.split(",").map((s) => s.trim())) {
      for (const e of this.walk()) if (matchOne(e, one) && !all.includes(e)) all.push(e);
    }
    return all;
  }
};
var documentStub = new Emitter("document");
documentStub.head = new El("head");
documentStub.body = new El("body");
documentStub.documentElement = documentStub.body;
documentStub.createElement = (tag) => new El(tag);
documentStub.getElementById = (id) => idMap.get(id) || null;
documentStub.addEventListener = (t, cb) => documentEmitter.addEventListener(t, cb);
documentStub.removeEventListener = (t, cb) => documentEmitter.removeEventListener(t, cb);
var storage = /* @__PURE__ */ new Map();
function installEnv(opts = {}) {
  const width = opts.width ?? 800;
  const height = opts.height ?? 600;
  now = 0;
  rafCbs.clear();
  timers.clear();
  idMap.clear();
  const win = new Emitter("window-globals");
  win.devicePixelRatio = opts.dpr ?? 2;
  win.innerWidth = width;
  win.innerHeight = height;
  win.addEventListener = (t, cb) => windowEmitter.addEventListener(t, cb);
  win.removeEventListener = (t, cb) => windowEmitter.removeEventListener(t, cb);
  win.requestAnimationFrame = (cb) => {
    const id = rafSeq++;
    rafCbs.set(id, cb);
    return id;
  };
  win.cancelAnimationFrame = (id) => {
    rafCbs.delete(id);
  };
  win.localStorage = { getItem: (k) => storage.has(k) ? storage.get(k) : null, setItem: (k, v) => storage.set(k, String(v)), removeItem: (k) => storage.delete(k), clear: () => storage.clear() };
  globalThis.window = win;
  globalThis.document = documentStub;
  globalThis.localStorage = win.localStorage;
  globalThis.requestAnimationFrame = win.requestAnimationFrame;
  globalThis.cancelAnimationFrame = win.cancelAnimationFrame;
  globalThis.performance = { now: () => now };
  globalThis.setTimeout = (cb, ms = 0, ...args) => {
    const id = timerSeq++;
    timers.set(id, { id, at: now + ms, cb, every: 0, args });
    return id;
  };
  globalThis.setInterval = (cb, ms = 10, ...args) => {
    const id = timerSeq++;
    const every = Math.max(1, ms);
    timers.set(id, { id, at: now + every, cb, every, args });
    return id;
  };
  globalThis.clearTimeout = (id) => {
    timers.delete(id);
  };
  globalThis.clearInterval = (id) => {
    timers.delete(id);
  };
  Date.now = () => now;
  return { win, width, height };
}
function makeContainer(width = 800, height = 600) {
  const el = new El("div");
  el.clientWidth = width;
  el.clientHeight = height;
  el.width = width;
  el.height = height;
  el.rect = { left: 0, top: 0, width, height };
  const origAppend = el.appendChild.bind(el);
  el.appendChild = (c) => {
    const r = origAppend(c);
    if (c.tagName === "canvas") {
      const w = c.explicitSize ?? width;
      const h = c.explicitSize ?? height;
      c.width = w;
      c.height = h;
      c.clientWidth = w;
      c.clientHeight = h;
      c.rect = { left: 0, top: 0, width: w, height: h };
      c.ctx = null;
    }
    if (c.parentElement === el) {
    }
    return r;
  };
  return el;
}
var flushMicrotasks = () => new Promise((r) => realSetTimeout(r, 0));
function pendingRaf() {
  return rafCbs.size;
}
function liveTimers() {
  return timers.size;
}
async function pump(frames = 1, stepMs = 16.7) {
  for (let f = 0; f < frames; f++) {
    now += stepMs;
    for (let guard = 0; guard < 500; guard++) {
      const due = [...timers.values()].filter((t2) => t2.at <= now).sort((a, b) => a.at - b.at);
      if (!due.length) break;
      const t = due[0];
      if (t.every) t.at = now + t.every;
      else timers.delete(t.id);
      t.cb(...t.args);
      await flushMicrotasks();
    }
    const cbs = [...rafCbs.values()];
    rafCbs.clear();
    for (const cb of cbs) {
      cb(now);
      await flushMicrotasks();
    }
    await flushMicrotasks();
  }
}
var fails = 0;
function getFails() {
  return fails;
}
function fail(msg) {
  fails++;
  console.log("  FAIL " + msg);
}
function ok(msg) {
  console.log("  ok  " + msg);
}
function check(cond, msg) {
  cond ? ok(msg) : fail(msg);
}
function sweepNaN(obj, path = "", seen = /* @__PURE__ */ new Set()) {
  const bad = [];
  if (obj === null || obj === void 0) return bad;
  if (typeof obj === "number") {
    if (!Number.isFinite(obj)) bad.push(path + "=" + obj);
    return bad;
  }
  if (typeof obj !== "object") return bad;
  if (seen.has(obj)) return bad;
  seen.add(obj);
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => bad.push(...sweepNaN(v, path + "[" + i + "]", seen)));
    return bad;
  }
  for (const k of Object.keys(obj)) {
    if (["container", "canvas", "ctx", "parent", "handlers", "children"].includes(k)) continue;
    bad.push(...sweepNaN(obj[k], path + "." + k, seen));
  }
  return bad;
}
function describeState(g) {
  const s = g.getState();
  return `score=${s.score} level=${s.level} playing=${s.isPlaying} paused=${s.isPaused} over=${s.isGameOver}`;
}

// src/games/memory.ts
var DIFFICULTY_CONFIG = {
  easy: { cols: 4, rows: 3, pairs: 6 },
  normal: { cols: 4, rows: 4, pairs: 8 },
  hard: { cols: 6, rows: 4, pairs: 12 }
};
var SYMBOLS = ["\u{1F34E}", "\u{1F34A}", "\u{1F34B}", "\u{1F347}", "\u{1F353}", "\u{1F351}", "\u{1F352}", "\u{1F95D}", "\u{1F34C}", "\u{1F34D}", "\u{1F96D}", "\u{1F349}", "\u{1FAD0}", "\u{1F965}", "\u{1F348}", "\u{1F951}", "\u{1F345}", "\u{1F955}", "\u{1F33D}", "\u{1F966}"];
var STYLE_ID = "memory-game-styles";
var MemoryGame = class {
  constructor() {
    __publicField(this, "container", null);
    __publicField(this, "cards", []);
    __publicField(this, "flippedIndices", []);
    __publicField(this, "matchedPairs", 0);
    __publicField(this, "totalPairs", 6);
    __publicField(this, "moves", 0);
    __publicField(this, "isLocked", false);
    __publicField(this, "isPlaying", false);
    __publicField(this, "isPaused", false);
    __publicField(this, "isGameOver", false);
    __publicField(this, "score", 0);
    __publicField(this, "timer", 0);
    __publicField(this, "timerInterval", null);
    __publicField(this, "matchTimer", null);
    __publicField(this, "flipBackTimer", null);
    __publicField(this, "destroyed", false);
    __publicField(this, "gameOverCallback", null);
    __publicField(this, "gridCols", 4);
    __publicField(this, "gridRows", 3);
    __publicField(this, "difficulty", "normal");
    __publicField(this, "highScore", 0);
    __publicField(this, "level", 1);
  }
  init(container) {
    this.container = container;
    container.innerHTML = "";
    this.injectStyles();
    const wrapper = document.createElement("div");
    wrapper.style.cssText = "display:flex;flex-direction:column;align-items:center;height:100%;background:#0f172a;font-family:system-ui,sans-serif;overflow:hidden;padding:12px;box-sizing:border-box;";
    const topBar = document.createElement("div");
    topBar.style.cssText = "display:flex;align-items:center;justify-content:space-between;width:100%;margin-bottom:12px;";
    topBar.innerHTML = `
      <div id="mem-moves" style="color:#e2e8f0;font-size:1rem;font-weight:600;">\u6B65\u6570: 0</div>
      <div id="mem-pairs" style="color:#94a3b8;font-size:0.9rem;">\u914D\u5BF9: 0/${this.totalPairs}</div>
      <div id="mem-timer" style="color:#94a3b8;font-size:0.9rem;">\u65F6\u95F4: 0s</div>
    `;
    wrapper.appendChild(topBar);
    const diffBar = document.createElement("div");
    diffBar.style.cssText = "display:flex;gap:8px;margin-bottom:12px;";
    diffBar.innerHTML = `
      <button class="mem-diff-btn" data-diff="easy" style="padding:4px 14px;border-radius:6px;border:2px solid #475569;background:transparent;color:#94a3b8;font-size:0.85rem;cursor:pointer;">\u7B80\u5355</button>
      <button class="mem-diff-btn" data-diff="normal" style="padding:4px 14px;border-radius:6px;border:2px solid #6366f1;background:#6366f1;color:#fff;font-size:0.85rem;cursor:pointer;">\u666E\u901A</button>
      <button class="mem-diff-btn" data-diff="hard" style="padding:4px 14px;border-radius:6px;border:2px solid #475569;background:transparent;color:#94a3b8;font-size:0.85rem;cursor:pointer;">\u56F0\u96BE</button>
    `;
    wrapper.appendChild(diffBar);
    const grid = document.createElement("div");
    grid.id = "mem-grid";
    grid.style.cssText = "display:grid;gap:8px;width:100%;max-width:500px;flex:1;align-content:center;justify-content:center;";
    wrapper.appendChild(grid);
    container.appendChild(wrapper);
    const diffBtns = wrapper.querySelectorAll(".mem-diff-btn");
    diffBtns.forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const diff = e.target.dataset.diff;
        if (diff) this.setDifficulty(diff);
      });
    });
  }
  start() {
    this.cancelPendingTimers();
    this.score = 0;
    this.moves = 0;
    this.timer = 0;
    this.matchedPairs = 0;
    this.isGameOver = false;
    this.isPlaying = true;
    this.isPaused = false;
    this.isLocked = false;
    this.flippedIndices = [];
    const config = DIFFICULTY_CONFIG[this.difficulty];
    this.gridCols = config.cols;
    this.gridRows = config.rows;
    this.totalPairs = config.pairs;
    const pairsEl = this.container?.querySelector("#mem-pairs");
    if (pairsEl) pairsEl.textContent = `\u914D\u5BF9: 0/${this.totalPairs}`;
    this.dealCards();
    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => {
      if (this.isPaused || this.isGameOver) return;
      this.timer++;
      const timerEl = this.container?.querySelector("#mem-timer");
      if (timerEl) timerEl.textContent = `\u65F6\u95F4: ${this.timer}s`;
    }, 1e3);
    this.updateMovesDisplay();
  }
  pause() {
    this.isPaused = true;
  }
  resume() {
    this.isPaused = false;
  }
  destroy() {
    this.destroyed = true;
    this.isPlaying = false;
    this.cancelPendingTimers();
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    if (this.container) {
      this.container.innerHTML = "";
      this.container = null;
    }
    this.removeStyles();
  }
  getScore() {
    return this.score;
  }
  getState() {
    return {
      score: this.score,
      level: this.level,
      isPlaying: this.isPlaying,
      isPaused: this.isPaused,
      isGameOver: this.isGameOver,
      highScore: this.highScore
    };
  }
  onGameOver(callback) {
    this.gameOverCallback = callback;
  }
  // 设置难度
  setDifficulty(level) {
    if (this.isPlaying && !this.isGameOver) return;
    this.difficulty = level;
    const btns = this.container?.querySelectorAll(".mem-diff-btn");
    btns?.forEach((btn) => {
      const diff = btn.dataset.diff;
      if (diff === level) {
        btn.style.background = "#6366f1";
        btn.style.borderColor = "#6366f1";
        btn.style.color = "#fff";
      } else {
        btn.style.background = "transparent";
        btn.style.borderColor = "#475569";
        btn.style.color = "#94a3b8";
      }
    });
    const config = DIFFICULTY_CONFIG[level];
    this.gridCols = config.cols;
    this.gridRows = config.rows;
    this.totalPairs = config.pairs;
    const pairsEl = this.container?.querySelector("#mem-pairs");
    if (pairsEl) pairsEl.textContent = `\u914D\u5BF9: 0/${this.totalPairs}`;
    this.start();
  }
  // 生成并洗牌卡牌
  dealCards() {
    const grid = this.container?.querySelector("#mem-grid");
    if (!grid) return;
    const gridEl = grid;
    gridEl.innerHTML = "";
    gridEl.style.gridTemplateColumns = `repeat(${this.gridCols}, 1fr)`;
    const selectedSymbols = SYMBOLS.slice(0, this.totalPairs);
    const cardSymbols = [...selectedSymbols, ...selectedSymbols];
    const shuffled = this.shuffle(cardSymbols);
    this.cards = shuffled.map((symbol, index) => ({
      id: index,
      symbol,
      isFlipped: false,
      isMatched: false
    }));
    this.cards.forEach((card, index) => {
      const cardEl = document.createElement("div");
      cardEl.className = "memory-card";
      cardEl.dataset.index = String(index);
      cardEl.innerHTML = `
        <div class="card-inner">
          <div class="card-front">${card.symbol}</div>
          <div class="card-back">?</div>
        </div>
      `;
      cardEl.addEventListener("click", () => this.flipCard(index));
      grid.appendChild(cardEl);
    });
  }
  // Fisher-Yates 洗牌算法
  shuffle(array) {
    const arr = [...array];
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
  // 翻牌
  flipCard(index) {
    if (this.isLocked || this.isPaused || this.isGameOver) return;
    if (!this.isPlaying) return;
    const card = this.cards[index];
    if (!card || card.isFlipped || card.isMatched) return;
    if (this.flippedIndices.length >= 2) return;
    if (this.flippedIndices.includes(index)) return;
    card.isFlipped = true;
    this.flippedIndices.push(index);
    this.updateCardDOM(index);
    if (this.flippedIndices.length === 2) {
      this.moves++;
      this.updateMovesDisplay();
      this.checkMatch();
    }
  }
  // 检查两张翻开的牌是否匹配
  checkMatch() {
    const [i1, i2] = this.flippedIndices;
    const card1 = this.cards[i1];
    const card2 = this.cards[i2];
    if (card1.symbol === card2.symbol) {
      this.isLocked = true;
      this.matchTimer = setTimeout(() => {
        this.matchTimer = null;
        if (this.destroyed) return;
        card1.isMatched = true;
        card2.isMatched = true;
        this.matchedPairs++;
        this.updateCardDOM(i1);
        this.updateCardDOM(i2);
        this.flippedIndices = [];
        this.isLocked = false;
        const pairsEl = this.container?.querySelector("#mem-pairs");
        if (pairsEl) pairsEl.textContent = `\u914D\u5BF9: ${this.matchedPairs}/${this.totalPairs}`;
        if (this.checkWin()) {
          this.endGame();
        }
      }, 400);
    } else {
      this.isLocked = true;
      this.flipBackTimer = setTimeout(() => {
        this.flipBackTimer = null;
        if (this.destroyed) return;
        card1.isFlipped = false;
        card2.isFlipped = false;
        this.updateCardDOM(i1);
        this.updateCardDOM(i2);
        this.flippedIndices = [];
        this.isLocked = false;
      }, 800);
    }
  }
  cancelPendingTimers() {
    if (this.matchTimer !== null) {
      clearTimeout(this.matchTimer);
      this.matchTimer = null;
    }
    if (this.flipBackTimer !== null) {
      clearTimeout(this.flipBackTimer);
      this.flipBackTimer = null;
    }
  }
  // 检查是否全部匹配
  checkWin() {
    return this.matchedPairs >= this.totalPairs;
  }
  // 游戏结束
  endGame() {
    this.isGameOver = true;
    this.isPlaying = false;
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    this.score = Math.max(0, 1e3 - (this.moves - this.totalPairs) * 20 - this.timer * 2);
    if (this.score > this.highScore) {
      this.highScore = this.score;
    }
    if (this.gameOverCallback) {
      this.gameOverCallback(this.score);
    }
  }
  // 更新单个卡牌的DOM状态
  updateCardDOM(index) {
    const cardEl = this.container?.querySelector(`.memory-card[data-index="${index}"]`);
    if (!cardEl) return;
    const card = this.cards[index];
    if (card.isMatched) {
      cardEl.classList.add("matched");
      cardEl.classList.remove("flipped");
    } else if (card.isFlipped) {
      cardEl.classList.add("flipped");
    } else {
      cardEl.classList.remove("flipped");
      cardEl.classList.remove("matched");
    }
  }
  // 更新步数显示
  updateMovesDisplay() {
    const el = this.container?.querySelector("#mem-moves");
    if (el) el.textContent = `\u6B65\u6570: ${this.moves}`;
  }
  // 注入CSS样式
  injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      .memory-card {
        perspective: 600px;
        cursor: pointer;
        aspect-ratio: 3/4;
        min-height: 60px;
      }
      .card-inner {
        position: relative;
        width: 100%;
        height: 100%;
        transition: transform 0.5s;
        transform-style: preserve-3d;
      }
      .memory-card.flipped .card-inner {
        transform: rotateY(180deg);
      }
      .card-front, .card-back {
        position: absolute;
        width: 100%;
        height: 100%;
        backface-visibility: hidden;
        border-radius: 8px;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .card-front {
        transform: rotateY(180deg);
        background: #1e293b;
        font-size: 2rem;
        border: 2px solid #334155;
      }
      .card-back {
        background: linear-gradient(135deg, #312e81, #4338ca);
        font-size: 1.5rem;
        color: #818cf8;
        font-weight: bold;
        border: 2px solid #4338ca;
      }
      .memory-card.matched .card-inner {
        transform: rotateY(180deg);
      }
      .memory-card.matched .card-front {
        border-color: #22c55e;
        box-shadow: 0 0 12px rgba(34, 197, 94, 0.5);
        animation: mem-bounce 0.4s ease;
      }
      @keyframes mem-bounce {
        0% { transform: rotateY(180deg) scale(1); }
        50% { transform: rotateY(180deg) scale(1.1); }
        100% { transform: rotateY(180deg) scale(1); }
      }
      .memory-card:not(.flipped):not(.matched):hover .card-back {
        border-color: #6366f1;
        box-shadow: 0 0 8px rgba(99, 102, 241, 0.4);
      }
    `;
    document.head.appendChild(style);
  }
  // 移除注入的样式
  removeStyles() {
    const style = document.getElementById(STYLE_ID);
    if (style) style.remove();
  }
};

// ../../../../../private/tmp/loopcheck-pcA/entries/memory.ts
installEnv({ width: 500, height: 700 });
var reports = [];
function makeGame(difficulty) {
  reports.length = 0;
  const g = new MemoryGame();
  const c = makeContainer(500, 700);
  g.init(c);
  g.onGameOver((s) => reports.push(s));
  if (difficulty) g.difficulty = difficulty;
  g.start();
  return { g, c };
}
function cards(g) {
  return g.cards;
}
async function playAllPairs(g, log = reports) {
  const bySymbol = /* @__PURE__ */ new Map();
  cards(g).forEach((cd, i) => {
    const a = bySymbol.get(cd.symbol) || [];
    a.push(i);
    bySymbol.set(cd.symbol, a);
  });
  let steps = 0;
  for (const idxs of bySymbol.values()) {
    if (steps++ > 200) {
      fail("memory: pair loop did not progress");
      return;
    }
    g.flipCard(idxs[0]);
    g.flipCard(idxs[1]);
    await pump(70);
  }
}
async function main() {
  console.log("--- memory: perfect play to win (easy) ---");
  {
    const { g } = makeGame("easy");
    check(cards(g).length === 12, `easy deals 12 cards (got ${cards(g).length})`);
    await playAllPairs(g);
    console.log("  state: " + describeState(g) + " moves=" + g.moves + " matched=" + g.matchedPairs + " timer=" + g.timer);
    const st = g.getState();
    check(st.isGameOver === true, "win sets isGameOver=true");
    check(g.matchedPairs === g.totalPairs, `all ${g.totalPairs} pairs matched`);
    check(reports.length === 1, `score reported exactly once (got ${reports.length}: ${reports.join(",")})`);
    check(reports[0] > 0, `win score > 0 (${reports[0]})`);
    check(!sweepNaN({ score: g.score, moves: g.moves, timer: g.timer, matchedPairs: g.matchedPairs, totalPairs: g.totalPairs, highScore: g.highScore }).length, "no NaN in numeric fields");
    g.flipCard(0);
    await pump(70);
    check(reports.length === 1, "no second report after post-game-over click");
    check(g.matchedPairs === g.totalPairs, "no state change after game over");
    g.destroy();
  }
  console.log("--- memory: mismatch path, destroy, restart isolation (normal) ---");
  {
    const { g, c } = makeGame("normal");
    const cd = cards(g);
    let b = 1;
    for (let i = 1; i < cd.length; i++) if (cd[i].symbol !== cd[0].symbol) {
      b = i;
      break;
    }
    g.flipCard(0);
    g.flipCard(b);
    await pump(20);
    check(g.flippedIndices.length === 2, "two cards pending during flip-back delay");
    await pump(70);
    check(g.flippedIndices.length === 0 && cd[0].isFlipped === false, "mismatched cards flipped back");
    const timersMid = liveTimers();
    check(timersMid > 0, "clock running while playing");
    g.destroy();
    check(liveTimers() === 0, `destroy cleared all timers (${timersMid} -> ${liveTimers()})`);
    check(liveListenerCount() === 0, "destroy cleared all listeners");
    check(pendingRaf() === 0, "destroy left no rAF");
    check(c.children.length === 0, "destroy emptied container");
    const g2 = new MemoryGame();
    g2.init(makeContainer(500, 700));
    const rep2 = [];
    g2.onGameOver((s) => rep2.push(s));
    g2.start();
    check(cards(g2).every((x) => !x.isFlipped && !x.isMatched), "restart: all cards face down");
    check(g2.moves === 0 && g2.matchedPairs === 0 && g2.timer === 0 && g2.isGameOver === false, "restart: counters zeroed");
    await playAllPairs(g2, rep2);
    check(rep2.length === 1, `restart: exactly one report (${rep2.join(",")})`);
    check(rep2[0] > 0, `restart: score > 0 (${rep2[0]})`);
    g2.destroy();
  }
  console.log("--- memory: hard board + idle leak ---");
  {
    const { g } = makeGame("hard");
    check(cards(g).length === 24, `hard deals 24 cards (got ${cards(g).length})`);
    await playAllPairs(g);
    check(g.getState().isGameOver && reports.length === 1, `hard closes the loop, reports=${reports.join(",")}`);
    const before = liveTimers();
    await pump(3e3);
    check(liveTimers() === before, "idle after game over spawns no extra timers");
    check(reports.length === 1, "idle does not re-report");
    g.destroy();
    check(liveTimers() === 0 && liveListenerCount() === 0, "destroy clean (timers+listeners)");
  }
  console.log("--- memory: difficulty switch refused mid-game (UI contract) ---");
  {
    const { g } = makeGame("normal");
    g.flipCard(0);
    g.setDifficulty("hard");
    check(cards(g).length === 16, "difficulty locked while playing (board unchanged)");
    g.destroy();
    const h = new MemoryGame();
    h.init(makeContainer(500, 700));
    h.start();
    h.isGameOver = true;
    h.setDifficulty("hard");
    check(cards(h).length === 24, "difficulty change from end screen restarts at new size");
    check(h.isGameOver === false && h.isPlaying === true, "end flag cleared by restart");
    h.destroy();
  }
  console.log(getFails() ? `
MEMORY: ${getFails()} failures` : "\nMEMORY: closed loop OK");
}
main();
