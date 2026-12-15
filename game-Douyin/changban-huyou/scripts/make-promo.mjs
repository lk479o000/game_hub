#!/usr/bin/env node
/**
 * 生成宣传素材：封面图 / 动态图 GIF / 竖屏 MP4。
 * 全部来自真实运行画面（canvas 直出），不合成、不贴假图。
 *
 *   node scripts/make-promo.mjs
 *
 * 产物：promo/cover-1080x1920.png  promo/gameplay.gif  promo/trailer.mp4  promo/_frames/
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'promo');
const FRAMES = path.join(OUT, '_frames');
const PORT = 8123;
const W = 720, H = 1280;

for (const d of [OUT, FRAMES]) fs.mkdirSync(d, { recursive: true });
for (const f of fs.readdirSync(FRAMES)) fs.unlinkSync(path.join(FRAMES, f));

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); res.end('not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const { chromium } = await import('playwright');

async function main() {
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-device-scale-factor=1']
  });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });

  await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__CBH_DEBUG__ && window.__CBH_DEBUG__.getState().screen === 'menu', null, { timeout: 15000 });
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, 'cover-base-menu.png') });

  // 开局：normal、三件友军、稀有度拉高一点让画面有颜色
  await page.evaluate(() => {
    const d = window.__CBH_DEBUG__;
    const core = d.app.core;
    d.setDifficulty('normal');
    d.startRun();
    core.tray[0] = { kind: 'qiang', level: 2, rarity: 4 };
    core.tray[1] = { kind: 'dao', level: 2, rarity: 2 };
    core.tray[2] = { kind: 'gong', level: 2, rarity: 5 };
    d.placeTray(0, 1, 3);
    d.placeTray(1, 3, 3);
    d.placeTray(2, 1, 1);
    d.setCoins(120);
    d.spawnAt('spear', 260, 330);
    d.spawnAt('archer', 470, 300);
  });
  await page.waitForTimeout(1200);

  // 摇杆：按住并绕圈，让赵云真的走位、挥枪（状态机自己会切换）
  const cx = 360, cy = 700;
  await page.mouse.move(cx, cy);
  await page.mouse.down();

  const totalFrames = 200;
  const frame = (i) => path.join(FRAMES, `f${String(i).padStart(4, '0')}.png`);
  let i = 0;
  for (; i < totalFrames; i++) {
    const t = i / totalFrames;
    const a = (i / 26) * Math.PI * 2;
    const r = 46 + Math.sin(i / 18) * 26;
    await page.mouse.move(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    if (i % 15 === 0) {
      // 录制期间不让局结束：补满阿斗命数与赵云血量，保证 200 帧全是战斗中
      await page.evaluate(() => {
        const d = window.__CBH_DEBUG__;
        const core = d.app.core;
        if (core.state !== 'battle') d.startRun();
        core.adou.hearts = core.adou.max;
        core.player.hp = core.player.maxHp;
        core.player.invuln = 0.2;
      });
    }
    if (i % 30 === 0) {
      await page.evaluate(() => {
        const d = window.__CBH_DEBUG__;
        const types = ['spear', 'archer', 'charge', 'shield'];
        d.spawnAt(types[Math.floor(Math.random() * types.length)], 140 + Math.random() * 440, 240 + Math.random() * 160);
        d.spawnAt('spear', 140 + Math.random() * 440, 250 + Math.random() * 140);
      });
    }
    if (i === 96) {
      // 重击：抬枪 + 金色读招弧 + 「重」字伤害
      await page.evaluate(() => {
        const d = window.__CBH_DEBUG__;
        const core = d.app.core;
        d.spawnAt('shield', core.player.x + 52, core.player.y - 26);
        if (core.forceHeavy) core.forceHeavy();
        else core.player.attackSeq = 3;
        core.player.attackCd = 0;
      });
    }
    if (i === 150) {
      // 首领进场 + 阶段横幅
      await page.evaluate(() => {
        const d = window.__CBH_DEBUG__;
        d.spawnAt('boss', 360, 300);
        d.app.toastMsg && d.app.toastMsg('曹军都督 · 试锋', 1.4);
      });
    }
    await page.screenshot({ path: frame(i) });
  }
  await page.mouse.up();
  await page.waitForTimeout(200);

  // 封面底图：首领在场、友军成排、有伤害数字
  await page.evaluate(() => {
    const d = window.__CBH_DEBUG__;
    const core = d.app.core;
    if (core.state !== 'battle') d.startRun();
    core.adou.hearts = core.adou.max;
    core.player.hp = core.player.maxHp;
    core.player.x = 360;
    core.player.y = 660;
    if (d.skipToWave) d.skipToWave(6);   // 封面取「第 6 波 + 都督」的终局画面
    d.spawnAt('boss', 360, 300);
    d.spawnAt('spear', 250, 420);
    d.spawnAt('charge', 470, 430);
    d.spawnAt('archer', 300, 360);
    d.app.toastMsg && d.app.toastMsg('曹军都督 · 试怒', 1.2);
  });
  await page.waitForTimeout(220);
  await page.screenshot({ path: path.join(OUT, 'cover-base-battle.png') });

  await browser.close();
  server.close();
  if (errors.length) console.log('运行期错误：', errors.slice(0, 5));

  // ---- 封面：真实画面 + 标题排版（HTML 渲染，保证中文字体一致）----
  const base = fs.readFileSync(path.join(OUT, 'cover-base-battle.png')).toString('base64');
  const poster = `<!doctype html><meta charset="utf-8">
<style>
  html,body{margin:0;width:1080px;height:1920px;overflow:hidden;background:#1d1712;
    font-family:"Noto Serif CJK SC","Noto Serif SC",serif}
  .wrap{position:relative;width:1080px;height:1920px}
  img{position:absolute;left:0;top:0;width:1080px;height:1920px;filter:saturate(1.05) contrast(1.03)}
  .shade{position:absolute;inset:0;background:
    linear-gradient(180deg,rgba(18,12,8,.92) 0%,rgba(18,12,8,.35) 26%,rgba(18,12,8,0) 46%,
    rgba(18,12,8,.55) 78%,rgba(18,12,8,.95) 100%)}
  .title{position:absolute;left:72px;top:150px;color:#f6e7c6;letter-spacing:14px;
    font-size:150px;font-weight:700;text-shadow:0 6px 0 rgba(0,0,0,.35),0 0 60px rgba(198,151,63,.35)}
  .sub{position:absolute;left:78px;top:330px;color:#e8c878;font-size:44px;letter-spacing:6px}
  .rule{position:absolute;left:80px;top:410px;width:300px;height:3px;
    background:linear-gradient(90deg,#c6973f,rgba(198,151,63,0))}
  .tag{position:absolute;left:78px;top:452px;color:#f2e6cd;font-size:34px;letter-spacing:3px;opacity:.92}
  .tags{position:absolute;left:72px;bottom:250px;display:flex;gap:18px}
  .tags span{border:2px solid rgba(232,200,120,.55);color:#f4e6c6;font-size:34px;
    padding:10px 22px;border-radius:999px;background:rgba(24,16,10,.45)}
  .foot{position:absolute;left:72px;bottom:120px;color:#e5d3ad;font-size:30px;letter-spacing:2px;opacity:.8}
  .badge{position:absolute;right:72px;top:168px;width:150px;height:150px;border-radius:20px;
    border:4px solid #c6973f;background:radial-gradient(circle at 50% 35%,#f3e0b4,#c9a457 70%);
    color:#5a3a12;font-weight:700;font-size:52px;display:flex;align-items:center;justify-content:center;
    transform:rotate(6deg);box-shadow:0 10px 24px rgba(0,0,0,.45)}
</style>
<div class="wrap">
  <img src="data:image/png;base64,${base}">
  <div class="shade"></div>
  <div class="badge">护</div>
  <div class="title">长坂护幼</div>
  <div class="sub">三 国 · 五 行 棋 盘 动 作 护 幼</div>
  <div class="rule"></div>
  <div class="tag">合成兵符 · 出阵布防 · 长枪破阵 · 带阿斗杀出重围</div>
  <div class="tags"><span>5×5 棋盘合成</span><span>重击 · 眩晕</span><span>首领三阶段</span></div>
  <div class="foot">竖屏单指操作 · 每一波都要在「拔旗」与「守营」之间取舍</div>
</div>`;
  fs.writeFileSync(path.join(OUT, 'poster.html'), poster);

  const b2 = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const p2 = await b2.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  await p2.goto('file://' + path.join(OUT, 'poster.html'));
  await p2.waitForTimeout(500);
  await p2.screenshot({ path: path.join(OUT, 'cover-1080x1920.png') });
  await b2.close();

  // ---- 视频 / 动态图 ----
  const fps = 20;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps),
    '-i', path.join(FRAMES, 'f%04d.png'),
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '20', '-movflags', '+faststart',
    path.join(OUT, 'trailer.mp4')], { stdio: 'inherit' });

  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(fps),
    '-i', path.join(FRAMES, 'f%04d.png'),
    '-vf', 'fps=10,scale=420:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer',
    path.join(OUT, 'gameplay.gif')], { stdio: 'inherit' });

  const kb = (f) => (fs.statSync(path.join(OUT, f)).size / 1024).toFixed(0) + ' KB';
  console.log('cover-1080x1920.png', kb('cover-1080x1920.png'));
  console.log('trailer.mp4      ', kb('trailer.mp4'));
  console.log('gameplay.gif     ', kb('gameplay.gif'));
  console.log('frames           ', fs.readdirSync(FRAMES).length);
}

await main();
