/**
 * 由参数表生成特效契约：
 *   spec/vfx-contract.json  —— 机器可读契约（唯一事实源）
 *   spec/vfx-contract.js    —— 浏览器 / 抖音 require 可直接加载的镜像
 *
 * 之所以“生成”而不是手写两份：Canvas 2D 没有 Unity 的 Inspector，
 * 参数只能落在 JSON 里；同时浏览器不能 require JSON，必须有一份 JS 镜像。
 * 生成脚本保证两者永不分叉（tests/vfx.test.js 会做全量比对）。
 *
 * 运行：node scripts/build-contract.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const INK = '#241C17';
const RED = '#C0392B';
const RED_DEEP = '#A3342A';
const GOLD = '#C6973F';

const MAX_SAME = 20;

/**
 * 每个汉字单位的攻击“配方”。时间轴按手册的 弓 攻击为基准：
 *   0.00–0.08 蓄力（放大 + 朱红描边）
 *   0.08–0.18 拉弦（字形横向压缩到 0.70）
 *   0.18–0.25 射出与回弹（箭粒子在 0.18 出现，字回到墨色）
 */
const UNIT_TABLE = [
  {
    key: 'gong', glyph: '弓', name: '弓兵', role: 'companion',
    total: 0.25, peak: 1.15, squeeze: 0.70, squeezeFrom: 0.08, squeezeDur: 0.10,
    releaseAt: 0.18, releaseDur: 0.07, lunge: 0, stroke: 2, deform: 'bow-draw',
    particle: { type: 'arrow', emitAt: 0.18, count: 1, life: 0.20, speed: 520, direction: 'right', size: 7 },
    hit: { offset: 3, duration: 0.10, count: 6, type: 'ink', life: 0.12, shake: 3 },
    death: { rot: 0.35, scale: 0.82, duration: 0.40, ink: 10 }
  },
  {
    key: 'qiang', glyph: '枪', name: '枪兵', role: 'companion',
    total: 0.28, peak: 1.12, squeeze: 0.80, squeezeFrom: 0.06, squeezeDur: 0.10,
    releaseAt: 0.16, releaseDur: 0.12, lunge: 10, stroke: 2, deform: 'spear-thrust',
    particle: { type: 'dust', emitAt: 0.14, count: 3, life: 0.18, speed: 180, direction: 'forward', size: 4 },
    hit: { offset: 3, duration: 0.10, count: 5, type: 'ink', life: 0.12, shake: 3 },
    death: { rot: 0.30, scale: 0.84, duration: 0.38, ink: 9 }
  },
  {
    key: 'dao', glyph: '刀', name: '刀兵', role: 'companion',
    total: 0.30, peak: 1.20, squeeze: 0.86, squeezeFrom: 0.06, squeezeDur: 0.08,
    releaseAt: 0.14, releaseDur: 0.16, lunge: 6, stroke: 3, deform: 'blade-cleave',
    particle: { type: 'dust', emitAt: 0.16, count: 5, life: 0.22, speed: 220, direction: 'forward', size: 5 },
    hit: { offset: 4, duration: 0.12, count: 6, type: 'ink', life: 0.14, shake: 4 },
    death: { rot: 0.42, scale: 0.80, duration: 0.42, ink: 11 }
  },
  {
    key: 'qi', glyph: '骑', name: '骑兵', role: 'companion',
    total: 0.32, peak: 1.18, squeeze: 0.78, squeezeFrom: 0.05, squeezeDur: 0.09,
    releaseAt: 0.14, releaseDur: 0.18, lunge: 22, stroke: 2, deform: 'lance-charge',
    particle: { type: 'dust', emitAt: 0.10, count: 6, life: 0.26, speed: 260, direction: 'back', size: 5 },
    hit: { offset: 4, duration: 0.12, count: 5, type: 'ink', life: 0.14, shake: 5 },
    death: { rot: 0.50, scale: 0.78, duration: 0.45, ink: 12 }
  },
  {
    key: 'yun', glyph: '云', name: '赵云', role: 'hero',
    total: 0.26, peak: 1.10, squeeze: 0.88, squeezeFrom: 0.04, squeezeDur: 0.10,
    releaseAt: 0.14, releaseDur: 0.12, lunge: 12, stroke: 3, deform: 'spear-sweep',
    particle: { type: 'dust', emitAt: 0.10, count: 4, life: 0.20, speed: 240, direction: 'forward', size: 5 },
    hit: { offset: 3, duration: 0.10, count: 4, type: 'ink', life: 0.12, shake: 3 },
    death: { rot: 0.28, scale: 0.86, duration: 0.36, ink: 8 }
  },
  {
    key: 'dou', glyph: '斗', name: '阿斗', role: 'escort',
    total: 0.22, peak: 1.08, squeeze: 0.92, squeezeFrom: 0.04, squeezeDur: 0.08,
    releaseAt: 0.12, releaseDur: 0.10, lunge: 0, stroke: 2, deform: 'fold-shake',
    particle: { type: 'ink', emitAt: 0.08, count: 2, life: 0.16, speed: 90, direction: 'radial', size: 4 },
    hit: { offset: 2, duration: 0.08, count: 3, type: 'ink', life: 0.10, shake: 2 },
    death: { rot: 0.24, scale: 0.88, duration: 0.34, ink: 6 }
  },
  {
    key: 'dun', glyph: '盾', name: '盾卫', role: 'enemy',
    total: 0.34, peak: 1.16, squeeze: 0.90, squeezeFrom: 0.08, squeezeDur: 0.10,
    releaseAt: 0.18, releaseDur: 0.16, lunge: 4, stroke: 4, deform: 'shield-bash',
    particle: { type: 'dust', emitAt: 0.18, count: 5, life: 0.24, speed: 200, direction: 'radial', size: 6 },
    hit: { offset: 3, duration: 0.10, count: 5, type: 'ink', life: 0.12, shake: 4 },
    death: { rot: 0.36, scale: 0.82, duration: 0.44, ink: 12 }
  },
  {
    key: 'du', glyph: '督', name: '曹军都督', role: 'boss',
    total: 0.40, peak: 1.22, squeeze: 0.86, squeezeFrom: 0.10, squeezeDur: 0.12,
    releaseAt: 0.22, releaseDur: 0.18, lunge: 8, stroke: 5, deform: 'banner-roar',
    particle: { type: 'ink', emitAt: 0.20, count: 10, life: 0.30, speed: 260, direction: 'radial', size: 8 },
    hit: { offset: 3, duration: 0.12, count: 8, type: 'ink', life: 0.16, shake: 8 },
    death: { rot: 0.44, scale: 0.78, duration: 0.60, ink: 18 }
  }
];

