/**
 * 浏览器 E2E：真实 Chromium 加载 index.html，覆盖
 * 菜单/设置/难度/引导/战斗/摇杆/多指/技能/伤害数字密度/波次预告/三选一/
 * 首领/暂停/失败/评级/纪录/Mock 复活/胜利/一键重开，并输出截图与录屏。
 *
 * 运行：npm install && npx playwright install chromium && npm run e2e
 * 若环境已有 Chrome，可设置 CHROME_PATH=/path/to/chrome
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'screenshots');
const VIDEO_TMP = path.join(SHOTS, '.video');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(VIDEO_TMP, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webm': 'video/webm',
  '.css': 'text/css'
};

function createServer() {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const file = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
    if (!file.startsWith(ROOT)) {
      res.writeHead(403);
      res.end('forbidden');
      return;
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  const candidates = [
    '/opt/google/chrome/chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ];
  for (const p of candidates) if (fs.existsSync(p)) return p;
  return undefined;
}

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail: detail || '' });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
  if (!ok) throw new Error('E2E 断言失败: ' + name + (detail ? ' ' + detail : ''));
}

let server;
let browser;
let context;
let page;
let video;

try {
  server = await createServer();
  const port = server.address().port;

  const launchOpts = {
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required']
  };
  const exe = chromePath();
  if (exe) launchOpts.executablePath = exe;
  browser = await chromium.launch(launchOpts);

  context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    recordVideo: { dir: VIDEO_TMP, size: { width: 390, height: 844 } }
  });
  page = await context.newPage();
  video = page.video();

  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') pageErrors.push('console: ' + m.text());
  });

  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForFunction(() => window.__CBH_DEBUG__ && window.CBH && window.CBH.Main);
  await page.waitForTimeout(700);

  // 视口映射一律取渲染层的真实值：长屏会做纵向延展，写死 min(720,1280) 会点空
  const vp = await page.evaluate(() => {
    const r = window.__CBH_APP__.renderer;
    return { scale: r.scale, offX: r.offsetX, offY: r.offsetY };
  });
  const css = (x, y) => ({ x: x * vp.scale + vp.offX, y: y * vp.scale + vp.offY });
  const clickLogical = async (x, y) => {
    const p = css(x, y);
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(220);
  };
  /** 取 layout 矩形的屏幕坐标；fx/fy 是矩形内的相对位置（圆用圆心） */
  const pointOf = (src, fx = 0.5, fy = 0.5) => page.evaluate(({ code, fx, fy }) => {
    const r = window.__CBH_APP__.renderer;
    // eslint-disable-next-line no-new-func
    const rect = new Function('L', 'Layout', 'return ' + code)(window.CBH.Layout.L, window.CBH.Layout);
    const lx = rect.w == null ? rect.x : rect.x + rect.w * fx;
    const ly = rect.h == null ? rect.y : rect.y + rect.h * fy;
    return { x: lx * r.scale + r.offsetX, y: ly * r.scale + r.offsetY };
  }, { code: src, fx, fy });
  /** 按 layout 里的矩形点（避免把设计坐标写死进测试） */
  const clickRect = async (src, fx, fy) => {
    const p = await pointOf(src, fx, fy);
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(220);
  };
  const state = () => page.evaluate(() => window.__CBH_DEBUG__.getState());
  const shot = async (name) => {
    await page.screenshot({ path: path.join(SHOTS, name) });
  };

  let s = await state();
  check('浏览器启动进入菜单', s.screen === 'menu' && s.state === 'menu', JSON.stringify({ screen: s.screen }));
  check('菜单有难度选择与本地纪录', s.difficultyId === 'normal' && !!s.records && !!s.records.normal, s.difficultyId);
  await shot('01-menu.png');

  // 设置：三项开关
  await page.evaluate(() => window.__CBH_DEBUG__.openSettings());
  await page.waitForTimeout(150);
  await shot('02-settings.png');
  const settingsBefore = (await state()).settings;
  await clickRect('L.settings.audio');
  await clickRect('L.settings.damage');
  s = await state();
  check('设置面板可关闭音效/伤害数字',
    s.settings.audio === !settingsBefore.audio && s.settings.damage === !settingsBefore.damage,
    JSON.stringify(s.settings));
  await clickRect('L.settings.close');
  s = await state();
  check('设置面板可关闭', s.settingsOpen === false);
  await page.evaluate(() => {
    window.__CBH_DEBUG__.setSetting('audio', true);
    window.__CBH_DEBUG__.setSetting('damage', true);
  });

  // 难度：切到「都督」
  await clickRect('Layout.difficultyRect(2)');
  s = await state();
  check('菜单可切换难度', s.difficultyId === 'hard', s.difficultyId);
  await shot('03-menu-hard.png');

  // 开始 → 引导
  await clickRect('L.menu.start');
  s = await state();
  check('开始按钮进入引导', s.screen === 'tutorial', s.screen);
  await shot('04-tutorial.png');
  await clickRect('L.tutorial.go');
  await page.waitForTimeout(900);
  s = await state();
  check('引导后进入战斗', s.screen === 'battle' && s.state === 'battle' && s.wave === 1, `wave=${s.wave} diff=${s.difficultyId}`);
  check('开局有波次预告构成', Array.isArray(s.waveComposition) && s.waveComposition.length > 0,
    JSON.stringify(s.waveComposition));
  check('开局有兵符钱与 4 格兵营', s.coins > 0 && Array.isArray(s.tray) && s.tray.length === 4,
    `coins=${s.coins} tray=${JSON.stringify(s.tray)}`);
  check('敌军从棋盘上方压下来', s.enemyCount > 0 && await page.evaluate(() => {
    const c = window.__CBH_APP__.core;
    const a = window.CBH.Config.ARENA;
    // 出怪带上沿在棋盘顶部 24~220 之间（含左右两侧切入）
    return c.enemies.every((e) => e.y < a.top + 260);
  }), `enemies=${s.enemyCount}`);
  check('首局教练：开局给第 1 步（合成）', s.coach.active === true && s.coach.step === 0 && s.coach.text.indexOf('合成') === 0,
    JSON.stringify(s.coach));

  // 汉字特效：契约加载 + 赵云挥枪走「事件 → 契约绑定 → 特效实例」链路
  const contractOk = await page.evaluate(() => {
    const c = window.CBH_VFX_CONTRACT;
    const keys = ['gong', 'qiang', 'dao', 'qi', 'yun', 'dou'];
    return !!c && keys.every((k) => c.units[k] && ['idle', 'selected', 'attack', 'hit', 'death']
      .every((st) => c.units[k].states[st]));
  });
  check('特效契约加载且六单位五状态齐备', contractOk);

  const playerFx = await page.evaluate(async () => {
    const app = window.__CBH_APP__;
    const core = app.core;
    const e = core.debugSpawnAt('spear', core.player.x + 44, core.player.y);
    if (e) e.spawning = 0;
    for (let i = 0; i < 24; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const inst = window.__CBH_DEBUG__.vfxInstance('player');
      if (inst) return { state: inst.state, unit: inst.unit };
    }
    return null;
  });
  check('赵云挥枪触发 player 攻击特效', !!playerFx && playerFx.state === 'attack',
    JSON.stringify(playerFx));

  // 摇杆移动 + 多指不抢摇杆
  const startX = await page.evaluate(() => window.__CBH_APP__.core.player.x);
  const p1 = css(250, 700);
  await page.mouse.move(p1.x, p1.y);
  await page.mouse.down();
  const p2 = css(340, 700);
  await page.mouse.move(p2.x, p2.y, { steps: 8 });
  await page.waitForTimeout(600);
  const movedX = await page.evaluate(() => window.__CBH_APP__.core.player.x);
  await page.mouse.up();
  check('虚拟摇杆可移动赵云', Math.abs(movedX - startX) > 20, `${startX.toFixed(1)} -> ${movedX.toFixed(1)}`);

  const multi = await page.evaluate(async () => {
    const app = window.__CBH_APP__;
    const canvas = app.platform.canvas;
    const rect = canvas.getBoundingClientRect();
    const rr = app.renderer;
    const sc = rr.scale;
    const ox = rr.offsetX;
    const oy = rr.offsetY;
    const pt = (x, y) => ({ clientX: rect.left + x * sc + ox, clientY: rect.top + y * sc + oy });
    const ev = (type, id, x, y) => {
      const p = pt(x, y);
      canvas.dispatchEvent(new PointerEvent(type, {
        pointerId: id, pointerType: 'touch', isPrimary: id === 11, bubbles: true, cancelable: true,
        clientX: p.clientX, clientY: p.clientY
      }));
    };
    ev('pointerdown', 11, 260, 700);
    ev('pointermove', 11, 320, 700);
    await new Promise((r) => setTimeout(r, 100));
    const before = app.input.joyId;
    ev('pointerdown', 12, 150, 520);
    await new Promise((r) => setTimeout(r, 100));
    const after = app.input.joyId;
    ev('pointerup', 11, 320, 700);
    ev('pointerup', 12, 150, 520);
    return { before, after };
  });
  check('第二根手指不会抢走摇杆', multi.before === 11 && multi.after === 11, JSON.stringify(multi));

  // 三个技能
  await clickRect('L.dash');
  const dashCd = await page.evaluate(() => window.__CBH_APP__.core.player.dashCd);
  check('突刺按钮触发技能并进入冷却', dashCd > 0, `dashCd=${dashCd.toFixed(2)}`);
  await clickRect('L.taunt');
  const tauntCd = await page.evaluate(() => window.__CBH_APP__.core.player.tauntCd);
  check('威喝按钮触发嘲讽并进入冷却', tauntCd > 0, `tauntCd=${tauntCd.toFixed(2)}`);

  // 伤害数字密度：8 个敌人贴身时同屏数字不超过 6
  const density = await page.evaluate(async () => {
    const app = window.__CBH_APP__;
    const core = app.core;
    core.enemies = [];
    const spots = [[-70, 0], [70, 0], [0, -70], [0, 70], [-60, -60], [60, -60], [-60, 60], [60, 60]];
    spots.forEach(([dx, dy], i) => {
      window.__CBH_DEBUG__.spawnAt(i % 3 === 0 ? 'shield' : 'spear', core.player.x + dx, core.player.y + dy);
    });
    let peak = 0;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 100));
      peak = Math.max(peak, app.fx.floaters.filter((f) => f.kind === 'damage').length);
    }
    return peak;
  });
  check('同屏伤害数字有上限', density <= 6, `peak=${density}`);

  // 摆一个能代表实战的画面：敌军从上方压下来，赵云守在营前
  await page.evaluate(() => {
    const app = window.__CBH_APP__;
    const a = window.CBH.Config.ARENA;
    app.core.enemies = [];
    app.core.player.x = 360;
    app.core.player.y = a.bottom - 110;
    [[150, 80], [360, 40], [560, 90], [260, 130]].forEach(([x, dy], i) => {
      const e = app.core.debugSpawnAt(i === 2 ? 'archer' : 'spear', x, a.top + dy);
      if (e) e.spawning = 0;
    });
  });
  await page.waitForTimeout(700);
  await shot('05-battle.png');

  // 兵营：点两张同兵符合成 → 再点一次进入放置 → 点棋盘格出阵
  await clickRect('Layout.traySlotRect(0)');
  s = await state();
  check('点选兵符触发 selected 汉字特效',
    !!(await page.evaluate(() => {
      const i = window.__CBH_DEBUG__.vfxInstance('t0');
      return i && i.state === 'selected';
    })),
    JSON.stringify(await page.evaluate(() => window.__CBH_DEBUG__.vfxInstance('t0'))));
  await clickRect('Layout.traySlotRect(1)');
  s = await state();
  check('点两张同兵符合成 Lv2', !!(s.tray[1] && s.tray[1].level === 2), JSON.stringify(s.tray));
  check('教练跟进到第 2 步（出阵）', s.coach.active === true && s.coach.step === 1 && s.coach.text.indexOf('出阵') === 0,
    JSON.stringify(s.coach));

  // 放置模式：再点一次 Lv2 兵符，不再由系统分配位置
  await clickRect('Layout.traySlotRect(1)');
  await clickRect('Layout.traySlotRect(1)');
  s = await state();
  check('Lv2 兵符进入放置模式（玩家有布局权）', !!s.placeMode && s.placeMode.slot === 1,
    JSON.stringify(s.placeMode));
  await shot('18-place-mode.png');

  // 非法格：营地格要说明原因，且不消耗兵符
  const campCenter = await page.evaluate(() => {
    const cell = window.__CBH_APP__.core.campCell();
    return window.__CBH_DEBUG__.cellCenter(cell.col, cell.row);
  });
  await clickLogical(campCenter.x, campCenter.y);
  s = await state();
  check('营地格拒绝出阵并明说原因', s.companions.length === 0 && !!s.placeMode && s.toast === '营地格要留给阿斗',
    JSON.stringify({ companions: s.companions.length, placeMode: !!s.placeMode, toast: s.toast }));

  // 合法格：后排 = 守营
  const rear = await page.evaluate(() => window.__CBH_DEBUG__.cellCenter(1, 4));
  await clickLogical(rear.x, rear.y);
  s = await state();
  check('放到指定后排格，友军职责为守营', s.companions.length === 1 &&
    s.companions[0].col === 1 && s.companions[0].row === 4 && s.companions[0].role === 'guard',
    JSON.stringify(s.companions));
  check('教练跟进到第 3 步（护幼）', s.coach.active === true && s.coach.step === 2 && s.coach.text.indexOf('护幼') === 0,
    JSON.stringify(s.coach));

  // 前排 = 陷阵（放置后能看出前后排差异）
  await page.evaluate(() => { window.__CBH_APP__.core.tray[2] = { kind: 'dao', level: 2 }; });
  await clickRect('Layout.traySlotRect(2)');
  await clickRect('Layout.traySlotRect(2)');
  const front = await page.evaluate(() => window.__CBH_DEBUG__.cellCenter(2, 0));
  await clickLogical(front.x, front.y);
  s = await state();
  check('放到前排格，友军职责为陷阵', s.companions.length === 2 &&
    s.companions[1].row === 0 && s.companions[1].role === 'van', JSON.stringify(s.companions));

  // 拖拽：从兵符拖到棋盘格也能出阵
  await page.evaluate(() => { window.__CBH_APP__.core.tray[3] = { kind: 'qiang', level: 2 }; });
  const dragFrom = await pointOf('Layout.traySlotRect(3)');
  const dragTo = await page.evaluate(() => {
    const r = window.__CBH_APP__.renderer;
    const c = window.__CBH_DEBUG__.cellCenter(3, 2);
    return { x: c.x * r.scale + r.offsetX, y: c.y * r.scale + r.offsetY };
  });
  await page.mouse.move(dragFrom.x, dragFrom.y);
  await page.mouse.down();
  await page.mouse.move(dragTo.x, dragTo.y, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(260);
  s = await state();
  check('拖拽兵符到棋盘也能出阵', s.companions.length === 3 && s.companions[2].role === 'mid',
    JSON.stringify(s.companions));

  // 取消：再点同一张兵符退出放置模式，不出阵
  await page.evaluate(() => { window.__CBH_APP__.core.tray[0] = { kind: 'qiang', level: 3 }; });
  await clickRect('Layout.traySlotRect(0)');
  await clickRect('Layout.traySlotRect(0)');
  s = await state();
  const hadPlace = !!s.placeMode;
  await clickRect('Layout.traySlotRect(0)');
  s = await state();
  check('再点兵符可取消出阵', hadPlace && !s.placeMode && s.companions.length === 3,
    JSON.stringify({ hadPlace, placeMode: !!s.placeMode, companions: s.companions.length }));

  // 换位：点已出阵友军 → 点空格；扣兵符钱 + 进入冷却
  await page.evaluate(() => {
    const app = window.__CBH_APP__;
    // 清场并挂远期出怪，避免击杀收入干扰“扣 4 兵符钱”的精确断言
    app.core.spawnPlan = [{ t: 999, type: 'spear' }];
    app.core.spawnIndex = 0;
    app.core.enemies = [];
    app.core.projectiles = [];
  });
  s = await state();
  const mover = s.companions[1];
  const moverPos = await page.evaluate((cid) => {
    const c = window.__CBH_APP__.core.findCompanion(cid);
    return { x: c.x, y: c.y };
  }, mover.id);
  const coinsBeforeMove = s.coins;
  await clickLogical(moverPos.x, moverPos.y);
  s = await state();
  check('点已出阵友军进入换位模式', !!s.moveMode && s.moveMode.cid === mover.id,
    JSON.stringify(s.moveMode));
  await shot('20-move-mode.png');
  const moveTarget = await page.evaluate(() => window.__CBH_DEBUG__.cellCenter(4, 2));
  await clickLogical(moveTarget.x, moveTarget.y);
  s = await state();
  const moved = s.companions.find((c) => c.id === mover.id);
  check('换位成功：位置更新、扣兵符钱、进入冷却',
    !!moved && moved.col === 4 && moved.row === 2 &&
    s.coins === coinsBeforeMove - s.companionMoveCost && s.companionMoveCd > 0,
    JSON.stringify({ moved, coins: s.coins, before: coinsBeforeMove, cd: s.companionMoveCd, cost: s.companionMoveCost }));
  check('换位后的职责按新行号重算', !!moved && moved.role === 'mid', JSON.stringify(moved));

  // 冷却中不能再换（防无限 reposition）
  await clickLogical(moveTarget.x, moveTarget.y);
  s = await state();
  check('换位冷却中不能连续 reposition', !s.moveMode && s.toast.indexOf('换位冷却') >= 0,
    JSON.stringify({ moveMode: s.moveMode, toast: s.toast }));

  // 友军独立血量：挡刀/受击会掉血，快死时血条变红
  const hurt = await page.evaluate(() => {
    const app = window.__CBH_APP__;
    const c = app.core.findCompanion(app.core.companions[0].id);
    const before = c.hp;
    window.__CBH_DEBUG__.hurtCompanion(c.id, 55);
    return { cid: c.id, before: before, hp: c.hp, maxHp: c.maxHp };
  });
  s = await state();
  const hurtSnap = s.companions.find((c) => c.id === hurt.cid);
  check('友军有独立血量且受击掉血',
    hurt.hp === hurt.before - 55 && !!hurtSnap && hurtSnap.hp === hurt.hp && hurtSnap.hpPct < 0.8,
    JSON.stringify({ hurt, snap: hurtSnap }));
  await shot('21-companion-hp.png');

  // 护幼联动：护幼牌解锁守营挡刀，阿斗不掉命
  const guardBlock = await page.evaluate(() => {
    const app = window.__CBH_APP__;
    const d = window.__CBH_DEBUG__;
    d.applyUpgrade('ward');
    const core = app.core;
    const guard = core.companions.find((c) => c.role === 'guard');
    if (guard) { guard.interceptCd = 0; guard.stagger = 0; }
    const before = core.adou.hearts;
    core.adou.invuln = 0;
    d.damageAdou(1);
    return {
      before, hearts: core.adou.hearts, intercepts: core.interceptCount,
      stagger: guard ? guard.stagger : 0, toast: window.__CBH_DEBUG__.getState().toast
    };
  });
  check('护幼牌 + 守营站位：友军代阿斗挡刀', guardBlock.intercepts >= 1 && guardBlock.hearts === guardBlock.before,
    JSON.stringify(guardBlock));
  await shot('19-guard-block.png');
  s = await state();
  check('教练三步走完即收起，且写进本地（下次不再出现）',
    s.coach.active === false && s.coach.step >= 3 &&
    (await page.evaluate(() => localStorage.getItem('cbh_coach'))) === '1',
    JSON.stringify(s.coach));

  // 回防号令：阿斗真的掉命后，赵云获得「往回赶」的加速与更早的威喝
  const reinforce = await page.evaluate(() => {
    const app = window.__CBH_APP__;
    const core = app.core;
    core.companions.forEach((c) => { c.interceptCd = 99; c.stagger = 0; });
    core.adou.invuln = 0;
    core.player.tauntCd = 5;
    const before = core.adou.hearts;
    core.damageAdou(1, 'spear');
    app.handleEvents(core.drainEvents());
    return { before, hearts: core.adou.hearts, reinforceT: core.reinforceT, tauntCd: core.player.tauntCd };
  });
  check('阿斗掉命触发回防号令（移速 +30%、威喝提前 1.5s）',
    reinforce.hearts === reinforce.before - 1 && reinforce.reinforceT > 1 &&
    Math.abs(reinforce.tauntCd - 3.5) < 0.1,
    JSON.stringify(reinforce));
  await shot('30-reinforce.png');

  // 友军开火：core 事件带 cid/targetId → 契约绑定触发 c<id> 攻击 + 目标受击
  const wired = await page.evaluate(async () => {
    const app = window.__CBH_APP__;
    const c = app.core.companions[0];
    const before = app.vfx.stats.triggered;
    const e = app.core.debugSpawnAt('spear', c.x + 110, c.y - 20);
    if (e) e.spawning = 0;
    c.cd = 0;
    c.stagger = 0; // 上一段挡刀会留下踉跄，这里只测开火链路
    let sawAttack = null;
    let arrows = 0;
    let hit = false;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const inst = window.__CBH_DEBUG__.vfxInstance('c' + c.id);
      if (inst) sawAttack = inst;
      arrows = Math.max(arrows, app.vfx.particles.filter((p) => p.type === 'arrow').length);
      if (e && app.vfx.instanceOf('e' + e.id)) hit = true;
      if (sawAttack && (arrows > 0 || hit)) break;
    }
    return {
      cid: c.id,
      state: sawAttack ? sawAttack.state : null,
      arrows,
      hit,
      delta: app.vfx.stats.triggered - before
    };
  });
  check('友军开火由契约事件驱动（c<id> 攻击 + 目标受击）',
    !!wired.state && wired.delta > 0 && (wired.arrows > 0 || wired.hit),
    JSON.stringify(wired));
  await shot('06-merge.png');

  // 动作状态机 + 重击 + 眩晕：全部从 snapshot / 事件读出，不靠像素比对
  const feel = await page.evaluate(async () => {
    const app = window.__CBH_APP__;
    const d = window.__CBH_DEBUG__;
    const core = app.core;
    core.enemies = [];
    core.spawnPlan = [{ t: 999, type: 'spear' }];
    core.spawnIndex = 0;
    const e = core.debugSpawnAt('spear', core.player.x + 70, core.player.y);
    e.spawning = 0;
    e.hp = e.maxHp = 9999;
    d.forceHeavy();
    const motions = [];
    let heavy = 0;
    let stun = 0;
    let heavyHits = 0;
    let stunned = 0;
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const s = d.getState();
      if (motions.indexOf(s.playerMotion) < 0) motions.push(s.playerMotion);
      heavy = Math.max(heavy, s.playerHeavy || 0);
      stun = Math.max(stun, s.stunnedEnemies || 0);
      if (s.stunnedEnemies > 0) stunned++;
      if (core.player.heavyStrikeT > 0) heavyHits++;
    }
    return {
      motions, heavy, stun, heavyHits, stunned,
      enemyStun: +(e.stun || 0).toFixed(2)
    };
  });
  check('移动状态机：待机/走/攻击/重击 都是独立状态',
    feel.motions.indexOf('idle') >= 0 && feel.motions.length >= 2 &&
    feel.motions.every((m) => ['idle', 'walk', 'run', 'turn', 'attack', 'heavy', 'sprint'].indexOf(m) >= 0),
    JSON.stringify(feel.motions));
  check('重击：有抬枪读招、落点与眩晕',
    feel.heavy > 0 && feel.heavyHits > 0 && feel.stun > 0,
    JSON.stringify({ heavy: feel.heavy, strike: feel.heavyHits, stun: feel.stun, enemyStun: feel.enemyStun }));
  await shot('26-action-states.png');

  // 稀有度：六档颜色/边框，出阵加军功并继承到友军
  const rarity = await page.evaluate(() => {
    const app = window.__CBH_APP__;
    const d = window.__CBH_DEBUG__;
    const core = app.core;
    core.companions = [];
    core.enemies = [];
    core.tray[0] = { kind: 'dao', level: 2, rarity: 5 };
    core.tray[1] = { kind: 'gong', level: 1, rarity: 3 };
    const tray = core.getSnapshot().tray;
    const before = core.score;
    const ok = d.placeTray(0, 0, 0);
    const c = core.companions.find((x) => x.rarity === 5);
    return {
      ok,
      tray: tray.map((t) => t && t.rarityName),
      gained: core.score - before,
      rarity: c ? c.rarity : -1,
      hp: c ? c.maxHp : 0,
      toast: d.getState().toast
    };
  });
  check('兵符六档稀有度可读（品阶名 + 军功 + 继承到友军）',
    rarity.ok && rarity.tray[0] === '无双' && rarity.tray[1] === '史诗' &&
    rarity.rarity === 5 && rarity.gained === 48,
    JSON.stringify(rarity));
  await shot('27-rarity.png');

  // 征兵（先清场，避免友军击杀产生的兵符钱干扰精确断言）
  await page.evaluate(() => {
    const app = window.__CBH_APP__;
    // 挂一个远期出怪，避免清场后被判定为“本波结束”而跳到升级面板
    app.core.spawnPlan = [{ t: 999, type: 'spear' }];
    app.core.spawnIndex = 0;
    app.core.enemies = [];
    app.core.drops = [];
    app.core.projectiles = [];
    app.core.tray[3] = null; // 留一个空槽，确保征兵的断言只看金币
    window.__CBH_DEBUG__.setCoins(60);
  });
  const coinsBefore = (await state()).coins;
  await clickRect('L.recruit');
  s = await state();
  check('征兵消耗兵符钱并补充兵符', s.coins === coinsBefore - 8, `${coinsBefore} -> ${s.coins}（征兵单价 8，本轮从 10 下调）`);

  // 神秘商人
  await clickRect('L.shop');
  s = await state();
  check('打开神秘商人', s.shopOpen === true, String(s.shopOpen));
  await shot('07-shop.png');
  await clickRect('Layout.shopItemRect(1)', 0.86); // 第二项「尚药」走兵符钱；第一项是模拟广告
  s = await state();
  check('神秘商人可用兵符钱购买', !!s.shopUsed.shangyao && s.coins < 60,
    JSON.stringify({ used: s.shopUsed, coins: s.coins }));
  await clickRect('L.shopPanel.close');
  s = await state();
  check('关闭神秘商人', s.shopOpen === false);

  await page.evaluate(() => window.__CBH_DEBUG__.finishWave());
  await page.waitForTimeout(400);
  s = await state();
  check('清波后进入三选一', s.state === 'upgrade' && s.upgradeChoices.length === 3, JSON.stringify(s.upgradeChoices));
  await shot('08-upgrade.png');

  await clickRect('Layout.upgradeCardRect(0)');
  s = await state();
  check('选择强化后进入第 2 波', s.state === 'battle' && s.wave === 2, `wave=${s.wave}`);

  // 路线质变：同一条线选满 3 张（卡面先显示进度，第 3 张触发）
  await page.evaluate(() => {
    const app = window.__CBH_APP__;
    const core = app.core;
    core.buildTags = { attack: 0, defense: 0, escort: 0 };
    core.evolutions = { attack: false, defense: false, escort: false };
    const pick = (id) => {
      core.state = 'upgrade';
      core.upgradeChoices = [id];
      app.action('chooseUpgrade', 0);
    };
    pick('dragon');
    pick('swift');
    core.state = 'upgrade';
    core.upgradeChoices = ['reach', 'armor', 'swaddle'];
  });
  await page.waitForTimeout(280);
  s = await state();
  check('三选一卡面显示质变进度', s.evolutionProgress.attack.count === 2 && s.evolutions.attack === false,
    JSON.stringify(s.evolutionProgress.attack));
  await shot('23-evolution-progress.png');

  await page.evaluate(() => window.__CBH_APP__.action('chooseUpgrade', 0));
  await page.waitForTimeout(320);
  s = await state();
  check('同线 3 张触发路线质变并播报', s.evolutions.attack === true && /质变/.test(s.toast),
    `${JSON.stringify(s.evolutions)} toast=${s.toast}`);
  await shot('24-evolution.png');

  // 第 5 波：轻骑冲锋预警
  // 波次预告：中段加压后的实际构成（含追加组）
  await page.evaluate(() => window.__CBH_APP__.core.debugSkipToWave(5));
  await page.waitForTimeout(320);
  s = await state();
  const w5Total = s.waveComposition.reduce((a, x) => a + x.count, 0);
  check('第 5 波预告按难度显示追加构成', w5Total >= 20, `total=${w5Total}`);
  await shot('22-wave5-composition.png');

  await page.evaluate(() => {
    const app = window.__CBH_APP__;
    const a = window.CBH.Config.ARENA;
    app.core.debugSkipToWave(5);
    app.core.enemies = [];
    app.core.player.x = 360;
    app.core.player.y = a.bottom - 90;
    app.core.adou.x = 360;
    app.core.adou.y = window.CBH.Config.ADOU.camp.y;
    app.core.adou.hearts = 2;
    app.core.adouDanger = true;
    const hunter = app.core.debugSpawnAt('spear', 452, a.bottom - 10);
    hunter.spawning = 0;
    hunter.preferAdou = true;
    const e = app.core.debugSpawnAt('charge', 290, a.top + 270);
    e.spawning = 0;
    e.chargeCd = 0;
    e.preferAdou = false;
    e.chargeState = 'windup';
    e.chargeWindup = 1.6;
    e.chargeDirX = 0.3;
    e.chargeDirY = 0.95;
  });
  await page.waitForTimeout(450);
  s = await state();
  check('第 5 波预告包含轻骑', s.waveComposition.some((x) => x.type === 'charge'), JSON.stringify(s.waveComposition));
  await shot('09-charge-warning.png');

  // 首领：阶段播报 + 红圈/直线预警
  await page.evaluate(() => {
    const app = window.__CBH_APP__;
    const a = window.CBH.Config.ARENA;
    app.core.debugSkipToWave(6);
    app.core.waveBanner = 0;
    app.core.enemies = [];
    app.core.player.x = 360;
    app.core.player.y = a.bottom - 70;
    app.core.adou.x = 360;
    app.core.adou.y = window.CBH.Config.ADOU.camp.y;
    const boss = app.core.debugSpawnAt('boss', 360, a.top + 110);
    boss.spawning = 0;
    boss.hp = boss.maxHp * 0.55;
    boss.phase = 1;
    boss.patternCd = 3;
    boss.windup = 1.6;
    boss.windupTotal = 1.6;
    boss.patternType = 'charge';
    boss.telegraphRadius = 80;
    boss.chargeDirX = 0.1;
    boss.chargeDirY = 1;
  });
  await page.evaluate(() => { window.__CBH_APP__.core.waveBanner = 0; });
  await page.waitForTimeout(450);
  s = await state();
  check('第六波首领登场', s.wave === 6 && s.waveComposition.some((x) => x.type === 'boss'), `wave=${s.wave}`);
  await shot('10-boss.png');

  // 首领阶段：横幅 + 亮相暂停 + 阶段出招表
  await page.evaluate(() => {
    const c = window.__CBH_APP__.core;
    const boss = c.enemies.find((e) => e.type === 'boss');
    boss.hp = boss.maxHp * 0.5;
    boss.phase = 1;
    c.update(0.016, {});
  });
  await page.waitForTimeout(220);
  s = await state();
  check('首领进二阶段有横幅与亮相', s.bossBanner > 0 && /第 2 阶段/.test(s.bossBannerText),
    `banner=${s.bossBanner} ${s.bossBannerText}`);
  await shot('25-boss-phase.png');

  // 暂停 + 音效开关
  await clickRect('L.pause');
  s = await state();
  check('暂停按钮生效', s.state === 'paused', s.state);
  const audioBefore = s.audioEnabled;
  await clickRect('L.pauseMenu.audio');
  s = await state();
  check('暂停界面可切换音效', s.audioEnabled === !audioBefore, `audio=${s.audioEnabled}`);
  await clickRect('L.pauseMenu.audio');
  await shot('11-pause.png');
  await clickRect('L.pauseMenu.resume');
  s = await state();
  check('继续战斗恢复', s.state === 'battle', s.state);

  // 失败：明确原因 + 评级 + 纪录
  await page.evaluate(() => {
    const app = window.__CBH_APP__;
    app.core.lastAdouSource = 'charge';
    app.core.adou.hearts = 0;
    app.core.lose('adou');
    app.handleEvents(app.core.drainEvents());
  });
  await page.waitForTimeout(400);
  s = await state();
  check('失败结算显示且写明失败来源', s.state === 'lose' && s.loseReason === 'adou' && s.loseSource === 'charge',
    `${s.state}/${s.loseReason}/${s.loseSource}`);
  check('失败结算给出「下次这么打」：归因 + 差多少 + ≥2 条可执行建议',
    !!s.loseAdvice && s.loseAdvice.source === 'charge' && s.loseAdvice.title.length > 0 &&
    s.loseAdvice.tips.length >= 2 && s.loseAdvice.gap.indexOf('第') === 0,
    JSON.stringify(s.loseAdvice));
  check('失败也有评级与本地纪录', !!s.rating && !!s.rating.letter && !!s.records.hard, JSON.stringify(s.rating));
  await shot('12-lose.png');

  await clickRect('L.result.revive');
  s = await state();
  check('Mock 广告开始倒计时', s.mockAd.active === true && s.mockAd.kind === 'revive', JSON.stringify(s.mockAd));
  await shot('13-mock-ad.png');

  await page.waitForTimeout(3300);
  await clickRect('L.mockAd.skip');
  s = await state();
  check('Mock 广告复活回到战斗', s.state === 'battle' && s.reviveUsed === true && s.mockAd.active === false,
    `state=${s.state} reviveUsed=${s.reviveUsed}`);
  check('复活后阿斗至少 2 命', s.adouHearts >= 2, `hearts=${s.adouHearts}`);

  // 胜利：评级 + 最快通关 + 一键重开 + 护幼成功结算
  await page.evaluate(() => {
    window.__CBH_DEBUG__.setAdouHearts(4);
    window.__CBH_DEBUG__.forceWin();
  });
  await page.waitForTimeout(500);
  s = await state();
  check('胜利结算显示', s.state === 'win', s.state);
  check('胜利结算给出护幼成功反馈',
    !!s.winInfo && s.winInfo.escortSuccess === true && s.winInfo.intercepts >= 1,
    JSON.stringify(s.winInfo));
  check('胜利写入最高军功/最快通关/评级',
    s.records.hard.best > 0 && s.records.hard.bestTime > 0 && !!s.records.hard.bestRating,
    JSON.stringify(s.records.hard));
  await shot('14-win.png');

  await clickRect('L.result.restart');
  s = await state();
  check('结算后一键重开（保留难度）', s.state === 'battle' && s.wave === 1 && s.difficultyId === 'hard',
    `state=${s.state} wave=${s.wave} diff=${s.difficultyId}`);

  // 失败重试：质变后再输，重开必须从头开始且不残留强化
  await page.evaluate(() => {
    const app = window.__CBH_APP__;
    const core = app.core;
    const pick = (id) => {
      core.state = 'upgrade';
      core.upgradeChoices = [id];
      app.action('chooseUpgrade', 0);
    };
    pick('dragon');
    pick('swift');
    pick('reach');
  });
  await page.waitForTimeout(200);
  s = await state();
  check('重开后的新一局仍能质变', s.evolutions.attack === true, JSON.stringify(s.evolutions));

  await page.evaluate(() => {
    const app = window.__CBH_APP__;
    app.core.player.invuln = 0;
    app.core.player.hp = 1;
    app.core.damagePlayer(999, null);
    app.handleEvents(app.core.drainEvents());
  });
  await page.waitForTimeout(400);
  s = await state();
  check('失败结算可一键重试', s.state === 'lose', s.state);

  await clickRect('L.result.restart');
  s = await state();
  check('失败重试从第一波重来（不残留质变）',
    s.state === 'battle' && s.wave === 1 && s.difficultyId === 'hard' &&
    s.evolutions.attack === false && s.buildTags.attack === 0,
    `state=${s.state} wave=${s.wave} evo=${s.evolutions.attack} tags=${s.buildTags.attack}`);

  check('页面无运行时错误', pageErrors.length === 0, pageErrors.join(' | '));

  // 督战旗：W4 起立旗 → 圈内敌军伤害更高 → 破旗加军功并停火（放在最后，改动波次状态不影响前面断言）
  const bannerSet = await page.evaluate(() => {
    const app = window.__CBH_APP__;
    const core = app.core;
    core.enemies = [];
    core.projectiles = [];
    core.debugSkipToWave(4);
    const b = core.banners && core.banners[0];
    const near = b ? core.debugSpawnAt('spear', b.x, b.y + 40) : null;
    const far = b ? core.debugSpawnAt('spear', b.x, core.adou.y - 60) : null;
    if (near) near.spawning = 0;
    if (far) far.spawning = 0;
    core.update(1 / 60, {});
    return {
      count: (core.banners || []).length,
      near: near ? near.dmgMul : 0,
      far: far ? far.dmgMul : 0,
      escalated: window.CBH.Config.BANNER.dmgMul
    };
  });
  await page.waitForTimeout(260);
  await shot('28-banner.png');
  const bannerBreak = await page.evaluate(() => {
    const core = window.__CBH_APP__.core;
    const b = core.banners && core.banners[0];
    const before = core.score;
    if (b) core.damageBanner(b, 9999, {});
    return { gained: core.score - before, alive: core.bannerAlive() };
  });
  check('督战旗：W4 立旗、圈内加压、破旗加军功并停火',
    bannerSet.count === 1 && bannerSet.near === bannerSet.escalated && bannerSet.far === 1 &&
    bannerBreak.gained === 60 && bannerBreak.alive === false,
    JSON.stringify({ ...bannerSet, ...bannerBreak }));

  await context.close();
  context = null;
  const webm = path.join(SHOTS, 'gameplay.webm');
  if (video) {
    await video.saveAs(webm);
    console.log('录屏已保存:', webm);
  }
  await browser.close();
  browser = null;

  console.log('\nE2E 结果:', JSON.stringify({
    passed: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    screenshots: fs.readdirSync(SHOTS).filter((f) => f.endsWith('.png')).sort()
  }, null, 2));
} finally {
  if (context) { try { await context.close(); } catch (e) { /* ignore */ } }
  if (browser) { try { await browser.close(); } catch (e) { /* ignore */ } }
  if (server) { await new Promise((resolve) => server.close(resolve)); }
  try { fs.rmSync(VIDEO_TMP, { recursive: true, force: true }); } catch (e) { /* ignore */ }
}
