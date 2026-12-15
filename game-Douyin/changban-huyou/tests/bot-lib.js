'use strict';

/**
 * 机器人：所有路线共用同一套「玩家操作策略」（走位/技能/兵营经营），
 * 只改变两件事——三选一押哪条线、出阵放在哪些格。
 * 这样跑出来的差异才算路线差异，而不是操作水平差异。
 *
 * 供 tests/bot.test.js 与 scripts/bot-report.mjs 共用，避免两份策略漂移。
 */

const Config = require('../src/config.js');
const { GameCore } = require('../src/core.js');

// 出阵站位：进攻顶前排（陷阵），生存居中（游骑），护幼退守营前（守营）
const ROUTE_CELLS = {
  attack: [
    { col: 0, row: 1 }, { col: 1, row: 1 }, { col: 2, row: 1 }, { col: 3, row: 1 },
    { col: 4, row: 1 }, { col: 1, row: 2 }, { col: 3, row: 2 }
  ],
  defense: [
    { col: 1, row: 2 }, { col: 3, row: 2 }, { col: 2, row: 2 },
    { col: 0, row: 2 }, { col: 4, row: 2 }, { col: 1, row: 3 }
  ],
  escort: [
    { col: 1, row: 4 }, { col: 3, row: 4 }, { col: 1, row: 3 },
    { col: 3, row: 3 }, { col: 2, row: 3 }
  ]
};

/** 统一的走位/技能策略：守阿斗、挡箭、危险时开技能 */
function botInput(core) {
  const p = core.player;
  const a = core.adou;
  const enemies = core.enemies.filter((e) => !e.dead && e.spawning <= 0);
  let tx = a.x;
  let ty = a.y + 8;
  let threat = null;
  let td = Infinity;
  let arrow = null;
  let ad = Infinity;
  for (const e of enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < td) { td = d; threat = e; }
  }
  for (const pr of core.projectiles) {
    const d = Math.hypot(a.x - pr.x, a.y - pr.y);
    if (d < 150 && d < ad) { ad = d; arrow = pr; }
  }
  const banner = (core.banners || []).find((b) => !b.dead);
  const campThreat = enemies.some((e) => Math.hypot(e.x - a.x, e.y - a.y) < 300);
  if (arrow) {
    const l = Math.hypot(arrow.vx, arrow.vy) || 1;
    tx = a.x - arrow.vx / l * 34;
    ty = a.y - arrow.vy / l * 34;
  } else if (threat && td < 230) {
    tx = threat.x;
    ty = threat.y;
  }
  let mx = tx - p.x;
  let my = ty - p.y;
  const ml = Math.hypot(mx, my);
  if (ml < 4) { mx = 0; my = 0; } else { mx /= ml; my /= ml; }
  const danger = enemies.filter((e) => Math.hypot(e.x - a.x, e.y - a.y) < 120).length;
  return {
    moveX: mx,
    moveY: my,
    dash: p.dashCd <= 0 && danger >= 3,
    shield: p.shieldCd <= 0 && (p.hp < 60 || danger >= 4),
    taunt: p.tauntCd <= 0 && (core.adouDanger || danger >= 2)
  };
}

/** 兵营经营：优先把 Lv.2 兵符落到本路线的格位，其次合成，最后征兵 */
function manageTray(core, route, placement, cells) {
  let i;
  if (core.companions.length < Config.COMPANION.max) {
    for (i = 0; i < core.tray.length; i++) {
      const t = core.tray[i];
      if (!t || t.level < Config.MERGE.deployMinLevel) continue;
      if (placement === 'auto') {
        // 对照组：系统自动落位（旧行为），玩家没有布局权
        if (core.deployTray(i)) return true;
        continue;
      }
      for (const cell of (cells || ROUTE_CELLS[route])) {
        if (core.placeCheck(i, cell.col, cell.row).ok) {
          core.placeCompanion(i, cell.col, cell.row);
          return true;
        }
      }
    }
  }
  for (i = 0; i < core.tray.length; i++) {
    const a = core.tray[i];
    if (!a || a.level >= Config.MERGE.maxLevel) continue;
    for (let j = i + 1; j < core.tray.length; j++) {
      const b = core.tray[j];
      if (b && b.kind === a.kind && b.level === a.level) {
        if (core.mergeTray(i, j)) return true;
      }
    }
  }
  if (core.coins >= Config.MERGE.recruitCost) return core.recruit();
  return false;
}

