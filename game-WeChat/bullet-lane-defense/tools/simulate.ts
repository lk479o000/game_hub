import { BulletLaneEngine } from '../src/engine/BulletLaneEngine';
import { LEVELS, getLevel } from '../src/config/levels';
import type { LevelDef } from '../src/types/game';

type Strategy = 'balanced' | 'movingFocus' | 'leftFocus';

const W = 375;
const H = 667;

function cssXForDrag(centerLaneX: number): number {
  return W / 2 + centerLaneX;
}

const STRATEGY_LABEL: Record<Strategy, string> = {
  balanced: '均衡策略',
  movingFocus: '优先移动道具',
  leftFocus: '集中左侧策略',
};

function strategyDragX(engine: BulletLaneEngine, strategy: Strategy): number {
  if (strategy === 'balanced') return engine.frontTargetX();
  const mv = engine.movingTargetX();
  if (strategy === 'leftFocus' && mv === null && !engine.hasUrgentTarget()) return -60;
  if (mv !== null) return mv;
  if (engine.hasUrgentTarget()) return engine.frontTargetX();
  return -60;
}

interface SimOutcome {
  won: boolean;
  timeout: boolean;
  baseHp: number;
  timeSec: number;
  kills: number;
  wave: number;
}

function runLevel(level: LevelDef, strategy: Strategy, seed: number): SimOutcome {
  const engine = new BulletLaneEngine();
  engine.setSeed(seed);
  engine.startLevel(level);

  const dt = 1 / 60;
  const maxTime = 900;
  let t = 0;
  while (t < maxTime) {
    engine.setDrag(cssXForDrag(strategyDragX(engine, strategy)));
    engine.update(dt);
    const s = engine.getStatus();
    if (s === 'won' || s === 'lost') {
      const hud = engine.getHud();
      return {
        won: s === 'won',
        timeout: false,
        baseHp: hud.baseHp,
        timeSec: hud.timeSec,
        kills: hud.kills,
        wave: hud.wave,
      };
    }
    t += dt;
  }
  const hud = engine.getHud();
  return {
    won: false,
    timeout: true,
    baseHp: hud.baseHp,
    timeSec: hud.timeSec,
    kills: hud.kills,
    wave: hud.wave,
  };
}

const strategies: Strategy[] = ['balanced', 'movingFocus', 'leftFocus'];
const levelIds = process.env.LEVELS
  ? process.env.LEVELS.split(',').map((n) => parseInt(n, 10))
  : LEVELS.map((l) => l.id);
const seeds = process.env.SEEDS
  ? process.env.SEEDS.split(',').map((n) => parseInt(n, 10))
  : [7, 21, 42];

for (const id of levelIds) {
  const level = getLevel(id)!;
  for (const strategy of strategies) {
    const runs = seeds.map((seed) => runLevel(level, strategy, seed));
    const wins = runs.filter((r) => r.won).length;
    const avgHp = Math.round(runs.reduce((a, r) => a + r.baseHp, 0) / runs.length);
    const avgTime = Math.round(runs.reduce((a, r) => a + r.timeSec, 0) / runs.length);
    const avgKills = Math.round(runs.reduce((a, r) => a + r.kills, 0) / runs.length);
    const worstWave = Math.min(...runs.map((r) => r.wave));
    console.log(
      `第${id}关 [${STRATEGY_LABEL[strategy]}] ` +
      `胜 ${wins}/${runs.length} · 平均剩余基地 ${avgHp}/20 · 平均时长 ${avgTime}s · 平均击杀 ${avgKills}` +
      (wins < runs.length ? ` · 败局最远波次 ${worstWave}/${level.waves}` : ''),
    );
  }
}
