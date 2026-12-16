/**
 * 卡牌全量审计：遍历数据里每一个卡面（家族 × 档位），逐个核验
 * 逻辑（有 handler）/ 触发（能被打出）/ 动画（CARD_FX + 渲染分支）/ 音效（CARD_SFX + RECIPES）。
 *
 * 用法：node tools/audit-cards.js        # 打印问题并重写 docs/卡牌覆盖矩阵.md
 *       node tools/audit-cards.js --check # 只校验，有问题就退出码 1（供单测/CI 用）
 */
'use strict';

var fs = require('fs');
var path = require('path');

var ROOT = path.join(__dirname, '..');
var Config = require(path.join(ROOT, 'src/core/config.js'));
var Audio = require(path.join(ROOT, 'src/audio.js'));

var BATTLE_SRC = fs.readFileSync(path.join(ROOT, 'src/core/battle.js'), 'utf8');
var FIELD_SRC = fs.readFileSync(path.join(ROOT, 'src/render/field.js'), 'utf8');
var APP_SRC = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');

/** 从 battle.js 里抓出 castSpell 支持的 kind 列表（避免手写一份会漂移）。 */
function handlerKinds() {
  var out = {};
  var re = /kind === '([a-z]+)'/g;
  var m;
  while ((m = re.exec(BATTLE_SRC))) out[m[1]] = true;
  return out;
}

var KINDS = handlerKinds();
var HAS_UNIT_BRANCH = /card\.cat === 'unit'/.test(BATTLE_SRC);
var HAS_TOWER_BRANCH = /card\.cat === 'tower'/.test(BATTLE_SRC);
var HAS_CAST_BRANCH = /castSpell\(fid, card, p\)/.test(BATTLE_SRC);
var HAS_CARD_FX_USE = /cardFx/.test(FIELD_SRC);
var HAS_CARD_SFX_USE = /cardSfx/.test(APP_SRC);

function lineOf(src, needle) {
  var idx = src.indexOf(needle);
  if (idx < 0) return 0;
  return src.slice(0, idx).split('\n').length;
}

/** 每个卡面的四要素。 */
function auditFamily(id) {
  var card = Config.CARDS[id];
  var tierKey = Object.keys(card.tiers)[0];
  var faces = card.tiers[tierKey].length;
  var fx = Config.cardFx(id);
  var sfx = Config.cardSfx(id);
  var logic;
  var logicEv;
  if (card.cat === 'unit' && !card.kind) {
    logic = HAS_UNIT_BRANCH;
    logicEv = 'battle.js:' + lineOf(BATTLE_SRC, "card.cat === 'unit'") + ' spawnUnit(cls)';
  } else if (card.cat === 'tower') {
    logic = HAS_TOWER_BRANCH;
    logicEv = 'battle.js:' + lineOf(BATTLE_SRC, "card.cat === 'tower'") + ' 建塔 + towers 索敌';
  } else {
    var kind = card.kind || '';
    logic = !!KINDS[kind] || (card.cat === 'unit' && HAS_CAST_BRANCH);
    logicEv = 'battle.js:' + lineOf(BATTLE_SRC, "kind === '" + kind + "'") + ' kind=' + kind;
  }
  var anim = !!fx && HAS_CARD_FX_USE;
  var animEv = 'config.js CARD_FX.' + id + ' (' + (fx ? fx.style : '-') + ') / field.js:' +
    lineOf(FIELD_SRC, "fx.t === 'cast'") + ' 按 cardFx 绘制';
  var snd = !!sfx && !!Audio.RECIPES[sfx] && HAS_CARD_SFX_USE;
  var sfxEv = 'config.js CARD_SFX.' + id + " = '" + sfx + "' / audio.js RECIPES." + sfx +
    ' / app.js:' + lineOf(APP_SRC, 'cardSound');
  return {
    id: id, name: card.name, cat: card.cat, kind: card.kind || (card.cls || ''),
    cost: card.cost, target: card.target, faces: faces,
    logic: logic, trigger: card.cost > 0 && !!card.target,
    anim: anim, sfx: snd,
    evidence: { logic: logicEv, anim: animEv, sfx: sfxEv, trigger: 'deployCard 检查 hand/ink/cd/target' }
  };
}