function perf(countsAsEffect) {
  return {
    maxSameTypeOnScreen: MAX_SAME,
    useObjectPool: true,
    batchRequired: true,
    countsAsEffect: !!countsAsEffect,
    poolSize: { arrow: 24, ink: 64, dust: 48 }
  };
}

function attackState(u) {
  const total = u.total;
  return {
    unit: u.glyph,
    unitKey: u.key,
    trigger: 'attack',
    totalDuration: total,
    countsAsEffect: true,
    layers: [
      {
        type: 'node-tween',
        target: 'glyph-node',
        timeline: [
          { t: 0.00, duration: u.squeezeFrom, scale: u.peak, color: RED, stroke: u.stroke },
          {
            t: u.squeezeFrom, duration: u.squeezeDur,
            glyphScaleX: u.squeeze, glyphScaleY: 1.02,
            advance: u.lunge, color: RED_DEEP
          },
          { t: u.releaseAt, duration: u.releaseDur, scale: 1.00, color: INK, stroke: 0, advance: 0 },
          { t: total, duration: 0, scaleX: 1.00, scaleY: 1.00, glyphScaleX: 1.00, glyphScaleY: 1.00 }
        ]
      },
      {
        // 手册里的 vertex-shader：Canvas 没有顶点着色器，改为逐字缩放 + 路径描边
        type: 'glyph-deform',
        target: 'glyph',
        effect: u.deform,
        params: {
          axis: 'x',
          amount: Number((1 - u.squeeze).toFixed(2)),
          from: u.squeezeFrom,
          duration: u.squeezeDur,
          releaseAt: u.releaseAt,
          releaseDuration: u.releaseDur,
          ease: 'inOutQuad',
          composite: 'min'
        }
      },
      {
        type: 'particle',
        target: u.particle.type === 'arrow' ? 'arrow' : 'muzzle',
        emitAt: u.particle.emitAt,
        count: u.particle.count,
        life: u.particle.life,
        direction: u.particle.direction,
        speed: u.particle.speed,
        particleType: u.particle.type,
        color: INK,
        size: u.particle.size
      },
      {
        type: 'hit-feedback',
        target: 'enemy-label',
        emitAt: u.particle.emitAt,
        offset: u.hit.offset,
        duration: u.hit.duration,
        particleCount: u.hit.count,
        particleType: u.hit.type,
        particleLife: u.hit.life,
        screenShake: u.hit.shake,
        axis: 'both'
      }
    ],
    performance: perf(true)
  };
}

