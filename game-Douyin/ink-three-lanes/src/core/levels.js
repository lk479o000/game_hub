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
        { name: '竹影小径', waves: 4, hpMul: 0.708, spawnMul: 1.392, speedMul: 1.230, propMul: 0.95, target: [0.95, 0.96] },
        { name: '溪桥', waves: 5, hpMul: 0.717, spawnMul: 1.150, speedMul: 1.207, propMul: 0.97, target: [0.96, 0.97] },
        { name: '石灯巷', waves: 6, hpMul: 0.708, spawnMul: 0.980, speedMul: 1.148, propMul: 1.00, target: [0.97, 0.98] },
        { name: '山门', waves: 7, hpMul: 0.620, spawnMul: 0.539, speedMul: 1.020, propMul: 1.02, target: [0.98, 0.99] },
        { name: '山魈祭坛', waves: 8, hpMul: 0.550, spawnMul: 0.470, speedMul: 0.989, propMul: 1.04, target: [0.99, 1.00], bossName: '山魈', bossMul: 1.44 }
      ]
    },
    {
      id: 2, name: '寒潭古刹', short: '寒潭', theme: '#5f7f8f', band: [0.85, 0.95],
      desc: '寒潭钟声，铜甲不腐',
      types: ['bing', 'yao', 'gui', 'elite'],
      levels: [
        { name: '寒潭渡', waves: 5, hpMul: 1.030, spawnMul: 1.706, speedMul: 1.277, propMul: 1.00, target: [0.91, 0.93] },
        { name: '钟楼', waves: 6, hpMul: 0.825, spawnMul: 1.221, speedMul: 1.298, propMul: 1.02, target: [0.92, 0.93] },
        { name: '藏经阁', waves: 7, hpMul: 0.985, spawnMul: 1.257, speedMul: 1.264, propMul: 1.04, target: [0.92, 0.94] },
        { name: '铜人阵', waves: 8, hpMul: 0.991, spawnMul: 1.126, speedMul: 1.241, propMul: 1.06, target: [0.93, 0.94] },
        { name: '尸将殿', waves: 9, hpMul: 0.954, spawnMul: 0.789, speedMul: 1.170, propMul: 1.08, target: [0.94, 0.95], bossName: '铜甲尸将', bossMul: 1.67 }
      ]
    },
    {
      id: 3, name: '赤壁残阳', short: '赤壁', theme: '#a8553c', band: [0.75, 0.88],
      desc: '焦土烽火，火魈巡江',
      types: ['yao', 'gui', 'elite', 'brute'],
      levels: [
        { name: '赤壁滩', waves: 5, hpMul: 1.150, spawnMul: 1.885, speedMul: 1.448, propMul: 1.00, target: [0.84, 0.86] },
        { name: '火船', waves: 7, hpMul: 1.113, spawnMul: 1.600, speedMul: 1.354, propMul: 1.02, target: [0.85, 0.87] },
        { name: '焦土', waves: 8, hpMul: 1.416, spawnMul: 1.682, speedMul: 1.293, propMul: 1.04, target: [0.86, 0.87] },
        { name: '烽火台', waves: 9, hpMul: 1.330, spawnMul: 1.282, speedMul: 1.258, propMul: 1.06, target: [0.86, 0.87] },
        { name: '火魈王座', waves: 10, hpMul: 1.210, spawnMul: 1.079, speedMul: 1.174, propMul: 1.08, target: [0.87, 0.88], bossName: '火魈王', bossMul: 1.76 }
      ]
    },
    {
      id: 4, name: '黄泉渡口', short: '黄泉', theme: '#6b5f8a', band: [0.60, 0.78],
      desc: '彼岸花开，鬼市无灯',
      types: ['bing', 'gui', 'elite', 'brute'],
      levels: [
        { name: '奈何桥', waves: 6, hpMul: 1.774, spawnMul: 2.630, speedMul: 1.463, propMul: 1.00, target: [0.74, 0.76] },
        { name: '彼岸花海', waves: 7, hpMul: 1.630, spawnMul: 2.141, speedMul: 1.422, propMul: 1.02, target: [0.75, 0.77] },
        { name: '鬼市', waves: 9, hpMul: 1.808, spawnMul: 2.011, speedMul: 1.309, propMul: 1.04, target: [0.76, 0.77] },
        { name: '阎罗殿', waves: 10, hpMul: 1.993, spawnMul: 1.756, speedMul: 1.229, propMul: 1.06, target: [0.76, 0.77] },
        { name: '鬼母池', waves: 11, hpMul: 2.030, spawnMul: 1.311, speedMul: 1.143, propMul: 1.08, target: [0.77, 0.78], bossName: '鬼母', bossMul: 1.82 }
      ]
    },
    {
      id: 5, name: '天阙云阶', short: '天阙', theme: '#7a8fa8', band: [0.45, 0.65],
      desc: '云门雷池，天将巡阶',
      types: ['bing', 'yao', 'gui', 'elite', 'brute'],
      levels: [
        { name: '云门', waves: 6, hpMul: 2.197, spawnMul: 3.015, speedMul: 1.595, propMul: 1.00, target: [0.59, 0.61] },
        { name: '星河廊', waves: 8, hpMul: 2.253, spawnMul: 2.696, speedMul: 1.546, propMul: 1.02, target: [0.60, 0.62] },
        { name: '雷池', waves: 10, hpMul: 2.720, spawnMul: 2.384, speedMul: 1.372, propMul: 1.04, target: [0.61, 0.63] },
        { name: '天梯', waves: 11, hpMul: 2.850, spawnMul: 1.963, speedMul: 1.231, propMul: 1.06, target: [0.62, 0.64] },
        { name: '天将台', waves: 12, hpMul: 2.600, spawnMul: 1.601, speedMul: 1.162, propMul: 1.08, target: [0.64, 0.65], bossName: '天将', bossMul: 1.95 }
      ]
    },
    {
      id: 6, name: '无字碑林', short: '碑林', theme: '#4a4a52', band: [0.30, 0.50],
      desc: '残碑无字，天魔现世',
      types: ['bing', 'yao', 'gui', 'elite', 'brute'],
      levels: [
        { name: '残碑', waves: 7, hpMul: 3.040, spawnMul: 3.534, speedMul: 1.616, propMul: 1.00, target: [0.43, 0.45] },
        { name: '无字碑', waves: 9, hpMul: 3.207, spawnMul: 3.088, speedMul: 1.517, propMul: 1.02, target: [0.44, 0.46] },
        { name: '墨渊', waves: 11, hpMul: 3.873, spawnMul: 2.665, speedMul: 1.256, propMul: 1.04, target: [0.46, 0.47] },
        { name: '碑林心', waves: 12, hpMul: 3.900, spawnMul: 2.021, speedMul: 1.162, propMul: 1.06, target: [0.47, 0.49] },
        { name: '天魔碑', waves: 14, hpMul: 3.400, spawnMul: 1.103, speedMul: 1.030, propMul: 1.08, target: [0.49, 0.50], bossName: '无字天魔', bossMul: 1.89 }
      ]
    }
  ];

  var LEVELS = [];
  /** 每关一句文案（与关卡名一一对应，UI 与报告共用） */
  var LINES = [
    '竹径初开，墨兵尚弱，先练手不练胆。',
    '溪桥水响，两路并进，别让刀口空转。',
    '石灯照巷，妖影渐快，抢在贴脸前落笔。',
    '山门风紧，波次拉长，稳住中路再贪侧。',
    '山魈踏坛，章节首劫，破它便见竹影全景。',
    '寒潭渡口，钟声压浪，铜甲开始不惧墨。',
    '钟楼回响，鬼影夹击，左右窗口开始变窄。',
    '藏经阁深，经卷生煞，别把子弹全喂小怪。',
    '铜人阵前，队形收拢，穿透比弹道更值钱。',
    '尸将殿中，铜甲尸将，击破即得章节奇遇。',
    '赤壁滩头，焦土烫脚，火魈成群而来。',
    '火船夜渡，焰影贴水，减速场是第一道防线。',
    '焦土无草，妖鬼混编，外援该上场了。',
    '烽火台上，风助火势，重击才咬得动厚甲。',
    '火魈王座，焰心灼目，破它换一张黄泉路引。',
    '奈何桥冷，彼岸花开，鬼物从雾里换位。',
    '花海无灯，鬼手牵衣，清屏要留到最密那刻。',
    '鬼市开张，叫卖声碎，弹速决定谁先开口。',
    '阎罗殿前，判官落笔，精英比例再上一档。',
    '鬼母池畔，万鬼同哭，破它便知黄泉尽头。',
    '云门初启，天梯在望，全军种混编开场。',
    '星河长廊，星屑如刃，站位比火力更紧要。',
    '雷池翻涌，雷罚可借，把停滞的出怪重新点燃。',
    '天梯尽头，云阶陡窄，任何一次贪刀都要还。',
    '天将台上，天将压阵，破它换天阙的最后一页。',
    '残碑无字，碑影如山，第 6 章从第一波就开始收债。',
    '无字碑前，墨迹自燃，血量与速度同时上抬。',
    '墨渊之下，黑潮无声，外援与破防缺一不可。',
    '碑林之心，字字悬刀，一步错就是整局重来。',
    '天魔碑现，无字天魔，守满十四波者方可留名。',
    '青丘狐火，尾焰照路，纸裂妖一裂为二。',
    '石阵回环，狐影绕后，别让分裂的小妖合围。',
    '尾火林深，火花乱窜，减速与弹道都要留手。',
    '幻尾洞里，真假难辨，打碎本体才算数。',
    '狐火娘娘祠，尾焰最盛，破它便算走出青丘。',
    '断脊口窄，盾鬼列阵，先破盾再谈掉血。',
    '盾墙道上，铁片相击，穿透与重击开始值钱。',
    '铁脊关前，盾后藏刀，别把子弹全喂给盾。',
    '千盾阵中，层层叠叠，破甲层数是硬门槛。',
    '铁脊山君台，山君压阵，破它便得断脊山印。',
    '忘川药庐，药气蒸腾，鼓动巫开始给同伴续命。',
    '药庐外径，草灰迷眼，先杀巫再谈清怪。',
    '忘川渡口，药人成排，治疗链一断就好打。',
    '药人坑深，旧方新骨，别让残血怪被奶回来。',
    '药尸翁庐，药炉最旺，破它便算走出忘川。',
    '霜狱门开，寒气锁墨，霜魄不吃减速。',
    '霜狱长廊，冰棱垂顶，寒墨在这里失去作用。',
    '冰牢深处，霜魄成队，只能靠射速硬压。',
    '霜狱祭台，冷光刺骨，重击比减速更实在。',
    '霜狱判官台，判官落笔，破它便得霜狱赦令。',
    '箭楼之上，弩鬼驻停，红色虚线就是它的落点。',
    '箭楼外，弩台初现，看到蓄力就先挪一步。',
    '弩台错落，弩矢连发，别站在红线上硬吃。',
    '穿云道窄，弩鬼居高，左右换位比硬扛划算。',
    '连弩阵里，弦声不断，压制一旦叠上射速就废了。',
    '箭楼都尉台，都尉亲射，破它便得箭楼令箭。',
    '双生峡开，左右同压，双生魈从来成对出现。',
    '双生峡口，镜像成双，清一边另一边已在路上。',
    '镜像滩上，真假同形，别把子弹全打在一侧。',
    '左右崖间，两路并进，英雄必须来回救火。',
    '双魈阵中，四影交错，清屏能一次抹掉半边。',
    '双生魈母窟，魈母坐镇，破它便得双生骨铃。'
  ];
  // 第 7 章起：新章节按「机制 + 新怪」推进，每 2~3 章引入一种新机制
  var EXTRA_CHAPTERS = [
    {
      id: 7, name: '青丘狐火', short: '青丘', theme: '#b06a86', band: [0.36, 0.46],
      desc: '狐火照夜，纸裂成双',
      types: ['yao', 'split', 'gui', 'elite'],
      levels: [
        { name: '狐火径', waves: 6, hpMul: 5.100, spawnMul: 3.000, speedMul: 1.350, propMul: 1.00, target: [0.38, 0.39] },
        { name: '青丘石阵', waves: 7, hpMul: 4.150, spawnMul: 2.950, speedMul: 1.280, propMul: 1.02, target: [0.39, 0.40] },
        { name: '尾火林', waves: 8, hpMul: 5.200, spawnMul: 2.550, speedMul: 1.290, propMul: 1.04, target: [0.41, 0.42] },
        { name: '幻尾洞', waves: 9, hpMul: 5.800, spawnMul: 1.950, speedMul: 1.260, propMul: 1.06, target: [0.42, 0.43] },
        { name: '狐火娘娘祠', waves: 12, hpMul: 6.700, spawnMul: 0.850, speedMul: 1.180, propMul: 1.08, target: [0.44, 0.45], bossName: '狐火娘娘', bossMul: 3.20 }
      ]
    },
    {
      id: 8, name: '断脊山道', short: '断脊', theme: '#8a6f4e', band: [0.34, 0.44],
      desc: '铁盾横道，脊断不退',
      types: ['bing', 'yao', 'shield', 'elite', 'brute'],
      levels: [
        { name: '断脊口', waves: 6, hpMul: 5.700, spawnMul: 3.300, speedMul: 1.320, propMul: 1.00, target: [0.36, 0.37] },
        { name: '盾墙道', waves: 8, hpMul: 5.300, spawnMul: 2.900, speedMul: 1.265, propMul: 1.02, target: [0.37, 0.38] },
        { name: '铁脊关', waves: 9, hpMul: 5.000, spawnMul: 2.500, speedMul: 1.240, propMul: 1.04, target: [0.38, 0.39] },
        { name: '千盾阵', waves: 10, hpMul: 5.500, spawnMul: 1.900, speedMul: 1.210, propMul: 1.06, target: [0.40, 0.41] },
        { name: '铁脊山君台', waves: 13, hpMul: 3.900, spawnMul: 1.060, speedMul: 1.175, propMul: 1.08, target: [0.42, 0.43], bossName: '铁脊山君', bossMul: 1.95 }
      ]
    },
    {
      id: 9, name: '忘川药庐', short: '药庐', theme: '#6f8a6a', band: [0.33, 0.43],
      desc: '药气不散，死者复起',
      types: ['bing', 'yao', 'healer', 'gui', 'elite'],
      levels: [
        { name: '药庐外径', waves: 6, hpMul: 7.200, spawnMul: 3.200, speedMul: 1.300, propMul: 1.00, target: [0.35, 0.36] },
        { name: '忘川渡口', waves: 7, hpMul: 7.400, spawnMul: 2.800, speedMul: 1.280, propMul: 1.02, target: [0.36, 0.37] },
        { name: '药人坑', waves: 8, hpMul: 7.800, spawnMul: 2.400, speedMul: 1.260, propMul: 1.04, target: [0.38, 0.39] },
        { name: '鼓动坛', waves: 9, hpMul: 8.600, spawnMul: 1.850, speedMul: 1.240, propMul: 1.06, target: [0.39, 0.40] },
        { name: '药尸翁庐', waves: 13, hpMul: 7.600, spawnMul: 0.880, speedMul: 1.200, propMul: 1.08, target: [0.41, 0.42], bossName: '药尸翁', bossMul: 2.10 }
      ]
    },
    {
      id: 10, name: '霜狱', short: '霜狱', theme: '#7f9fb4', band: [0.31, 0.41],
      desc: '霜锁墨骨，减速无用',
      types: ['frost', 'yao', 'bing', 'elite'],
      levels: [
        { name: '霜狱门', waves: 7, hpMul: 7.600, spawnMul: 3.100, speedMul: 1.340, propMul: 1.00, target: [0.33, 0.34] },
        { name: '冰牢长廊', waves: 8, hpMul: 7.700, spawnMul: 2.700, speedMul: 1.320, propMul: 1.02, target: [0.34, 0.35] },
        { name: '冰牢深处', waves: 9, hpMul: 7.600, spawnMul: 2.300, speedMul: 1.300, propMul: 1.04, target: [0.36, 0.37] },
        { name: '霜狱祭台', waves: 10, hpMul: 7.400, spawnMul: 1.800, speedMul: 1.280, propMul: 1.06, target: [0.37, 0.38] },
        { name: '霜狱判官台', waves: 12, hpMul: 8.600, spawnMul: 0.880, speedMul: 1.240, propMul: 1.08, target: [0.39, 0.40], bossName: '霜狱判官', bossMul: 2.30 }
      ]
    },
    {
      id: 11, name: '箭楼', short: '箭楼', theme: '#9a6b4a', band: [0.30, 0.40],
      desc: '弩鬼驻楼，红线先至',
      types: ['bing', 'archer', 'elite', 'gui'],
      levels: [
        { name: '箭楼外', waves: 7, hpMul: 9.400, spawnMul: 3.000, speedMul: 1.280, propMul: 1.00, target: [0.32, 0.33] },
        { name: '弩台', waves: 8, hpMul: 9.600, spawnMul: 2.600, speedMul: 1.270, propMul: 1.02, target: [0.33, 0.34] },
        { name: '穿云道', waves: 9, hpMul: 8.800, spawnMul: 2.200, speedMul: 1.255, propMul: 1.04, target: [0.35, 0.36] },
        { name: '连弩阵', waves: 10, hpMul: 9.000, spawnMul: 1.750, speedMul: 1.235, propMul: 1.06, target: [0.36, 0.37] },
        { name: '箭楼都尉台', waves: 13, hpMul: 8.400, spawnMul: 0.950, speedMul: 1.200, propMul: 1.08, target: [0.38, 0.39], bossName: '箭楼都尉', bossMul: 2.20 }
      ]
    },
    {
      id: 12, name: '双生峡', short: '双生', theme: '#5f7a6f', band: [0.28, 0.38],
      desc: '左右同压，镜像成双',
      types: ['twin', 'yao', 'elite', 'split'],
      levels: [
        { name: '双生峡口', waves: 7, hpMul: 8.600, spawnMul: 2.900, speedMul: 1.300, propMul: 1.00, target: [0.30, 0.31] },
        { name: '镜像滩', waves: 8, hpMul: 8.900, spawnMul: 2.500, speedMul: 1.285, propMul: 1.02, target: [0.31, 0.32] },
        { name: '左右崖', waves: 10, hpMul: 8.200, spawnMul: 2.100, speedMul: 1.265, propMul: 1.04, target: [0.33, 0.34] },
        { name: '双魈阵', waves: 11, hpMul: 8.600, spawnMul: 1.700, speedMul: 1.245, propMul: 1.06, target: [0.34, 0.35] },
        { name: '双生魈母窟', waves: 13, hpMul: 7.200, spawnMul: 1.050, speedMul: 1.205, propMul: 1.08, target: [0.36, 0.37], bossName: '双生魈母', bossMul: 1.90 }
      ]
    }
  ];
  EXTRA_CHAPTERS.forEach(function (ch) { CHAPTERS.push(ch); });
  CHAPTERS.forEach(function (chapter) {
    chapter.levels.forEach(function (cfg, index) {
      var id = LEVELS.length + 1;
      var boss = id % 5 === 0;
      LEVELS.push({
        id: id,
        chapter: chapter.id,
        chapterName: chapter.name,
        chapterShort: chapter.short,
        theme: chapter.theme,
        band: chapter.band.slice(),
        name: cfg.name,
        line: LINES[id - 1] || '',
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
        // 瓶颈关（每 5 关章节 Boss）首通奖赏：明确、可查、写进结算
        bossBonus: boss ? { coins: 120 + chapter.id * 40, gems: 3, shards: 5 } : null,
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
