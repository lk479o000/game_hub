#!/usr/bin/env node
/**
 * 追加宣传素材（不改动已有的封面 / GIF / MP4）：
 *   promo/cover-1920x1080.png  16:9 横版封面（信息流投放）
 *   promo/gameplay-low.gif     < 1MB 低配预览动态图
 *
 * 画面同样来自真实运行：横版封面用现场抓的一帧第 6 波首领战，低配 GIF 用
 * promo/_frames 的连拍（缺失时从 promo/trailer.mp4 回抽），不画示意图。
 *
 *   node scripts/make-promo-extra.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'promo');
const FRAMES = path.join(OUT, '_frames');
const PORT = 8124;
const LIMIT = 1024 * 1024;

for (const d of [OUT, FRAMES]) fs.mkdirSync(d, { recursive: true });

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

const kb = (f) => fs.statSync(path.join(OUT, f)).size / 1024;

/** 1) 现场抓一帧第 6 波首领战，作为横版封面里的「游戏画面」 */
async function captureHeroFrame() {
  const { chromium } = await import('playwright');
  await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: 2 });
  await page.goto(`http://127.0.0.1:${PORT}/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__CBH_DEBUG__ && window.__CBH_DEBUG__.getState().screen === 'menu', null, { timeout: 15000 });
  await page.evaluate(() => {
    const d = window.__CBH_DEBUG__;
    const core = d.app.core;
    d.startRun();
    core.tray[0] = { kind: 'qiang', level: 2, rarity: 4 };
    core.tray[1] = { kind: 'dao', level: 2, rarity: 2 };
    core.tray[2] = { kind: 'gong', level: 2, rarity: 5 };
    d.placeTray(0, 1, 3);
    d.placeTray(1, 3, 3);
    d.placeTray(2, 1, 1);
    core.adou.hearts = core.adou.max;
    core.player.hp = core.player.maxHp;
    core.player.x = 360;
    core.player.y = 690;
    if (d.skipToWave) d.skipToWave(6);
    d.spawnAt('boss', 360, 300);
    d.spawnAt('spear', 250, 430);
    d.spawnAt('charge', 470, 440);
    d.spawnAt('archer', 300, 360);
  });
  // 让首领把招式亮出来（红扇/横扫圈），画面更有信息量
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const d = window.__CBH_DEBUG__;
    const core = d.app.core;
    core.adou.hearts = core.adou.max;
    core.player.hp = core.player.maxHp;
    d.spawnAt('boss', 360, 330);
    d.spawnAt('spear', 230, 420);
    d.spawnAt('charge', 480, 430);
  });
  await page.waitForTimeout(320);
  const file = path.join(FRAMES, 'hero-wide.png');
  await page.screenshot({ path: file });
  await browser.close();
  server.close();
  return file;
}

/** 2) 16:9 横版封面：真实帧做「游戏画面」，左侧排版标题与卖点 */
async function buildWideCover(heroFile) {
  const b64 = fs.readFileSync(heroFile).toString('base64');
  const html = `<!doctype html><meta charset="utf-8">
<style>
  html,body{margin:0;width:1920px;height:1080px;overflow:hidden;
    font-family:"Noto Serif CJK SC","Noto Serif SC",serif;background:#171009}
  .bg{position:absolute;inset:-60px;background:url(data:image/png;base64,${b64}) center/cover no-repeat;
    filter:blur(26px) brightness(.42) saturate(.85);transform:scale(1.12)}
  .veil{position:absolute;inset:0;background:
    radial-gradient(120% 90% at 18% 40%,rgba(20,13,8,.86) 0%,rgba(20,13,8,.55) 45%,rgba(20,13,8,.1) 75%),
    linear-gradient(90deg,rgba(16,10,6,.96) 0%,rgba(16,10,6,.72) 38%,rgba(16,10,6,.05) 62%,rgba(16,10,6,.35) 100%)}
  .panel{position:absolute;right:118px;top:84px;width:608px;height:912px;border-radius:18px;overflow:hidden;
    border:3px solid rgba(198,151,63,.75);box-shadow:0 40px 90px rgba(0,0,0,.7),0 0 0 10px rgba(20,13,8,.55)}
  .panel img{width:100%;height:100%;display:block}
  .panel:after{content:"";position:absolute;inset:0;
    background:linear-gradient(180deg,rgba(12,8,5,.35),rgba(12,8,5,0) 30%,rgba(12,8,5,0) 70%,rgba(12,8,5,.45))}
  .badge{position:absolute;right:660px;top:96px;width:132px;height:132px;border-radius:18px;
    border:4px solid #c6973f;background:radial-gradient(circle at 50% 32%,#f6e5ba,#c9a457 72%);
    color:#5a3a12;font-weight:700;font-size:52px;display:flex;align-items:center;justify-content:center;
    transform:rotate(-7deg);box-shadow:0 16px 30px rgba(0,0,0,.5)}
  .kicker{position:absolute;left:96px;top:150px;color:#c6973f;font-size:30px;letter-spacing:10px}
  .title{position:absolute;left:92px;top:206px;color:#f7e8c8;font-size:132px;font-weight:700;
    letter-spacing:10px;line-height:1;text-shadow:0 8px 0 rgba(0,0,0,.35),0 0 70px rgba(198,151,63,.3)}
  .sub{position:absolute;left:98px;top:372px;color:#e8c878;font-size:38px;letter-spacing:5px}
  .rule{position:absolute;left:100px;top:444px;width:420px;height:3px;
    background:linear-gradient(90deg,#c6973f,rgba(198,151,63,0))}
  .desc{position:absolute;left:98px;top:474px;color:#f0e2c6;font-size:29px;line-height:1.62;opacity:.94}
  .tags{position:absolute;left:96px;top:706px;display:flex;gap:14px}
  .tags span{border:2px solid rgba(232,200,120,.5);color:#f4e6c6;font-size:27px;padding:9px 20px;
    border-radius:999px;background:rgba(24,16,10,.5)}
  .foot{position:absolute;left:98px;bottom:96px;color:#ddc9a3;font-size:25px;letter-spacing:2px;opacity:.78}
  .corner{position:absolute;left:96px;bottom:158px;width:56px;height:56px;border-left:3px solid #c6973f;
    border-bottom:3px solid #c6973f;opacity:.55}
</style>
<div class="bg"></div><div class="veil"></div>
<div class="panel"><img src="data:image/png;base64,${b64}"></div>
<div class="badge">护</div>
<div class="kicker">三 国 · 竖 屏 动 作 护 幼</div>
<div class="title">长坂护幼</div>
<div class="sub">合 成 兵 符 · 出 阵 布 防 · 带 阿 斗 杀 出 重 围</div>
<div class="rule"></div>
<div class="desc">5×5 棋盘合兵成阵，四类兵种按行分职：陷阵前压、守营挡刀。<br>
长枪横扫蓄「重击」，顿帧 + 眩晕打断读招；首领三阶段换招。</div>
<div class="tags"><span>棋盘合成</span><span>重击 · 眩晕</span><span>督战旗取舍</span><span>首领三阶段</span></div>
<div class="corner"></div>
<div class="foot">单指操作 · 每波都要在「拔旗」与「守营」之间做选择</div>`;
  const htmlPath = path.join(OUT, 'poster-16x9.html');
  fs.writeFileSync(htmlPath, html);

  const { chromium } = await import('playwright');
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome',
    args: ['--no-sandbox', '--disable-dev-shm-usage']
  });
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  await page.goto('file://' + htmlPath);
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(OUT, 'cover-1920x1080.png') });
  await browser.close();
}

/** 3) 低配 GIF：目标 < 1MB，从 300 宽 / 8fps 起逐步降档直到达标 */
function buildLowGif() {
  let files = fs.existsSync(FRAMES) ? fs.readdirSync(FRAMES).filter((f) => /^f\d+\.png$/.test(f)) : [];
  if (!files.length) {
    // 没有连拍时从已提交的 trailer.mp4 回抽，保证任何克隆都能重建
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', path.join(OUT, 'trailer.mp4'),
      '-vf', 'fps=20', path.join(FRAMES, 'f%04d.png')]);
    files = fs.readdirSync(FRAMES).filter((f) => /^f\d+\.png$/.test(f));
  }
  const plans = [
    { scale: 300, fps: 8, colors: 64, seconds: 8 },
    { scale: 280, fps: 8, colors: 48, seconds: 7 },
    { scale: 260, fps: 6, colors: 32, seconds: 6 }
  ];
  const target = path.join(OUT, 'gameplay-low.gif');
  for (const p of plans) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error',
      '-framerate', '20', '-i', path.join(FRAMES, 'f%04d.png'), '-t', String(p.seconds),
      '-vf', `fps=${p.fps},scale=${p.scale}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=${p.colors}:stats_mode=diff[p];[b][p]paletteuse=dither=none`,
      target], { stdio: 'inherit' });
    const size = fs.statSync(target).size;
    console.log(`  try ${p.scale}w/${p.fps}fps/${p.colors}c/${p.seconds}s -> ${(size / 1024).toFixed(0)} KB`);
    if (size < LIMIT) return size;
  }
  return fs.statSync(target).size;
}

async function main() {
  const hero = await captureHeroFrame();
  await buildWideCover(hero);
  console.log('cover-1920x1080.png', kb('cover-1920x1080.png').toFixed(0) + ' KB');
  const low = buildLowGif();
  console.log('gameplay-low.gif   ', (low / 1024).toFixed(0) + ' KB',
    low < LIMIT ? '✓ < 1MB' : '✗ 仍超 1MB');
}

await main();