function idleState(u) {
  return {
    unit: u.glyph,
    unitKey: u.key,
    trigger: 'idle',
    totalDuration: 2.4,
    loop: true,
    countsAsEffect: false,
    layers: [
      {
        type: 'node-tween',
        target: 'glyph-node',
        timeline: [
          { t: 0.0, duration: 1.2, scale: 1.02 },
          { t: 1.2, duration: 1.2, scale: 1.0 }
        ]
      }
    ],
    performance: perf(false)
  };
}

function selectedState(u) {
  return {
    unit: u.glyph,
    unitKey: u.key,
    trigger: 'selected',
    totalDuration: 0.28,
    countsAsEffect: true,
    layers: [
      {
        type: 'node-tween',
        target: 'glyph-node',
        timeline: [
          { t: 0.0, duration: 0.12, scale: 1.10, color: GOLD, stroke: 3, advance: -4 },
          { t: 0.12, duration: 0.16, scale: 1.04, color: GOLD, stroke: 2, advance: -2 }
        ]
      },
      {
        type: 'glyph-deform',
        target: 'glyph',
        effect: 'select-ring',
        params: { axis: 'xy', amount: 0.04, from: 0, duration: 0.12, releaseAt: 0.12, releaseDuration: 0.16, ease: 'outQuad', composite: 'min' }
      }
    ],
    performance: perf(true)
  };
}

function hitState(u) {
  return {
    unit: u.glyph,
    unitKey: u.key,
    trigger: 'hit',
    totalDuration: 0.18,
    countsAsEffect: true,
    layers: [
      {
        type: 'node-tween',
        target: 'glyph-node',
        timeline: [
          { t: 0.0, duration: 0.06, scale: 0.94, color: RED, stroke: 2 },
          { t: 0.06, duration: 0.12, scale: 1.0, color: INK, stroke: 0 }
        ]
      },
      {
        type: 'hit-feedback',
        target: 'self',
        emitAt: 0,
        offset: u.hit.offset,
        duration: u.hit.duration,
        particleCount: u.hit.count,
        particleType: u.hit.type,
        particleLife: u.hit.life,
        screenShake: u.hit.shake,
        axis: 'both'
      }
    ],
    performance: perf(true)
  };
}

function deathState(u) {
  return {
    unit: u.glyph,
    unitKey: u.key,
    trigger: 'death',
    totalDuration: u.death.duration,
    countsAsEffect: true,
    layers: [
      {
        type: 'node-tween',
        target: 'glyph-node',
        timeline: [
          { t: 0.0, duration: 0.10, scale: 1.08, rot: 0.06, color: '#7D2119', stroke: 2 },
          { t: 0.10, duration: u.death.duration - 0.10, scale: u.death.scale, rot: u.death.rot, alpha: 0.12, stroke: 0 }
        ]
      },
      {
        type: 'particle',
        target: 'body',
        emitAt: 0.02,
        count: u.death.ink,
        life: 0.40,
        direction: 'radial',
        speed: 150,
        particleType: 'ink',
        color: '#4A3A2D',
        size: 5
      }
    ],
    performance: perf(true)
  };
}

