/**
 * 关卡数据表（唯一事实来源）。
 *
 * 30 关 / 6 章 / 每 5 关一个章节 Boss；每关的波数、出怪池、倍率、目标胜率、
 * 铜钱奖励全部写在表里。后续改成 30 关以上只需扩展 CHAPTERS[].levels。
 *
 * 曲线设计：每章开头回落（倍率低、目标胜率高），章末抬升；第 6 章整体最难。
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
      id: 1, name: '竹影初境', short: '竹影', theme: '#7f9c74',
      desc: '竹林小径，墨兵初动',
      types: ['bing', 'yao'],
      levels: [
        { name: '竹影小径', waves: 4, hpMul: 0.78, spawnMul: 1.00, speedMul: 0.95, propMul: 0.95, target: [0.88, 0.95] },
        { name: '溪桥', waves: 5, hpMul: 0.84, spawnMul: 1.00, speedMul: 0.97, propMul: 0.97, target: [0.84, 0.92] },
        { name: '石灯巷', waves: 6, hpMul: 0.92, spawnMul: 0.98, speedMul: 1.00, propMul: 1.00, target: [0.78, 0.88] },
        { name: '山门', waves: 7, hpMul: 1.00, spawnMul: 0.96, speedMul: 1.02, propMul: 1.02, target: [0.70, 0.82] },
        { name: '山魈祭坛', waves: 8, hpMul: 1.08, spawnMul: 0.94, speedMul: 1.04, propMul: 1.04, target: [0.60, 0.74], bossName: '山魈', bossMul: 1.50 }
      ]
    },
    {
      id: 2, name: '寒潭古刹', short: '寒潭', theme: '#5f7f8f',
      desc: '寒潭钟声，铜甲不腐',
      types: ['bing', 'yao', 'gui'],
      levels: [
        { name: '寒潭渡', waves: 5, hpMul: 0.95, spawnMul: 1.00, speedMul: 0.98, propMul: 1.00, target: [0.70, 0.82] },
        { name: '钟楼', waves: 6, hpMul: 1.02, spawnMul: 0.98, speedMul: 1.00, propMul: 1.02, target: [0.66, 0.78] },
        { name: '藏经阁', waves: 7, hpMul: 1.10, spawnMul: 0.96, speedMul: 1.02, propMul: 1.04, target: [0.60, 0.72] },
        { name: '铜人阵', waves: 8, hpMul: 1.18, spawnMul: 0.94, speedMul: 1.04, propMul: 1.06, target: [0.52, 0.66] },
        { name: '尸将殿', waves: 9, hpMul: 1.28, spawnMul: 0.92, speedMul: 1.06, propMul: 1.08, target: [0.44, 0.58], bossName: '铜甲尸将', bossMul: 1.55 }
      ]
    },
    {
      id: 3, name: '赤壁残阳', short: '赤壁', theme: '#a8553c',
      desc: '焦土烽火，火魈巡江',
      types: ['yao', 'gui', 'elite'],
      levels: [
        { name: '赤壁滩', waves: 5, hpMul: 1.05, spawnMul: 1.00, speedMul: 0.98, propMul: 1.00, target: [0.55, 0.68] },
        { name: '火船', waves: 7, hpMul: 1.12, spawnMul: 0.98, speedMul: 1.00, propMul: 1.02, target: [0.50, 0.63] },
        { name: '焦土', waves: 8, hpMul: 1.20, spawnMul: 0.96, speedMul: 1.02, propMul: 1.04, target: [0.44, 0.58] },
        { name: '烽火台', waves: 9, hpMul: 1.28, spawnMul: 0.94, speedMul: 1.04, propMul: 1.06, target: [0.38, 0.52] },
        { name: '火魈王座', waves: 10, hpMul: 1.38, spawnMul: 0.92, speedMul: 1.06, propMul: 1.08, target: [0.32, 0.46], bossName: '火魈王', bossMul: 1.60 }
      ]
    },
    {
      id: 4, name: '黄泉渡口', short: '黄泉', theme: '#6b5f8a',
      desc: '彼岸花开，鬼市无灯',
      types: ['bing', 'gui', 'elite'],
      levels: [
        { name: '奈何桥', waves: 6, hpMul: 1.20, spawnMul: 1.00, speedMul: 0.98, propMul: 1.00, target: [0.42, 0.55] },
        { name: '彼岸花海', waves: 7, hpMul: 1.28, spawnMul: 0.98, speedMul: 1.00, propMul: 1.02, target: [0.38, 0.50] },
        { name: '鬼市', waves: 9, hpMul: 1.36, spawnMul: 0.95, speedMul: 1.03, propMul: 1.04, target: [0.32, 0.45] },
        { name: '阎罗殿', waves: 10, hpMul: 1.45, spawnMul: 0.93, speedMul: 1.05, propMul: 1.06, target: [0.27, 0.40] },
        { name: '鬼母池', waves: 11, hpMul: 1.55, spawnMul: 0.91, speedMul: 1.07, propMul: 1.08, target: [0.22, 0.35], bossName: '鬼母', bossMul: 1.70 }
      ]
    },
    {
      id: 5, name: '天阙云阶', short: '天阙', theme: '#7a8fa8',
      desc: '云门雷池，天将巡阶',
      types: ['bing', 'yao', 'gui', 'elite'],
      levels: [
        { name: '云门', waves: 6, hpMul: 1.38, spawnMul: 1.00, speedMul: 0.98, propMul: 1.00, target: [0.30, 0.42] },
        { name: '星河廊', waves: 8, hpMul: 1.46, spawnMul: 0.97, speedMul: 1.01, propMul: 1.02, target: [0.26, 0.38] },
        { name: '雷池', waves: 10, hpMul: 1.55, spawnMul: 0.94, speedMul: 1.04, propMul: 1.04, target: [0.22, 0.34] },
        { name: '天梯', waves: 11, hpMul: 1.65, spawnMul: 0.92, speedMul: 1.06, propMul: 1.06, target: [0.18, 0.30] },
        { name: '天将台', waves: 12, hpMul: 1.75, spawnMul: 0.90, speedMul: 1.08, propMul: 1.08, target: [0.15, 0.26], bossName: '天将', bossMul: 1.80 }
      ]
    },
    {
      id: 6, name: '无字碑林', short: '碑林', theme: '#4a4a52',
      desc: '残碑无字，天魔现世',
      types: ['bing', 'yao', 'gui', 'elite'],
      levels: [
        { name: '残碑', waves: 7, hpMul: 1.70, spawnMul: 1.00, speedMul: 0.98, propMul: 1.00, target: [0.18, 0.30] },
        { name: '无字碑', waves: 9, hpMul: 1.82, spawnMul: 0.97, speedMul: 1.01, propMul: 1.02, target: [0.15, 0.26] },
        { name: '墨渊', waves: 11, hpMul: 1.95, spawnMul: 0.94, speedMul: 1.04, propMul: 1.04, target: [0.12, 0.22] },
        { name: '碑林心', waves: 12, hpMul: 2.08, spawnMul: 0.92, speedMul: 1.06, propMul: 1.06, target: [0.09, 0.18] },
        { name: '天魔碑', waves: 14, hpMul: 2.25, spawnMul: 0.90, speedMul: 1.08, propMul: 1.08, target: [0.05, 0.13], bossName: '无字天魔', bossMul: 2.00 }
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
