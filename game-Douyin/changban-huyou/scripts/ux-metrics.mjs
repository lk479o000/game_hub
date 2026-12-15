#!/usr/bin/env node
/**
 * UX 体检：把「新手前 3 分钟 / 操作手感 / 失败反馈 / 三路线平衡」变成可重复的数字。
 *
 * 用法：
 *   node scripts/ux-metrics.mjs                 # 打印到控制台
 *   node scripts/ux-metrics.mjs --json out.json # 同时写一份 JSON
 *
 * 指标口径：
 *   route.*        每条路线在三个难度下的胜率、失败波次、挡刀次数、失败主因
 *   novice.*       新手真实行为（只走位、不经营兵营）的前 3 分钟存活率
 *   loss.*         失败局里「结算能给出针对性建议」的覆盖率
 *   feel.*         摇杆推杆位移 → 实际速度的响应曲线
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const botLib = require('../tests/bot-lib.js');
const Config = require('../src/config.js');
const { GameCore } = require('../src/core.js');
const { InputSystem } = require('../src/input.js');

const DIFFS = ['easy', 'normal', 'hard'];
const ROUTES = ['attack', 'defense', 'escort'];
const seedArg = process.argv.indexOf('--seeds');
const SEED_N = seedArg > 0 ? Number(process.argv[seedArg + 1]) || 16 : 16;
const SEEDS = botLib.SEEDS_16.slice(0, Math.min(SEED_N, botLib.SEEDS_16.length))
  .concat(Array.from({ length: Math.max(0, SEED_N - botLib.SEEDS_16.length) }, (_, i) => 5000 + i * 53));

function pct(n, d) { return d ? +((n / d) * 100).toFixed(1) : 0; }

/* --------------------------- 1) 三路线 × 三难度 --------------------------- */

function routeMatrix() {
  const out = {};
  for (const diff of DIFFS) {
    out[diff] = {};
    for (const route of ROUTES) {
      const rows = SEEDS.map((s) => botLib.run(s, route, { difficulty: diff }));
      const sum = botLib.summarize(rows);
      const loses = rows.filter((r) => !r.win);
      out[diff][route] = {
        winRate: sum.winRate,
        failWave: sum.failWave,
        heartsPct: sum.heartsPct,
        intercepts: sum.intercepts,
        deaths: sum.deaths,
        companions: sum.companions,
        hp: sum.hp,
        loseHp: loses.filter((r) => r.loseReason === 'hp').length,
        loseAdou: loses.filter((r) => r.loseReason === 'adou').length,
        failHist: sum.failHist
      };
    }
  }
  return out;
}

/* --------------------------- 2) 新手前 3 分钟 --------------------------- */

/**
 * 新手行为：会走位、会挥枪、技能亮了就按，但完全不碰兵营（不合成/不出阵/不征兵）。
 * 这最接近第一次打开游戏的玩家；用它量「前 3 分钟」是否劝退。
 */
function noviceInput(core) {
  const p = core.player;
  const a = core.adou;
  const enemies = core.enemies.filter((e) => !e.dead && e.spawning <= 0);
  let threat = null;
  let td = Infinity;
  for (const e of enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (Math.hypot(e.x - a.x, e.y - a.y) < 320 && d < td) { td = d; threat = e; }
  }
  let tx = a.x;
  let ty = a.y + 6;
  if (threat) { tx = threat.x; ty = threat.y; }
  let mx = tx - p.x;
  let my = ty - p.y;
  const l = Math.hypot(mx, my);
  if (l < 4) { mx = 0; my = 0; } else { mx /= l; my /= l; }
  const danger = enemies.filter((e) => Math.hypot(e.x - a.x, e.y - a.y) < 130).length;
  return {
    moveX: mx,
    moveY: my,
    dash: p.dashCd <= 0 && danger >= 3,
    shield: p.shieldCd <= 0 && (p.hp < 60 || danger >= 4),
    taunt: p.tauntCd <= 0 && (core.adouDanger || danger >= 2)
  };
}

