/**
 * 机器人路线报告：进攻 / 生存 / 护幼 三条线 × 16 个种子。
 * 输出胜率、阿斗剩余命数（含百分比）、失败波次、挡刀次数、赵云剩余。
 *
 * 运行：node scripts/bot-report.mjs [normal|easy|hard]
 * 不带参数时输出 normal + hard 两档；原始数据写入 qa/bot-report.json。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const lib = require('../tests/bot-lib.js');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIFF_NAME = { easy: '乡勇（简单）', normal: '校尉（标准）', hard: '都督（困难）' };
const difficulties = process.argv[2] ? [process.argv[2]] : ['easy', 'normal', 'hard'];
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

function table(data, title) {
  const lines = [
    `**${title}**`,
    '',
    '| 路线 | 胜率 | 阿斗剩余（均值/满命） | 阿斗剩余% | 失败波次 | 失败分布 | 挡刀/局 | 友军溃散/局 | 通关时间 | 赵云剩余 | 斩敌 |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |'
  ];
  for (const route of ROUTES) {
    const s = data[route].summary;
    const maxAvg = +(data[route].rows.reduce((a, r) => a + r.maxHearts, 0) / data[route].rows.length).toFixed(1);
    const hist = Object.keys(s.failHist).sort().map((k) => `${k}×${s.failHist[k]}`).join(' ') || '—';
    lines.push(`| ${ROUTE_NAME[route]} | ${s.winRate}% (${s.wins}/${s.seeds}) | ${s.hearts} / ${maxAvg} | ${s.heartsPct}% | ` +
      `${s.failWave || '—'} | ${hist} | ${s.intercepts} | ${s.deaths} | ${s.winTime}s | ${s.hp} | ${s.kills} |`);
  }
  return lines.join('\n');
}

let report = [
  `# 机器人路线报告（${lib.SEEDS_16.length} 个种子）`,
  '',
  '种子：' + lib.SEEDS_16.join(', '),
  '',
  '> 机器人共用同一套走位/技能策略，只改变「三选一押哪条线 + 出阵落到哪些格」。',
  '> 阿斗剩余% = 各局 阿斗命数/该局上限 的平均，避免「襁褓叠了上限」影响可比性。'
].join('\n');

const out = { seeds: lib.SEEDS_16, difficulties: {} };
for (const difficulty of difficulties) {
  const chosen = collect({ difficulty, placement: 'chosen' });
  const auto = collect({ difficulty, placement: 'auto' });
  const summary = (set) => Object.fromEntries(ROUTES.map((r) => [r, set[r].summary]));
  out.difficulties[difficulty] = { chosen: summary(chosen), auto: summary(auto) };
  report += '\n\n## ' + (DIFF_NAME[difficulty] || difficulty);
  report += '\n\n' + table(chosen, '玩家指定出阵格（本轮）');
  report += '\n\n' + table(auto, '对照组：系统自动落位（上一版的出阵方式）');
}

console.log(report);

fs.mkdirSync(path.join(ROOT, 'qa'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'qa', 'bot-report.json'), JSON.stringify(out, null, 2) + '\n');
console.log('\n已写入 qa/bot-report.json');
