#!/usr/bin/env node
/**
 * 小游戏打包安全扫描（回归检查）
 *
 * 背景：抖音/微信开发者工具把 `miniprogramRoot` 目录下的脚本一起编译。本项目的
 * 根目录里同时放着 Node 专用的 `tests/`（`node:test` / `node:assert`）与
 * `scripts/`（`node:fs` 等），工具链会去解析这些 `node:` 协议引用，于是报
 *   [Compile JS error] Can't resolve 'node:assert', unknown protocol
 *
 * 本脚本做两件事：
 *   1. 按 `project.config.json` 的 packOptions.ignore 还原「会被打进包里」的文件集合，
 *      这些文件里不允许出现任何 Node 专有引用（`node:` 协议或内置模块名）。
 *   2. 扫描根目录下所有 .js（含被排除的 tests/scripts）：不允许出现
 *      **静态可解析** 的 Node 引用（`require('node:x')`、`from 'fs'`）；
 *      写成 `require(variable)` 的条件分支允许通过——打包器无法静态解析，不会再报错。
 *
 * 用法：node scripts/check-minigame-pack.mjs   （命中即退出码 1）
 *      也可被 tests/pack.test.js 复用
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { builtinModules } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..');

const BUILTINS = new Set(
  builtinModules.concat(builtinModules.map((m) => 'node:' + m))
);
const SCAN_EXT = new Set(['.js', '.cjs', '.mjs', '.html', '.json']);
const PHASE1_ONLY = new Set(['.js', '.mjs', '.html']);
// 扫描器自身要写 `node:` 字面量做规则，跳过它自己
const SELF = new Set(['scripts/check-minigame-pack.mjs']);

/** `require('x')` / `import x from 'x'` / `import('x')`，只认字面量 */
const SPEC_RE = /(?:\brequire\s*\(\s*|\bfrom\s+|\bimport\s*\(\s*)(['"])([^'"\n]+)\1/g;

function isNodeSpecifier(spec) {
  if (spec.startsWith('node:')) return true;
  return BUILTINS.has(spec);
}

function loadConfig() {
  const p = path.join(ROOT, 'project.config.json');
  const raw = JSON.parse(fs.readFileSync(p, 'utf8'));
  return { root: path.join(ROOT, raw.miniprogramRoot || './'), config: raw };
}

function ignoreMatchers(config) {
  const list = (config.packOptions && config.packOptions.ignore) || [];
  return list.map((it) => {
    const value = String(it.value || '');
    if (it.type === 'suffix') return (rel) => rel.endsWith(value);
    if (it.type === 'prefix') return (rel) => path.basename(rel).startsWith(value);
    if (it.type === 'regexp') {
      const re = new RegExp(value);
      return (rel) => re.test(rel);
    }
    if (it.type === 'folder') return (rel) => rel.split(path.sep).includes(value) || rel.startsWith(value + path.sep);
    return (rel) => rel === value || rel.startsWith(value + path.sep);
  });
}

function walk(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

function scanFile(file) {
  const text = fs.readFileSync(file, 'utf8');
  const hits = [];
  let m;
  SPEC_RE.lastIndex = 0;
  while ((m = SPEC_RE.exec(text)) !== null) {
    const spec = m[2];
    if (!isNodeSpecifier(spec)) continue;
    const line = text.slice(0, m.index).split('\n').length;
    hits.push({ file: path.relative(ROOT, file), line, spec });
  }
  return hits;
}

export function scanProject() {
  const { root, config } = loadConfig();
  const matchers = ignoreMatchers(config);
  const files = walk(root, []).filter((f) => SCAN_EXT.has(path.extname(f)));
  const packaged = [];
  const all = [];
  for (const f of files) {
    const rel = path.relative(root, f);
    if (SELF.has(rel.split(path.sep).join('/'))) continue;
    const ignored = matchers.some((fn) => fn(rel));
    const inPack = !ignored && PHASE1_ONLY.has(path.extname(f));
    // 第二阶段只看 .js：小游戏工具链只把 .js 当游戏脚本编译，.mjs 由 Node 侧使用
    if (path.extname(f) === '.js' || inPack) {
      const hit = scanFile(f);
      if (path.extname(f) === '.js') all.push(...hit);
      if (inPack) packaged.push(...hit);
    }
  }
  return {
    root,
    ignore: (config.packOptions && config.packOptions.ignore) || [],
    scanned: files.length,
    packagedViolations: packaged,
    staticViolations: all
  };
}

export function report(result) {
  const lines = [];
  lines.push(`miniprogramRoot = ${path.relative(ROOT, result.root) || '.'}`);
  lines.push(`packOptions.ignore = ${result.ignore.length} 条`);
  lines.push(`扫描文件 = ${result.scanned}`);
  const fmt = (list) => list.map((h) => `  ${h.file}:${h.line}  ->  ${h.spec}`).join('\n');
  if (result.packagedViolations.length) {
    lines.push(`✗ 打包集合里仍有 Node 专有引用 ${result.packagedViolations.length} 处（会在小游戏编译期失败）：`);
    lines.push(fmt(result.packagedViolations));
  } else {
    lines.push('✓ 打包集合内无 node: 协议 / Node 内置模块引用');
  }
  if (result.staticViolations.length) {
    lines.push(`✗ 全量扫描仍有静态可解析的 Node 引用 ${result.staticViolations.length} 处：`);
    lines.push(fmt(result.staticViolations));
  } else {
    lines.push('✓ 全量扫描（含 tests/scripts）无静态可解析的 Node 引用');
  }
  return lines.join('\n');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const result = scanProject();
  console.log(report(result));
  const bad = result.packagedViolations.length + result.staticViolations.length;
  if (bad || !result.ignore.length) process.exit(1);
}
