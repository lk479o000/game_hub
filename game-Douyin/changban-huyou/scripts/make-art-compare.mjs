#!/usr/bin/env node
/**
 * 生成三套美术方案的对比图与对比页截图（真实运行画面）。
 *   node scripts/make-art-compare.mjs
 * 产物：promo/art-compare-2160x1280.png  promo/art-<id>.png（单套大图）
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'promo');
const PORT = 8125;
fs.mkdirSync(OUT, { recursive: true });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const { chromium } = await import('playwright');
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage']
});

const ids = ['ink', 'cel', 'neon'];
const shots = {};
for (const id of ids) {
  const page = await browser.newPage({ viewport: { width: 720, height: 1280 }, deviceScaleFactor: 1 });
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e)));
  await page.goto(`http://127.0.0.1:${PORT}/index.html?art=${id}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__CBH_DEBUG__, null, { timeout: 15000 });
  await page.evaluate(() => {
    const d = window.__CBH_DEBUG__;
    d.startRun();
    d.setCoins(120);
    const core = d.app.core;
    core.tray[0] = { kind: 'qiang', level: 2, rarity: 4 };
    core.tray[1] = { kind: 'dao', level: 2, rarity: 2 };
    core.tray[2] = { kind: 'gong', level: 2, rarity: 5 };
    d.placeTray(0, 1, 3); d.placeTray(1, 3, 3); d.placeTray(2, 1, 1);
    core.adou.hearts = core.adou.max;
    core.player.x = 360; core.player.y = 690;
    d.skipToWave(6);
  });
  await page.waitForTimeout(1400);
  await page.evaluate(() => {
    const d = window.__CBH_DEBUG__;
    d.app.core.adou.hearts = d.app.core.adou.max;
    d.app.core.player.hp = d.app.core.player.maxHp;
    d.spawnAt('boss', 360, 320);
    d.spawnAt('spear', 250, 430);
    d.spawnAt('charge', 480, 440);
  });
  await page.waitForTimeout(220);
  const file = path.join(OUT, `art-${id}.png`);
  await page.screenshot({ path: file });
  shots[id] = file;
  console.log(id, 'errors:', errs.length ? errs.slice(0, 3) : 'none');
  await page.close();
}

// 三宫格对比图（2160x1280）
const b64 = (f) => fs.readFileSync(f).toString('base64');
const labels = {
  ink: ['墨卷 · ink', '宣纸／朱砂／细笔 · 现有基础款', '#c6973f'],
  cel: ['剪纸 · cel', '青底／纸白／硬投影 · 缩略图最清楚', '#d99a3c'],
  neon: ['烽火霓虹 · neon', '夜底／火光／冷光边 · 反馈最炸', '#3fd0ff']
};
const cells = ids.map((id) => `
  <div class="cell">
    <img src="data:image/png;base64,${b64(shots[id])}">
    <div class="cap"><b style="color:${labels[id][2]}">${labels[id][0]}</b>
      <span>${labels[id][1]}</span></div>
  </div>`).join('');
const sheet = `<!doctype html><meta charset="utf-8">
<style>
  html,body{margin:0;width:2160px;height:1280px;overflow:hidden;background:#0d0a12;
    font-family:"Noto Serif CJK SC","Noto Serif SC",serif;color:#f2e6cd}
  .grid{display:flex;gap:0}
  .cell{width:720px;height:1280px;position:relative}
  .cell img{width:720px;height:1280px;display:block}
  .cap{position:absolute;left:0;right:0;bottom:0;padding:44px 30px 40px;
    background:linear-gradient(0deg,rgba(10,7,14,.94),rgba(10,7,14,.72) 55%,rgba(10,7,14,0))}
  .cap b{display:block;font-size:34px;letter-spacing:2px;margin-bottom:8px}
  .cap span{font-size:20px;color:#b9ac97;letter-spacing:1px}
</style>
<div class="grid">${cells}</div>`;
const sheetPath = path.join(OUT, '_sheet.html');
fs.writeFileSync(sheetPath, sheet);
const p2 = await browser.newPage({ viewport: { width: 2160, height: 1280 }, deviceScaleFactor: 1 });
await p2.goto('file://' + sheetPath);
await p2.waitForTimeout(500);
await p2.screenshot({ path: path.join(OUT, 'art-compare-2160x1280.png') });
await browser.close();
server.close();
console.log('art-compare-2160x1280.png', (fs.statSync(path.join(OUT, 'art-compare-2160x1280.png')).size / 1024).toFixed(0) + ' KB');