const DT = 1 / 60;

function noviceRun(seed, diff, seconds) {
  const core = new GameCore({ seed, difficulty: diff, novice: true });
  core.startRun(seed);
  const frames = Math.round(seconds / DT);
  for (let i = 0; i < frames; i++) {
    if (core.state === 'upgrade') {
      core.chooseUpgrade(core.upgradeChoices[0]);
      continue;
    }
    if (core.state !== 'battle') break;
    core.update(DT, noviceInput(core));
    core.drainEvents();
    if (core.state === 'upgrade') core.chooseUpgrade(core.upgradeChoices[0]);
  }
  return {
    state: core.state,
    survived: core.state !== 'lose',
    wave: core.wave,
    hearts: core.adou.hearts,
    hp: Math.round(core.player.hp),
    time: +core.time.toFixed(1),
    loseReason: core.lastLoseReason || '',
    // 结算是否给出了针对性建议（Round 2 新增的能力）
    advice: core.loseAdvice ? core.loseAdvice().tips.length : 0
  };
}

function noviceMatrix() {
  const out = {};
  for (const diff of DIFFS) {
    const rows = SEEDS.map((s) => noviceRun(s, diff, 180));
    const first90 = SEEDS.map((s) => noviceRun(s, diff, 90));
    // 对照：照教练三步打（会合成/出阵/回防）但只看到 3 分钟
    const coached = SEEDS.map((s) => {
      const r = botLib.run(s, 'escort', { difficulty: diff, maxSeconds: 180 });
      return { win: r.state === 'win', lose: r.state === 'lose' };
    });
    out[diff] = {
      survive3min: pct(rows.filter((r) => r.survived).length, rows.length),
      survive90s: pct(first90.filter((r) => r.survived).length, first90.length),
      coached3min: pct(coached.filter((r) => !r.lose).length, coached.length),
      avgWaveAt3min: +(rows.reduce((s, r) => s + r.wave, 0) / rows.length).toFixed(2),
      avgHeartsAt3min: +(rows.reduce((s, r) => s + r.hearts, 0) / rows.length).toFixed(2),
      avgHpAt3min: +(rows.reduce((s, r) => s + r.hp, 0) / rows.length).toFixed(0),
      loseAt3min: rows.filter((r) => !r.survived).length,
      loseHp: rows.filter((r) => !r.survived && r.loseReason === 'hp').length,
      loseAdou: rows.filter((r) => !r.survived && r.loseReason === 'adou').length
    };
  }
  return out;
}

/* --------------------------- 3) 失败结算可解释率 --------------------------- */

function adviceCoverage() {
  let total = 0;
  let explainable = 0;
  let lines = 0;
  const byReason = {};
  for (const diff of DIFFS) {
    for (const route of ROUTES) {
      for (const s of SEEDS) {
        const core = new GameCore({ seed: s, difficulty: diff });
        core.startRun(s);
        for (let i = 0; i < Math.round(260 / DT) && core.state === 'battle'; i++) {
          core.update(DT, botLib.botInput(core));
          core.drainEvents();
          if (core.state === 'upgrade') core.chooseUpgrade(core.upgradeChoices[0]);
        }
        if (core.state !== 'lose') continue;
        total++;
        const advice = core.loseAdvice ? core.loseAdvice() : null;
        const tipCount = advice ? advice.tips.length : 0;
        const key = core.lastLoseReason + (core.lastAdouSource ? ':' + core.lastAdouSource : '');
        byReason[key] = (byReason[key] || 0) + 1;
        if (tipCount > 0) explainable++;
        lines += tipCount;
      }
    }
  }
  return {
    loseRuns: total,
    explainable: pct(explainable, total),
    avgTips: total ? +(lines / total).toFixed(2) : 0,
    byReason
  };
}

/* --------------------------- 4) 摇杆手感 --------------------------- */

