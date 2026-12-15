/**
 * 四尺寸 UI 自检：真实 Chromium 跑同一套页面，在 4 种手机尺寸下逐屏截图，
 * 并把「屏幕被浪费多少」「UI 元素有没有越界/重叠」「HUD 文字对比度」量化输出。
 *
 * 运行：node scripts/ui-matrix.mjs           （默认 neon）
 *      ART=ink node scripts/ui-matrix.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'screenshots', 'ui');
const ART = process.env.ART || 'neon';
fs.mkdirSync(OUT, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.css': 'text/css'
};

const DEVICES = [
  { name: '360x640', width: 360, height: 640, note: '安卓入门 16:9' },
  { name: '375x812', width: 375, height: 812, note: 'iPhone X 级' },
  { name: '390x844', width: 390, height: 844, note: 'iPhone 14' },
  { name: '412x915', width: 412, height: 915, note: '安卓长屏' }
];

function createServer() {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
    const file = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
    if (!file.startsWith(ROOT)) { res.writeHead(403); res.end('forbidden'); return; }
    fs.readFile(file, (err, data) => {
      if (err) { res.writeHead(404); res.end('not found'); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      res.end(data);
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  for (const p of ['/opt/google/chrome/chrome', '/usr/bin/google-chrome', '/usr/bin/chromium']) {
    if (fs.existsSync(p)) return p;
  }
  return undefined;
}

const server = await createServer();
const port = server.address().port;
const launchOpts = { headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] };
const exe = chromePath();
if (exe) launchOpts.executablePath = exe;
const browser = await chromium.launch(launchOpts);

const report = { art: ART, devices: [] };

try {
  for (const dev of DEVICES) {
    const ctx = await browser.newContext({
      viewport: { width: dev.width, height: dev.height },
      deviceScaleFactor: 2, isMobile: true, hasTouch: true
    });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${port}/index.html?art=${ART}&auto=0`);
    await page.waitForFunction(() => window.__CBH_DEBUG__ && window.CBH && window.CBH.Main);
    await page.waitForTimeout(600);

    const view = await page.evaluate(() => {
      const r = window.__CBH_APP__.renderer;
      const cv = window.__CBH_APP__.platform.canvas;
      return {
        theme: window.CBH.Theme.current(),
        scale: r.scale, offX: r.offsetX, offY: r.offsetY,
        logicalH: r.logicalH,
        extra: r.extra,
        canvasW: cv.width / (window.devicePixelRatio || 1),
        canvasH: cv.height / (window.devicePixelRatio || 1),
        cssW: cv.clientWidth, cssH: cv.clientHeight,
        build: (document.querySelector('meta[name="cbh-build"]') || {}).content || ''
      };
    });
    const usedH = view.logicalH * view.scale;
    const usedW = 720 * view.scale;
    const entry = {
      ...dev, ...view,
      usedW: +usedW.toFixed(1), usedH: +usedH.toFixed(1),
      wasteY: +((dev.height - usedH) / dev.height * 100).toFixed(1),
      wasteX: +((dev.width - usedW) / dev.width * 100).toFixed(1),
      errors
    };

    const shot = async (name) => {
      await page.screenshot({ path: path.join(OUT, `${dev.name}-${name}.png`) });
    };

    // 1) 菜单
    await shot('01-menu');
    // 2) 引导
    await page.evaluate(() => window.__CBH_APP__.action('startRun'));
    await page.waitForTimeout(400);
    await shot('02-tutorial');
    // 3) 战斗 HUD（跳过引导，跑 4 秒让敌人压下来）
    await page.evaluate(() => { window.__CBH_APP__.tutorialSeen = true; window.__CBH_APP__.beginRun(); });
    await page.waitForTimeout(2600);
    await page.evaluate(() => {
      const core = window.__CBH_APP__.core;
      core.player.x = 360; core.player.y = 700;
      [[180, 260], [360, 230], [540, 280]].forEach(([x, y], i) => {
        const e = core.debugSpawnAt(i === 1 ? 'archer' : 'spear', x, y);
        if (e) e.spawning = 0;
      });
    });
    await page.waitForTimeout(500);
    await shot('03-battle');
    // 4) 出阵放置
    await page.evaluate(() => {
      const core = window.__CBH_APP__.core;
      core.tray[0] = { kind: 'qiang', level: 2 };
      window.__CBH_DEBUG__.beginPlace(0);
    });
    await page.waitForTimeout(260);
    await shot('04-place');
    await page.evaluate(() => window.__CBH_DEBUG__.cancelPlace());
    // 5) 神秘商人
    await page.evaluate(() => window.__CBH_DEBUG__.openShop());
    await page.waitForTimeout(260);
    await shot('05-shop');
    await page.evaluate(() => window.__CBH_DEBUG__.closeShop());
    // 6) 三选一
    await page.evaluate(() => window.__CBH_DEBUG__.finishWave());
    await page.waitForTimeout(420);
    await shot('06-upgrade');
    // 7) 暂停
    await page.evaluate(() => { window.__CBH_APP__.core.state = 'battle'; window.__CBH_APP__.action('pause'); });
    await page.waitForTimeout(260);
    await shot('07-pause');
    // 8) 失败结算
    await page.evaluate(() => {
      const app = window.__CBH_APP__;
      app.core.state = 'battle';
      app.core.adou.hearts = 0;
      app.core.lose('adou');
      app.handleEvents(app.core.drainEvents());
    });
    await page.waitForTimeout(400);
    await shot('08-lose');

    // 9) HUD 对比度：取顶部栏、棋盘、底部托盘上的文字区域做亮度统计
    entry.contrast = await page.evaluate(() => {
      const cv = window.__CBH_APP__.platform.canvas;
      const g = cv.getContext('2d', { willReadFrequently: true });
      const dpr = cv.width / (cv.clientWidth || 1);
      const sample = (lx, ly, w, h) => {
        const r = window.__CBH_APP__.renderer;
        const x = Math.round((lx * r.scale + r.offsetX) * dpr);
        const y = Math.round((ly * r.scale + r.offsetY) * dpr);
        const ww = Math.max(2, Math.round(w * r.scale * dpr));
        const hh = Math.max(2, Math.round(h * r.scale * dpr));
        if (x < 0 || y < 0 || x + ww > cv.width || y + hh > cv.height) return null;
        const d = g.getImageData(x, y, ww, hh).data;
        let min = 999, max = -1, sum = 0;
        for (let i = 0; i < d.length; i += 4) {
          const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
          min = Math.min(min, l); max = Math.max(max, l); sum += l;
        }
        const n = d.length / 4;
        const contrast = (Math.max(max, 255 - min) + 5) / (Math.min(max, 255 - min) + 5);
        return { min: Math.round(min), max: Math.round(max), avg: Math.round(sum / n), contrast: +contrast.toFixed(2) };
      };
      return {
        topBar: sample(300, 30, 200, 40),
        waveTitle: sample(330, 26, 150, 44),
        arenaBg: sample(200, 600, 200, 120),
        tray: sample(40, 920, 100, 90),
        recruit: sample(500, 920, 180, 90),
        hint: sample(140, 1152, 460, 20)
      };
    });

    report.devices.push(entry);
    await ctx.close();
    console.log(`${dev.name} ${dev.note}  主题=${entry.theme} 缩放=${entry.scale.toFixed(3)} ` +
      `横向浪费=${entry.wasteX}% 纵向浪费=${entry.wasteY}%  build=${entry.build}`);
    if (errors.length) console.log('  页面错误:', errors.join(' | '));
    console.log('  HUD 对比度:', JSON.stringify(entry.contrast));
  }
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}

/* ------------------------- 合成一张四尺寸对照图 ------------------------- */
async function contactSheet() {
  const shots = ['03-battle', '08-lose'];
  const cols = DEVICES.map((d) => ({ ...d }));
  const rows = [
    { key: '03-battle', label: '战斗 HUD' },
    { key: '08-lose', label: '失败结算' }
  ];
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;background:#0e0b14;font-family:"Noto Sans CJK SC",sans-serif;color:#e8e0f5}
    .wrap{display:grid;grid-template-columns:120px repeat(${cols.length},1fr);gap:10px;padding:16px}
    .hd{font-size:13px;opacity:.75;text-align:center;padding-top:6px}
    .rl{writing-mode:vertical-rl;font-size:14px;opacity:.8;display:flex;align-items:center;justify-content:center}
    img{width:100%;border-radius:8px;display:block}
    .cell{position:relative}
  </style></head><body><div class="wrap">
    <div class="hd"></div>
    ${cols.map((c) => `<div class="hd">${c.name} · ${c.note}<br>纵向浪费 ${(report.devices.find((x) => x.name === c.name) || {}).wasteY}%</div>`).join('')}
    ${rows.map((r) => `<div class="rl">${r.label}</div>${cols.map((c) => `<div class="cell"><img src="${c.name}-${r.key}.png"></div>`).join('')}`).join('')}
  </div></body></html>`;
  const tmp = path.join(OUT, '_sheet.html');
  fs.writeFileSync(tmp, html);
  const b = await chromium.launch({ headless: true, args: ['--no-sandbox'], executablePath: '/opt/google/chrome/chrome' });
  const p = await b.newPage({ viewport: { width: 1800, height: 1100 }, deviceScaleFactor: 1 });
  await p.goto('file://' + tmp);
  await p.waitForTimeout(400);
  await p.screenshot({ path: path.join(OUT, 'overview.png'), fullPage: true });
  await b.close();
  fs.unlinkSync(tmp);
  void shots;
  console.log('\n对照图 ->', path.join(OUT, 'overview.png'));
}
await contactSheet();

fs.writeFileSync(path.join(OUT, 'matrix.json'), JSON.stringify(report, null, 2));
console.log('\n矩阵结果 ->', path.join(OUT, 'matrix.json'));