const units = {};
for (const u of UNIT_TABLE) {
  units[u.key] = {
    key: u.key,
    glyph: u.glyph,
    name: u.name,
    role: u.role,
    states: {
      idle: idleState(u),
      selected: selectedState(u),
      attack: attackState(u),
      hit: hitState(u),
      death: deathState(u)
    }
  };
}

const contract = {
  version: 1,
  meta: {
    game: '长坂护幼',
    engine: 'Canvas 2D（浏览器 / 抖音小游戏）',
    source: '汉字交互特效多 Agent 开发手册 · 第 5 节特效契约',
    canonical: 'spec/vfx-contract.json',
    mirror: 'spec/vfx-contract.js',
    generatedBy: 'scripts/build-contract.mjs',
    note: 'Canvas 没有 Label/TextMeshPro 与顶点着色器；label 节点即字块，glyph 即汉字字形。'
  },
  style: {
    palette: { ink: INK, red: RED, redDeep: RED_DEEP, paper: '#F2E6CD', gold: GOLD },
    note: '黑白水墨 + 朱红点缀；汉字即单位，不出现小人'
  },
  defaults: {
    maxSameTypeOnScreen: MAX_SAME,
    useObjectPool: true,
    batchRequired: true,
    channels: ['scale', 'scaleX', 'scaleY', 'glyphScaleX', 'glyphScaleY', 'color', 'stroke', 'dx', 'dy', 'advance', 'rot', 'alpha'],
    timelineNote: '每条 t/duration 为区间起点与长度；t 时刻取上一段终点值，保证 0.08/0.18 采样可判定'
  },
  enemyUnits: {
    spear: 'qiang',
    archer: 'gong',
    shield: 'dun',
    charge: 'qi',
    boss: 'du'
  },
  bindings: {
    note: '逻辑层只按此表把事件翻译成 trigger，不在代码里硬编码单位/时长',
    events: {
      companionShot: { unitField: 'kind', state: 'attack', keyPrefix: 'c', idField: 'cid' },
      slash: { unit: 'yun', state: 'attack', key: 'player' },
      damage: { unitMap: 'enemyUnits', mapField: 'enemyType', state: 'hit', keyPrefix: 'e', idField: 'eid' },
      enemyDeath: { unitMap: 'enemyUnits', mapField: 'enemyType', state: 'death', keyPrefix: 'e', idField: 'eid' },
      arrow: { unitMap: 'enemyUnits', mapField: 'enemyType', state: 'attack', keyPrefix: 'e', idField: 'eid' },
      playerHurt: { unit: 'yun', state: 'hit', key: 'player' },
      adouHurt: { unit: 'dou', state: 'hit', key: 'adou' },
      traySelected: { unitField: 'kind', state: 'selected', keyPrefix: 't', idField: 'slot' }
    }
  },
  units
};

const jsonPath = path.join(ROOT, 'spec', 'vfx-contract.json');
const jsPath = path.join(ROOT, 'spec', 'vfx-contract.js');
fs.mkdirSync(path.dirname(jsonPath), { recursive: true });
fs.writeFileSync(jsonPath, JSON.stringify(contract, null, 2) + '\n');

const js = `/**
 * 自动生成，勿手改。源：spec/vfx-contract.json（node scripts/build-contract.mjs）
 * 浏览器 <script> 挂到 window.CBH_VFX_CONTRACT，抖音/Node 走 module.exports。
 */
(function (root, factory) {
  'use strict';
  var contract = factory();
  if (typeof module === 'object' && module.exports) module.exports = contract;
  root.CBH_VFX_CONTRACT = contract;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  return ${JSON.stringify(contract, null, 2).replace(/\n/g, '\n  ')};
});
`;
fs.writeFileSync(jsPath, js);

const unitList = Object.keys(units).map((k) => units[k].glyph + units[k].name).join(' / ');
console.log('已生成', path.relative(ROOT, jsonPath), path.relative(ROOT, jsPath));
console.log('单位:', unitList, '| 每单位状态: idle/selected/attack/hit/death | 同类上限:', MAX_SAME);
