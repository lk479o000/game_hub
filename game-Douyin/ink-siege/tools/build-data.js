#!/usr/bin/env node
/**
 * 把 data/maps.json + data/tables.json 打成一个 UMD 文件 data/ink-data.js，
 * 这样 Node 单测、浏览器 <script>、抖音小游戏 require 三端共用同一份数据。
 *
 * 用法: node tools/build-data.js
 * 产物: data/ink-data.js（生成物，勿手改；改完 maps/tables 后重跑本脚本）
 */
'use strict';

var fs = require('fs');
var path = require('path');

var ROOT = path.resolve(__dirname, '..');
var MAPS = path.join(ROOT, 'data', 'maps.json');
var TABLES = path.join(ROOT, 'data', 'tables.json');
var OUT = path.join(ROOT, 'data', 'ink-data.js');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function main() {
  var maps = readJson(MAPS);
  var tables = readJson(TABLES);
  var briefMaps = {
    meta: maps.meta,
    maps: maps.maps
  };
  var briefTables = {
    meta: tables.meta,
    constants: tables.constants,
    tables: tables.tables,
    derived: tables.derived
  };
  var payload = JSON.stringify({ maps: briefMaps, tables: briefTables });
  var body = [
    '/* 由 tools/build-data.js 从 data/maps.json + data/tables.json 生成，勿手改。 */',
    '(function (root, factory) {',
    "  if (typeof module === 'object' && module.exports) module.exports = factory();",
    '  else {',
    '    root.InkSiege = root.InkSiege || {};',
    '    root.InkSiege.DATA = factory();',
    '  }',
    "}(typeof globalThis !== 'undefined' ? globalThis : this, function () {",
    "  'use strict';",
    '  return ' + payload + ';',
    '}));',
    ''
  ].join('\n');
  fs.writeFileSync(OUT, body, 'utf8');
  var kb = (Buffer.byteLength(body) / 1024).toFixed(1);
  console.log('ink-data.js -> ' + OUT + '  ' + kb + ' KB');
  console.log('maps=' + briefMaps.maps.length + '  tables=' + Object.keys(briefTables.tables).join(','));
}

if (require.main === module) main();
module.exports = { main: main };
