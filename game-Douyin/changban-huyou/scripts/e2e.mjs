/**
 * 浏览器 E2E：真实 Chromium 加载 index.html，走菜单/引导/战斗/技能/升级/首领/暂停/失败/Mock 复活/胜利，
 * 同时输出截图与录屏到 screenshots/。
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
    let file = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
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
  await page.waitForTimeout(900);

  const scale = Math.min(390 / 720, 844 / 1280);
  const offX = (390 - 720 * scale) / 2;
  const offY = (844 - 1280 * scale) / 2;
  const css = (x, y) => ({ x: x * scale + offX, y: y * scale + offY });
  const clickLogical = async (x, y) => {
    const p = css(x, y);
    await page.mouse.click(p.x, p.y);
    await page.waitForTimeout(220);
  };
  const state = () => page.evaluate(() => window.__CBH_DEBUG__.getState());
  const shot = async (name) => {
    await page.screenshot({ path: path.join(SHOTS, name) });
  };

  let s = await state();
  check('浏览器启动进入菜单', s.screen === 'menu' && s.state === 'menu', JSON.stringify({ screen: s.screen }));
  await shot('01-menu.png');

  await clickLogical(360, 942);
  s = await state();
  check('开始按钮进入引导', s.screen === 'tutorial', s.screen);
  await shot('02-tutorial.png');

  await clickLogical(360, 1075);
  await page.waitForTimeout(1000);
  s = await state();
  check('引导后进入战斗', s.screen === 'battle' && s.state === 'battle' && s.wave === 1, `wave=${s.wave}`);

  const startX = await page.evaluate(() => window.__CBH_APP__.core.player.x);
  const p1 = css(250, 700);
  await page.mouse.move(p1.x, p1.y);
  await page.mouse.down();
  const p2 = css(340, 700);
  await page.mouse.move(p2.x, p2.y, { steps: 8 });
  await page.waitForTimeout(700);
  const movedX = await page.evaluate(() => window.__CBH_APP__.core.player.x);
  await page.mouse.up();
  check('虚拟摇杆可移动赵云', Math.abs(movedX - startX) > 20, `${startX.toFixed(1)} -> ${movedX.toFixed(1)}`);

  await clickLogical(610, 1090);
  s = await state();
  const dashCd = await page.evaluate(() => window.__CBH_APP__.core.player.dashCd);
  check('突刺按钮触发技能并进入冷却', dashCd > 0, `dashCd=${dashCd.toFixed(2)}`);

  await page.waitForTimeout(2600);
  s = await state();
  check('战斗持续生成敌人', s.enemyCount > 0, `enemyCount=${s.enemyCount}`);
  await shot('03-battle.png');

  await page.evaluate(() => window.__CBH_DEBUG__.finishWave());
  await page.waitForTimeout(400);
  s = await state();
  check('清波后进入三选一', s.state === 'upgrade' && s.upgradeChoices.length === 3, JSON.stringify(s.upgradeChoices));
  await shot('04-upgrade.png');

  await clickLogical(360, 457);
  s = await state();
  check('选择强化后进入第 2 波', s.state === 'battle' && s.wave === 2, `wave=${s.wave}`);

  await page.evaluate(() => {
    window.__CBH_DEBUG__.skipToWave(6);
  });
  await page.waitForTimeout(3300);
  s = await state();
  const hasBoss = await page.evaluate(() => window.__CBH_APP__.core.enemies.some((e) => e.type === 'boss' && e.spawning <= 0));
  check('第六波首领登场', s.wave === 6 && hasBoss, `wave=${s.wave} boss=${hasBoss}`);
  await shot('05-boss.png');

  // 暂停 + 音效开关
  await clickLogical(652, 54);
  s = await state();
  check('暂停按钮生效', s.state === 'paused', s.state);
  const audioBefore = s.audioEnabled;
  await clickLogical(524, 522);
  s = await state();
  check('暂停界面可切换音效', s.audioEnabled === !audioBefore, `audio=${s.audioEnabled}`);
  await clickLogical(524, 522);
  await shot('06-pause.png');
  await clickLogical(360, 641);
  s = await state();
  check('继续战斗恢复', s.state === 'battle', s.state);

  // 失败 + Mock 广告复活
  await page.evaluate(() => window.__CBH_DEBUG__.forceLose('adou'));
  await page.waitForTimeout(400);
  s = await state();
  check('失败结算显示', s.state === 'lose' && s.loseReason === 'adou', `${s.state}/${s.loseReason}`);
  await shot('07-lose.png');

  await clickLogical(360, 845);
  s = await state();
  check('Mock 广告开始倒计时', s.mockAd.active === true && s.mockAd.kind === 'revive', JSON.stringify(s.mockAd));
  await shot('08-mock-ad.png');

  await page.waitForTimeout(3300);
  await clickLogical(360, 996);
  s = await state();
  check('Mock 广告复活回到战斗', s.state === 'battle' && s.reviveUsed === true && s.mockAd.active === false,
    `state=${s.state} reviveUsed=${s.reviveUsed}`);
  check('复活后阿斗至少 2 命', s.adouHearts >= 2, `hearts=${s.adouHearts}`);

  // 胜利结算
  await page.evaluate(() => window.__CBH_DEBUG__.forceWin());
  await page.waitForTimeout(500);
  s = await state();
  check('胜利结算显示', s.state === 'win', s.state);
  await shot('09-win.png');

  check('页面无运行时错误', pageErrors.length === 0, pageErrors.join(' | '));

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