function feelMatrix() {
  const Layout = require('../src/layout.js');
  const input = new InputSystem({});
  const out = {
    deadPx: +(Layout.L.joystickRadius * Layout.L.joystickDead).toFixed(1),
    fullPx: Layout.L.joystickRadius,
    points: []
  };
  for (const px of [20, 30, 45, 60, 72, 90]) {
    input.joyOrigin = { x: 0, y: 0 };
    input.updateJoystick(px, 0);
    out.points.push({ pushPx: px, speed: +Math.hypot(input.move.x, input.move.y).toFixed(2) });
  }
  return out;
}

/* --------------------------- 主流程 --------------------------- */

const report = {
  generatedAt: new Date().toISOString(),
  seeds: SEEDS.length,
  route: routeMatrix(),
  novice: noviceMatrix(),
  loss: adviceCoverage(),
  feel: feelMatrix()
};

function table(rows, cols) {
  const widths = cols.map((c) => Math.max(c.length, ...rows.map((r) => String(r[c.key]).length)));
  const line = (cells) => cells.map((c, i) => String(c).padEnd(widths[i])).join('  ');
  console.log(line(cols.map((c) => c.name)));
  rows.forEach((r) => console.log(line(cols.map((c) => r[c.key]))));
}

console.log('== 三路线 × 三难度 ==');
const routeRows = [];
for (const diff of DIFFS) {
  for (const route of ROUTES) {
    const r = report.route[diff][route];
    routeRows.push({
      diff, route,
      win: r.winRate + '%',
      failWave: r.failWave,
      hearts: r.heartsPct + '%',
      guard: r.intercepts,
      loseHp: r.loseHp,
      loseAdou: r.loseAdou
    });
  }
}
table(routeRows, [
  { key: 'diff', name: '难度' }, { key: 'route', name: '路线' }, { key: 'win', name: '胜率' },
  { key: 'failWave', name: '失败波次' }, { key: 'hearts', name: '阿斗命数%' },
  { key: 'guard', name: '挡刀/局' }, { key: 'loseHp', name: '赵云死' }, { key: 'loseAdou', name: '阿斗失' }
]);

console.log('\n== 新手（不经营兵营）前 3 分钟 ==');
table(DIFFS.map((d) => ({
  diff: d,
  s90: report.novice[d].survive90s + '%',
  s180: report.novice[d].survive3min + '%',
  coached: report.novice[d].coached3min + '%',
  wave: report.novice[d].avgWaveAt3min,
  hearts: report.novice[d].avgHeartsAt3min,
  hp: report.novice[d].avgHpAt3min,
  hp死: report.novice[d].loseHp,
  adou死: report.novice[d].loseAdou
})), [
  { key: 'diff', name: '难度' }, { key: 's90', name: '90s存活' }, { key: 's180', name: '180s存活' },
  { key: 'coached', name: '照教练打' },
  { key: 'wave', name: '3min波次' }, { key: 'hearts', name: '阿斗命' }, { key: 'hp', name: '赵云血' },
  { key: 'hp死', name: '赵云死' }, { key: 'adou死', name: '阿斗失' }
]);

console.log('\n== 失败结算可解释率 ==');
console.log(`  失败局 ${report.loss.loseRuns} 场 · 能给出针对性建议 ${report.loss.explainable}% · 平均建议 ${report.loss.avgTips} 条`);
console.log('  失败主因：' + JSON.stringify(report.loss.byReason));

console.log('\n== 摇杆响应 ==');
console.log('  ' + report.feel.points.map((p) => p.pushPx + 'px→' + p.speed).join('  '));

const jsonIdx = process.argv.indexOf('--json');
if (jsonIdx > 0 && process.argv[jsonIdx + 1]) {
  writeFileSync(process.argv[jsonIdx + 1], JSON.stringify(report, null, 2));
  console.log('\n已写入 ' + process.argv[jsonIdx + 1]);
}
