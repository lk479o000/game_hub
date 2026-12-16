/**
 * 怪物图鉴：名称 / 简介 / 风格差异（外形·动作·克制关系）。
 *
 * 覆盖现有全部种类：5 类小怪（含 2 类精英）+ 常规 Boss + 6 个章节 Boss。
 * 数值不在这里重复，直接引用 Config.MONSTER_TYPES / WAVE；图鉴只负责“读得懂”。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./config.js'));
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Bestiary = factory(root.InkLanes.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (Config) {
  'use strict';

  var LIST = [
    {
      id: 'bing', glyph: '兵', name: '墨兵', tier: '小怪', chapter: 0,
      intro: '最常见的墨点成形，走直线、不绕路，靠数量压防线。',
      shape: '矮壮人形，肩宽、笔画粗，京剧靠旗一根。',
      action: '匀速前推，双臂小幅摆动；受击时整块墨色抖一下。',
      counter: '弹道宽度足够就能一路扫过去，怕裂帛与连珠。'
    },
    {
      id: 'yao', glyph: '妖', name: '墨妖', tier: '小怪', chapter: 0,
      intro: '笔画未干的野墨，跑得快、血薄，专挑换弹空档钻。',
      shape: '细长身形，长袖拖尾，脚下有一缕未干的墨迹。',
      action: '小而快的碎步，身体前倾，速度约是墨兵的 1.3 倍。',
      counter: '射速与弹速优先；寒墨命中减速后最好处理。'
    },
    {
      id: 'gui', glyph: '鬼', name: '墨鬼', tier: '小怪', chapter: 2,
      intro: '沉墨凝成的厚壳，走得慢，但一颗子弹打不穿。',
      shape: '披风式轮廓，边缘滴墨，脸部留白。',
      action: '缓慢平移，披风随步伐鼓起；被击时表面出现裂纹。',
      counter: '聚气、倍击这类纯伤害道具收益最高；别用单发硬磨。'
    },
    {
      id: 'elite', glyph: '煞', name: '墨煞', tier: '精英', chapter: 2,
      intro: '第一档精英，血量约为同波墨兵的三倍，自带金色墨晕。',
      shape: '比小怪高一头，肩甲呈折角，背后两笔交叉。',
      action: '步伐沉重、有停顿；入场时墨晕脉冲一次。',
      counter: '破防 / 重击有效；血量厚，适合用穿透串后排。'
    },
    {
      id: 'brute', glyph: '魃', name: '墨魃', tier: '大精英', chapter: 3,
      intro: '第二档精英，血量为小怪的 8.5 倍，速度只有 0.62 倍。',
      shape: '宽体、方肩、双足重墨，头顶一抹焦色。',
      action: '一步一顿地推进，落地有震屏；死亡时整块墨炸开。',
      counter: '需要外援与倍击叠加；单靠基础弹幕会被它拖到贴脸。'
    },
    {
      id: 'split', glyph: '裂', name: '纸裂妖', tier: '小怪', chapter: 7,
      intro: '青丘纸扎成精，死亡时沿撕口裂成两只小墨妖，越拖越散。',
      shape: '薄纸片身形，正中有竖向撕口，边缘毛糙，走动时纸角翻卷。',
      action: '左右晃着前推，死亡瞬间向两侧各弹出一只缩小墨妖（只裂一层）。',
      counter: '范围/穿透优先，别让它在防线前才裂；分裂体血量只有本体三成。'
    },
    {
      id: 'shield', glyph: '盾', name: '铁盾鬼', tier: '小怪', chapter: 8,
      intro: '披铁片的沉墨，外层护盾按血量比例生成，盾破前本体不掉血。',
      shape: '前胸横一块铁片，铁片上有铆钉与缺口，盾面泛冷光。',
      action: '缩在盾后稳步推进，受击时盾面溅火花；盾破后才露出墨身。',
      counter: '重击/破甲先拆盾；穿透会在盾上浪费，先换单发高伤更划算。'
    },
    {
      id: 'healer', glyph: '巫', name: '鼓动巫', tier: '小怪', chapter: 9,
      intro: '药庐里的鼓动者，每 2.6 秒给周围同伴回 6% 最大生命，自己不回。',
      shape: '瘦长身形，手持小鼓，脚下一圈绿色药纹。',
      action: '原地小幅击鼓，鼓点落下时附近残血怪同时亮一下。',
      counter: '优先点掉；清墨与范围伤害能连带压住被治疗的怪群。'
    },
    {
      id: 'frost', glyph: '霜', name: '霜魄', tier: '小怪', chapter: 10,
      intro: '霜狱凝出的寒魄，完全免疫减速，寒墨与减速场对它无效。',
      shape: '冰晶棱角的外壳，内里一团未冻的墨，边缘挂霜。',
      action: '匀速滑行，走过的地方留一道白霜，不受减速影响。',
      counter: '别浪费减速道具；换成射速/暴击/重击直接压血量。'
    },
    {
      id: 'archer', glyph: '弩', name: '弩鬼', tier: '小怪', chapter: 11,
      intro: '驻停在高处的弩手，蓄力 0.75 秒后朝锁定列射一发弩矢，命中会压制英雄射速。',
      shape: '半跪弩姿，弩臂横张，蓄力时弩弦与落点之间拉出一条红色虚线。',
      action: '推进到防线前驻停，先亮红线预警，再落矢；红线可用于提前换位。',
      counter: '看到红线就横移离开该列；也可优先集火打断它的蓄力循环。'
    },
    {
      id: 'twin', glyph: '双', name: '双生魈', tier: '小怪', chapter: 12,
      intro: '永远成对出现的魈，一只在左道一只在右道同时压进，逼英雄来回救火。',
      shape: '两只同形小魈共用一套动作，左右各一，身上有镜像的骨纹。',
      action: '左右镜像同步推进；清掉一只，另一只仍会继续压线。',
      counter: '清屏一次抹掉半边；或先集中打靠近防线的那一只。'
    },
    {
      id: 'boss', glyph: '魔', name: '魔将', tier: 'Boss', chapter: 0,
      intro: '每 5 波固定出现的常规 Boss，血量按 1.55 的指数上涨。',
      shape: '巨大立像，肩宽接近屏幕中线，头上有角。',
      action: '缓慢压迫防线，受击金光；死亡后进入三选一奇遇。',
      counter: '破阵 / 破防对 Boss 增伤；奇遇优先级决定后半程强度。'
    },
    {
      id: 'boss-shanxiao', glyph: '魈', name: '山魈', tier: '章节 Boss', chapter: 1,
      intro: '第 1 章末的竹林之主，速度不快但血厚，是第一次真正的瓶颈。',
      shape: '长臂山魈，面部赤红，肩背覆竹叶纹。',
      action: '抡臂前压，每走三步停一拍。',
      counter: '本章道具以广度为主，先把弹道铺开再谈输出。'
    },
    {
      id: 'boss-shijiang', glyph: '尸', name: '铜甲尸将', tier: '章节 Boss', chapter: 2,
      intro: '寒潭古刹里的不腐之躯，铜甲反光，血量高于同章魔将。',
      shape: '重甲立姿，甲片边缘泛铜绿，头盔只露一线眼白。',
      action: '持戟缓行，甲片随步伐开合，受击有金属回响。',
      counter: '破防 + 重击；穿透对身后的随行小怪同样有效。'
    },
    {
      id: 'boss-huoxiao', glyph: '魈', name: '火魈王', tier: '章节 Boss', chapter: 3,
      intro: '赤壁焦土上的火焰之魈，移动带火星，压线极快。',
      shape: '赤红剪影，肩上有两簇火舌，脚下焦痕。',
      action: '跳跃式推进，落点有火星爆开。',
      counter: '减速场与寒墨能把跳跃节奏打乱，是最优解。'
    },
    {
      id: 'boss-guimu', glyph: '母', name: '鬼母', tier: '章节 Boss', chapter: 4,
      intro: '黄泉渡口的万鬼之母，血量与速度都上了一档。',
      shape: '宽袖长裙，怀中抱一盏无火之灯，边缘不断滴墨。',
      action: '飘行而非步行，裙摆拖出残影。',
      counter: '清屏留给她的随行小怪；Boss 本体靠破防叠伤。'
    },
    {
      id: 'boss-tianjiang', glyph: '将', name: '天将', tier: '章节 Boss', chapter: 5,
      intro: '天阙云阶的守门者，全军种混编后登场，是全游戏第一个硬门槛。',
      shape: '银甲高冠，背后四面令旗，站立时几乎顶到 HUD。',
      action: '踏步震云，落步时全场小怪提速。',
      counter: '外援三选一是关键：墨鸦补射速、石狮破厚甲、狼骑赌暴击。'
    },
    {
      id: 'boss-tianmo', glyph: '魔', name: '无字天魔', tier: '章节 Boss', chapter: 6,
      intro: '碑林尽头的无字之影，最终 Boss，14 波压力全部压在它身上。',
      shape: '无面巨影，身上浮着残碑文字，边缘不断崩落。',
      action: '缓慢升起、整屏压暗，受击时碑文剥落。',
      counter: '满层修炼 + 奇遇 + 外援同时到位才有稳定胜率。'
    },
    {
      id: 'boss-huhuo', glyph: '狐', name: '狐火娘娘', tier: '章节 Boss', chapter: 7,
      intro: '青丘狐火的源头，身后九条尾焰轮转，小怪死亡会裂成更多纸妖。',
      shape: '九尾剪影，尾尖各挑一簇青紫火，脸只留一道笑纹。',
      action: '尾焰轮流前扫，扫过时场上纸裂妖短暂提速。',
      counter: '清屏与减速场压住分裂体，本体靠破防 + 外援集火。'
    },
    {
      id: 'boss-tieji', glyph: '君', name: '铁脊山君', tier: '章节 Boss', chapter: 8,
      intro: '断脊山道的守关者，全身覆铁脊甲，护盾比同章盾鬼更厚。',
      shape: '背生铁脊，甲片一路铺到尾部，走动时铁片相击。',
      action: '每走三步把铁脊竖起挡一轮伤害，挡完再压上。',
      counter: '重击/破甲优先拆脊；破盾窗口内集中输出。'
    },
    {
      id: 'boss-yaoshi', glyph: '药', name: '药尸翁', tier: '章节 Boss', chapter: 9,
      intro: '药庐主人，鼓动巫的源头，会把倒下的药人重新鼓起来。',
      shape: '佝偻药翁，背一只药篓，篓口不断冒绿烟。',
      action: '击鼓三拍，每拍给场上残血怪回一大口血。',
      counter: '清屏打断治疗链；破防叠满后集中打本体。'
    },
    {
      id: 'boss-shuangyu', glyph: '判', name: '霜狱判官', tier: '章节 Boss', chapter: 10,
      intro: '霜狱的执笔者，全身覆霜不吃减速，落笔即封一列墨路。',
      shape: '白霜长袍，手持冻住的判笔，眉目只有两道霜线。',
      action: '缓步升阶，判笔点地时全场霜魄短暂提速。',
      counter: '放弃减速流，堆射速与暴击；外援选石狮破厚甲。'
    },
    {
      id: 'boss-jianlou', glyph: '箭', name: '箭楼都尉', tier: '章节 Boss', chapter: 11,
      intro: '箭楼之主，自身就是一座移动弩台，一次锁定三列先后落矢。',
      shape: '披甲都尉，背插三支令箭，弩机嵌在臂甲上。',
      action: '三连蓄力，红线依次扫过左中右，最后才轮到本体压上。',
      counter: '按红线顺序走位；压制期间别硬拼，等 1.4 秒射速恢复。'
    },
    {
      id: 'boss-shuangsheng', glyph: '母', name: '双生魈母', tier: '章节 Boss', chapter: 12,
      intro: '双生魈的母体，左右各一半，必须两边都打痛才会真正倒下。',
      shape: '一体两面的魈母，左半白骨右半墨黑，中间以骨铃相连。',
      action: '左右半身交替前压，每次换边都会再召一对双生魈。',
      counter: '清屏 + 多弹道覆盖两侧；别只打一边。'
    },
    {
      id: 'boss-xuanjia', glyph: '玄', name: '玄甲狱主', tier: '章节 Boss', chapter: 13,
      intro: '重甲狱主，进场自带两层玄甲盾，盾不破就不掉血。',
      shape: '层叠玄色甲片，肩甲高过人头，盾面刻满狱纹。',
      action: '每破一层甲会短暂停顿，破完两层才进入正常血条。',
      counter: '破甲/重击先拆盾，穿透会在盾上浪费子弹。'
    },
    {
      id: 'boss-liegu', glyph: '裂', name: '裂骨母', tier: '章节 Boss', chapter: 14,
      intro: '骨原母体，受伤到一半会裂出两只小骨魈。',
      shape: '半身骨架半身肉，肋下挂着未成形的骨胎。',
      action: '血量跌破 50% 时裂体并后退半步。',
      counter: '留清屏给裂体瞬间，别让两只小骨魈合围。'
    },
    {
      id: 'boss-hunbian', glyph: '统', name: '混编都统', tier: '章节 Boss', chapter: 15,
      intro: '盾、裂、弩三军混编的都统，会轮换阵型。',
      shape: '三色令旗插在背后，甲片一半铁一半骨。',
      action: '每 8 秒换阵：盾阵 → 裂阵 → 弩阵。',
      counter: '按当前阵型换打法，弩阵时先走位再输出。'
    },
    {
      id: 'boss-liuhe', glyph: '合', name: '六合魈王', tier: '章节 Boss', chapter: 16,
      intro: '六合阵的魈王，双生魈与弩鬼归它调遣。',
      shape: '六臂魈形，每只手臂握一支短弩。',
      action: '六臂轮流锁定不同列，红线交错。',
      counter: '多弹道 + 清屏，别在交错的红线里硬拼。'
    },
    {
      id: 'boss-tianfa', glyph: '罚', name: '天罚判官', tier: '章节 Boss', chapter: 17,
      intro: '天罚阶的执刑者，雷罰落点会先亮一圈。',
      shape: '雷纹长袍，手中判笔缠着电光。',
      action: '落雷前 0.8 秒亮圈，落点固定不追踪。',
      counter: '看圈走位；走后立刻回中路补输出。'
    },
    {
      id: 'boss-wangu', glyph: '佛', name: '万骨佛', tier: '章节 Boss', chapter: 18,
      intro: '万骨堆成的佛像，会把死去的骨怪重新拼回。',
      shape: '骨佛端坐，胸腔里塞满未超度的骨片。',
      action: '每 10 秒复活一只已死的小怪。',
      counter: '清屏打断复活节奏，优先打刚复活的。'
    },
    {
      id: 'boss-zhongmo', glyph: '末', name: '终末笔', tier: '章节 Boss', chapter: 19,
      intro: '终末廊的最后一笔，六机制同时压上。',
      shape: '断笔化形，笔锋滴墨不断。',
      action: '每波开场召一批混编怪。',
      counter: '外援 + 清屏 + 破防全部留到这场。'
    },
    {
      id: 'boss-tianbei', glyph: '碑', name: '天碑墨主', tier: '章节 Boss', chapter: 20,
      intro: '天碑尽头的墨主，第 100 关的最终对手。',
      shape: '无字碑化人，碑面裂纹就是它的血管。',
      action: '三阶段：召怪 → 封列 → 亲自压线。',
      counter: '撑过前两阶段，把爆发全留给第三阶段。'
    },
  ];

  // 章节 Boss 的机制说明与应对（按章分组：1–7 战鼓 / 8–14 唤潮 / 15–20 墨罚射线）
  LIST.forEach(function (m) {
    if (m.tier !== '章节 Boss' || !m.chapter) return;
    var spec = Config.BOSS_MECH[Config.bossMechOf(m.chapter)];
    m.mech = spec.name;
    m.mechDesc = spec.desc;
    m.mechCounter = spec.counter;
  });

  var BY_ID = {};
  LIST.forEach(function (m) { BY_ID[m.id] = m; });

  /** 数值侧摘要：与 Config 同源，避免图鉴写死数字 */
  function statsOf(id) {
    var out = null;
    Config.MONSTER_TYPES.forEach(function (t) {
      if (t.id === id) out = t;
    });
    if (out) {
      return { hpMul: out.hpMul, speedMul: out.speedMul, elite: !!out.elite, big: !!out.big };
    }
    if (id === 'boss' || id.indexOf('boss-') === 0) {
      return { hpMul: null, speedMul: null, elite: false, big: true, boss: true };
    }
    return null;
  }

  function get(id) { return BY_ID[id] || null; }
  function list() { return LIST.slice(); }

  /** 覆盖现有全部种类：5 个小怪类型 + 常规 Boss + 全部章节 Boss */
  function coverage() {
    var ids = Config.MONSTER_TYPES.map(function (t) { return t.id; });
    ids.push('boss');
    var chapters = requireLevels();
    chapters.forEach(function (ch) {
      ch.levels.forEach(function (lv) {
        if (lv.bossName) ids.push('boss-' + bossKey(lv.bossName));
      });
    });
    var missing = [];
    ids.forEach(function (id) {
      if (!BY_ID[id]) missing.push(id);
    });
    return { ids: ids, missing: missing };
  }

  function bossKey(name) {
    var map = {
      '山魈': 'shanxiao', '铜甲尸将': 'shijiang', '火魈王': 'huoxiao',
      '鬼母': 'guimu', '天将': 'tianjiang', '无字天魔': 'tianmo',
      '狐火娘娘': 'huhuo', '铁脊山君': 'tieji', '药尸翁': 'yaoshi', '霜狱判官': 'shuangyu',
      '箭楼都尉': 'jianlou', '双生魈母': 'shuangsheng',
      '玄甲狱主': 'xuanjia', '裂骨母': 'liegu', '混编都统': 'hunbian', '六合魈王': 'liuhe',
      '天罚判官': 'tianfa', '万骨佛': 'wangu', '终末笔': 'zhongmo', '天碑墨主': 'tianbei'
    };
    return map[name] || name;
  }

  // 延迟读取关卡表，避免 UMD 循环依赖
  function requireLevels() {
    if (typeof module === 'object' && module.exports) return require('./levels.js').CHAPTERS;
    return (typeof root !== 'undefined' && root.InkLanes && root.InkLanes.Levels)
      ? root.InkLanes.Levels.CHAPTERS : [];
  }

  return { LIST: LIST, byId: BY_ID, get: get, list: list, statsOf: statsOf, coverage: coverage, bossKey: bossKey };
}));