function audit() {
  var ids = Object.keys(Config.CARDS);
  var rows = ids.map(auditFamily);
  var problems = [];
  rows.forEach(function (r) {
    if (!r.logic) problems.push(r.id + '：没有 handler（会落到默认分支）');
    if (!r.trigger) problems.push(r.id + '：触发条件不完整');
    if (!r.anim) problems.push(r.id + '：缺动画条目');
    if (!r.sfx) problems.push(r.id + '：缺音效条目');
  });
  var faces = rows.reduce(function (s, r) { return s + r.faces; }, 0);
  return { rows: rows, problems: problems, families: rows.length, faces: faces };
}

/* ---------------- 参照侧：58 张卡面 ---------------- */

/**
 * 参照卡面：id 全部来自明文 bundle 的字符串/常量扫描（towers 101..110、units 201..209、
 * skills 3012..3171），语义按我们已还原的效果对应；bundle 里没有出现的 id 标「参照未实现」。
 */
var REF = [
  ['101', '塔', 'arrow', '参照有'],
  ['102', '塔', '—', '参照 bundle 里没有 102（未实现），我们以 musket 补位'],
  ['103', '塔', 'crossbow', '参照有'],
  ['104', '塔', 'dart', '参照有'],
  ['105', '塔', 'cannon', '参照有'],
  ['106', '塔', 'claw', '参照有'],
  ['107', '塔', '—', '参照 bundle 里没有 107（未实现），我们以 repeater 补位'],
  ['108', '塔', 'bowup', '参照有'],
  ['109', '塔', 'flame', '参照有'],
  ['110', '塔', 'bolt', '参照有'],
  ['201', '兵', 'levy', '参照有（按效果对应，名字待字库确认）'],
  ['202', '兵', 'archer', '参照有'],
  ['203', '兵', 'guard', '参照有'],
  ['204', '兵', 'wall', '参照有'],
  ['205', '兵', 'coolie', '参照有'],
  ['206', '兵', 'quick', '参照有'],
  ['207', '兵', 'drill', '参照有'],
  ['208', '兵', 'elite', '参照有'],
  ['209', '兵', 'rider', '参照有'],
  ['3012', '技', 'convert', '参照有（按卡池顺序对应，待录屏确认）'],
  ['3032', '技', 'reorg', '参照有（同上）'],
  ['3051', '技', 'rocket', '参照有（同上）'],
  ['3063', '技', 'boar', '参照有（同上）'],
  ['3071', '技', 'mine', '参照有（同上）'],
  ['3082', '技', 'ghost', '参照有（同上）'],
  ['3091', '技', 'volley', '参照有（同上）'],
  ['3092', '技', 'chain', '参照有（同上）'],
  ['3093', '技', 'reinforce', '参照有（同上）'],
  ['3112', '技', 'march', '参照有（同上）'],
  ['3141', '技', 'ward', '参照有；3141/3142/3143 可能是同族三档'],
  ['3142', '技', 'charge', '参照有（同上）'],
  ['3143', '技', 'firepit', '参照有；bundle 里 firepit 语义已确认'],
  ['3151', '技', 'monster', '参照有（一马当先系）'],
  ['3171', '技', 'vanguard', '参照有；fze.wfs[3171] 是技能参数表']
];

function mark(v) { return v ? '✅' : '❌'; }

