/*
 * 录屏 + 截图：用 CDP screencast 采集帧，再用 ffmpeg 合成 mp4。
 * node tests/e2e/capture.media.js
 */
'use strict';

const { chromium } = require('playwright-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..', '..');
const CHROME = process.env.CHROME_PATH || '/opt/google/chrome/chrome';
const OUT = path.join(ROOT, 'artifacts');
const FRAMES = path.join(OUT, 'frames');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };

function serve(port) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split('?')[0]);
      if (p === '/') p = '/index.html';
      const file = path.normalize(path.join(ROOT, p));
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end(); return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(FRAMES, { recursive: true });
  fs.readdirSync(FRAMES).forEach((f) => fs.unlinkSync(path.join(FRAMES, f)));

  const port = 5191;
  const server = await serve(port);
  const browser = await chromium.launch({
    executablePath: CHROME,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--mute-audio', '--hide-scrollbars']
  });
  const page = await browser.newPage({ viewport: { width: 414, height: 896 }, deviceScaleFactor: 1 });
  await page.goto('http://127.0.0.1:' + port + '/index.html', { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__BMD_DEBUG__, null, { timeout: 8000 });
  await page.waitForTimeout(500);

  const client = await page.context().newCDPSession(page);
  let idx = 0;
  let started = 0;
  const times = [];
  client.on('Page.screencastFrame', async (frame) => {
    const file = path.join(FRAMES, 'f' + String(idx).padStart(5, '0') + '.jpg');
    fs.writeFileSync(file, Buffer.from(frame.data, 'base64'));
    times.push(frame.metadata && frame.metadata.timestamp ? frame.metadata.timestamp : Date.now() / 1000);
    idx += 1;
    try { await client.send('Page.screencastFrameAck', { sessionId: frame.sessionId }); } catch (e) { /* ignore */ }
  });
  await client.send('Page.startScreencast', { format: 'jpeg', quality: 82, maxWidth: 414, maxHeight: 896, everyNthFrame: 2 });
  started = Date.now();

  const press = (dx, dy) => page.evaluate(([x, y]) => {
    const v = window.__BMD_DEBUG__.app.view;
    window.__BMD_DEBUG__.press(x * v.scale + v.offX, y * v.scale + v.offY);
  }, [dx, dy]);
  const release = () => page.evaluate(() => window.__BMD_DEBUG__.release(0, 0));
  const clickAt = async (dx, dy) => { await press(dx, dy); await release(); };

  async function drag(slot, lane, col) {
    const pts = await page.evaluate(({ slot, lane, col }) => {
      const v = window.__BMD_DEBUG__.app.view;
      const L = window.BMD.Config.LAYOUT;
      const S = (dx, dy) => ({ x: dx * v.scale + v.offX, y: dy * v.scale + v.offY });
      return {
        from: S(L.tray.x + slot * (L.tray.slot + L.tray.gap) + L.tray.slot / 2, L.tray.y + L.tray.h / 2),
        to: S(L.board.x + col * L.board.cell + L.board.cell / 2, L.board.y + lane * L.board.cell + L.board.cell / 2)
      };
    }, { slot, lane, col });
    await page.mouse.move(pts.from.x, pts.from.y);
    await page.mouse.down();
    await page.mouse.move(pts.to.x, pts.to.y, { steps: 8 });
    await page.mouse.up();
    await sleep(300);
  }

  // ---- 剧本 ----
  await sleep(1600);                       // 标题
  await clickAt(360, 668);                 // 开始
  await sleep(2200);                       // 首波横幅
  await drag(0, 3, 1);
  await drag(1, 3, 0);
  await sleep(600);
  // 征兵两次并布阵
  await page.evaluate(() => { window.__BMD_DEBUG__.game.gold = 260; });
  await clickAt(360, 952);
  await sleep(250);
  await clickAt(360, 952);
  await sleep(250);
  await drag(0, 2, 1);
  await drag(1, 4, 1);
  await sleep(4000);                       // 敌人接战
  // 合成展示
  await page.evaluate(() => {
    const g = window.__BMD_DEBUG__.game;
    g.tray[0] = { uid: 8801, kind: 'unit', type: 'blade', level: 1 };
    g.tray[1] = { uid: 8802, kind: 'unit', type: 'blade', level: 1 };
    g.board[3 * 7 + 3] = null; g.unlocked[3 * 7 + 3] = true;
  });
  await drag(0, 3, 3);
  await drag(1, 3, 3);
  await sleep(900);
  // 升满一条线 + 技能
  await page.evaluate(() => {
    const g = window.__BMD_DEBUG__.game;
    g.merit = 6; g.gold = 260;
    g.buyUpgrade('blade'); g.buyUpgrade('drill');
    for (let i = 0; i < 10; i++) g._spawnEnemy(1 + (i % 5), i % 3 === 0 ? 'archer' : 'foot');
    for (let i = 0; i < 30; i++) window.__BMD_DEBUG__.step(1 / 60);
  });
  await sleep(500);
  await clickAt(74, 952);                  // 烽火
  await sleep(2600);
  // 快进到首领战
  await page.evaluate(() => {
    const d = window.__BMD_DEBUG__; const g = d.game;
    g.baseHp = g.baseMax = 9;
    g.wavesCleared = 8;
    g._startWave(window.BMD.Config.WAVES.length - 1);
    g.wavePhase = 'fight';
    g.waveT = 2;
    for (let i = 0; i < 60 * 3; i++) d.step(1 / 60);
  });
  await sleep(2600);
  await page.screenshot({ path: path.join(OUT, 'shots', '07-boss.png') });
  await sleep(2200);
  // 暂停
  await page.evaluate(() => window.__BMD_DEBUG__.setScreen('pause'));
  await sleep(1400);
  // 结算
  await page.evaluate(() => {
    const d = window.__BMD_DEBUG__;
    d.setScreen('battle');
    d.game.baseHp = 4;
    d.game._finish(true);
    d.step(1 / 60);
    d.render();
  });
  await sleep(2400);

  await client.send('Page.stopScreencast');
  const dur = (Date.now() - started) / 1000;
  const fps = Math.max(8, Math.min(24, idx / dur));

  await browser.close();
  server.close();

  // 合成视频
  const video = path.join(OUT, 'beacon-merge-defense.mp4');
  execFileSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-framerate', fps.toFixed(2),
    '-i', path.join(FRAMES, 'f%05d.jpg'),
    '-vf', 'scale=720:1280:flags=lanczos,format=yuv420p',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '26', '-movflags', '+faststart',
    video
  ]);
  const gif = path.join(OUT, 'beacon-merge-defense.gif');
  try {
    execFileSync('ffmpeg', [
      '-hide_banner', '-loglevel', 'error', '-y', '-i', video,
      '-vf', 'fps=8,scale=360:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse',
      gif
    ]);
  } catch (e) { console.warn('gif 生成跳过：', e.message); }

  console.log(JSON.stringify({
    frames: idx,
    seconds: Math.round(dur * 10) / 10,
    fps: Math.round(fps * 10) / 10,
    video: path.relative(ROOT, video),
    gif: fs.existsSync(gif) ? path.relative(ROOT, gif) : null
  }, null, 2));
  fs.rmSync(FRAMES, { recursive: true, force: true });
  fs.mkdirSync(FRAMES, { recursive: true });
})().catch((e) => { console.error(e); process.exit(1); });
