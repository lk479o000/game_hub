#!/usr/bin/env node
/** 单位 × 打击项 样张：把每个单位的轨迹形状/颜色/节奏画成表，便于逐项核对 */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'promo');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((q, r) => {
  const rel = decodeURIComponent(q.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
  const f = path.join(ROOT, rel);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(r);
});
const rows = [
  ['player', '赵云 · 枪'], ['qiang', '枪兵'], ['dao', '刀兵'], ['gong', '弓兵'], ['qi', '骑兵'],
  ['spear', '曹枪兵'], ['archer', '曹弓手'], ['shield', '盾卫'], ['charge', '曹轻骑'], ['horn', '曹号角兵'],
  ['boss', '曹军都督'], ['banner', '督战旗']
];
const html = `<!doctype html><meta charset="utf-8">
<style>body{margin:0;background:#0d0a12;font-family:"Noto Serif CJK SC",serif;color:#f2ecff}
canvas{display:block}</style>
<canvas id="c" width="1440" height="1080"></canvas>
<script src="/src/config.js"></script><script src="/src/theme.js"></script><script src="/src/hitfx.js"></script>
<script>
const T = CBH.Theme; T.apply('neon');
const c = document.getElementById('c'), ctx = c.getContext('2d');
const H = CBH.HitFx, fx = new H.HitFx();
ctx.fillStyle = '#0d0a12'; ctx.fillRect(0,0,1440,1080);
const rows = ${JSON.stringify(rows)};
ctx.font = 'bold 30px "Noto Serif CJK SC",serif';
ctx.fillStyle = '#ffd98a'; ctx.fillText('单位 × 打击项样张（烽火霓虹）', 40, 56);
ctx.font = '18px "Noto Sans CJK SC",sans-serif'; ctx.fillStyle = '#8d8199';
ctx.fillText('每行一个单位：起手 → 命中 → 收束；形状/颜色/碎片数各不相同', 40, 88);
rows.forEach((r, i) => {
  const y = 168 + i * 80;
  const st = H.STYLES[r[0]];
  ctx.fillStyle = '#f2ecff'; ctx.font = 'bold 22px "Noto Serif CJK SC",serif';
  ctx.fillText(r[1], 40, y + 6);
  ctx.fillStyle = '#8d8199'; ctx.font = '15px "Noto Sans CJK SC",sans-serif';
  ctx.fillText(st.shape + ' · ' + st.len + 'px / ' + st.dur + 's', 40, y + 28);
  [0.18, 0.45, 0.78].forEach((p, k) => {
    const x = 300 + k * 340;
    fx.items = [{
      kind: 'hit', key: r[0], st, x, y: y - 8, angle: -Math.PI / 2,
      t: p * st.dur, dur: st.dur, heavy: k === 1, crit: false, tint: st.color
    }];
    fx.draw(ctx);
  });
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath(); ctx.moveTo(30, y + 56); ctx.lineTo(1400, y + 56); ctx.stroke();
});
</script>`;
fs.writeFileSync(path.join(OUT, '_hitfx.html'), html);
const { chromium } = await import('playwright');
await new Promise((r) => server.listen(8127, '127.0.0.1', r));
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/opt/google/chrome/chrome', args: ['--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 1440, height: 1080 } });
p.on('pageerror', (e) => console.log('PAGEERROR', String(e)));
await p.goto('http://127.0.0.1:8127/promo/_hitfx.html', { waitUntil: 'load' });
await p.waitForTimeout(500);
await p.screenshot({ path: path.join(OUT, 'hitfx-units-1440x1080.png') });
await b.close(); server.close();
console.log('hitfx sheet ok');
