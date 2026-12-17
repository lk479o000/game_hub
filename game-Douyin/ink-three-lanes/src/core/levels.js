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
        // 第 1 章：命中阶梯引导 + 有限道具；不打道具中后期会漏
        // hpMul 乘在「发数」上：1.0 → W1 一发、W2 两发…
        // 目标：抓两侧机器人通关率贴近 target；只守中路≈0（空间风险收益成立）
        { name: '竹影小径', waves: 4, hpMul: 0.85, spawnMul: 0.36, speedMul: 0.80, propMul: 0.45, target: [0.95, 0.96] },
        { name: '溪桥', waves: 5, hpMul: 0.94, spawnMul: 0.56, speedMul: 0.90, propMul: 0.62, target: [0.96, 0.97] },
        // 第三关：抬密度（爽感）；spawnMul 越高出得越密
        { name: '石灯巷', waves: 6, hpMul: 0.96, spawnMul: 0.95, speedMul: 0.98, propMul: 0.70, target: [0.97, 0.98] },
        { name: '山门', waves: 7, hpMul: 1.02, spawnMul: 0.80, speedMul: 1.00, propMul: 0.84, target: [0.98, 0.99] },
        // Boss 关：首章战鼓无数值加压（见 auraParams）；综合强度仍需 ≥ 本章小关
        { name: '山魈祭坛', waves: 8, hpMul: 0.82, spawnMul: 0.58, speedMul: 0.90, propMul: 0.80, target: [0.99, 1.00], bossName: '山魈', bossMul: 1.70 }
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
        { name: '铜人阵', waves: 8, hpMul: 0.545, spawnMul: 1.126, speedMul: 1.241, propMul: 1.06, target: [0.93, 0.94] },
        { name: '尸将殿', waves: 9, hpMul: 0.507, spawnMul: 0.789, speedMul: 1.170, propMul: 1.08, target: [0.94, 0.95], bossName: '铜甲尸将', bossMul: 2.05 }
      ]
    },
    {
      id: 3, name: '赤壁残阳', short: '赤壁', theme: '#a8553c', band: [0.75, 0.88],
      desc: '焦土烽火，火魈巡江',
      types: ['yao', 'gui', 'elite', 'brute'],
      levels: [
        { name: '赤壁滩', waves: 5, hpMul: 1.150, spawnMul: 1.885, speedMul: 1.448, propMul: 1.00, target: [0.84, 0.86] },
        { name: '火船', waves: 7, hpMul: 1.113, spawnMul: 1.600, speedMul: 1.354, propMul: 1.02, target: [0.85, 0.87] },
        { name: '焦土', waves: 8, hpMul: 0.957, spawnMul: 1.682, speedMul: 1.293, propMul: 1.04, target: [0.86, 0.87] },
        { name: '烽火台', waves: 9, hpMul: 1.330, spawnMul: 1.282, speedMul: 1.258, propMul: 1.06, target: [0.86, 0.87] },
        { name: '火魈王座', waves: 10, hpMul: 0.751, spawnMul: 1.079, speedMul: 1.174, propMul: 1.08, target: [0.87, 0.88], bossName: '火魈王', bossMul: 1.78 }
      ]
    },
    {
      id: 4, name: '黄泉渡口', short: '黄泉', theme: '#6b5f8a', band: [0.60, 0.78],
      desc: '彼岸花开，鬼市无灯',
      types: ['bing', 'gui', 'elite', 'brute'],
      levels: [
        { name: '奈何桥', waves: 6, hpMul: 1.409, spawnMul: 2.630, speedMul: 1.463, propMul: 1.00, target: [0.74, 0.76] },
        { name: '彼岸花海', waves: 7, hpMul: 1.630, spawnMul: 2.141, speedMul: 1.422, propMul: 1.02, target: [0.75, 0.77] },
        { name: '鬼市', waves: 9, hpMul: 1.496, spawnMul: 2.011, speedMul: 1.309, propMul: 1.04, target: [0.76, 0.77] },
        { name: '阎罗殿', waves: 10, hpMul: 1.727, spawnMul: 1.756, speedMul: 1.229, propMul: 1.06, target: [0.76, 0.77] },
        { name: '鬼母池', waves: 11, hpMul: 1.163, spawnMul: 1.311, speedMul: 1.143, propMul: 1.08, target: [0.77, 0.78], bossName: '鬼母', bossMul: 1.82 }
      ]
    },
    {
      id: 5, name: '天阙云阶', short: '天阙', theme: '#7a8fa8', band: [0.45, 0.65],
      desc: '云门雷池，天将巡阶',
      types: ['bing', 'yao', 'gui', 'elite', 'brute'],
      levels: [
        { name: '云门', waves: 6, hpMul: 2.057, spawnMul: 3.015, speedMul: 1.595, propMul: 1.00, target: [0.59, 0.61] },
        { name: '星河廊', waves: 8, hpMul: 2.253, spawnMul: 2.696, speedMul: 1.546, propMul: 1.02, target: [0.60, 0.62] },
        { name: '雷池', waves: 10, hpMul: 2.720, spawnMul: 2.384, speedMul: 1.372, propMul: 1.04, target: [0.61, 0.63] },
        { name: '天梯', waves: 11, hpMul: 2.850, spawnMul: 1.963, speedMul: 1.231, propMul: 1.06, target: [0.62, 0.64] },
        { name: '天将台', waves: 12, hpMul: 1.247, spawnMul: 1.601, speedMul: 1.162, propMul: 1.08, target: [0.64, 0.65], bossName: '天将', bossMul: 2.30 }
      ]
    },
    {
      id: 6, name: '无字碑林', short: '碑林', theme: '#4a4a52', band: [0.30, 0.50],
      desc: '残碑无字，天魔现世',
      types: ['bing', 'yao', 'gui', 'elite', 'brute'],
      levels: [
        { name: '残碑', waves: 7, hpMul: 2.819, spawnMul: 3.534, speedMul: 1.616, propMul: 1.00, target: [0.43, 0.45] },
        { name: '无字碑', waves: 9, hpMul: 3.207, spawnMul: 3.088, speedMul: 1.517, propMul: 1.02, target: [0.44, 0.46] },
        { name: '墨渊', waves: 11, hpMul: 3.660, spawnMul: 2.665, speedMul: 1.256, propMul: 1.04, target: [0.46, 0.47] },
        { name: '碑林心', waves: 12, hpMul: 3.830, spawnMul: 2.021, speedMul: 1.162, propMul: 1.06, target: [0.47, 0.49] },
        { name: '天魔碑', waves: 14, hpMul: 1.291, spawnMul: 1.103, speedMul: 1.030, propMul: 1.08, target: [0.49, 0.50], bossName: '无字天魔', bossMul: 3.00 }
      ]
    }
  ];


  /** 第 100 关通关结局（结算与演出共用一段文案，不另存美术资源） */
  var ENDING = {
    title: '墨守成章',
    lines: [
      '无字天碑崩作墨雨，三路墨线归于一处。',
      '你守住的不是一条防线，是一整卷还没写完的字。',
      '自此墨海无尽，笔在你手里。'
    ],
    hint: '无尽模式已解锁'
  };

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
    '箭楼外，弩台初现，看到蓄力就先挪一步。',
    '弩台错落，弩矢连发，别站在红线上硬吃。',
    '穿云道窄，弩鬼居高，左右换位比硬扛划算。',
    '连弩阵里，弦声不断，压制一旦叠上射速就废了。',
    '箭楼都尉台，都尉亲射，破它便得箭楼令箭。',
    '双生峡口，镜像成双，清一边另一边已在路上。',
    '镜像滩上，真假同形，别把子弹全打在一侧。',
    '左右崖间，两路并进，英雄必须来回救火。',
    '双魈阵中，四影交错，清屏能一次抹掉半边。',
    '双生魈母窟，魈母坐镇，破它便得双生骨铃。',
    '玄甲门开，护盾先立，破甲比重击更值钱。',
    '冻甲廊冷，霜魄不减速，别把寒墨浪费在它身上。',
    '霜盾阵前，盾破才掉血，先把重击捏在手里。',
    '铁甲狱深，甲片层层，穿透会被盾吃掉。',
    '玄甲狱主台，狱主披甲，破它便得玄甲断刃。',
    '裂骨坡上，死者再裂，别让小怪贴线才清。',
    '骨裂谷窄，裂开的两只比母体更烦。',
    '药骨田里，药气续命，先打鼓动的那一只。',
    '万裂原广，骨片满地，清屏留给最挤的一刻。',
    '裂骨母巢，母体坐镇，破它便得裂骨铃。',
    '混编哨前，盾裂弩三色齐出，先看红线再走位。',
    '三色阵中转，盾挡前、裂在后、弩在远处锁列。',
    '弩盾台高，红线扫过时别站在那一列。',
    '混编校场，六种打法混作一团，外援要留着救火。',
    '混编都统台，都统调三军，破它便得混编令旗。',
    '六合门开，双生魈先到，左右同时压。',
    '双弩廊长，两只弩鬼交替锁列。',
    '寒鼓阵里，鼓声一起，霜魄就成群。',
    '六合盘转，六种机制同盘，清屏比硬拼稳。',
    '六合魈王台，魈王坐镇，破它便得六合骨环。',
    '天罚阶上，弩矢如雨，红线就是活路。',
    '弩霜道窄，减速无效，只能靠射速压。',
    '雷霆廊深，魃在前，弩在后。',
    '天罚台高，雷落之前必有一线红光。',
    '天罚判官阶，判官落笔，破它便得天罚墨敕。',
    '万骨坡前，盾与裂同场，先把盾拆了再清裂。',
    '骨盾林密，药气在后，先断治疗链。',
    '裂魈谷中，双生魈与分裂体一起涌。',
    '万骨坛上，白骨成堆，清屏能一次抹平。',
    '万骨佛龛，佛前万骨，破它便得万骨佛珠。',
    '终末门前，六机制混编，已经没有单一解法。',
    '残卷廊里，残页翻飞，盾裂弩巫霜魈俱在。',
    '断笔台断，笔墨将尽，撑住就是尽头。',
    '终末庭中，最后一圈围杀，外援与清屏全交出去。',
    '终末笔冢，笔冢封墨，破它便得终末一笔。',
    '天碑前，墨海翻涌，所有机制一起压上。',
    '无字阶上，阶阶无字，只能靠手感往上走。',
    '墨海无涯，怪如潮水，撑到最后一波才算数。',
    '天碑心口，碑心已现，再往前就是尽头。',
    '无字天碑之前，墨主现身，破它便写下自己的名字。'
  ];
  // 第 7 章起：新章节按「机制 + 新怪」推进，每 2~3 章引入一种新机制
  var EXTRA_CHAPTERS = [
    {
      id: 7, name: '青丘狐火', short: '青丘', theme: '#b06a86', band: [0.36, 0.46],
      desc: '狐火照夜，纸裂成双',
      types: ['yao', 'split', 'gui', 'elite'],
      levels: [
        { name: '狐火径', waves: 6, hpMul: 5.712, spawnMul: 3.000, speedMul: 1.350, propMul: 1.00, target: [0.38, 0.39] },
        { name: '青丘石阵', waves: 7, hpMul: 4.150, spawnMul: 2.950, speedMul: 1.280, propMul: 1.02, target: [0.39, 0.40] },
        { name: '尾火林', waves: 8, hpMul: 4.738, spawnMul: 2.550, speedMul: 1.290, propMul: 1.04, target: [0.41, 0.42] },
        { name: '幻尾洞', waves: 9, hpMul: 5.220, spawnMul: 1.950, speedMul: 1.260, propMul: 1.06, target: [0.42, 0.43] },
        { name: '狐火娘娘祠', waves: 12, hpMul: 2.464, spawnMul: 0.850, speedMul: 1.180, propMul: 1.08, target: [0.44, 0.45], bossName: '狐火娘娘', bossMul: 4.20 }
      ]
    },
    {
      id: 8, name: '断脊山道', short: '断脊', theme: '#8a6f4e', band: [0.34, 0.44],
      desc: '铁盾横道，脊断不退',
      types: ['bing', 'yao', 'shield', 'elite', 'brute'],
      levels: [
        { name: '断脊口', waves: 6, hpMul: 6.400, spawnMul: 3.300, speedMul: 1.320, propMul: 1.00, target: [0.36, 0.37] },
        { name: '盾墙道', waves: 8, hpMul: 6.033, spawnMul: 2.900, speedMul: 1.265, propMul: 1.02, target: [0.37, 0.38] },
        { name: '铁脊关', waves: 9, hpMul: 6.308, spawnMul: 2.500, speedMul: 1.240, propMul: 1.04, target: [0.38, 0.39] },
        { name: '千盾阵', waves: 10, hpMul: 6.228, spawnMul: 1.900, speedMul: 1.210, propMul: 1.06, target: [0.40, 0.41] },
        { name: '铁脊山君台', waves: 13, hpMul: 4.189, spawnMul: 1.060, speedMul: 1.175, propMul: 1.08, target: [0.42, 0.43], bossName: '铁脊山君', bossMul: 2.15 }
      ]
    },
    {
      id: 9, name: '忘川药庐', short: '药庐', theme: '#6f8a6a', band: [0.33, 0.43],
      desc: '药气不散，死者复起',
      types: ['bing', 'yao', 'healer', 'gui', 'elite'],
      levels: [
        { name: '药庐外径', waves: 6, hpMul: 7.200, spawnMul: 3.200, speedMul: 1.300, propMul: 1.00, target: [0.35, 0.36] },
        { name: '忘川渡口', waves: 7, hpMul: 7.400, spawnMul: 2.800, speedMul: 1.280, propMul: 1.02, target: [0.36, 0.37] },
        { name: '药人坑', waves: 8, hpMul: 7.404, spawnMul: 2.400, speedMul: 1.260, propMul: 1.04, target: [0.38, 0.39] },
        { name: '鼓动坛', waves: 9, hpMul: 8.299, spawnMul: 1.850, speedMul: 1.240, propMul: 1.06, target: [0.39, 0.40] },
        { name: '药尸翁庐', waves: 13, hpMul: 5.080, spawnMul: 0.780, speedMul: 1.200, propMul: 1.08, target: [0.41, 0.42], bossName: '药尸翁', bossMul: 2.10 }
      ]
    },
    {
      id: 10, name: '霜狱', short: '霜狱', theme: '#7f9fb4', band: [0.31, 0.41],
      desc: '霜锁墨骨，减速无用',
      types: ['frost', 'yao', 'bing', 'elite'],
      levels: [
        { name: '霜狱门', waves: 7, hpMul: 8.512, spawnMul: 3.100, speedMul: 1.340, propMul: 1.00, target: [0.33, 0.34] },
        { name: '冰牢长廊', waves: 8, hpMul: 7.700, spawnMul: 2.700, speedMul: 1.320, propMul: 1.02, target: [0.34, 0.35] },
        { name: '冰牢深处', waves: 9, hpMul: 8.100, spawnMul: 2.300, speedMul: 1.300, propMul: 1.04, target: [0.36, 0.37] },
        { name: '霜狱祭台', waves: 10, hpMul: 8.391, spawnMul: 1.800, speedMul: 1.280, propMul: 1.06, target: [0.37, 0.38] },
        { name: '霜狱判官台', waves: 12, hpMul: 7.001, spawnMul: 0.880, speedMul: 1.240, propMul: 1.08, target: [0.39, 0.40], bossName: '霜狱判官', bossMul: 2.75 }
      ]
    },
    {
      id: 11, name: '箭楼', short: '箭楼', theme: '#9a6b4a', band: [0.30, 0.40],
      desc: '弩鬼驻楼，红线先至',
      types: ['bing', 'archer', 'elite', 'gui'],
      levels: [
        { name: '箭楼外', waves: 7, hpMul: 9.400, spawnMul: 3.000, speedMul: 1.280, propMul: 1.00, target: [0.32, 0.33] },
        { name: '弩台', waves: 8, hpMul: 10.376, spawnMul: 2.600, speedMul: 1.270, propMul: 1.02, target: [0.33, 0.34] },
        { name: '穿云道', waves: 9, hpMul: 8.800, spawnMul: 2.200, speedMul: 1.255, propMul: 1.04, target: [0.35, 0.36] },
        { name: '连弩阵', waves: 10, hpMul: 9.429, spawnMul: 1.750, speedMul: 1.235, propMul: 1.06, target: [0.36, 0.37] },
        { name: '箭楼都尉台', waves: 13, hpMul: 7.284, spawnMul: 0.950, speedMul: 1.200, propMul: 1.08, target: [0.38, 0.39], bossName: '箭楼都尉', bossMul: 2.20 }
      ]
    },
    {
      id: 12, name: '双生峡', short: '双生', theme: '#5f7a6f', band: [0.28, 0.38],
      desc: '左右同压，镜像成双',
      types: ['twin', 'yao', 'elite', 'split'],
      levels: [
        { name: '双生峡口', waves: 7, hpMul: 8.600, spawnMul: 2.900, speedMul: 1.300, propMul: 1.00, target: [0.30, 0.31] },
        { name: '镜像滩', waves: 8, hpMul: 8.900, spawnMul: 2.500, speedMul: 1.285, propMul: 1.02, target: [0.31, 0.32] },
        { name: '左右崖', waves: 10, hpMul: 7.500, spawnMul: 2.100, speedMul: 1.265, propMul: 1.04, target: [0.33, 0.34] },
        { name: '双魈阵', waves: 11, hpMul: 8.200, spawnMul: 1.700, speedMul: 1.245, propMul: 1.06, target: [0.34, 0.35] },
        { name: '双生魈母窟', waves: 13, hpMul: 5.041, spawnMul: 1.150, speedMul: 1.205, propMul: 1.08, target: [0.36, 0.37], bossName: '双生魈母', bossMul: 1.86 }
      ]
    }
,
    {
      id: 13, name: '玄甲狱', short: '玄甲', theme: '#5c6b72', band: [0.27, 0.38],
      desc: '玄甲覆身，霜锁不侵',
      types: ['shield', 'frost', 'bing', 'elite'],
      levels: [
        { name: '玄甲门', waves: 7, hpMul: 10.374, spawnMul: 3.100, speedMul: 1.300, propMul: 1.00, target: [0.31, 0.32] },
        { name: '冻甲廊', waves: 8, hpMul: 9.323, spawnMul: 2.700, speedMul: 1.285, propMul: 1.02, target: [0.34, 0.35] },
        { name: '霜盾阵', waves: 9, hpMul: 9.633, spawnMul: 2.300, speedMul: 1.270, propMul: 1.04, target: [0.35, 0.36] },
        { name: '铁甲狱', waves: 10, hpMul: 10.671, spawnMul: 1.850, speedMul: 1.250, propMul: 1.06, target: [0.36, 0.37] },
        { name: '玄甲狱主台', waves: 13, hpMul: 5.784, spawnMul: 1.000, speedMul: 1.210, propMul: 1.08, target: [0.37, 0.38], bossName: '玄甲狱主', bossMul: 1.90 }
      ]
    },
    {
      id: 14, name: '裂骨原', short: '裂骨', theme: '#8a6b5a', band: [0.25, 0.36],
      desc: '骨裂重生，药气续命',
      types: ['split', 'healer', 'yao', 'elite'],
      levels: [
        { name: '裂骨坡', waves: 7, hpMul: 9.671, spawnMul: 3.000, speedMul: 1.310, propMul: 1.00, target: [0.31, 0.32] },
        { name: '骨裂谷', waves: 8, hpMul: 10.080, spawnMul: 2.600, speedMul: 1.295, propMul: 1.02, target: [0.32, 0.33] },
        { name: '药骨田', waves: 10, hpMul: 8.280, spawnMul: 2.200, speedMul: 1.280, propMul: 1.04, target: [0.33, 0.34] },
        { name: '万裂原', waves: 11, hpMul: 7.754, spawnMul: 1.800, speedMul: 1.260, propMul: 1.06, target: [0.34, 0.35] },
        { name: '裂骨母巢', waves: 13, hpMul: 5.054, spawnMul: 0.980, speedMul: 1.220, propMul: 1.08, target: [0.35, 0.36], bossName: '裂骨母', bossMul: 2.00 }
      ]
    },
    {
      id: 15, name: '混编台', short: '混编', theme: '#6a7f5c', band: [0.25, 0.35],
      desc: '盾裂弩合，三色混编',
      types: ['split', 'archer', 'yao', 'elite'],
      levels: [
        { name: '混编哨', waves: 7, hpMul: 11.538, spawnMul: 2.950, speedMul: 1.320, propMul: 1.00, target: [0.30, 0.31] },
        { name: '三色阵', waves: 8, hpMul: 11.353, spawnMul: 2.550, speedMul: 1.305, propMul: 1.02, target: [0.31, 0.32] },
        { name: '弩盾台', waves: 9, hpMul: 10.710, spawnMul: 2.150, speedMul: 1.290, propMul: 1.04, target: [0.32, 0.33] },
        { name: '混编校场', waves: 10, hpMul: 11.400, spawnMul: 1.750, speedMul: 1.270, propMul: 1.06, target: [0.33, 0.34] },
        { name: '混编都统台', waves: 12, hpMul: 11.070, spawnMul: 0.960, speedMul: 1.230, propMul: 1.08, target: [0.34, 0.35], bossName: '混编都统', bossMul: 1.90 }
      ]
    },
    {
      id: 16, name: '六合阵', short: '六合', theme: '#7a5f8a', band: [0.25, 0.34],
      desc: '双弩寒鼓，六合围杀',
      types: ['twin', 'archer', 'healer', 'frost'],
      levels: [
        { name: '六合门', waves: 7, hpMul: 10.100, spawnMul: 2.900, speedMul: 1.330, propMul: 1.00, target: [0.29, 0.30] },
        { name: '双弩廊', waves: 8, hpMul: 9.600, spawnMul: 2.500, speedMul: 1.315, propMul: 1.02, target: [0.30, 0.31] },
        { name: '寒鼓阵', waves: 9, hpMul: 8.300, spawnMul: 2.100, speedMul: 1.300, propMul: 1.04, target: [0.31, 0.32] },
        { name: '六合盘', waves: 10, hpMul: 8.700, spawnMul: 1.700, speedMul: 1.280, propMul: 1.06, target: [0.32, 0.33] },
        { name: '六合魈王台', waves: 12, hpMul: 6.804, spawnMul: 0.940, speedMul: 1.240, propMul: 1.08, target: [0.33, 0.34], bossName: '六合魈王', bossMul: 1.90 }
      ]
    },
    {
      id: 17, name: '天罚阶', short: '天罚', theme: '#8a7a4a', band: [0.25, 0.33],
      desc: '弩霜雷罚，阶上无路',
      types: ['archer', 'frost', 'elite', 'brute'],
      levels: [
        { name: '天罚阶', waves: 7, hpMul: 8.000, spawnMul: 2.850, speedMul: 1.340, propMul: 1.00, target: [0.28, 0.29] },
        { name: '弩霜道', waves: 8, hpMul: 8.300, spawnMul: 2.450, speedMul: 1.325, propMul: 1.02, target: [0.29, 0.30] },
        { name: '雷霆廊', waves: 10, hpMul: 8.300, spawnMul: 2.050, speedMul: 1.310, propMul: 1.04, target: [0.30, 0.31] },
        { name: '天罚台', waves: 11, hpMul: 8.700, spawnMul: 1.650, speedMul: 1.290, propMul: 1.06, target: [0.31, 0.32] },
        { name: '天罚判官阶', waves: 13, hpMul: 5.917, spawnMul: 0.920, speedMul: 1.250, propMul: 1.08, target: [0.32, 0.33], bossName: '天罚判官', bossMul: 1.55 }
      ]
    },
    {
      id: 18, name: '万骨坡', short: '万骨', theme: '#6b6257', band: [0.25, 0.33],
      desc: '盾裂同场，药气不散',
      types: ['split', 'healer', 'yao', 'archer'],
      levels: [
        { name: '万骨坡', waves: 8, hpMul: 12.000, spawnMul: 2.800, speedMul: 1.350, propMul: 1.00, target: [0.27, 0.28] },
        { name: '骨盾林', waves: 9, hpMul: 12.912, spawnMul: 2.400, speedMul: 1.335, propMul: 1.02, target: [0.28, 0.29] },
        { name: '裂魈谷', waves: 10, hpMul: 11.700, spawnMul: 2.000, speedMul: 1.320, propMul: 1.04, target: [0.29, 0.30] },
        { name: '万骨坛', waves: 11, hpMul: 12.208, spawnMul: 1.600, speedMul: 1.300, propMul: 1.06, target: [0.30, 0.31] },
        { name: '万骨佛龛', waves: 13, hpMul: 8.883, spawnMul: 0.900, speedMul: 1.260, propMul: 1.08, target: [0.31, 0.32], bossName: '万骨佛', bossMul: 1.55 }
      ]
    },
    {
      id: 19, name: '终末廊', short: '终末', theme: '#5a4a52', band: [0.25, 0.33],
      desc: '六机制混编，廊尽见碑',
      types: ['split', 'twin', 'archer', 'healer', 'frost', 'elite', 'brute'],
      levels: [
        { name: '终末门', waves: 8, hpMul: 8.357, spawnMul: 2.750, speedMul: 1.360, propMul: 1.00, target: [0.26, 0.27] },
        { name: '残卷廊', waves: 9, hpMul: 7.200, spawnMul: 2.350, speedMul: 1.345, propMul: 1.02, target: [0.28, 0.29] },
        { name: '断笔台', waves: 10, hpMul: 7.700, spawnMul: 1.950, speedMul: 1.330, propMul: 1.04, target: [0.29, 0.30] },
        { name: '终末庭', waves: 12, hpMul: 6.000, spawnMul: 1.550, speedMul: 1.310, propMul: 1.06, target: [0.30, 0.31] },
        { name: '终末笔冢', waves: 13, hpMul: 5.400, spawnMul: 0.880, speedMul: 1.270, propMul: 1.08, target: [0.31, 0.32], bossName: '终末笔', bossMul: 1.55 }
      ]
    },
    {
      id: 20, name: '天碑尽头', short: '天碑', theme: '#3f3f46', band: [0.25, 0.33],
      desc: '墨海无涯，天碑尽头',
      types: ['split', 'twin', 'archer', 'healer', 'frost', 'elite', 'brute'],
      levels: [
        { name: '天碑前', waves: 8, hpMul: 8.000, spawnMul: 2.700, speedMul: 1.370, propMul: 1.00, target: [0.26, 0.27] },
        { name: '无字阶', waves: 9, hpMul: 7.950, spawnMul: 2.300, speedMul: 1.355, propMul: 1.02, target: [0.29, 0.30] },
        { name: '墨海', waves: 11, hpMul: 6.840, spawnMul: 1.900, speedMul: 1.340, propMul: 1.04, target: [0.30, 0.31] },
        { name: '天碑心', waves: 12, hpMul: 6.450, spawnMul: 1.500, speedMul: 1.320, propMul: 1.06, target: [0.30, 0.31] },
        { name: '无字天碑', waves: 14, hpMul: 3.850, spawnMul: 0.860, speedMul: 1.280, propMul: 1.08, target: [0.31, 0.32], bossName: '天碑墨主', bossMul: 2.15 }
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
    CHAPTERS: CHAPTERS, LEVELS: LEVELS, ENDING: ENDING,
    get: get, list: list, chapters: chapters, count: count
  };
}));