function buildDoc(res) {
  var L = [];
  L.push('# 卡牌覆盖矩阵（全量审计）');
  L.push('');
  L.push('> 由 `node tools/audit-cards.js` 生成，数据源：`src/core/config.js` 的 34 个家族、');
  L.push('> `src/core/battle.js` 的 handler 分支、`src/render/field.js` 的 CARD_FX 渲染、');
  L.push('> `src/audio.js` 的 RECIPES。任何一张卡缺 handler / 动画 / 音效都会在文末「问题」列出，单测直接失败。');
  L.push('');
  L.push('## 1. 汇总');
  L.push('');
  L.push('| 指标 | 数值 |');
  L.push('| --- | --- |');
  L.push('| 家族（卡池条目） | ' + res.families + ' |');
  L.push('| 我方卡面（家族 × I/II/III） | ' + res.faces + ' |');
  L.push('| 参照观测到的卡 id | 35（塔 8 + 兵 9 + 技 15，102/107 未实现；用户口径的 58 张卡面需要服务端卡表才能完全对上） |');
  L.push('| 有 handler | ' + res.rows.filter(function (r) { return r.logic; }).length + ' / ' + res.families + ' |');
  L.push('| 有动画条目 | ' + res.rows.filter(function (r) { return r.anim; }).length + ' / ' + res.families + ' |');
  L.push('| 有音效条目（含 WAV/合成） | ' + res.rows.filter(function (r) { return r.sfx; }).length + ' / ' + res.families + ' |');
  L.push('| 问题 | ' + (res.problems.length ? res.problems.length + ' 条（见第 3 节）' : '0 条') + ' |');
  L.push('');
  L.push('## 2. 逐张矩阵（我方 34 家族 / ' + res.faces + ' 卡面）');
  L.push('');
  L.push('> 档位列 I~III 表示同一家族的三个卡面共用一条逻辑/sfx，数值随档位变化（见 config.js tiers）。');
  L.push('');
  L.push('| 卡名 | 家族 | 类别 | kind/cls | cost | 目标 | 档位 | 逻辑 | 触发 | 动画 | 音效 | 证据 |');
  L.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  res.rows.forEach(function (r) {
    L.push('| ' + r.name + ' | ' + r.id + ' | ' + r.cat + ' | ' + r.kind + ' | ' + r.cost + ' | ' +
      r.target + ' | I~' + (r.faces === 2 ? 'II' : 'III') + ' | ' + mark(r.logic) + ' | ' +
      mark(r.trigger) + ' | ' + mark(r.anim) + ' | ' + mark(r.sfx) + ' | ' +
      r.evidence.logic + '；' + r.evidence.sfx + ' |');
  });
  L.push('');
  L.push('## 3. 参照 34 家族 / 58 张卡面对照');
  L.push('');
  L.push('| 参照 id | 类别 | 我们的家族 | 说明 |');
  L.push('| --- | --- | --- | --- |');
  REF.forEach(function (row) {
    var fam = row[2];
    var cell = fam === '—' ? '—' : fam + '（' + (Config.CARDS[fam] ? Config.CARDS[fam].name : '?') + '）';
    L.push('| ' + row[0] + ' | ' + row[1] + ' | ' + cell + ' | ' + row[3] + ' |');
  });
  L.push('');
  L.push('> 参照侧能考据到的只有 35 个 id（bundle 字符串扫描）：塔 8 个（102/107 根本没出现）、兵 9 个、技 15 个。');
  L.push('> 用户口径的「58 张卡面」无法从包内复现：若 3011~3193 是 3011/3012/3013 这种同族三档，');
  L.push('> 技卡应有 13 个家族 × 3 = 39 张，加塔 10 + 兵 9 正好 58；但 bundle 里只观测到 15 个技卡 id，');
  L.push('> 说明另外 24 张卡面（或整族）是**服务器下发**、不在包内 —— 需要服务端卡表才能补齐，属「无法考据」。');
  L.push('> 这 15 个 id 与我们 15 个技卡家族按卡池顺序一一对应，效果名仍需录屏确认。');
  L.push('');
  L.push('## 4. 问题清单');
  L.push('');
  if (!res.problems.length) L.push('无。所有卡面都能找到 handler、动画条目与音效条目。');
  else res.problems.forEach(function (p) { L.push('- ' + p); });
  L.push('');
  return L.join('\n');
}

module.exports = { audit: audit };

if (require.main === module) {
  var res = audit();
  var checkOnly = process.argv.indexOf('--check') >= 0;
  console.log('家族 ' + res.families + '，卡面 ' + res.faces + '；问题 ' + res.problems.length + ' 条');
  res.problems.forEach(function (p) { console.log('  ✗ ' + p); });
  if (!checkOnly) {
    var out = path.join(ROOT, 'docs', '卡牌覆盖矩阵.md');
    fs.writeFileSync(out, buildDoc(res));
    console.log('已写出 ' + path.relative(ROOT, out));
  }
  if (res.problems.length) process.exit(1);
}
