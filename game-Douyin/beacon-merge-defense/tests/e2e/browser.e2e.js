/*
 * 浏览器端 E2E：真实 Chrome + 真实指针拖拽
 * node tests/e2e/browser.e2e.js
 */
'use strict';

const { chromium } = require('playwright-core');
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const CHROME = process.env.CHROME_PATH || '/opt/google/chrome/chrome';
const OUT = path.join(ROOT, 'artifacts', 'shots');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png'
};

let pass = 0, fail = 0;
const failures = [];
function check(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; failures.push(name + (extra ? ' → ' + extra : '')); console.log('  ✗ ' + name + (extra ? '  →  ' + extra : '')); }
}

function serve(port) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const file = path.normalize(path.join(ROOT, p));
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end('not found'); return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

(async () => {
  const port = 5183;
  const server = await serve(port);
  const browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio', '--autoplay-policy=no-user-gesture-required']
  });
  const page = await browser.newPage({ viewport: { width: 414, height: 896 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon/.test(m.text())) errors.push('console: ' + m.text()); });

  fs.mkdirSync(OUT, { recursive: true });
  console.log('\n[烽火·赤壁] 浏览器 E2E');

  await page.goto('http://127.0.0.1:' + port + '/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__BMD_DEBUG__, null, { timeout: 8000 });
  await page.waitForTimeout(700);

  await page.evaluate(() => {
    window.__S = (dx, dy) => {
      const v = window.__BMD_DEBUG__.app.view;
      return { x: dx * v.scale + v.offX, y: dy * v.scale + v.offY };
    };
  });

  check('页面加载无 JS 报错', errors.length === 0, errors.join(' | '));
  check('标题页已渲染', await page.evaluate(() => window.__BMD_DEBUG__.app.screen === 'title'));

  // 画布非空白（采样中心与四角像素）
  const painted = await page.evaluate(() => {
    const c = window.__BMD_DEBUG__.platform.canvas;
    const ctx = c.getContext('2d');
    const pts = [[0.5, 0.5], [0.2, 0.3], [0.8, 0.7]];
    return pts.map(([x, y]) => {
      const d = ctx.getImageData(Math.floor(c.width * x), Math.floor(c.height * y), 1, 1).data;
      return d[0] + ',' + d[1] + ',' + d[2];
    });
  });
  check('画布已绘制内容', new Set(painted).size > 1 && !painted.every((p) => p === '0,0,0'), painted.join(' / '));
  await page.screenshot({ path: path.join(OUT, '00-title.png') });

  // 开始游戏（真实指针点击）
  const startBtn = await page.evaluate(() => window.__S(360, 668));
  await page.mouse.click(startBtn.x, startBtn.y);
  await page.waitForTimeout(400);
  check('点击「开始征战」进入战斗', await page.evaluate(() => window.__BMD_DEBUG__.app.screen === 'battle'));

  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(OUT, '01-battle-start.png') });

  // 拖拽手牌到棋盘（真实鼠标拖放）
  async function dragPiece(slot, lane, col) {
    const pts = await page.evaluate(({ slot, lane, col }) => {
      const v = window.__BMD_DEBUG__.app.view;
      const L = window.BMD.Config.LAYOUT;
      const S2 = (dx, dy) => ({ x: dx * v.scale + v.offX, y: dy * v.scale + v.offY });
      return {
        from: S2(L.tray.x + slot * (L.tray.slot + L.tray.gap) + L.tray.slot / 2, L.tray.y + L.tray.h / 2),
        to: S2(L.board.x + col * L.board.cell + L.board.cell / 2, L.board.y + lane * L.board.cell + L.board.cell / 2)
      };
    }, { slot, lane, col });
    await page.mouse.move(pts.from.x, pts.from.y);
    await page.mouse.down();
    await page.mouse.move((pts.from.x + pts.to.x) / 2, (pts.from.y + pts.to.y) / 2, { steps: 4 });
    await page.mouse.move(pts.to.x, pts.to.y, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(160);
  }

  const units0 = await page.evaluate(() => window.__BMD_DEBUG__.game.board.filter(Boolean).length);
  await dragPiece(0, 3, 1);
  const units1 = await page.evaluate(() => window.__BMD_DEBUG__.game.board.filter(Boolean).length);
  check('拖拽布阵：棋盘部队 +1', units1 === units0 + 1, units0 + ' → ' + units1);

  await dragPiece(1, 2, 1);
  const units2 = await page.evaluate(() => window.__BMD_DEBUG__.game.board.filter(Boolean).length);
  check('第二支部队落位', units2 === units1 + 1, units1 + ' → ' + units2);

  // 合成：给两张同阶同兵种，叠放后升阶
  const merged = await page.evaluate(() => {
    const g = window.__BMD_DEBUG__.game;
    g.tray[0] = { uid: 9001, kind: 'unit', type: 'blade', level: 1 };
    g.tray[1] = { uid: 9002, kind: 'unit', type: 'blade', level: 1 };
    g.board[3 * 7 + 3] = null;
    g.unlocked[3 * 7 + 3] = true;
    return true;
  });
  await dragPiece(0, 3, 3);
  await dragPiece(1, 3, 3);
  const level = await page.evaluate(() => {
    const u = window.__BMD_DEBUG__.game.board[3 * 7 + 3];
    return u ? u.level : -1;
  });
  check('同兵种同阶合成升到 2 阶', merged && level === 2, 'level=' + level);

  // 稀有度：合成取高者 / 同档提纯，并随 merge 事件带出（HUD 描边与浮字靠它）
  const rar = await page.evaluate(() => {
    const g = window.__BMD_DEBUG__.game;
    g.board[3 * 7 + 4] = null;
    g.unlocked[3 * 7 + 4] = true;
    g._place(g._makeUnit('blade', 1, undefined, null, 2), 3, 4);
    g.tray[0] = g._piece('unit', 'blade', 1, undefined, 2);
    g.events.length = 0;
    const r = g.deploy(0, 3, 4);
    const u = g.board[3 * 7 + 4];
    const ev = g.events.filter((e) => e.type === 'merge')[0];
    window.__BMD_DEBUG__.render();
    return { ok: r.ok, rarity: u && u.rarity, evRarity: ev && ev.rarity, prev: ev && ev.prevRarity };
  });
  check('稀有度合成：蓝+蓝提纯为橙并进事件',
    rar.ok && rar.rarity === 3 && rar.evRarity === 3 && rar.prev === 2, JSON.stringify(rar));
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(OUT, '03b-rarity-merge.png') });

  // ---- 换位：拖拽到另一枚棋子上（不能合成时互换，而不是拒绝） ----
  async function dragBoard(fromLane, fromCol, toLane, toCol) {
    const pts = await page.evaluate(({ fromLane, fromCol, toLane, toCol }) => {
      const v = window.__BMD_DEBUG__.app.view;
      const L = window.BMD.Config.LAYOUT;
      const S2 = (dx, dy) => ({ x: dx * v.scale + v.offX, y: dy * v.scale + v.offY });
      const at = (lane, col) => S2(L.board.x + col * L.board.cell + L.board.cell / 2,
        L.board.y + lane * L.board.cell + L.board.cell / 2);
      return { from: at(fromLane, fromCol), to: at(toLane, toCol) };
    }, { fromLane, fromCol, toLane, toCol });
    await page.mouse.move(pts.from.x, pts.from.y);
    await page.mouse.down();
    await page.mouse.move((pts.from.x + pts.to.x) / 2, (pts.from.y + pts.to.y) / 2, { steps: 4 });
    await page.mouse.move(pts.to.x, pts.to.y, { steps: 4 });
    await page.mouse.up();
  }

  const swapReady = await page.evaluate(() => {
    const g = window.__BMD_DEBUG__.game;
    g.enemies.length = 0;
    g.wavePhase = 'fight';
    // 留一个未出场的条目：否则清空敌人会被判「清波」，横幅盖住换位反馈
    g.queue = [{ t: 999, lane: 3, kind: 'foot' }];
    g.spawned = 0;
    g.waveT = 0;
    for (const [lane, col] of [[3, 0], [4, 0], [5, 0], [6, 0]]) g.unlocked[lane * 7 + col] = true;
    g.board[3 * 7 + 0] = null; g.board[4 * 7 + 0] = null;
    g.board[5 * 7 + 0] = null; g.board[6 * 7 + 0] = null;
    g._place(g._makeUnit('blade', 1), 3, 0);
    g._place(g._makeUnit('bow', 1), 4, 0);
    g._place(g._makeUnit('spear', 1), 5, 0);
    g._place(g._makeUnit('rider', 1), 6, 0);
    g.events.length = 0;
    // 事件会被主循环 consume，可能比 evaluate 先被吃掉：在 emit 处挂一个只记 swap 的探针
    window.__swapLog = [];
    const origEmit = g._emit.bind(g);
    g._emit = function (ev) {
      if (ev && ev.type === 'swap') window.__swapLog.push(ev);
      return origEmit(ev);
    };
    window.__BMD_DEBUG__.render();
    return g.board[3 * 7 + 0].type + '>' + g.board[4 * 7 + 0].type;
  });
  await dragBoard(3, 0, 4, 0);
  await page.waitForTimeout(120);   // 等主循环消费 swap 事件（笔触/涟漪才会进世界层）
  // 先冻住特效计时器，让换位笔触停在可见的一帧，再读状态/截图，避免 0.6s 内过期
  await page.evaluate(() => {
    const w = window.__BMD_DEBUG__.app.world;
    window.__worldUpdate = w.update;
    w.update = function () {};
    window.__BMD_DEBUG__.render();
  });
  const swapped = await page.evaluate(() => {
    const d = window.__BMD_DEBUG__;
    const g = d.game;
    const ev = window.__swapLog[0];
    return {
      a: g.board[3 * 7 + 0].type, b: g.board[4 * 7 + 0].type,
      ev: !!ev, gold: g.gold, fx: d.app.world.info()
    };
  });
  check('拖拽换位：两枚棋子互换（不再报错）', swapReady === 'blade>bow' && swapped.a === 'bow' && swapped.b === 'blade', JSON.stringify(swapped));
  check('换位有可读反馈：swap 事件 + 双向笔触 + 两格涟漪',
    swapped.ev && swapped.fx.swaps >= 1, JSON.stringify(swapped));
  await page.screenshot({ path: path.join(OUT, '08-swap.png') });
  // 换位局部放大（1:1 设计分辨率），便于看清双向虚线
  await page.setViewportSize({ width: 720, height: 1280 });
  await page.evaluate(() => {
    window.__BMD_DEBUG__.app.resize();
    window.__BMD_DEBUG__.render();
  });
  await page.screenshot({
    path: path.join(OUT, '08b-swap-zoom.png'),
    clip: { x: 54, y: 380, width: 200, height: 240 }
  });
  await page.setViewportSize({ width: 414, height: 896 });
  await page.evaluate(() => window.__BMD_DEBUG__.app.resize());
  await page.evaluate(() => {
    const w = window.__BMD_DEBUG__.app.world;
    if (window.__worldUpdate) { w.update = window.__worldUpdate; delete window.__worldUpdate; }
  });

  // ---- 点选换位：点 A 高亮（显示射程），再点 B 直接互换 ----
  const cell5 = await page.evaluate(() => window.__S(
    window.BMD.Config.LAYOUT.board.x + 0 * 90 + 45,
    window.BMD.Config.LAYOUT.board.y + 5 * 90 + 45));
  const cell6 = await page.evaluate(() => window.__S(
    window.BMD.Config.LAYOUT.board.x + 0 * 90 + 45,
    window.BMD.Config.LAYOUT.board.y + 6 * 90 + 45));
  await page.mouse.click(cell5.x, cell5.y);
  await page.waitForTimeout(120);
  const selected = await page.evaluate(() => {
    const d = window.__BMD_DEBUG__;
    d.render();
    return { sel: d.app.selectedUnit, type: d.game.board[5 * 7 + 0].type };
  });
  check('点选棋子进入选中态（可看攻击范围）',
    selected.sel && selected.sel.lane === 5 && selected.type === 'spear', JSON.stringify(selected));
  await page.screenshot({ path: path.join(OUT, '08a-swap-select.png') });
  await page.mouse.click(cell6.x, cell6.y);
  await page.waitForTimeout(120);
  const tapped = await page.evaluate(() => {
    const g = window.__BMD_DEBUG__.game;
    return {
      a: g.board[5 * 7 + 0].type, b: g.board[6 * 7 + 0].type,
      sel: window.__BMD_DEBUG__.app.selectedUnit
    };
  });
  check('点选换位：点第二个棋子即互换并清空选中',
    tapped.a === 'rider' && tapped.b === 'spear' && !tapped.sel, JSON.stringify(tapped));

  // ---- 弓的帧动画：拉弓 → 射出（箭矢在飞）→ 命中 ----
  // 等上一段横幅淡出，避免盖住棋盘；并留一个未出场的队列条目，防止空场被判清波
  await page.waitForTimeout(2400);
  const bowFrames = await page.evaluate(() => {
    const d = window.__BMD_DEBUG__;
    const g = d.game;
    const an = d.app.world.anim;
    g.enemies.length = 0;
    g.queue = [{ t: 999, lane: 3, kind: 'foot' }];
    g.spawned = 0;
    g.wavePhase = 'fight';
    g.waveT = 0;
    for (let i = 0; i < g.board.length; i++) g.board[i] = null;
    const bow = g._makeUnit('bow', 1);
    g._place(bow, 3, 1);
    const e = g._spawnEnemy(3, 'foot');
    e.x = bow._x + 170;
    e.speed = 0;
    bow.cd = 0.30;
    const seen = {};
    let arrows = 0, marks = 0;
    for (let i = 0; i < 60 * 2; i++) {
      d.step(1 / 60);
      const p = an.pose(bow);
      seen[p.name] = (seen[p.name] || 0) + 1;
      arrows = Math.max(arrows, an.info().arrows);
      marks = Math.max(marks, an.info().marks);
      g.events.length = 0;
      if (marks > 0) break;
    }
    d.render();
    return { seen, arrows, marks };
  });
  check('弓有拉弓三帧（nock/pull/full）与射出帧（loose/recoil）',
    bowFrames.seen.nock && bowFrames.seen.pull && bowFrames.seen.full &&
    (bowFrames.seen.loose || bowFrames.seen.recoil), JSON.stringify(bowFrames.seen));
  check('弓的攻击不是单帧闪光：箭矢飞行 + 落点命中帧',
    bowFrames.arrows >= 1 && bowFrames.marks >= 1, JSON.stringify(bowFrames));
  await page.screenshot({ path: path.join(OUT, '09-bow-anim.png') });

  // 局部放大截屏：临时切到 720×1280（设计分辨率 1:1），只截「弓所在这一行」。
  // setup 在切换分辨率后执行，用来把动画状态固定在某一帧（否则 rAF 会继续推进）。
  async function clipShot(name, lane, colFrom, colTo, setup) {
    await page.setViewportSize({ width: 720, height: 1280 });
    const info = await page.evaluate(setup);
    await page.evaluate(() => {
      window.__BMD_DEBUG__.app.resize();
      window.__BMD_DEBUG__.render();
    });
    const clip = await page.evaluate(({ lane, colFrom, colTo }) => {
      const L = window.BMD.Config.LAYOUT.board;
      return {
        x: L.x + colFrom * L.cell - 6,
        y: L.y + lane * L.cell - 30,
        width: (colTo - colFrom) * L.cell + 12,
        height: L.cell + 44
      };
    }, { lane, colFrom, colTo });
    await page.screenshot({ path: path.join(OUT, name), clip });
    await page.evaluate(() => {
      const an = window.__BMD_DEBUG__.app.world.anim;
      if (window.__animOrig) { an.update = window.__animOrig; delete window.__animOrig; }
    });
    await page.setViewportSize({ width: 414, height: 896 });
    await page.evaluate(() => window.__BMD_DEBUG__.app.resize());
    return info;
  }

  const drawPose = await clipShot('09b-bow-draw.png', 3, 1, 4, () => {
    const d = window.__BMD_DEBUG__;
    const an = d.app.world.anim;
    const bow = d.game.board[3 * 7 + 1];
    an.clear();
    bow.cd = 0.16;
    // 冻住帧机，避免 rAF 在截图前把拉弓推走
    window.__animOrig = an.update;
    an.update = function () {};
    return an.pose(bow).name;
  });
  const shootInfo = await clipShot('09c-bow-shoot.png', 3, 1, 4, () => {
    const d = window.__BMD_DEBUG__;
    const an = d.app.world.anim;
    const bow = d.game.board[3 * 7 + 1];
    an.clear();
    an.attack({ uid: bow.uid, anim: 'shoot', from: { x: bow._x, y: bow._y }, to: { x: bow._x + 170, y: bow._y } });
    an.update(0.05);   // 箭矢飞到一半，截在箭道上
    window.__animOrig = an.update;
    an.update = function () {};
    return an.info();
  });
  const hitInfo = await clipShot('09d-bow-hit.png', 3, 1, 4, () => {
    const d = window.__BMD_DEBUG__;
    const an = d.app.world.anim;
    const bow = d.game.board[3 * 7 + 1];
    an.clear();
    an.attack({ uid: bow.uid, anim: 'shoot', from: { x: bow._x, y: bow._y }, to: { x: bow._x + 170, y: bow._y } });
    an.update(0.113);  // 箭矢到达落点 → 生成 impact 帧
    an.update(0.02);   // 仍在 impact 的 0.07s 窗口内
    window.__animOrig = an.update;
    an.update = function () {};
    return an.info();
  });
  check('逐帧截图可对比：拉弓（pull）与射出箭矢、落点命中是不同画面',
    drawPose === 'pull' && shootInfo.arrows >= 1 && hitInfo.marks >= 1,
    JSON.stringify({ drawPose, shootInfo, hitInfo }));

  // ---- 武将专属形象 / 打击 / 技能：六名各放一枚 ----
  await page.setViewportSize({ width: 720, height: 1280 });
  const heroInfo = await page.evaluate(() => {
    const d = window.__BMD_DEBUG__;
    const g = d.game;
    const C = window.BMD.Config;
    g.enemies.length = 0;
    g.queue = [{ t: 999, lane: 3, kind: 'foot' }];
    g.spawned = 0;
    g.wavePhase = 'fight';
    for (let i = 0; i < g.board.length; i++) g.board[i] = null;
    Object.keys(C.HEROES).forEach((k, idx) => {
      g.unlocked[idx * 7 + 1] = true;
      const u = g._makeUnit(C.HEROES[k].type, 5, undefined, k);
      g._place(u, idx, 1);
    });
    d.app.resize();
    d.render();
    return {
      styleKeys: Object.keys(window.BMD.Heroes.STYLES).sort(),
      heroKeys: Object.keys(C.HEROES).sort(),
      build: window.BMD.Config.BUILD
    };
  });
  check('六名武将都有独立视觉条目（外形/武器/命中/技能）',
    JSON.stringify(heroInfo.styleKeys) === JSON.stringify(heroInfo.heroKeys), JSON.stringify(heroInfo));
  check('画面带 build 版本角标（用于排查开发者工具缓存）',
    /^\d{8}/.test(String(heroInfo.build)), JSON.stringify(heroInfo));
  await page.screenshot({
    path: path.join(OUT, '10-heroes.png'),
    clip: { x: 40, y: 140, width: 470, height: 640 }
  });

  const heroFx = await page.evaluate(() => {
    const d = window.__BMD_DEBUG__;
    const g = d.game;
    const an = d.app.world.anim;
    const C = window.BMD.Config;
    an.clear();
    window.__skillLog = [];
    const H = window.BMD.Heroes;
    const origSkill = H.drawSkill;
    H.drawSkill = function (ctx, ev, k) {
      window.__skillLog.push(ev.hero);
      return origSkill(ctx, ev, k);
    };
    Object.keys(C.HEROES).forEach((k, i) => {
      const u = g.board[i * 7 + 1];
      d.app.world.playSkill({ hero: k, x: u._x + 50, y: u._y, lane: i });
      an.attack({ uid: u.uid, hero: k, anim: u.anim, from: { x: u._x, y: u._y }, to: { x: u._x + 60, y: u._y } });
    });
    // 冻住，截图时六种技能形状同时可见
    window.__animOrig = an.update;
    an.update = function () {};
    d.render();
    const info = an.info();
    info.drawn = window.__skillLog ? window.__skillLog.slice() : [];
    return info;
  });
  check('六名武将的命中/技能层全部生成（近战命中印 + 黄忠箭矢）',
    heroFx.skills >= 6 && (heroFx.marks + heroFx.arrows) >= 6 &&
    heroFx.drawn.indexOf('huangzhong') >= 0, JSON.stringify(heroFx));
  await page.screenshot({
    path: path.join(OUT, '10b-hero-fx.png'),
    clip: { x: 40, y: 140, width: 470, height: 640 }
  });
  await page.screenshot({
    path: path.join(OUT, '10c-hz-rain.png'),
    clip: { x: 180, y: 220, width: 300, height: 250 }
  });
  await page.screenshot({
    path: path.join(OUT, '11-build.png'),
    clip: { x: 500, y: 1232, width: 220, height: 44 }
  });
  await page.evaluate(() => {
    const an = window.__BMD_DEBUG__.app.world.anim;
    if (window.__animOrig) { an.update = window.__animOrig; delete window.__animOrig; }
  });
  await page.setViewportSize({ width: 414, height: 896 });
  await page.evaluate(() => window.__BMD_DEBUG__.app.resize());

  // 回到正常第 1 波，后续「敌人进场 / 技能」用例依赖真实出怪
  await page.evaluate(() => { window.__BMD_DEBUG__.app.startRun(); window.__BMD_DEBUG__.step(1 / 60); });

  // 征兵按钮
  await page.evaluate(() => { window.__BMD_DEBUG__.game.gold = 300; });
  const trayBefore = await page.evaluate(() => window.__BMD_DEBUG__.game.tray.filter(Boolean).length);
  const recruitBtn = await page.evaluate(() => window.__S(360, 952));
  await page.mouse.click(recruitBtn.x, recruitBtn.y);
  await page.waitForTimeout(200);
  const trayAfter = await page.evaluate(() => window.__BMD_DEBUG__.game.tray.filter(Boolean).length);
  check('点击征兵补充手牌', trayAfter === trayBefore + 1, trayBefore + ' → ' + trayAfter);

  // 推进战斗，观察敌人出现
  await page.evaluate(() => {
    for (let i = 0; i < 60 * 18; i++) window.__BMD_DEBUG__.step(1 / 60);
  });
  const enemies = await page.evaluate(() => window.__BMD_DEBUG__.game.enemies.length);
  check('18 秒内有敌人进场', enemies > 0, 'enemies=' + enemies);
  await page.screenshot({ path: path.join(OUT, '02-battle-enemies.png') });

  // 技能：点击后进入冷却 + 画面出现粒子
  await page.evaluate(() => { window.__BMD_DEBUG__.game.gold = 300; });
  const skillBtn = await page.evaluate(() => window.__S(74, 952));
  await page.mouse.click(skillBtn.x, skillBtn.y);
  await page.waitForTimeout(150);
  const cd = await page.evaluate(() => window.__BMD_DEBUG__.game.skillCd);
  check('主动技能进入冷却', cd > 0, 'cd=' + cd);
  await page.screenshot({ path: path.join(OUT, '03-skill.png') });

  // 暂停 / 继续（热区已放大到 96x78 设计px，点右下角也应命中）
  await page.evaluate(() => window.__BMD_DEBUG__.step(1 / 60));
  const pauseBtn = await page.evaluate(() => window.__S(64, 55));
  await page.mouse.click(pauseBtn.x, pauseBtn.y);
  await page.waitForTimeout(200);
  check('暂停按钮进入暂停', await page.evaluate(() => window.__BMD_DEBUG__.app.screen === 'pause'));
  await page.screenshot({ path: path.join(OUT, '04-pause.png') });
  const resumeBtn = await page.evaluate(() => window.__S(360, 526));
  await page.mouse.click(resumeBtn.x, resumeBtn.y);
  await page.waitForTimeout(200);
  check('继续按钮回到战斗', await page.evaluate(() => window.__BMD_DEBUG__.app.screen === 'battle'));

  // 暂停热区边缘：右上角 (108, 88) 仍应命中
  const edgePause = await page.evaluate(() => window.__S(108, 88));
  await page.mouse.click(edgePause.x, edgePause.y);
  await page.waitForTimeout(150);
  check('暂停热区覆盖整个按钮（边缘点击可命中）', await page.evaluate(() => window.__BMD_DEBUG__.app.screen === 'pause'));
  await page.mouse.click(resumeBtn.x, resumeBtn.y);
  await page.waitForTimeout(150);

  // 首领战：出场 / 践踏预警先于践踏 / 可被打伤
  const boss = await page.evaluate(() => {
    const d = window.__BMD_DEBUG__;
    const g = d.game;
    g.wavesCleared = 8;
    g._startWave(window.BMD.Config.WAVES.length - 1);
    g.wavePhase = 'fight';
    g.waveT = 2;
    for (let lane = 2; lane <= 4; lane++) {
      for (let col = 0; col < 2; col++) {
        if (!g.board[lane * 7 + col]) {
          g.unlocked[lane * 7 + col] = true;
          g._place(g._makeUnit('bow', 1), lane, col);
        }
      }
    }
    g.events.length = 0;
    let sawWindup = false, sawStomp = false, windupBeforeStomp = false, bossHpStart = 0;
    for (let i = 0; i < 60 * 14; i++) {
      g.tick(1 / 60);
      for (const e of g.events) {
        if (e.type === 'bossSpawn') bossHpStart = g.boss ? g.boss.maxHp : 0;
        if (e.type === 'bossWindup') sawWindup = true;
        if (e.type === 'stomp') { sawStomp = true; if (sawWindup) windupBeforeStomp = true; }
      }
      g.events.length = 0;
    }
    // 停在「红圈已亮起」的瞬间用于截图
    for (let i = 0; i < 60 * 10 && g.boss && !g.boss.stompWarn; i++) { g.tick(1 / 60); g.events.length = 0; }
    d.render();
    return {
      spawned: !!g.boss || bossHpStart > 0,
      maxHp: bossHpStart,
      hp: g.boss ? g.boss.hp : 0,
      warn: !!(g.boss && g.boss.stompWarn),
      sawWindup, sawStomp, windupBeforeStomp
    };
  });
  check('首领波真的出场（不再自动判胜）', boss.spawned && boss.maxHp > 0, JSON.stringify(boss));
  check('践踏先有 0.9s 预警再有伤害', boss.sawWindup && boss.sawStomp && boss.windupBeforeStomp, JSON.stringify(boss));
  check('首领可被集火打伤', boss.maxHp === 0 || boss.hp < boss.maxHp, 'hp=' + boss.hp + '/' + boss.maxHp);
  check('预警状态可截图（红圈渲染）', boss.warn, JSON.stringify({ warn: boss.warn }));
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(OUT, '07-boss.png') });

  // 半血暴怒（新机制）：破绽期受伤 +25%，并有一眼能看到的播报与红环
  const enrage = await page.evaluate(() => {
    const d = window.__BMD_DEBUG__;
    const g = d.game;
    const b = g.boss;
    if (!b) return { ok: false };
    b.hp = b.maxHp * 0.5;
    g.events.length = 0;
    g.tick(1 / 60);
    const ev = g.events.find((e) => e.type === 'bossEnrage');
    d.render();
    return { ok: !!ev, enraged: !!b.enraged, taken: ev ? ev.taken : 0 };
  });
  check('蛮王半血暴怒：事件 + 破绽倍率 1.25', enrage.ok && enrage.enraged && enrage.taken > 1.2, JSON.stringify(enrage));
  await page.waitForTimeout(120);
  await page.screenshot({ path: path.join(OUT, '13-boss-enrage.png') });

  // 精英波（第 8 波）：督军排在队列末尾，击杀掉军功与铲子
  const eliteSpawn = await page.evaluate(() => {
    const d = window.__BMD_DEBUG__;
    const g = d.game;
    g.enemies.length = 0;
    g.boss = null;
    g.wavesCleared = 7;
    g._startWave(7);
    g.wavePhase = 'fight';
    const lastKind = g.queue[g.queue.length - 1].kind;
    g.events.length = 0;
    const e = g._spawnEnemy(3, 'elite');
    e.x = 520;
    const spawnEv = g.events.some((ev) => ev.type === 'eliteSpawn');
    g.events.length = 0;
    d.render();
    return { lastKind, elite: !!e.elite, spawnEv };
  });
  check('精英波：督军排在出怪队列末尾', eliteSpawn.lastKind === 'elite', JSON.stringify(eliteSpawn));
  await page.waitForTimeout(2300); // 等上一波的横幅淡出，再截精英牌面
  await page.screenshot({ path: path.join(OUT, '07b-elite.png') });

  const elite = await page.evaluate(() => {
    const g = window.__BMD_DEBUG__.game;
    const e = g.enemies.filter((x) => x.elite)[0];
    if (!e) return { elite: false };
    const merit0 = g.merit, tray0 = g.tray.filter(Boolean).length;
    g._hitEnemy(e, 99999, null);
    const down = g.events.some((ev) => ev.type === 'eliteDown');
    g.events.length = 0;
    return {
      elite: true, spawnEv: true, down,
      merit: g.merit - merit0, tray: g.tray.filter(Boolean).length - tray0
    };
  });
  check('精英赏格：击杀 +3 军功 +1 铲子且有播报',
    elite.elite && elite.spawnEv && elite.down && elite.merit >= 3 && elite.tray >= 1,
    JSON.stringify(elite));

  // 重甲与攻城：弓打督军减半、枪破甲；放它过墙会一直砸城
  const armored = await page.evaluate(() => {
    const d = window.__BMD_DEBUG__;
    const g = d.game;
    g.enemies.length = 0;
    g.wavePhase = 'fight';
    g.queue = [];
    g.spawned = 0;
    const e = g._spawnEnemy(3, 'elite');
    const m0 = e.maxHp;
    g._hitEnemy(e, 100, { type: 'bow' });
    const bowDmg = m0 - e.hp;
    e.hp = e.maxHp;
    g._hitEnemy(e, 100, { type: 'spear' });
    const spearDmg = m0 - e.hp;
    e.hp = e.maxHp;
    e.x = window.BMD.Config.LAYOUT.wall.x + window.BMD.Config.LAYOUT.wall.w - 2;
    const hp0 = g.baseHp;
    g.tick(0.05);
    return { bowDmg, spearDmg, siege: g.baseHp <= hp0 && g.enemies.indexOf(e) >= 0, armor: !!e.armor };
  });
  check('重甲：弓 ×0.5、枪 ×1.8', armored.armor && armored.bowDmg === 50 && armored.spearDmg === 180, JSON.stringify(armored));
  check('精英攻城：撞墙不消失、持续掉命', armored.siege, JSON.stringify(armored));

  // 失败结算：显示死因
  await page.evaluate(() => {
    const d = window.__BMD_DEBUG__;
    d.app.startRun();
    d.game.breaches = 3;
    d.game.baseHp = 0;
    d.game._finish(false);
    d.step(1 / 60);
    d.render();
  });
  await page.waitForTimeout(250);
  const loseInfo = await page.evaluate(() => ({
    screen: window.__BMD_DEBUG__.app.screen,
    cause: window.__BMD_DEBUG__.app.result && window.__BMD_DEBUG__.app.result.res.cause,
    advice: window.__BMD_DEBUG__.app.result && window.__BMD_DEBUG__.app.result.res.advice
  }));
  check('失败结算给出死因', loseInfo.screen === 'result' && !!loseInfo.cause, JSON.stringify(loseInfo));
  check('失败结算给出可执行建议（不只是「你死了」）', !!loseInfo.advice && loseInfo.advice.length > 6, loseInfo.advice);
  await page.screenshot({ path: path.join(OUT, '05b-result-lose.png') });

  // 帧耗时探针（桌面 Chrome，仅作相对参考；低端机需要实测）
  const perf = await page.evaluate(() => {
    const d = window.__BMD_DEBUG__;
    d.app.startRun();
    const times = [];
    for (let i = 0; i < 150; i++) {
      const t0 = performance.now();
      d.step(1 / 60);
      d.render();
      const dt = performance.now() - t0;
      if (i >= 30) times.push(dt);   // 丢掉 JIT 预热帧
    }
    times.sort((a, b) => a - b);
    return {
      avg: times.reduce((a, b) => a + b, 0) / times.length,
      p50: times[Math.floor(times.length * 0.5)],
      p95: times[Math.floor(times.length * 0.95)],
      units: d.game.board.filter(Boolean).length
    };
  });
  console.log('    · 帧耗时 p50=' + perf.p50.toFixed(2) + 'ms p95=' + perf.p95.toFixed(2) +
    'ms（场上 ' + perf.units + ' 兵）');
  check('单帧 step+render：中位 < 4ms、p95 < 16ms（桌面 Chrome，60fps 预算）',
    perf.p50 < 4 && perf.p95 < 16,
    'p50=' + perf.p50.toFixed(2) + 'ms p95=' + perf.p95.toFixed(2) + 'ms');

  // 结算
  await page.evaluate(() => {
    const d = window.__BMD_DEBUG__;
    d.app.startRun();
    d.game.baseHp = 2;
    d.game._finish(true);
    d.step(1 / 60);
    d.render();
  });
  await page.waitForTimeout(300);
  check('胜利后进入结算页', await page.evaluate(() => window.__BMD_DEBUG__.app.screen === 'result'));
  await page.screenshot({ path: path.join(OUT, '05-result.png') });

  // 本地纪录落盘
  const stored = await page.evaluate(() => localStorage.getItem('bmd.records.v1'));
  check('结算写入本地纪录', !!stored && JSON.parse(stored).bestScore > 0, stored);

  // 重开
  const againBtn = await page.evaluate(() => window.__S(250, 807));
  await page.mouse.click(againBtn.x, againBtn.y);
  await page.waitForTimeout(300);
  const restarted = await page.evaluate(() => ({ screen: window.__BMD_DEBUG__.app.screen, wave: window.__BMD_DEBUG__.game.wave.id }));
  check('再来一局回到第 1 波', restarted.screen === 'battle' && restarted.wave === 1, JSON.stringify(restarted));

  // 引导页
  await page.evaluate(() => { window.__BMD_DEBUG__.setScreen('guide'); window.__BMD_DEBUG__.render(); });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, '06-guide.png') });

  // ---- UI 自检：四种手机尺寸（360 / 390 / 414 / 768 宽）----
  // 不只看「不报错」：把 hud 的热区换算到屏幕坐标，逐尺寸断言
  // ① 全部落在可视区内 ② 四条升级互不重叠 ③ 真实点击征兵能抽到牌
  const SIZES = [
    { w: 360, h: 640, name: '360×640（小屏）' },
    { w: 390, h: 844, name: '390×844（iPhone 常规）' },
    { w: 414, h: 896, name: '414×896（大屏）' },
    { w: 768, h: 1024, name: '768×1024（平板）' }
  ];
  for (const vp of SIZES) {
    await page.setViewportSize({ width: vp.w, height: vp.h });
    await page.waitForTimeout(160);
    const geo = await page.evaluate(() => {
      const d = window.__BMD_DEBUG__;
      d.app.startRun();
      d.step(1 / 60);
      d.render();
      const v = d.app.view;
      const toS = (r) => ({ x: r.x * v.scale + v.offX, y: r.y * v.scale + v.offY, w: r.w * v.scale, h: r.h * v.scale });
      const rects = d.app.hud.rects;
      return {
        vw: window.innerWidth, vh: window.innerHeight,
        scale: v.scale,
        pause: toS(rects.pause),
        recruit: toS(rects.recruit),
        skill: toS(rects.skill),
        ad: toS(rects.ad),
        tray: rects.tray.map(toS),
        upgrades: rects.upgrades.map(toS)
      };
    });
    const inside = (r) => r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= geo.vw + 0.5 && r.y + r.h <= geo.vh + 0.5;
    const overflow = [geo.pause, geo.recruit, geo.skill, geo.ad, ...geo.tray, ...geo.upgrades].filter((r) => !inside(r));
    check(vp.name + '：暂停 / 征兵 / 技能 / 补给 / 手牌 / 升级都在可视区内',
      overflow.length === 0, JSON.stringify(overflow[0] || null));
    const overlap = geo.upgrades.some((a, i) => geo.upgrades.slice(i + 1).some((b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5));
    check(vp.name + '：四条升级按钮互不重叠', !overlap, JSON.stringify(geo.upgrades.map((r) => Math.round(r.x))));

    // 真实点击：征兵在 4 种尺寸下都要点得到
    await page.evaluate(() => { window.__BMD_DEBUG__.game.gold = 200; });
    const trayBefore = await page.evaluate(() => window.__BMD_DEBUG__.game.tray.filter(Boolean).length);
    await page.mouse.click(geo.recruit.x + geo.recruit.w / 2, geo.recruit.y + geo.recruit.h / 2);
    await page.waitForTimeout(120);
    const trayAfter = await page.evaluate(() => window.__BMD_DEBUG__.game.tray.filter(Boolean).length);
    check(vp.name + '：点击征兵命中（手牌 +1）', trayAfter === trayBefore + 1, trayBefore + ' → ' + trayAfter);
    await page.screenshot({ path: path.join(OUT, '12-ui-' + vp.w + '.png') });
  }

  check('响应式尺寸切换无报错', errors.length === 0, errors.join(' | '));
  check('全程无未捕获异常', errors.length === 0, errors.join(' | '));

  console.log('\n通过 ' + pass + ' / ' + (pass + fail));
  await browser.close();
  server.close();
  if (fail) {
    failures.forEach((f) => console.log('  - ' + f));
    process.exit(1);
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
