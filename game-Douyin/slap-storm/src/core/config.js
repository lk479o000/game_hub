/**
 * Slap Storm / 巴掌风暴 —— 全部可调数值集中在这里。
 * 纯数据，不依赖 DOM / tt / Node。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.Config = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var CONFIG = {
    version: '1.0.0',
    saveKey: 'slap-storm.save.v1',
    debugKey: '__SLAP_DEBUG__',

    // 虚拟世界：x 横向，z 纵深（0 = 最近处，6 = 最远处）
    world: {
      depth: 6,
      halfWidth: 2.2,
      laneX: [-1.35, 0, 1.35],
      spawnZ: 5.45,
      exitZ: 0.08,
      cameraHeight: 3.0,
      cameraDistance: 3.5
    },

    base: {
      gold: 0,
      palmCooldown: 1.0,
      spawnInterval: 2.0,
      spawnCount: 1,
      villagerGold: 3
    },

    // 小人：走到最前端会溜走（不掉金币、不清连击，只损失潜在收益）
    villager: {
      walkSpeed: 0.48,
      hp: 1,
      bodyHeight: 0.62,
      spawnPopTime: 0.28,
      hitFlashTime: 0.16,
      maxAlive: 72
    },

    types: {
      normal: { id: 'normal', name: '小人', hp: 1, goldMul: 1, speedMul: 1, weight: 100, unlockKills: 0 },
      runner: { id: 'runner', name: '飞毛腿', hp: 1, goldMul: 1.5, speedMul: 1.55, weight: 20, unlockKills: 15 },
      rich: { id: 'rich', name: '金主', hp: 1, goldMul: 6, speedMul: 0.92, weight: 12, unlockKills: 45 },
      tank: { id: 'tank', name: '壮汉', hp: 3, goldMul: 3, speedMul: 0.68, weight: 14, unlockKills: 100 }
    },

    palm: {
      hoverY: 2.65,
      startY: 3.1,
      animMax: 0.46,
      animMin: 0.2,
      fallPortion: 0.55,
      strikeZ: 3.8,
      hitRadiusX: 0.98,
      hitRadiusZ: 1.2
    },

    combo: {
      window: 2.4,
      max: 100,
      perStack: 0.015
    },

    crit: {
      chance: 0.06,
      comboChance: 0.1,
      comboThreshold: 30,
      multiplier: 8
    },

    offline: {
      minSeconds: 60,
      capSeconds: 7200,
      efficiency: 0.4,
      avgTypeMul: 1.45,
      comboAssumption: 1.35,
      clearAssumption: 0.6
    },

    // 累计拍扁里程碑：全局金币加成，永久生效
    achievements: [
      { id: 'kills25', kills: 25, bonus: 0.05, name: '初尝甜头', desc: '累计拍扁 25 个小人' },
      { id: 'kills150', kills: 150, bonus: 0.1, name: '掌风渐起', desc: '累计拍扁 150 个小人' },
      { id: 'kills800', kills: 800, bonus: 0.15, name: '人仰马翻', desc: '累计拍扁 800 个小人' },
      { id: 'kills4000', kills: 4000, bonus: 0.2, name: '巴掌艺术家', desc: '累计拍扁 4000 个小人' },
      { id: 'kills20000', kills: 20000, bonus: 0.3, name: '风暴之掌', desc: '累计拍扁 20000 个小人' }
    ],

    skins: [
      {
        id: 'peach', name: '蜜桃掌', unlockKills: 0,
        palm: '#ff9fbe', palmDark: '#d65f87', palmLight: '#ffe0ea',
        sleeve: '#7b4bd8', sleeveDark: '#4a2a91', glow: '#ffd6e6'
      },
      {
        id: 'iron', name: '玄铁掌', unlockKills: 300,
        palm: '#9fb7d4', palmDark: '#5d769a', palmLight: '#e6f1ff',
        sleeve: '#33445f', sleeveDark: '#1b2638', glow: '#bfe3ff'
      },
      {
        id: 'lava', name: '熔金掌', unlockKills: 2000,
        palm: '#ffc25e', palmDark: '#c97a18', palmLight: '#fff3c4',
        sleeve: '#8c2f1e', sleeveDark: '#4e160c', glow: '#ffe9a8'
      }
    ]
  };

  return CONFIG;
}));
