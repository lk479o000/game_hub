/**
 * 关卡数据表（唯一事实来源）。
 *
 * 30 关 / 6 章 / 每 5 关一个章节 Boss；每关的波数、出怪池、倍率、目标胜率、
 * 铜钱奖励全部写在表里。后续改成 30 关以上只需扩展 CHAPTERS[].levels。
 *
 * 曲线设计：每章首关胜率回落（低于上一章末），章末/Boss 关为本章最高；
 * 6 章目标带逐章下移，第 6 章最难。实测口径见 docs/难度曲线.md（每关 480 局，哈希种子）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Levels = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CHAPTERS = [
    {
      id: 1, name: '竹影初境', short: '竹影', theme: '#7f9c74', band: [0.95, 1.00],
      desc: '竹林小径，墨兵初动',
      types: ['bing', 'yao'],
      levels: [
        { name: '竹影小径', waves: 4, hpMul: 1.123, spawnMul: 2.210, speedMul: 1.230, propMul: 0.95, target: [0.95, 0.96] },
        { name: '溪桥', waves: 5, hpMul: 1.138, spawnMul: 1.826, speedMul: 1.207, propMul: 0.97, target: [0.96, 0.97] },
        { name: '石灯巷', waves: 6, hpMul: 1.124, spawnMul: 1.556, speedMul: 1.148, propMul: 1.00, target: [0.97, 0.98] },
        { name: '山门', waves: 7, hpMul: 1.000, spawnMul: 0.980, speedMul: 1.020, propMul: 1.02, target: [0.98, 0.99] },
        { name: '山魈祭坛', waves: 8, hpMul: 1.000, spawnMul: 0.744, speedMul: 0.989, propMul: 1.04, target: [0.99, 1.00], bossName: '山魈', bossMul: 1.44 }
      ]
    },
    {
      id: 2, name: '寒潭古刹', short: '寒潭', theme: '#5f7f8f', band: [0.85, 0.95],
      desc: '寒潭钟声，铜甲不腐',
      types: ['bing', 'yao', 'gui', 'elite'],
      levels: [
        { name: '寒潭渡', waves: 5, hpMul: 1.430, spawnMul: 2.370, speedMul: 1.277, propMul: 1.00, target: [0.91, 0.93] },
        { name: '钟楼', waves: 6, hpMul: 1.474, spawnMul: 2.180, speedMul: 1.298, propMul: 1.02, target: [0.92, 0.93] },
        { name: '藏经阁', waves: 7, hpMul: 1.493, spawnMul: 1.904, speedMul: 1.264, propMul: 1.04, target: [0.92, 0.94] },
        { name: '铜人阵', waves: 8, hpMul: 1.524, spawnMul: 1.733, speedMul: 1.241, propMul: 1.06, target: [0.93, 0.94] },
        { name: '尸将殿', waves: 9, hpMul: 1.515, spawnMul: 1.252, speedMul: 1.170, propMul: 1.08, target: [0.94, 0.95], bossName: '铜甲尸将', bossMul: 1.67 }
      ]
    },
    {
      id: 3, name: '赤壁残阳', short: '赤壁', theme: '#a8553c', band: [0.75, 0.88],
      desc: '焦土烽火，火魈巡江',
      types: ['yao', 'gui', 'elite', 'brute'],
      levels: [
        { name: '赤壁滩', waves: 5, hpMul: 1.797, spawnMul: 2.946, speedMul: 1.448, propMul: 1.00, target: [0.84, 0.86] },
        { name: '火船', waves: 7, hpMul: 1.713, spawnMul: 2.461, speedMul: 1.354, propMul: 1.02, target: [0.85, 0.87] },
        { name: '焦土', waves: 8, hpMul: 1.710, spawnMul: 2.030, speedMul: 1.293, propMul: 1.04, target: [0.86, 0.87] },
        { name: '烽火台', waves: 9, hpMul: 1.720, spawnMul: 1.780, speedMul: 1.258, propMul: 1.06, target: [0.86, 0.87] },
        { name: '火魈王座', waves: 10, hpMul: 1.620, spawnMul: 1.360, speedMul: 1.174, propMul: 1.08, target: [0.87, 0.88], bossName: '火魈王', bossMul: 1.76 }
      ]
    },
    {
      id: 4, name: '黄泉渡口', short: '黄泉', theme: '#6b5f8a', band: [0.60, 0.78],
      desc: '彼岸花开，鬼市无灯',
      types: ['bing', 'gui', 'elite', 'brute'],
      levels: [
        { name: '奈何桥', waves: 6, hpMul: 2.087, spawnMul: 3.094, speedMul: 1.463, propMul: 1.00, target: [0.74, 0.76] },
        { name: '彼岸花海', waves: 7, hpMul: 2.090, spawnMul: 2.746, speedMul: 1.422, propMul: 1.02, target: [0.75, 0.77] },
        { name: '鬼市', waves: 9, hpMul: 1.960, spawnMul: 2.180, speedMul: 1.309, propMul: 1.04, target: [0.76, 0.77] },
        { name: '阎罗殿', waves: 10, hpMul: 1.860, spawnMul: 1.640, speedMul: 1.229, propMul: 1.06, target: [0.76, 0.77] },
        { name: '鬼母池', waves: 11, hpMul: 1.730, spawnMul: 1.180, speedMul: 1.143, propMul: 1.08, target: [0.77, 0.78], bossName: '鬼母', bossMul: 1.82 }
      ]
    },
    {
      id: 5, name: '天阙云阶', short: '天阙', theme: '#7a8fa8', band: [0.45, 0.65],
      desc: '云门雷池，天将巡阶',
      types: ['bing', 'yao', 'gui', 'elite', 'brute'],
      levels: [
        { name: '云门', waves: 6, hpMul: 2.679, spawnMul: 3.677, speedMul: 1.595, propMul: 1.00, target: [0.59, 0.61] },
        { name: '星河廊', waves: 8, hpMul: 2.650, spawnMul: 3.170, speedMul: 1.546, propMul: 1.02, target: [0.60, 0.62] },
        { name: '雷池', waves: 10, hpMul: 2.297, spawnMul: 2.250, speedMul: 1.372, propMul: 1.04, target: [0.61, 0.63] },
        { name: '天梯', waves: 11, hpMul: 2.051, spawnMul: 1.578, speedMul: 1.231, propMul: 1.06, target: [0.62, 0.64] },
        { name: '天将台', waves: 12, hpMul: 1.895, spawnMul: 1.180, speedMul: 1.162, propMul: 1.08, target: [0.64, 0.65], bossName: '天将', bossMul: 1.95 }
      ]
    },
    {
      id: 6, name: '无字碑林', short: '碑林', theme: '#4a4a52', band: [0.30, 0.50],
      desc: '残碑无字，天魔现世',
      types: ['bing', 'yao', 'gui', 'elite', 'brute'],
      levels: [
        { name: '残碑', waves: 7, hpMul: 3.372, spawnMul: 3.919, speedMul: 1.616, propMul: 1.00, target: [0.43, 0.45] },
        { name: '无字碑', waves: 9, hpMul: 3.194, spawnMul: 3.075, speedMul: 1.517, propMul: 1.02, target: [0.44, 0.46] },
        { name: '墨渊', waves: 11, hpMul: 2.556, spawnMul: 1.758, speedMul: 1.256, propMul: 1.04, target: [0.46, 0.47] },
        { name: '碑林心', waves: 12, hpMul: 2.377, spawnMul: 1.290, speedMul: 1.162, propMul: 1.06, target: [0.47, 0.49] },
        { name: '天魔碑', waves: 14, hpMul: 2.090, spawnMul: 0.675, speedMul: 1.030, propMul: 1.08, target: [0.49, 0.50], bossName: '无字天魔', bossMul: 1.89 }
      ]
    }
  ];

  var LEVELS = [];
  CHAPTERS.forEach(function (chapter) {
    chapter.levels.forEach(function (cfg, index) {
      var id = LEVELS.length + 1;
      LEVELS.push({
        id: id,
        chapter: chapter.id,
        chapterName: chapter.name,
        chapterShort: chapter.short,
        theme: chapter.theme,
        band: chapter.band.slice(),
        name: cfg.name,
        waves: cfg.waves,
        types: chapter.types.slice(),
        hpMul: cfg.hpMul,
        spawnMul: cfg.spawnMul,
        speedMul: cfg.speedMul,
        propMul: cfg.propMul,
        target: cfg.target.slice(),
        bossName: cfg.bossName || '',
        bossMul: cfg.bossMul || 1,
        bossEvery: 5,
        waveDuration: 16,
        reward: 20 + id * 4 + chapter.id * 10,
        indexInChapter: index + 1
      });
    });
  });

  function get(id) {
    var n = Math.max(1, Math.min(LEVELS.length, Number(id) || 1));
    return LEVELS[n - 1];
  }

  function list() { return LEVELS.slice(); }
  function chapters() { return CHAPTERS.slice(); }
  function count() { return LEVELS.length; }

  return {
    CHAPTERS: CHAPTERS, LEVELS: LEVELS,
    get: get, list: list, chapters: chapters, count: count
  };
}));
