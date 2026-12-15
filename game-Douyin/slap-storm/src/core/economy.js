/**
 * 升级曲线 + 大数字格式化。所有“价格递增 / 效果递减”都只在这里定义，
 * 核心逻辑与 UI 都调用同一套函数，避免两边数值漂移。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'));
  } else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.Economy = factory(root.SlapStorm.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (CONFIG) {
  'use strict';

  var BASE = CONFIG.base;

  function round1(n) {
    return Math.round(n * 10) / 10;
  }

  function round2(n) {
    return Math.round(n * 100) / 100;
  }

  var DEFS = {
    palmSpeed: {
      key: 'palmSpeed',
      name: '巴巴掌速度',
      icon: '速',
      tone: '#66e0c2',
      max: 12,
      baseCost: 40,
      growth: 2.1,
      value: function (level) {
        return Math.max(0.3, BASE.palmCooldown - 0.06 * (level - 1));
      },
      effect: function (level) {
        return round2(this.value(level)) + ' 秒 / 掌';
      },
      nextEffect: function (level) {
        return round2(this.value(level)) + ' → ' + round2(this.value(level + 1)) + ' 秒';
      }
    },
    palmCount: {
      key: 'palmCount',
      name: '巴巴掌数量',
      icon: '掌',
      tone: '#ff9fbe',
      max: 6,
      baseCost: 120,
      growth: 3.6,
      value: function (level) {
        return level;
      },
      effect: function (level) {
        return level + ' 只手掌同时开工';
      },
      nextEffect: function (level) {
        return level + ' → ' + (level + 1) + ' 只';
      }
    },
    spawnRate: {
      key: 'spawnRate',
      name: '小人刷新速度',
      icon: '刷',
      tone: '#7fc8ff',
      max: 18,
      baseCost: 30,
      growth: 2.1,
      value: function (level) {
        return Math.max(0.35, BASE.spawnInterval - 0.09 * (level - 1));
      },
      effect: function (level) {
        return '每 ' + round2(this.value(level)) + ' 秒一批';
      },
      nextEffect: function (level) {
        return round2(this.value(level)) + ' → ' + round2(this.value(level + 1)) + ' 秒';
      }
    },
    spawnCount: {
      key: 'spawnCount',
      name: '小人刷新数量',
      icon: '群',
      tone: '#b795ff',
      max: 6,
      baseCost: 120,
      growth: 3.6,
      value: function (level) {
        return BASE.spawnCount + level - 1;
      },
      effect: function (level) {
        return '每批 ' + this.value(level) + ' 个';
      },
      nextEffect: function (level) {
        return this.value(level) + ' → ' + this.value(level + 1) + ' 个';
      }
    },
    goldValue: {
      key: 'goldValue',
      name: '小人金币收益',
      icon: '金',
      tone: '#ffcd5c',
      max: 25,
      baseCost: 16,
      growth: 1.95,
      value: function (level) {
        return BASE.villagerGold + BASE.villagerGold * (level - 1);
      },
      effect: function (level) {
        return '每只 +' + this.value(level) + ' 金币';
      },
      nextEffect: function (level) {
        return '+' + this.value(level) + ' → +' + this.value(level + 1);
      }
    }
  };

  var ORDER = ['palmSpeed', 'palmCount', 'spawnRate', 'spawnCount', 'goldValue'];

  function get(key) {
    return DEFS[key] || null;
  }

  function cost(key, level) {
    var def = DEFS[key];
    if (!def || level >= def.max) return Infinity;
    return Math.round(def.baseCost * Math.pow(def.growth, level - 1));
  }

  function value(key, level) {
    var def = DEFS[key];
    return def ? def.value(level) : 0;
  }

  function isMax(key, level) {
    var def = DEFS[key];
    return !!def && level >= def.max;
  }

  function freshUpgrades() {
    var out = {};
    for (var i = 0; i < ORDER.length; i++) out[ORDER[i]] = 1;
    return out;
  }

  // 升级推荐：优先“现在买得起”，同档取最便宜的一行；都买不起时推荐最接近的。
  // 只做 UI 引导，不改变任何数值与购买逻辑。
  function recommend(upgrades, gold) {
    var best = null;
    for (var i = 0; i < ORDER.length; i++) {
      var key = ORDER[i];
      var level = upgrades ? upgrades[key] : 1;
      if (isMax(key, level)) continue;
      var price = cost(key, level);
      var item = {
        key: key,
        price: price,
        can: Number(gold) >= price,
        gap: Math.max(0, price - Number(gold || 0))
      };
      if (!best) {
        best = item;
      } else if (item.can && !best.can) {
        best = item;
      } else if (item.can === best.can && item.price < best.price) {
        best = item;
      }
    }
    return best;
  }

  function formatNumber(input) {
    var n = Math.floor(Number(input) || 0);
    if (n < 0) return '-' + formatNumber(-n);
    if (n < 10000) return String(n);
    var units = [
      { v: 1e16, s: '京' },
      { v: 1e12, s: '兆' },
      { v: 1e8, s: '亿' },
      { v: 1e4, s: '万' }
    ];
    for (var i = 0; i < units.length; i++) {
      var u = units[i];
      if (n >= u.v) {
        var x = n / u.v;
        var text = x >= 100 ? x.toFixed(0) : (x >= 10 ? x.toFixed(1) : x.toFixed(2));
        text = text.replace(/\.0+$/, '').replace(/(\.\d*[1-9])0+$/, '$1');
        return text + u.s;
      }
    }
    return String(n);
  }

  function formatRate(n) {
    if (!isFinite(n) || n <= 0) return '0';
    if (n < 10) return (Math.round(n * 10) / 10).toFixed(1);
    return formatNumber(n);
  }

  return {
    DEFS: DEFS,
    ORDER: ORDER,
    get: get,
    cost: cost,
    value: value,
    isMax: isMax,
    freshUpgrades: freshUpgrades,
    recommend: recommend,
    formatNumber: formatNumber,
    formatRate: formatRate
  };
}));
