'use strict';

/**
 * 假 tt 冒烟测试：在 Node 中用最小 Canvas 2D 桩 + 假抖音 API 启动真实 game.js，
 * 走完 菜单 → 引导 → 战斗 → 技能 → 暂停 → 升级 → 失败 → Mock 广告复活 的链路。
 */
// 抖音/微信开发者工具会把工程根目录下的脚本一起编译，静态的 `node:` 协议引用会让
// 编译期直接失败（Can't resolve 'node:assert', unknown protocol）。这里改成经变量调用，
// 打包器无法静态解析；Node 下行为完全不变（这些文件只在 Node 里跑）。
const nodeRequire = typeof require === 'function' ? require : null;

const test = nodeRequire('node:test');
const assert = nodeRequire('node:assert');
const path = nodeRequire('node:path');

const VIEW = { width: 390, height: 844 };

function makeGradient() {
  return { addColorStop() {} };
}

function makeContext() {
  const base = {
    measureText(text) { return { width: String(text).length * 13 }; },
    createLinearGradient: makeGradient,
    createRadialGradient: makeGradient,
    setLineDash() {},
    canvas: { width: VIEW.width * 2, height: VIEW.height * 2 }
  };
  return new Proxy(base, {
    get(target, prop) {
      if (prop in target) return target[prop];
      return function () {};
    },
    set(target, prop, value) {
      target[prop] = value;
      return true;
    }
  });
}

test('假 tt 环境完整冒烟', async () => {
  const ctx = makeContext();
  const canvas = {
    width: 0,
    height: 0,
    getContext() { return ctx; }
  };

  let touchStart = null;
  const touchMove = null;
  const touchEnd = null;
  const storage = {};
  const toasts = [];

  const tt = {
    createCanvas() { return canvas; },
    getSystemInfoSync() {
      return {
        windowWidth: VIEW.width,
        windowHeight: VIEW.height,
        screenWidth: VIEW.width,
        screenHeight: VIEW.height,
        pixelRatio: 2
      };
    },
    onTouchStart(cb) { touchStart = cb; },
    onTouchMove() {},
    onTouchEnd() {},
    onTouchCancel() {},
    onWindowResize() {},
    onShow() {},
    onHide() {},
    getStorageSync(key) { return storage[key] == null ? '' : storage[key]; },
    setStorageSync(key, value) { storage[key] = value; },
    createInnerAudioContext() {
      return { volume: 1, src: '', stop() {}, play() {}, destroy() {} };
    },
    vibrateShort() {},
    showToast(opt) { toasts.push(opt && opt.title); }
  };

  let rafCb = null;
  let rafSeq = 0;
  let clock = 1000;

  global.tt = tt;
  global.requestAnimationFrame = function (cb) {
    rafCb = cb;
    return ++rafSeq;
  };
  global.cancelAnimationFrame = function () {};
  global.__CBH_STARTED__ = false;
  global.__CBH_APP__ = null;
  global.__CBH_DEBUG__ = null;

  const gameDir = path.resolve(__dirname, '..');
  const entry = path.join(gameDir, 'game.js');
  const srcDir = path.join(gameDir, 'src') + path.sep;
  Object.keys(require.cache).forEach((key) => {
    if (key.indexOf(gameDir) === 0) delete require.cache[key];
  });

  require(entry);

  const app = global.__CBH_APP__;
  const debug = global.__CBH_DEBUG__;
  assert.ok(app, '应用应启动');
  assert.ok(debug, '调试接口应挂载');
  assert.equal(app.screen, 'menu');
  assert.equal(app.platform.kind, 'tt');
  assert.ok(canvas.width > 0, 'tt Canvas 应被初始化');

  // 视口映射取渲染层真实值（长屏会纵向延展，写死 min(720,1280) 会点空）
  const r = app.renderer;
  const scale = r.scale;
  const offX = r.offsetX;
  const offY = r.offsetY;
  function css(x, y) { return { x: x * scale + offX, y: y * scale + offY }; }
  /** 点 layout 里的矩形/圆形中心，避免把设计坐标写死进测试 */
  function tapRect(rect) {
    const lx = rect.w == null ? rect.x : rect.x + rect.w / 2;
    const ly = rect.h == null ? rect.y : rect.y + rect.h / 2;
    tap(lx, ly);
  }
  const L = app.Layout ? app.Layout.L : global.CBH.Layout.L;
  const Layout = app.Layout || global.CBH.Layout;

  function frames(n) {
    for (let i = 0; i < n; i++) {
      assert.ok(typeof rafCb === 'function', '帧回调应存在');
      const cb = rafCb;
      rafCb = null;
      clock += 16.7;
      cb(clock);
    }
  }

  function tap(logicalX, logicalY) {
    const p = css(logicalX, logicalY);
    const touch = { identifier: 1, clientX: p.x, clientY: p.y };
    assert.ok(touchStart, '应注册 tt.onTouchStart');
    touchStart({ changedTouches: [touch], touches: [touch] });
  }

  frames(5);
  assert.equal(app.screen, 'menu');

  // 首次进入 → 引导
  tapRect(L.menu.start);
  frames(2);
  assert.equal(app.screen, 'tutorial');
  assert.equal(storage.cbh_tutorial, undefined);

  // 引导 → 战斗
  tapRect(L.tutorial.go);
  frames(2);
  assert.equal(app.screen, 'battle');
  assert.equal(app.core.state, 'battle');
  assert.equal(storage.cbh_tutorial, '1');

  frames(180);
  const state1 = debug.getState();
  assert.ok(state1.time > 2, '模拟时间应推进');
  assert.ok(state1.enemyCount > 0, '应有敌人入场');

  // 技能按钮
  tapRect(L.dash);
  frames(2);
  assert.ok(app.core.player.dashCd > 0, '突刺应进入冷却');

  // 暂停 / 恢复
  tapRect(L.pause);
  frames(2);
  assert.equal(app.core.state, 'paused');
  tapRect(L.pauseMenu.resume);
  frames(2);
  assert.equal(app.core.state, 'battle');

  // 切后台自动暂停
  global.__cbhOnHide();
  assert.equal(app.core.state, 'paused');
  tapRect(L.pauseMenu.resume);
  frames(2);

  // 清波 → 三选一 → 选卡
  app.core.debugFinishWave();
  app.handleEvents(app.core.drainEvents());
  frames(2);
  assert.equal(app.core.state, 'upgrade');
  assert.equal(app.core.upgradeChoices.length, 3);
  tapRect(Layout.upgradeCardRect(0));
  frames(2);
  assert.equal(app.core.state, 'battle');
  assert.equal(app.core.wave, 2);

  // 失败 → Mock 广告 → 复活
  app.core.adou.invuln = 0;
  app.core.damageAdou(99, 'test');
  app.handleEvents(app.core.drainEvents());
  frames(2);
  assert.equal(app.core.state, 'lose');

  tapRect(L.result.revive);
  frames(2);
  assert.equal(app.mockAd.active, true);
  assert.equal(app.mockAd.kind, 'revive');

  frames(200);
  assert.ok(app.mockAd.remain <= 0, 'Mock 倒计时应结束');
  tapRect(L.mockAd.skip);
  frames(4);
  assert.equal(app.core.state, 'battle');
  assert.equal(app.core.reviveUsed, true);
  assert.equal(app.mockAd.active, false);
  assert.ok(app.core.adou.hearts >= 2);

  // 再跑一段，确认没有异常
  frames(120);
  assert.ok(toasts.length >= 0);

  delete global.tt;
  delete global.requestAnimationFrame;
  delete global.cancelAnimationFrame;
  global.__CBH_STARTED__ = false;
});
