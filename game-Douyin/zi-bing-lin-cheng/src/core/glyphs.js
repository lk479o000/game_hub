/**
 * 自创「字兵」字形系统 —— 笔画数据层。
 *
 * 每个作战单位就是一个汉字：笔画本身就是头、肩、臂、腿的轮廓。
 * 笔画用 100×100 的「字格」坐标（y 向下，y=100 为脚下地面），
 * 渲染时按 骨架蒙皮 做形变，所以字会呼吸、走路、挥砍、散架。
 *
 * 一条笔画：
 *   p     折线控制点 [[x,y], ...]（2~4 点，渲染时用二次曲线平滑）
 *   w     笔锋宽度（字格单位，5~8 才有毛笔感）
 *   part  可选，强制指定所属身体部位；不给则由骨架自动判别
 *   taper 可选，首尾宽度倍率 [起, 收]，默认 [0.62, 1]
 *
 * 部位：head / torso / armL / armR / legL / legR
 * 数值（血/攻/射程）在 units.js，这里只管「长什么样」。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.ZiBing = root.ZiBing || {};
    root.ZiBing.Glyphs = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DEFAULT_RIG = {
    neck: [50, 30],
    hip: [50, 74],
    shoulderL: [37, 34],
    shoulderR: [63, 34],
    hipL: [45, 76],
    hipR: [56, 76]
  };

  var GLYPHS = {
    卒: {
      char: '卒',
      role: '步卒',
      note: '亠为盔缨，从为双臂，十为脊与双足',
      strokes: [
        { p: [[48, 5], [56, 15]], w: 6.6, part: 'head', taper: [0.3, 1] },
        { p: [[24, 20], [78, 20]], w: 6.8, part: 'head', taper: [0.7, 1] },
        { p: [[40, 25], [28, 52]], w: 5.8, part: 'armL', taper: [0.55, 1] },
        { p: [[38, 38], [30, 54]], w: 4.4, part: 'armL', taper: [0.45, 1] },
        { p: [[60, 25], [48, 48]], w: 5.6, part: 'armR', taper: [0.55, 1] },
        { p: [[62, 38], [78, 55]], w: 4.8, part: 'armR', taper: [0.45, 1] },
        { p: [[22, 64], [84, 64]], w: 6.6, part: 'torso', taper: [0.68, 1] },
        { p: [[52, 56], [52, 92]], w: 6.2, part: 'torso', taper: [0.95, 0.9] },
        { p: [[51, 90], [45, 99]], w: 4.8, part: 'legL', taper: [0.95, 0.3] },
        { p: [[53, 90], [58, 99]], w: 4.8, part: 'legR', taper: [0.95, 0.3] }
      ]
    },

    士: {
      char: '士',
      role: '甲士',
      note: '竖为脊，中横为肩，底横为足下',
      strokes: [
        { p: [[50, 12], [50, 38]], w: 6.8, part: 'head', taper: [0.55, 1] },
        { p: [[50, 38], [50, 90]], w: 6.8, part: 'torso', taper: [1, 0.85] },
        { p: [[24, 38], [76, 38]], w: 7.2, part: 'torso', taper: [0.7, 1] },
        { p: [[28, 90], [74, 90]], w: 7.0, part: 'legL', taper: [0.72, 1] },
        { p: [[49, 88], [43, 99]], w: 4.2, part: 'legL', taper: [0.9, 0.3] },
        { p: [[51, 88], [57, 99]], w: 4.2, part: 'legR', taper: [0.9, 0.3] }
      ]
    },

    兵: {
      char: '兵',
      role: '步战兵',
      note: '丘为盔与胸甲，八为两条腿',
      strokes: [
        { p: [[46, 4], [34, 14]], w: 5.4, part: 'head', taper: [0.6, 1] },
        { p: [[28, 15], [76, 15]], w: 6.4, part: 'head', taper: [0.7, 1] },
        { p: [[40, 15], [40, 62]], w: 6.0, part: 'torso', taper: [0.85, 1] },
        { p: [[40, 36], [86, 36]], w: 5.8, part: 'torso', taper: [0.7, 1] },
        { p: [[24, 62], [84, 62]], w: 6.6, part: 'torso', taper: [0.7, 1] },
        { p: [[50, 64], [36, 90]], w: 6.0, part: 'legL', taper: [0.6, 1] },
        { p: [[56, 64], [80, 88]], w: 6.0, part: 'legR', taper: [0.55, 1] }
      ],
      rig: { neck: [44, 30], hip: [54, 62], shoulderL: [34, 40], shoulderR: [74, 36], hipL: [48, 64], hipR: [60, 64] }
    },

    甲: {
      char: '甲',
      role: '甲兵',
      note: '田为胸甲，中竖出头为盔缨，竖末为足',
      strokes: [
        { p: [[50, 8], [50, 36]], w: 6.4, part: 'head', taper: [0.45, 1] },
        { p: [[50, 36], [50, 74]], w: 6.4, part: 'torso', taper: [1, 0.8] },
        { p: [[26, 15], [26, 57]], w: 5.8, part: 'torso', taper: [0.8, 1] },
        { p: [[26, 15], [74, 15], [74, 57]], w: 6.4, part: 'torso', taper: [0.85, 1] },
        { p: [[26, 36], [74, 36]], w: 5.2, part: 'torso', taper: [0.7, 1] },
        { p: [[26, 57], [74, 57]], w: 5.6, part: 'torso', taper: [0.7, 1] },
        { p: [[49, 72], [42, 96]], w: 5.0, part: 'legL', taper: [0.95, 0.3] },
        { p: [[51, 72], [58, 96]], w: 5.0, part: 'legR', taper: [0.95, 0.3] }
      ],
      rig: { neck: [50, 20], hip: [50, 60], shoulderL: [28, 24], shoulderR: [72, 24], hipL: [44, 62], hipR: [56, 62] }
    },

    盾: {
      char: '盾',
      role: '盾卫',
      note: '厂为披风与头，十为握把，目为巨盾',
      strokes: [
        { p: [[12, 9], [62, 9]], w: 6.6, part: 'head', taper: [0.7, 1] },
        { p: [[12, 9], [10, 38]], w: 6.0, part: 'torso', taper: [0.9, 0.45] },
        { p: [[28, 27], [80, 27]], w: 6.0, part: 'head', taper: [0.7, 1] },
        { p: [[43, 15], [43, 40]], w: 5.4, part: 'torso', taper: [0.55, 1] },
        { p: [[32, 42], [78, 42], [78, 95], [32, 95], [32, 42]], w: 6.0, part: 'torso', taper: [0.95, 1] },
        { p: [[32, 60], [78, 60]], w: 4.8, part: 'torso', taper: [0.72, 1] },
        { p: [[32, 78], [78, 78]], w: 4.8, part: 'torso', taper: [0.72, 1] },
        { p: [[31, 93], [24, 99]], w: 4.2, part: 'legL', taper: [0.9, 0.3] },
        { p: [[79, 93], [86, 99]], w: 4.2, part: 'legR', taper: [0.9, 0.3] }
      ],
      rig: { neck: [26, 20], hip: [55, 96], shoulderL: [20, 24], shoulderR: [54, 24], hipL: [45, 96], hipR: [65, 96] }
    },

    刀: {
      char: '刀',
      role: '刀手',
      note: '横折钩为身与腿，丿就是挥出去的那一刀',
      strokes: [
        { p: [[23, 12], [69, 12]], w: 7.0, part: 'head', taper: [0.55, 1] },
        { p: [[69, 12], [69, 56], [53, 79], [33, 87]], w: 7.0, part: 'torso', taper: [1, 0.4] },
        { p: [[46, 17], [31, 52], [16, 89]], w: 6.4, part: 'armR', taper: [0.55, 0.25] },
        { p: [[60, 62], [63, 88], [59, 99]], w: 4.6, part: 'legR', taper: [0.9, 0.35] }
      ],
      rig: { neck: [46, 15], hip: [63, 62], shoulderL: [32, 20], shoulderR: [62, 22], hipL: [55, 64], hipR: [65, 64] }
    },

    戈: {
      char: '戈',
      role: '长戈兵',
      note: '一横为枪杆，斜钩为长柄，丿为握持之手',
      strokes: [
        { p: [[12, 22], [78, 22]], w: 6.0, part: 'head', taper: [0.7, 1] },
        { p: [[56, 5], [56, 54], [48, 78], [33, 89]], w: 7.4, part: 'torso', taper: [0.55, 0.35] },
        { p: [[51, 40], [40, 56], [30, 68]], w: 5.2, part: 'armR', taper: [0.55, 0.35] },
        { p: [[39, 9], [51, 19]], w: 5.6, part: 'head', taper: [0.35, 1] },
        { p: [[56, 74], [60, 88], [56, 98]], w: 4.4, part: 'legR', taper: [0.9, 0.35] }
      ],
      rig: { neck: [50, 20], hip: [56, 68], shoulderL: [32, 26], shoulderR: [60, 28], hipL: [48, 70], hipR: [58, 70] }
    },

    斧: {
      char: '斧',
      role: '巨斧兵',
      note: '父为劈砍双臂，斤为斧刃与斧柄',
      strokes: [
        { p: [[37, 5], [25, 23]], w: 5.4, part: 'head', taper: [0.55, 1] },
        { p: [[63, 5], [75, 23]], w: 5.4, part: 'head', taper: [0.55, 1] },
        { p: [[52, 13], [35, 37]], w: 5.8, part: 'armL', taper: [0.5, 1] },
        { p: [[52, 13], [69, 37]], w: 5.8, part: 'armR', taper: [0.5, 1] },
        { p: [[46, 40], [35, 57]], w: 5.6, part: 'torso', taper: [0.55, 1] },
        { p: [[34, 46], [82, 46]], w: 6.6, part: 'torso', taper: [0.8, 1] },
        { p: [[62, 42], [62, 78]], w: 6.2, part: 'legL', taper: [0.95, 0.6] },
        { p: [[62, 74], [46, 97]], w: 5.2, part: 'legR', taper: [0.85, 0.35] }
      ],
      rig: { neck: [50, 26], hip: [58, 74], shoulderL: [35, 28], shoulderR: [66, 28], hipL: [52, 76], hipR: [64, 76] }
    },

    弓: {
      char: '弓',
      role: '弓手',
      note: '形体即弓：上折为肩，中横为开弓之手，下钩为腿',
      strokes: [
        { p: [[23, 13], [70, 13]], w: 6.8, part: 'head', taper: [0.5, 1] },
        { p: [[70, 13], [70, 35], [29, 35]], w: 6.8, part: 'torso', taper: [1, 0.9] },
        { p: [[29, 35], [73, 35]], w: 5.8, part: 'armL', taper: [0.75, 1] },
        { p: [[73, 35], [73, 62], [64, 78], [46, 86]], w: 6.8, part: 'legR', taper: [0.95, 0.35] },
        { p: [[50, 88], [52, 99]], w: 4.2, part: 'legL', taper: [0.85, 0.35] }
      ],
      rig: { neck: [46, 15], hip: [66, 50], shoulderL: [33, 21], shoulderR: [62, 21], hipL: [56, 56], hipR: [70, 56] }
    },

    弩: {
      char: '弩',
      role: '连弩手',
      note: '奴为持弩人形，弓为弩身（敌方专属）',
      strokes: [
        { p: [[44, 4], [30, 22], [40, 31]], w: 5.2, part: 'head', taper: [0.5, 1] },
        { p: [[48, 8], [24, 40]], w: 5.2, part: 'armL', taper: [0.45, 1] },
        { p: [[26, 32], [54, 32]], w: 4.8, part: 'armL', taper: [0.7, 1] },
        { p: [[34, 37], [56, 50]], w: 4.8, part: 'armR', taper: [0.6, 1] },
        { p: [[56, 50], [38, 58]], w: 4.6, part: 'armR', taper: [0.6, 1] },
        { p: [[24, 58], [70, 58], [70, 76], [32, 76]], w: 6.4, part: 'torso', taper: [0.85, 1] },
        { p: [[32, 76], [74, 76]], w: 5.6, part: 'legL', taper: [0.75, 1] },
        { p: [[74, 76], [74, 90], [66, 97], [50, 99]], w: 6.0, part: 'legR', taper: [0.9, 0.35] }
      ],
      rig: { neck: [44, 16], hip: [66, 78], shoulderL: [33, 24], shoulderR: [60, 24], hipL: [58, 78], hipR: [70, 78] }
    },

    将: {
      char: '将',
      role: '将军',
      note: '丬为旗，夕为披风，寸为令旗之手',
      strokes: [
        { p: [[22, 8], [22, 54]], w: 5.6, part: 'torso', taper: [0.55, 0.9] },
        { p: [[14, 32], [29, 32]], w: 4.8, part: 'head', taper: [0.7, 1] },
        { p: [[24, 15], [30, 23]], w: 4.8, part: 'head', taper: [0.3, 1] },
        { p: [[48, 7], [35, 38]], w: 5.8, part: 'helm', taper: [0.5, 1] },
        { p: [[48, 7], [62, 23], [45, 40]], w: 5.4, part: 'armL', taper: [0.55, 1] },
        { p: [[48, 32], [55, 43]], w: 4.4, part: 'armL', taper: [0.45, 1] },
        { p: [[36, 53], [85, 53]], w: 6.2, part: 'torso', taper: [0.7, 1] },
        { p: [[67, 40], [67, 80]], w: 5.8, part: 'legR', taper: [0.6, 0.9] },
        { p: [[75, 60], [84, 71]], w: 4.8, part: 'armR', taper: [0.4, 1] },
        { p: [[66, 78], [60, 97]], w: 4.6, part: 'legL', taper: [0.9, 0.3] },
        { p: [[68, 78], [74, 97]], w: 4.6, part: 'legR', taper: [0.9, 0.3] }
      ],
      rig: { neck: [46, 20], hip: [52, 62], shoulderL: [30, 28], shoulderR: [62, 28], hipL: [44, 64], hipR: [66, 64] }
    },

    走: {
      char: '走',
      role: '斥候',
      note: '土为盔与肩，龰为迈步的双腿',
      strokes: [
        { p: [[26, 14], [74, 14]], w: 6.4, part: 'head', taper: [0.7, 1] },
        { p: [[50, 14], [50, 40]], w: 6.0, part: 'torso', taper: [0.6, 1] },
        { p: [[28, 40], [72, 40]], w: 6.2, part: 'torso', taper: [0.7, 1] },
        { p: [[48, 40], [48, 62]], w: 5.8, part: 'torso', taper: [0.95, 0.85] },
        { p: [[28, 62], [74, 62]], w: 5.8, part: 'torso', taper: [0.7, 1] },
        { p: [[46, 62], [38, 84], [27, 97]], w: 5.4, part: 'legL', taper: [0.95, 0.3] },
        { p: [[54, 62], [66, 85], [79, 98]], w: 5.6, part: 'legR', taper: [0.95, 0.3] }
      ],
      rig: { neck: [50, 20], hip: [50, 62], shoulderL: [34, 24], shoulderR: [66, 24], hipL: [44, 64], hipR: [56, 64] }
    },

    奔: {
      char: '奔',
      role: '轻骑斥候',
      note: '大为张臂的人形，卉为下摆与双腿',
      strokes: [
        { p: [[16, 14], [84, 14]], w: 6.8, part: 'head', taper: [0.7, 1] },
        { p: [[50, 14], [34, 44]], w: 6.0, part: 'armL', taper: [0.5, 1] },
        { p: [[50, 14], [66, 44]], w: 6.0, part: 'armR', taper: [0.5, 1] },
        { p: [[50, 14], [50, 54]], w: 6.0, part: 'torso', taper: [0.6, 1] },
        { p: [[26, 54], [74, 54]], w: 6.2, part: 'torso', taper: [0.7, 1] },
        { p: [[34, 54], [54, 76]], w: 5.4, part: 'torso', taper: [0.9, 0.8] },
        { p: [[34, 76], [80, 76]], w: 5.6, part: 'torso', taper: [0.75, 1] },
        { p: [[40, 54], [33, 98]], w: 5.0, part: 'legL', taper: [0.9, 0.3] },
        { p: [[64, 54], [73, 98]], w: 5.0, part: 'legR', taper: [0.9, 0.3] }
      ],
      rig: { neck: [50, 20], hip: [50, 70], shoulderL: [34, 24], shoulderR: [66, 24], hipL: [44, 72], hipR: [58, 72] }
    },

    关: {
      char: '关',
      role: '关隘',
      note: '丷为双旗，天为门楣与两根门柱',
      strokes: [
        { p: [[40, 8], [33, 20]], w: 5.6, part: 'head', taper: [0.35, 1] },
        { p: [[62, 8], [69, 20]], w: 5.6, part: 'head', taper: [0.35, 1] },
        { p: [[19, 30], [81, 30]], w: 6.4, part: 'torso', taper: [0.7, 1] },
        { p: [[28, 46], [72, 46]], w: 5.8, part: 'torso', taper: [0.7, 1] },
        { p: [[50, 28], [32, 95]], w: 6.6, part: 'legL', taper: [0.78, 1] },
        { p: [[52, 44], [75, 95]], w: 6.6, part: 'legR', taper: [0.65, 1] }
      ]
    },

    城: {
      char: '城',
      role: '城池',
      note: '土为城墙垛口，成为戈与人',
      strokes: [
        { p: [[10, 24], [36, 24]], w: 5.4, part: 'torso', taper: [0.7, 1] },
        { p: [[22, 24], [22, 74]], w: 5.4, part: 'torso', taper: [0.9, 1] },
        { p: [[6, 74], [38, 74]], w: 5.8, part: 'legL', taper: [0.7, 1] },
        { p: [[38, 20], [84, 20]], w: 5.8, part: 'head', taper: [0.7, 1] },
        { p: [[56, 24], [44, 56], [36, 74]], w: 5.6, part: 'armL', taper: [0.55, 0.5] },
        { p: [[46, 44], [62, 44], [62, 62]], w: 5.0, part: 'torso', taper: [0.75, 1] },
        { p: [[84, 20], [80, 52], [72, 76], [58, 92]], w: 6.2, part: 'torso', taper: [0.85, 0.35] },
        { p: [[64, 30], [74, 40]], w: 4.4, part: 'armR', taper: [0.35, 1] },
        { p: [[45, 92], [39, 99]], w: 4.2, part: 'legL', taper: [0.9, 0.3] },
        { p: [[70, 92], [76, 99]], w: 4.2, part: 'legR', taper: [0.9, 0.3] }
      ],
      rig: { neck: [50, 22], hip: [50, 76], shoulderL: [34, 26], shoulderR: [66, 26], hipL: [42, 78], hipR: [58, 78] }
    }
  };

  var ORDER = ['卒', '士', '兵', '甲', '盾', '刀', '戈', '斧', '弓', '弩', '走', '奔', '将', '关', '城'];

  function get(char) {
    return GLYPHS[char] || null;
  }

  function rigOf(char) {
    var glyph = GLYPHS[char];
    return (glyph && glyph.rig) || DEFAULT_RIG;
  }

  function each(fn) {
    for (var i = 0; i < ORDER.length; i++) fn(GLYPHS[ORDER[i]], ORDER[i]);
  }

  return {
    DEFAULT_RIG: DEFAULT_RIG,
    GLYPHS: GLYPHS,
    ORDER: ORDER,
    get: get,
    rigOf: rigOf,
    each: each
  };
}));
