/**
 * 机器人路线报告：进攻 / 生存 / 护幼 三条线 × 16 个种子。
 * 输出胜率、阿斗剩余命数（含百分比）、失败波次、挡刀次数、赵云剩余。
 *
 * 运行：node scripts/bot-report.mjs [normal|easy|hard]
 * 同时把原始数据写入 qa/bot-report.json，便于 README 引用与回归对比。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const lib = require('../tests/bot-lib.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const difficulty = process.argv[2] || 'normal';
const ROUTES = ['attack', 'defense', 'escort'];
const ROUTE_NAME = { attack: '进攻', defense: '生存', escort: '护幼' };

function collect(options) {
  const out = {};
  for (const route of ROUTES) {
    const rows = lib.SEEDS_16.map((seed) => lib.run(seed, route, options));
    out[route] = { summary: lib.summarize(rows), rows };
  }
  return out;
}

const chosen = collect({ difficulty, placement: 'chosen' });
const auto = collect({ difficulty, placement: 'auto' });

const pad = (v, n) => String(v).padEnd(n, ' ');
const num = (v, n) => String(v).padStart(n, ' ');

function table(data, title) {
  const lines = [
    `### ${title}`,
    '',
    '| 路线 | 胜率 | 阿斗剩余（均值/满命） | 阿斗剩余% | 失败波次 | 挡刀/局 | 赵云剩余 | 平均波数 | 斩敌 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |'
  ];
  for (const route of ROUTES) {
    const s = data[route].summary;
    const maxAvg = +(data[route].rows.reduce((a, r) => a + r.maxHearts, 0) / data[route].rows.length).toFixed(1);
    lines.push(`| ${ROUTE_NAME[route]} | ${s.winRate}% (${s.wins}/${s.seeds}) | ${s.hearts} / ${maxAvg} | ${s.heartsPct}% | ` +
      `${s.failWave || '—'} | ${s.intercepts} | ${s.hp} | ${s.avgWave} | ${s.kills} |`);
  }
  return lines.join('\n');
}

const report = [
  `# 机器人路线报告（难度 ${difficulty}，${lib.SEEDS_16.length} 个种子）`,
  '',
  '种子：' + lib.SEEDS_16.join(', '),
  '',
  table(chosen, '玩家指定出阵格（本轮）'),
  '',
  table(auto, '对照组：系统自动落位（上一版的出阵方式）'),
  '',
  '> 机器人共用同一套走位/技能策略，只改变「三选一押哪条线 + 出阵落到哪些格」。',
  '> 阿斗剩余% = 各局 阿斗命数/该局上限 的平均，避免「襁褓叠了上限」影响可比性。'
].join('\n');

console.log(report);

const outDir = path.join(ROOT, 'qa');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'bot-report.json'), JSON.stringify({
  difficulty,
  seeds: lib.SEEDS_16,
  chosen: Object.fromEntries(ROUTES.map((r) => [r, chosen[r].summary])),
  auto: Object.fromEntries(ROUTES.map((r) => [r, auto[r].summary]))
}, null, 2) + '\n');
console.log('\n已写入 qa/bot-report.json');
