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
    version: '1.2.0',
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
      tank: { id: 'tank', name: '壮汉', hp: 3, goldMul: 3, speedMul: 0.68, weight: 14, unlockKills: 100 },
      boss: { id: 'boss', name: 'Boss', hp: 1, goldMul: 12, speedMul: 0.42, weight: 0, unlockKills: 99999 }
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

    // 手动补掌：点按轻掌，长按蓄力重掌；掌力 3 格，随时间恢复
    manual: {
      maxEnergy: 3,
      regen: 0.8,
      holdTime: 0.28,
      lightCost: 1,
      heavyCost: 2,
      lightDamage: 1,
      heavyDamage: 2,
      lightRadiusX: 0.82,
      lightRadiusZ: 0.95,
      heavyRadiusX: 1.35,
      heavyRadiusZ: 1.55,
      heavyGoldMul: 1.6,
      heavyCritBonus: 0.12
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

    // 成就与关卡/挑战/Boss/星级真正串起来，全部加成永久生效
    achievements: [
      { id: 'kills25', type: 'kills', target: 25, bonus: 0.05, name: '初尝甜头', desc: '累计拍扁 25 个小人' },
      { id: 'kills150', type: 'kills', target: 150, bonus: 0.08, name: '掌风渐起', desc: '累计拍扁 150 个小人' },
      { id: 'clear1', type: 'clears', target: 1, bonus: 0.04, name: '第一桶金', desc: '通关任意 1 个关卡' },
      { id: 'boss1', type: 'bosses', target: 1, bonus: 0.06, name: '屠龙第一掌', desc: '击败任意 1 个 Boss' },
      { id: 'challenge1', type: 'challenges', target: 1, bonus: 0.06, name: '限时专家', desc: '通关任意 1 个限时挑战' },
      { id: 'kills800', type: 'kills', target: 800, bonus: 0.12, name: '人仰马翻', desc: '累计拍扁 800 个小人' },
      { id: 'stars12', type: 'stars', target: 12, bonus: 0.10, name: '掌场明星', desc: '累计获得 12 颗星' },
      { id: 'clearAll', type: 'clears', target: 15, bonus: 0.20, name: '风暴之掌', desc: '通关全部 15 个关卡' }
    ],

    skins: [
      {
        id: 'peach', name: '蜜桃掌', unlockStars: 0,
        palm: '#ff9fbe', palmDark: '#d65f87', palmLight: '#ffe0ea',
        sleeve: '#7b4bd8', sleeveDark: '#4a2a91', glow: '#ffd6e6'
      },
      {
        id: 'iron', name: '玄铁掌', unlockStars: 8,
        palm: '#9fb7d4', palmDark: '#5d769a', palmLight: '#e6f1ff',
        sleeve: '#33445f', sleeveDark: '#1b2638', glow: '#bfe3ff'
      },
      {
        id: 'lava', name: '熔金掌', unlockStars: 20,
        palm: '#ffc25e', palmDark: '#c97a18', palmLight: '#fff3c4',
        sleeve: '#8c2f1e', sleeveDark: '#4e160c', glow: '#ffe9a8'
      }
    ],

    // 每日登录：7 天一轮，断签从第 1 天重新开始
    daily: {
      rewards: [200, 320, 480, 700, 950, 1300, 1800],
      labels: ['开张', '回头客', '熟客', '金牌', '大主顾', '镇场', '风暴']
    },

    // 新手 3 步：前 60 秒就给即时目标与金币，避免只会看自动巴掌
    tutorial: [
      { id: 'light', name: '补一掌', desc: '点按地台打出轻掌', reward: 100 },
      { id: 'heavy', name: '蓄力重掌', desc: '长按 0.28 秒再松手', reward: 150 },
      { id: 'clear1', name: '拿下首胜', desc: '通关第 1 关', reward: 250 }
    ],

    // 星途：按星星总数的一次性长线奖励（45★ 全收集）
    starRoad: [
      { stars: 8, gold: 600, name: '玄铁启程' },
      { stars: 16, gold: 1500, name: '霓虹之上' },
      { stars: 24, gold: 4000, name: '雨棚称王' },
      { stars: 32, gold: 9000, name: '金库之主' },
      { stars: 45, gold: 25000, name: '巨掌传说' }
    ],

    // 连击里程碑：只做表现反馈，不改经济公式
    comboMilestones: [
      { combo: 10, title: '手感来了', sub: '连击金币 ×1.15' },
      { combo: 25, title: '拍到手软', sub: '连击金币 ×1.37' },
      { combo: 50, title: '巴掌风暴', sub: '连击金币 ×1.75' }
    ],

    // 抖音广告位：上线前把三个 adUnitId 换成后台真实值；本地 / 未发布走 Mock
    ads: {
      enabled: true,
      mock: false,
      mockSeconds: 1.6,
      mockInterstitialSeconds: 1.1,
      rewarded: {
        doubleGold: true,
        offlineDouble: true,
        skinTrial: true
      },
      interstitialCooldownMs: 60000,
      interstitialEveryClears: 2,
      bannerReserve: 48,
      units: {
        rewarded: 'adunit-rewarded-0000000000',
        interstitial: 'adunit-interstitial-0000000000',
        banner: 'adunit-banner-0000000000'
      }
    }
  };

  return CONFIG;
}));
