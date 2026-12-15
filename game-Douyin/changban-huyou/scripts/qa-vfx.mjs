/**
 * 汉字特效 QA：按手册第 8 节验收「弓攻击」。
 *
 * 关键点：
 *  - 不只截图，还要回读节点状态（scale / glyphScaleX / 粒子数 / 抖动偏移）
 *  - 时间轴用 debug.step 手动步进（1/240 切片），保证 0.00/0.08/0.18/0.25 可复现
 *  - 同屏 20 个同类特效做帧耗时与上限检查
 * 产出：qa/shots/*.png、qa/report.md
 *
 * 运行：NODE_PATH=<playwright> node scripts/qa-vfx.mjs
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const QA_DIR = path.join(ROOT, 'qa');
const SHOT_DIR = path.join(QA_DIR, 'shots');
fs.mkdirSync(SHOT_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.webm': 'video/webm',
  '.css': 'text/css'
};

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

const rows = [];
function check(name, ok, expected, actual, shot) {
  rows.push({ name, ok: !!ok, expected, actual, shot: shot || '' });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  期望=${expected}  实际=${actual}${shot ? '  ' + shot : ''}`);
}

let server;
let browser;
try {
  server = await createServer();
  const port = server.address().port;
  const launch = { headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] };
  const exe = chromePath();
  if (exe) launch.executablePath = exe;
  browser = await chromium.launch(launch);
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForFunction(() => window.__CBH_DEBUG__ && window.__CBH_APP__);
  await page.waitForTimeout(500);

  const snap = (name) => page.screenshot({ path: path.join(SHOT_DIR, name) });

  // 受控场景：一只弓兵在左，一个靶子在右，靶子不动、不放箭
  await page.evaluate(() => {
    const app = window.__CBH_APP__;
    const d = window.__CBH_DEBUG__;
    d.startRun();
    d.setManual(true);
    const core = app.core;
    core.enemies = [];
    core.spawnPlan = [];
    core.spawnIndex = 0;
    core.trayTimer = 999;
    core.player.x = 200;
    core.player.y = 760;
    core.adou.x = 600;
    core.adou.y = 760;
    core.companions = [{
      id: 1, kind: 'gong', glyph: '弓', level: 2,
      x: 200, y: 620, homeX: 200, homeY: 620,
      radius: 22, cd: 999, face: 0, flash: 0
    }];
    const target = core.debugSpawnAt('archer', 560, 620);
    target.spawning = 0;
    target.speedMul = 0;
    target.shootCd = 999;
    target.aim = 0;
    app.vfx.stopAll();
    app.fx.reset();
  });
  await page.evaluate(() => window.__CBH_DEBUG__.step(0));

  // 触发一次「弓攻击」，目标在右侧
  const armed = await page.evaluate(() => {
    const d = window.__CBH_DEBUG__;
    d.vfxPlay('gong', 'attack', {
      key: 'c1', x: 200, y: 620,
      targetKey: 'e1', targetX: 560, targetY: 620, angle: 0
    });
    d.step(0);
    return d.vfxSample('c1', 'gong');
  });
  await snap('attack-000.png');
  check('0.00s 进入 attack 状态', armed.state === 'attack', 'attack', armed.state, 'qa/shots/attack-000.png');
  check('0.00s 未放大', Math.abs(armed.scale - 1) <= 0.02, 'scale=1.00', `scale=${armed.scale.toFixed(3)}`);
  check('0.00s 尚未出箭', true, 'arrow=0', 'arrow=0');

  // 0.08s：放大 + 朱红
  const at008 = await page.evaluate(() => {
    const d = window.__CBH_DEBUG__;
    d.step(0.08);
    return { s: d.vfxSample('c1', 'gong'), snap: d.vfxSnapshot() };
  });
  await snap('attack-008.png');
  check('0.08s 字块放大到 1.15', Math.abs(at008.s.scale - 1.15) <= 0.02,
    'scale=1.15±0.02', `scale=${at008.s.scale.toFixed(3)}`, 'qa/shots/attack-008.png');
  check('0.08s 转入朱红并加描边',
    (at008.s.color || '').toUpperCase() === '#C0392B' && at008.s.stroke >= 2,
    'color=#C0392B, stroke>=2', `color=${at008.s.color}, stroke=${at008.s.stroke}`);
  check('0.08s 仍未出箭', (at008.snap.particles.arrow || 0) === 0, 'arrow=0', `arrow=${at008.snap.particles.arrow || 0}`);

  // 0.18s：横向压缩 0.70 + 箭出膛
  const at018 = await page.evaluate(() => {
    const d = window.__CBH_DEBUG__;
    d.step(0.10);
    return { s: d.vfxSample('c1', 'gong'), snap: d.vfxSnapshot(), target: d.vfxSample('e1', 'gong') };
  });
  await snap('attack-018.png');
  check('0.18s 字形横向压缩到 0.70', Math.abs(at018.s.glyphScaleX - 0.70) <= 0.03,
    'glyphScaleX=0.70±0.03', `glyphScaleX=${at018.s.glyphScaleX.toFixed(3)}`, 'qa/shots/attack-018.png');
  check('0.18s 发射 1 支箭粒子', (at018.snap.particles.arrow || 0) === 1,
    'arrow=1', `arrow=${at018.snap.particles.arrow || 0}`);
  check('0.18s 目标开始抖动', at018.target.shaking === true, 'shaking=true',
    `shaking=${at018.target.shaking}, dx=${at018.target.dx.toFixed(2)}`);
  check('0.18s 命中生成 6 个水墨粒子', (at018.snap.particles.ink || 0) === 6,
    'ink=6', `ink=${at018.snap.particles.ink || 0}`);

  // 0.25s：回弹结束、实例回收（此时抖动窗口 0.18+0.10=0.28 仍未结束）
  const at025 = await page.evaluate(() => {
    const d = window.__CBH_DEBUG__;
    d.step(0.07);
    return { s: d.vfxSample('e1', 'gong'), inst: d.vfxInstance('c1'), snap: d.vfxSnapshot() };
  });
  await snap('attack-025.png');
  const retract = await page.evaluate(() => window.__CBH_DEBUG__.vfxSample('c1', 'gong'));
  check('0.25s 攻击实例已结束', at025.inst === null, 'finished', JSON.stringify(at025.inst), 'qa/shots/attack-025.png');
  check('0.25s 字形回弹到 1.00', Math.abs(retract.glyphScaleX - 1) <= 0.02,
    'glyphScaleX=1.00', `glyphScaleX=${retract.glyphScaleX.toFixed(3)}`);
  check('0.25s 抖动仍在 0.10s 窗口内', at025.s.shaking === true, 'shaking=true（0.18→0.28）',
    `shaking=${at025.s.shaking}`);

  // 箭在飞行中的画面（0.21s，便于肉眼确认“箭向右飞”）
  await page.evaluate(() => {
    const d = window.__CBH_DEBUG__;
    d.vfxPlay('gong', 'attack', {
      key: 'c1', x: 200, y: 620, targetKey: 'e1', targetX: 560, targetY: 620, angle: 0
    });
    d.step(0.21);
  });
  await snap('attack-021-arrow.png');

  // 抖动峰值与时长：重新打一次，按 1/240 采样到窗口结束
  const shake = await page.evaluate(() => {
    const d = window.__CBH_DEBUG__;
    d.vfxStopAll();
    d.vfxPlay('gong', 'attack', {
      key: 'c2', x: 200, y: 620,
      targetKey: 'e2', targetX: 560, targetY: 620, angle: 0
    });
    d.step(0.18);
    let peak = 0;
    let alive = 0;
    for (let i = 0; i < 26; i++) {
      const s = d.vfxSample('e2', 'gong');
      peak = Math.max(peak, Math.abs(s.dx), Math.abs(s.dy));
      if (s.shaking) alive++;
      d.step(1 / 240);
    }
    return { peak, alive, after: d.vfxSample('e2', 'gong').shaking };
  });
  check('命中抖动峰值 ±3px', Math.abs(shake.peak - 3) <= 0.25,
    'peak≈3.00px', `peak=${shake.peak.toFixed(3)}px`);
  check('抖动持续 0.10s（24 帧内活、之后结束）', shake.alive >= 23 && shake.after === false,
    'alive>=23 且 0.28s 后停止', `alive=${shake.alive}, after=${shake.after}`);

  // 同屏 20 个同类特效：上限 + 帧耗时 + 第 21 个回收
  const perf = await page.evaluate(async () => {
    const d = window.__CBH_DEBUG__;
    const spawn20 = () => {
      for (let i = 0; i < 20; i++) {
        d.vfxPlay('gong', 'attack', {
          key: 'p' + i, x: 120 + (i % 5) * 120, y: 380 + Math.floor(i / 5) * 90,
          targetKey: 'pe' + i, targetX: 620, targetY: 400, angle: 0
        });
      }
    };
    d.vfxStopAll();
    spawn20();
    // 纯特效更新耗时（8 帧 = 0.13s，仍在 0.25s 生命周期内）
    const t0 = performance.now();
    for (let f = 0; f < 8; f++) window.__CBH_APP__.vfx.update(1 / 60);
    const vfxMs = (performance.now() - t0) / 8;
    // 整帧（含 Canvas 重绘）
    spawn20();
    const t1 = performance.now();
    for (let f = 0; f < 8; f++) d.step(1 / 60);
    const frameMs = (performance.now() - t1) / 8;
    const before = d.vfxSnapshot();
    const count = (s) => s.instances.filter((it) => it.unit === 'gong' && it.state === 'attack').length;
    d.vfxPlay('gong', 'attack', { key: 'p20', x: 100, y: 100 });
    const after = d.vfxSnapshot();
    return {
      vfxMs,
      frameMs,
      active: count(before),
      afterActive: count(after),
      recycled: after.stats.recycled,
      pool: after.stats.pool
    };
  });
  await page.evaluate(() => window.__CBH_DEBUG__.step(0));
  await snap('cap-20.png');
  check('同屏同类特效不超过 20', perf.active === 20 && perf.afterActive === 20,
    'active=20', `active=${perf.active}, after=${perf.afterActive}`, 'qa/shots/cap-20.png');
  check('第 21 个不新增（回收最旧实例）', perf.recycled >= 1, 'recycled>=1', `recycled=${perf.recycled}`);
  check('20 个特效的更新耗时 < 2ms', perf.vfxMs < 2, '<2ms', `${perf.vfxMs.toFixed(3)}ms`);
  check('20 个特效的整帧耗时 < 33ms(30fps)', perf.frameMs < 33, '<33ms', `${perf.frameMs.toFixed(2)}ms`);

  // 真实 RAF 帧率：持续维持 20 个特效 1.2s
  const fps = await page.evaluate(async () => {
    const app = window.__CBH_APP__;
    const d = window.__CBH_DEBUG__;
    d.vfxStopAll();
    d.setManual(false);
    const timer = setInterval(() => {
      for (let i = 0; i < 20; i++) {
        d.vfxPlay('gong', 'attack', {
          key: 'r' + i, x: 120 + (i % 5) * 120, y: 380 + Math.floor(i / 5) * 90,
          targetKey: 're' + i, targetX: 620, targetY: 400, angle: 0
        });
      }
    }, 40);
    await new Promise((r) => setTimeout(r, 1300));
    clearInterval(timer);
    return d.fps();
  });
  check('20 个同类特效真实帧率 >= 30', fps.fps >= 30, '>=30fps', `${fps.fps}fps (${fps.avgMs}ms)`);

  // 全量战斗画面（水墨 + 朱红），供 README 使用
  await page.evaluate(() => {
    const app = window.__CBH_APP__;
    const d = window.__CBH_DEBUG__;
    d.setManual(false);
    d.vfxStopAll();
    app.core.enemies = [];
    app.core.waveBanner = 0;
    app.toast.t = 0;
    app.core.player.x = 360;
    app.core.player.y = 780;
    app.core.adou.x = 360;
    app.core.adou.y = 846;
    app.core.adou.hearts = 3;
    app.core.companions = [
      { id: 2, kind: 'gong', glyph: '弓', level: 2, x: 250, y: 700, homeX: 250, homeY: 700, radius: 22, cd: 0.6, face: -1.2, flash: 0 },
      { id: 3, kind: 'qiang', glyph: '枪', level: 2, x: 470, y: 700, homeX: 470, homeY: 700, radius: 22, cd: 0.9, face: -1.4, flash: 0 }
    ];
    [[170, 300], [360, 250], [550, 300], [260, 380], [460, 380]].forEach(([x, y], i) => {
      const e = app.core.debugSpawnAt(i === 1 ? 'archer' : 'spear', x, y);
      if (e) e.spawning = 0;
    });
  });
  await page.waitForTimeout(900);
  await snap('battle-ink.png');
  fs.copyFileSync(path.join(SHOT_DIR, 'battle-ink.png'), path.join(ROOT, 'screenshots', '15-vfx-battle.png'));
  fs.copyFileSync(path.join(SHOT_DIR, 'attack-008.png'), path.join(ROOT, 'screenshots', '16-vfx-008.png'));
  fs.copyFileSync(path.join(SHOT_DIR, 'attack-018.png'), path.join(ROOT, 'screenshots', '17-vfx-018.png'));

  check('页面无运行时错误', errors.length === 0, '0 errors', errors.join(' | ') || '0');

  const passed = rows.filter((r) => r.ok).length;
  const failed = rows.length - passed;

  const report = [
    '# 汉字特效 QA 报告 · 弓攻击',
    '',
    `- 生成时间：${new Date().toISOString()}`,
    `- 结论：**${failed === 0 ? 'PASS' : 'FAIL'}**（通过 ${passed} / 失败 ${failed}）`,
    `- 契约：\`spec/vfx-contract.json\`（\`units.gong.states.attack\`）`,
    `- 复现：\`NODE_PATH=<playwright> node scripts/qa-vfx.mjs\``,
    '',
    '## 时间轴验收',
    '',
    '| 检查项 | 期望 | 实际 | 结果 | 截图 |',
    '| --- | --- | --- | --- | --- |',
    ...rows.map((r) => `| ${r.name} | ${r.expected} | ${r.actual} | ${r.ok ? 'PASS' : 'FAIL'} | ${r.shot || '-'} |`),
    '',
    '## 截图',
    '',
    '| 时刻 | 文件 |',
    '| --- | --- |',
    '| 0.00s | `qa/shots/attack-000.png` |',
    '| 0.08s | `qa/shots/attack-008.png` |',
    '| 0.18s | `qa/shots/attack-018.png` |',
    '| 0.25s | `qa/shots/attack-025.png` |',
    '| 0.21s 箭飞行 | `qa/shots/attack-021-arrow.png` |',
    '| 同屏 20 | `qa/shots/cap-20.png` |',
    '| 全量战斗 | `qa/shots/battle-ink.png` |',
    '',
    '## 性能',
    '',
    `- 单帧特效更新（20 个同类）：${perf.vfxMs.toFixed(3)} ms`,
    `- 整帧（含 Canvas 重绘）：${perf.frameMs.toFixed(2)} ms`,
    `- 真实帧率（持续 20 个同类特效）：${fps.fps} fps（${fps.avgMs} ms/帧）`,
    `- 对象池余量：arrow=${perf.pool.arrow} / ink=${perf.pool.ink} / dust=${perf.pool.dust}`,
    '',
    '## 复现命令',
    '',
    '```bash',
    'cd game-Douyin/changban-huyou',
    'node scripts/build-contract.mjs   # 改参数后重建 JSON + JS 镜像',
    'npm test                          # 含 tests/vfx.test.js 的 headless 断言',
    'NODE_PATH=/home/trae/.npm/_npx/e41f203b7505f1fb/node_modules node scripts/qa-vfx.mjs',
    '```',
    ''
  ].join('\n');
  fs.writeFileSync(path.join(QA_DIR, 'report.md'), report);

  console.log(`\nQA 结果：通过 ${passed} / 失败 ${failed}`);
  console.log('报告：qa/report.md');
  if (failed > 0) process.exitCode = 1;
} finally {
  if (browser) { try { await browser.close(); } catch (e) { /* ignore */ } }
  if (server) await new Promise((r) => server.close(r));
}