function lcg(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 跑一整局：返回胜负、波数、阿斗剩余命数、挡刀次数等 */
function run(seed, route, opts) {
  opts = opts || {};
  const dt = 1 / 60;
  const placement = opts.placement || 'chosen';
  const core = new GameCore({ seed, difficulty: opts.difficulty || 'normal' });
  core.startRun(seed);
  const rng = lcg(seed);
  const maxFrames = Math.round((opts.maxSeconds || 300) / dt);
  let frames = 0;
  let manageTimer = 0;
  let evoWave = null;

  while (frames < maxFrames && core.state === 'battle') {
    core.update(dt, botInput(core));
    core.drainEvents();
    if (core.state === 'battle') {
      manageTimer -= dt;
      if (manageTimer <= 0) {
        manageTimer = 0.5;
        manageTray(core, route, placement, opts.cells);
      }
    }
    frames++;
    if (core.state === 'upgrade') {
      const found = core.upgradeChoices.find((id) => {
        const u = Config.UPGRADES.find((x) => x.id === id);
        return u && u.cat === route;
      });
      const pick = found || core.upgradeChoices[Math.floor(rng() * core.upgradeChoices.length)];
      core.chooseUpgrade(pick);
      // 记录路线质变在第几波后触发（用来验证「build 有收尾节点」）
      if (evoWave == null && core.evolutions[route]) evoWave = core.wave - 1;
    }
  }

  return {
    seed: seed,
    route: route,
    placement: placement,
    state: core.state,
    win: core.state === 'win',
    wave: core.wave,
    hearts: core.adou.hearts,
    maxHearts: core.adou.max,
    hp: Math.round(core.player.hp),
    score: core.score,
    kills: core.killCount,
    evoWave: evoWave,
    intercepts: core.interceptCount,
    deaths: core.companionDeaths || 0,
    companions: core.companions.length,
    loseReason: core.lastLoseReason || '',
    loseSource: core.lastAdouSource || '',
    time: +core.time.toFixed(1)
  };
}

/** 汇总：胜率 / 平均阿斗剩余命数 / 失败波次均值 */
function summarize(rows) {
  const n = rows.length;
  const wins = rows.filter((r) => r.win).length;
  const lost = rows.filter((r) => !r.win);
  const avg = (key) => rows.reduce((s, r) => s + r[key], 0) / n;
  return {
    seeds: n,
    wins: wins,
    winRate: +(wins / n * 100).toFixed(1),
    hearts: +avg('hearts').toFixed(2),
    heartsPct: +(rows.reduce((s, r) => s + r.hearts / r.maxHearts, 0) / n * 100).toFixed(1),
    failWave: lost.length ? +(lost.reduce((s, r) => s + r.wave, 0) / lost.length).toFixed(1) : 0,
    avgWave: +avg('wave').toFixed(2),
    intercepts: +avg('intercepts').toFixed(2),
    deaths: +avg('deaths').toFixed(2),
    companions: +avg('companions').toFixed(2),
    hp: +avg('hp').toFixed(0),
    kills: +avg('kills').toFixed(1),
    // 失败波次分布：看「中段是否也能翻车」，而不只看平均波数
    failHist: lost.reduce((m, r) => {
      m['W' + r.wave] = (m['W' + r.wave] || 0) + 1;
      return m;
    }, {}),
    // 通关时间：只统计胜局，便于对比「只是更难熬」还是「真的打不过」
    winTime: +(rows.filter((r) => r.win).reduce((s, r) => s + r.time, 0) / Math.max(1, wins)).toFixed(1)
  };
}

const SEEDS_16 = Array.from({ length: 16 }, (_, i) => 1000 + i * 37);

module.exports = { ROUTE_CELLS, SEEDS_16, botInput, manageTray, run, summarize };
