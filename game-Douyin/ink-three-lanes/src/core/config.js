/**
 * 数值配置：波次曲线、怪物、道具、增益、广告位。
 * 所有数值集中在这里，便于用 tools/simulate.js 回归平衡。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Config = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var BATTLE = {
    baseDamage: 5,
    baseInterval: 0.30,
    fireIntervalMin: 0.10,
    baseBullets: 1,
    /** 弹道上限：裂帛/远略/奇遇叠到此；再高屏幕会糊成一团 */
    maxBullets: 7,
    bulletOffset: 12,
    /**
     * 弹速：过快会「看不见扫射、像打不到顶」；偏慢才能看出竖向弹幕与侧移时的斜列。
     * 迅羽 / 连珠仍可叠乘加速。
     */
    bulletSpeed: 720,
    critBase: 0.05,
    critMult: 2.2,
    critMax: 0.65,
    pierceMax: 4,
    heroFollow: 30,
    heroMaxSpeed: 1600,
    dragMaxSpeed: 3200,
    waveDuration: 20,
    levelWaveDuration: 16,
    adDoubleSeconds: 60,
    /** 先锋只提前后从顶部入场，禁止中场凭空刷怪 */
    vanguardDelay: 0.55,
    bossEvery: 5,
    reviveShield: 4,
    runTimeCap: 1800
  };

  var WAVE = {
    /** 全局曲线（无尽/后期关）；第 1 章引导命中阶梯在 Battle.waveHp 覆盖 */
    hpBase: 18,
    hpGrowth: 1.55,
    /**
     * 引导章命中阶梯：W1≈4 发起跳（旧「1 发」导致不摸道具也能过），
     * 之后按波加厚；叠裂帛/聚气后才能「秒清再摸侧路」——对齐 VS 能力/压力交叉。
     */
    guideHitLadder: true,
    guideHitBase: 4,
    guideHitPerWave: 2,
    guideHitCap: 20,
    guideChapters: 1,
    spawnBase: 1.35,
    spawnDecay: 0.88,
    spawnMin: 0.28,
    speedBase: 30,
    speedPerWave: 1.5,
    speedMax: 52,
    bossHpBase: 320,
    bossHpGrowth: 1.55,
    bossSpeed: 13,
    bossSpawnDelay: 0.4,
    maxAliveBase: 8,
    maxAlivePerWave: 2.0,
    maxAliveCap: 28,
    /** 波次开场潮汐：一波开始先灌一批，制造「人潮」而非滴水 */
    burstBase: 5,
    burstPerWave: 2.5,
    burstCap: 18,
    /** 第 2 波起可同帧多出；引导章从第 2 波放开 */
    extraSpawnFromWave: 2,
    extraSpawnChance: 0.22,
    extraSpawnChancePerWave: 0.07,
    extraSpawnChanceMax: 0.55,
    guideExtraFromWave: 2
  };

  /** 三类小怪：兵（均衡）/ 妖（快而脆）/ 鬼（慢而厚） */
  var MONSTER_TYPES = [
    {
      id: 'bing', glyph: '兵', name: '墨兵',
      hpMul: 1, speedMul: 1,
      weight: function (wave) { return wave < 3 ? 76 : (wave < 5 ? 58 : 46); }
    },
    {
      id: 'yao', glyph: '妖', name: '墨妖',
      hpMul: 0.78, speedMul: 1.32,
      weight: function (wave) { return wave < 3 ? 24 : 28; }
    },
    {
      id: 'gui', glyph: '鬼', name: '墨鬼',
      hpMul: 1.5, speedMul: 0.76,
      weight: function (wave) { return wave < 3 ? 0 : (wave < 5 ? 14 : 24); }
    },
    {
      id: 'elite', glyph: '煞', name: '墨煞', elite: true,
      hpMul: 3.0, speedMul: 0.82,
      weight: function (wave) { return wave < 4 ? 0 : (wave < 6 ? 8 : 14); }
    },
    {
      id: 'brute', glyph: '魃', name: '墨魃', elite: true, big: true,
      hpMul: 8.5, speedMul: 0.62,
      weight: function (wave) { return wave < 8 ? 0 : (wave < 11 ? 4 : 9); }
    },
    {
      id: 'split', glyph: '裂', name: '纸裂妖', split: true,
      hpMul: 1.05, speedMul: 1.08,
      weight: function (wave) { return wave < 4 ? 0 : (wave < 7 ? 12 : 20); }
    },
    {
      id: 'shield', glyph: '盾', name: '铁盾鬼', shield: 0.35,
      hpMul: 1.3, speedMul: 0.80,
      weight: function (wave) { return wave < 5 ? 0 : (wave < 9 ? 12 : 18); }
    },
    {
      id: 'healer', glyph: '巫', name: '鼓动巫', healer: true,
      hpMul: 1.25, speedMul: 0.86,
      weight: function (wave) { return wave < 5 ? 0 : (wave < 8 ? 8 : 14); }
    },
    {
      id: 'frost', glyph: '霜', name: '霜魄', immuneSlow: true,
      hpMul: 1.45, speedMul: 1.05,
      weight: function (wave) { return wave < 4 ? 0 : (wave < 8 ? 10 : 16); }
    },
    {
      id: 'archer', glyph: '弩', name: '弩鬼', archer: true, holdY: 280,
      hpMul: 1.10, speedMul: 0.95,
      weight: function (wave) { return wave < 5 ? 0 : (wave < 9 ? 8 : 12); }
    },
    {
      id: 'twin', glyph: '双', name: '双生魈', dual: true,
      hpMul: 0.95, speedMul: 0.92,
      weight: function (wave) { return wave < 6 ? 0 : (wave < 10 ? 8 : 13); }
    }
  ];

  /**
   * 道具队列：同侧按纵深排 ≥3 个可见位（0 = 最下 = 唯一可击中），
   * 更远的是「未来道具」，打掉队首后整列下移补位。
   * 队首不自动消失：等玩家打掉，避免中路缠斗时 FOMO 丢关键道具。
   */
  var PROP = {
    firstDelay: 1.2,
    spawnEvery: 5.0,
    spawnEveryMin: 3.6,
    spawnDecayPerWave: 0.12,
    /** 0 = 不自动过期；打掉才消失 */
    life: 0,
    expireFront: false,
    /**
     * 道具血量：早期就要认真打几下（不能第一波扫 4 个），
     * 后期明显变肉；叠弹道/射速后才能「清波→侧路快切」。
     */
    hpBase: 6,
    hpGrowth: 1.48,
    hpMax: 72,
    hitDamage: 1,
    /**
     * 队列揭示：开局每侧只露 1 个，随波加深到 queueDepth。
     * 避免一上来就看见「未来一整列」。
     */
    queueStart: 1,
    queueGrowEvery: 1,
    queueDepth: 4,
    queueMax: 5,
    slotGap: 84,
    frontY: 548,
    slideSpeed: 640,
    wearTiers: [0.66, 0.33],
    /** 每侧预算：够用但不至于余货堆到 18 还不缺 */
    budgetBase: 5,
    budgetPerWave: 1.2,
    budgetMin: 5,
    budgetCap: 12,
    endlessBudget: 26,
    /** 前中期就要摸到外援，弹幕通道才能「打满」 */
    earlyBuffs: {
      // 裂帛加重：先保证弹道起来，再掺外援墨鸦（多英雄通道）
      left: ['fen', 'fen', 'fen', 'ji', 'ji', 'ya', 'su', 'han'],
      right: ['ju', 'ju', 'bei', 'po', 'bei', 'bao', 'yuan', 'hui']
    },
    lateBuffs: {
      left: ['ya', 'shi', 'lang', 'fen', 'ji', 'ting', 'qing', 'zhen'],
      right: ['lei', 'yuan', 'zhong', 'pofang', 'lian', 'bei', 'bao', 'jin']
    }
  };

  /**
   * 道具（增益）全表 —— 唯一事实来源，22 种。
   *
   * 每条必须写清：side 侧别 / cat 类别（num 数值 / summon 召唤 / control 控制 / other 其他）
   * / fx 施放特效键 / sfx 音效键；可选项由 Battle.applyBuff 统一消费：
   *   freezeSeconds 停出怪、slowFieldSeconds+slowFieldPct 减速场、clearScreen 清屏、
   *   novaDamage 全场伤害、shieldSeconds 护盾、summon 外援 id、coins 结算铜钱。
   * 审计单测会遍历本表，逐个 apply 后断言状态必变，并校验 fx/sfx 都已被渲染与音频实现。
   *
   * 左侧「广度 / 控场 / 召唤」，右侧「深度 / 爆发 / 数值」。
   */
  var BUFFS = {
    // ---- 左：广度与控场 ----
    fen: { side: 'left', cat: 'num', glyph: '分', name: '裂帛', desc: '弹道 +1', color: '#8f2f26', max: 4, fx: 'buffBurst', sfx: 'buff' },
    ji: { side: 'left', cat: 'num', glyph: '疾', name: '疾风', desc: '射速 +14%', color: '#2f6f5e', max: 8, fx: 'buffBurst', sfx: 'buff' },
    su: { side: 'left', cat: 'num', glyph: '迅', name: '迅羽', desc: '弹速 +25%', color: '#3f6f8f', max: 3, fx: 'buffBurst', sfx: 'buff' },
    han: { side: 'left', cat: 'control', glyph: '寒', name: '寒墨', desc: '命中减速 18%', color: '#2f5f8f', max: 3, fx: 'slowField', sfx: 'slowfield' },
    zhen: { side: 'left', cat: 'control', glyph: '缓', name: '缓阵', desc: '减速场 6 秒（全场 35%）', color: '#4f7f8f', max: 2, fx: 'slowField', sfx: 'slowfield', slowFieldSeconds: 6, slowFieldPct: 0.35 },
    ting: { side: 'left', cat: 'control', glyph: '止', name: '止戈', desc: '停止出怪 4 秒', color: '#7a6a3a', max: 2, fx: 'freezeField', sfx: 'freeze', freezeSeconds: 4 },
    qing: { side: 'left', cat: 'control', glyph: '清', name: '清墨', desc: '清屏一次（小怪即死，精英/Boss 受 35%）', color: '#a5522c', max: 2, fx: 'clearWave', sfx: 'clear', clearScreen: true },
    dun: { side: 'left', cat: 'other', glyph: '盾', name: '墨盾', desc: '护盾 3.5 秒', color: '#7f9c74', max: 3, fx: 'shieldRing', sfx: 'shield', shieldSeconds: 3.5 },
    ya: { side: 'left', cat: 'summon', glyph: '鸦', name: '外援·墨鸦', desc: '墨鸦入场 8 秒：快射单发', color: '#4a4a52', max: 2, fx: 'summonRing', sfx: 'summon', summon: 'ya' },
    shi: { side: 'left', cat: 'summon', glyph: '狮', name: '外援·石狮', desc: '石狮入场 10 秒：慢速重击穿透 2', color: '#8a7a5c', max: 2, fx: 'summonRing', sfx: 'summon', summon: 'shi' },
    lang: { side: 'left', cat: 'summon', glyph: '狼', name: '外援·狼骑', desc: '狼骑入场 7 秒：三向散射暴击 45%', color: '#6b5f8a', max: 2, fx: 'summonRing', sfx: 'summon', summon: 'lang' },
    // ---- 右：深度与爆发 ----
    bei: { side: 'right', cat: 'num', glyph: '倍', name: '倍击', desc: '8 秒伤害 ×2', color: '#a86b1f', max: 3, fx: 'buffBurst', sfx: 'buff' },
    bao: { side: 'right', cat: 'num', glyph: '暴', name: '暴击', desc: '暴击率 +8%', color: '#9c3226', max: 8, fx: 'buffBurst', sfx: 'heavy' },
    zhong: { side: 'right', cat: 'num', glyph: '重', name: '重击', desc: '暴击倍率 +0.5', color: '#8f2f26', max: 3, fx: 'critRing', sfx: 'heavy' },
    po: { side: 'right', cat: 'num', glyph: '破', name: '破甲', desc: '穿透 +1', color: '#4a4a52', max: 4, fx: 'buffBurst', sfx: 'buff' },
    pofang: { side: 'right', cat: 'num', glyph: '防', name: '破防', desc: '对 Boss / 精英伤害 +20%', color: '#6b4a3a', max: 3, fx: 'buffBurst', sfx: 'heavy' },
    lian: { side: 'right', cat: 'num', glyph: '连', name: '连珠', desc: '射速 +10%、弹速 +10%', color: '#2f6f5e', max: 4, fx: 'buffBurst', sfx: 'buff' },
    ju: { side: 'right', cat: 'num', glyph: '聚', name: '聚气', desc: '伤害 +2', color: '#a5522c', max: 5, fx: 'buffBurst', sfx: 'buff' },
    yuan: { side: 'right', cat: 'num', glyph: '远', name: '远略', desc: '弹道 +1、暴击 +3%', color: '#5f7f8f', max: 3, fx: 'buffBurst', sfx: 'buff' },
    lei: { side: 'right', cat: 'control', glyph: '雷', name: '雷罚', desc: '全场雷击 25 伤害', color: '#7a8fa8', max: 3, fx: 'boltStrike', sfx: 'bolt', novaDamage: 25 },
    hui: { side: 'right', cat: 'other', glyph: '回', name: '回墨', desc: '立即护盾 1.5 秒', color: '#9fe8d8', max: 3, fx: 'shieldRing', sfx: 'shield', shieldSeconds: 1.5 },
    jin: { side: 'right', cat: 'other', glyph: '金', name: '金铢', desc: '本局结算铜钱 +15', color: '#e2b34a', max: 3, fx: 'coinBurst', sfx: 'coin', coins: 15 }
  };

  /** 外援（召唤物）：各自独立的射速 / 弹速 / 弹道 / 暴击 / 重击与外观 */
  var SUMMONS = {
    ya: {
      name: '墨鸦', glyph: '鸦', form: 'bird', color: '#4a4a52',
      duration: 8, interval: 0.22, bulletSpeed: 1180, bullets: 1, spread: 0,
      crit: 0.25, critMult: 2.0, dmgMul: 0.55, pierce: 0, moveSpeed: 1500
    },
    shi: {
      name: '石狮', glyph: '狮', form: 'lion', color: '#8a7a5c',
      duration: 10, interval: 0.85, bulletSpeed: 720, bullets: 2, spread: 22,
      crit: 0.10, critMult: 2.0, dmgMul: 2.6, pierce: 2, moveSpeed: 1050
    },
    lang: {
      name: '狼骑', glyph: '狼', form: 'wolf', color: '#6b5f8a',
      duration: 7, interval: 0.34, bulletSpeed: 1010, bullets: 3, spread: 26,
      crit: 0.45, critMult: 2.4, dmgMul: 0.85, pierce: 0, moveSpeed: 1600
    }
  };

  var BUFF_ORDER = [
    'fen', 'ji', 'su', 'han', 'zhen', 'ting', 'qing', 'dun', 'ya', 'shi', 'lang',
    'bei', 'bao', 'zhong', 'po', 'pofang', 'lian', 'ju', 'yuan', 'lei', 'hui', 'jin'
  ];

  /** 局外经济：铜钱 / 钻石 / 碎片三来源与会员加成 */
  var ECONOMY = {
    adCoins: 40,
    memberCoins: 30,
    memberCoinBonus: 0.4,
    dailyCoins: 60,
    dailyGems: 2,
    dailyShards: 3,
    shardReviveCost: 30,
    gemToCoins: 25,
    bossFirstGems: 3,
    winGems: 1,
    shardPerKills: 25
  };

  var ADS = {
    // 占位广告位：未配置真实 adUnitId 时走 Mock，并在界面上明确标注
    adUnitId: 'adunit-placeholder',
    adUnits: {
      revive: 'adunit-placeholder-revive',
      double: 'adunit-placeholder-double',
      grow: 'adunit-placeholder-grow'
    },
    placements: {
      revive: { label: '复活', reward: '清场 + 4 秒护盾' },
      double: { label: '开局双倍火力', reward: '本局前 60 秒伤害 ×2' },
      grow: { label: '成长补给', reward: '失败后看广告 +40 铜钱' }
    },
    mockDelay: 1000,
    rewardText: '看广告复活（每局 1 次）'
  };

  /** 第 wave 波小怪 HP（单调递增；引导章可被 Battle 覆盖为命中阶梯） */
  function waveHp(wave) {
    return WAVE.hpBase * Math.pow(WAVE.hpGrowth, Math.max(0, wave - 1));
  }

  /** 第 wave 波出怪间隔（单调递减，有下限） */
  function waveInterval(wave) {
    return Math.max(WAVE.spawnMin, WAVE.spawnBase * Math.pow(WAVE.spawnDecay, Math.max(0, wave - 1)));
  }

  /** 第 wave 波小怪基础速度（单调递增，有上限） */
  function waveSpeed(wave) {
    return Math.min(WAVE.speedMax, WAVE.speedBase + WAVE.speedPerWave * Math.max(0, wave - 1));
  }

  /** 第 index 只 Boss 的 HP */
  function bossHp(index) {
    return WAVE.bossHpBase * Math.pow(WAVE.bossHpGrowth, Math.max(0, index - 1));
  }

  /** 道具 HP：指数增长，越往后越难打出 */
  function propHp(wave) {
    var growth = PROP.hpGrowth || 1.5;
    return Math.min(PROP.hpMax, PROP.hpBase * Math.pow(growth, Math.max(0, wave - 1)));
  }

  /** 某一侧本局道具预算 */
  function propBudget(waves, endless) {
    if (endless) return PROP.endlessBudget;
    var n = Math.ceil(PROP.budgetBase + PROP.budgetPerWave * Math.max(0, (waves || 4) - 1));
    return Math.max(PROP.budgetMin, Math.min(PROP.budgetCap, n));
  }

  /** 道具刷新间隔曲线 */
  function propInterval(wave) {
    return Math.max(PROP.spawnEveryMin, PROP.spawnEvery - PROP.spawnDecayPerWave * Math.max(0, wave - 1));
  }

  /**
   * 第 wave 波的「压力指标」：每秒推进到防线的等效血量。
   * 仅用于测试/调试展示，不是模拟的一部分。
   */
  function pressure(wave) {
    return waveHp(wave) / waveInterval(wave);
  }

  /**
   * 章节 Boss 的真实机制（不是加血）：Boss 在场与否、打快打慢直接改变场面。
   *   aura   战鼓：Boss 在场时全场小怪提速，新出小怪额外加血；Boss 一倒光环立散
   *   summon 唤潮：Boss 周期性召唤随行小怪，Boss 不死召唤不停
   *   beam   墨罚射线：Boss 蓄力 0.9s 后射宽射线，命中压制英雄射速
   * 按章分组：1–7 章 aura（第 1 章数值恒等，仅教学皮）、8–14 章 summon、15–20 章 beam。
   */
  var BOSS_MECH = {
    aura: {
      id: 'aura', name: '战鼓', glyph: '鼓',
      desc: 'Boss 登场擂鼓：立即召来随行小怪；在场时小怪提速、加血并减伤。早期章节倍率较温和，用于教学「先打 Boss」。',
      counter: '优先集火 Boss，拖得越久小怪越难清。',
      // 全章基线（章节倍率见 Battle.bossMechScale）
      speed: 1.32, hp: 1.28, dr: 0.72, burst: 3
    },
    summon: {
      id: 'summon', name: '唤潮', glyph: '潮',
      desc: 'Boss 每 2.6 秒召唤 3 只随行小怪，Boss 不死召唤不停。',
      counter: '先杀 Boss 断召唤；清屏留给召唤最密的那一波。',
      interval: 2.6, count: 3, hpScale: 0.9, firstDelay: 0.4
    },
    beam: {
      id: 'beam', name: '墨罚射线', glyph: '罚',
      desc: 'Boss 每 2 秒蓄力 0.9 秒后射出宽射线，命中封印开火 1.4 秒并压制射速 2 秒。',
      counter: '看到红线就横移躲开，或用护盾顶过封印窗口。',
      interval: 2.0, warn: 0.9, suppress: 2.0, seal: 1.4, radius: 64, boltSpeed: 460
    }
  };

  /** 按章取 Boss 机制：前期战鼓、中期唤潮、后期射线 */
  function bossMechOf(chapter) {
    if (chapter <= 7) return 'aura';
    if (chapter <= 14) return 'summon';
    return 'beam';
  }

  return {
    BOSS_MECH: BOSS_MECH,
    bossMechOf: bossMechOf,
    BATTLE: BATTLE,
    WAVE: WAVE,
    MONSTER_TYPES: MONSTER_TYPES,
    PROP: PROP,
    BUFFS: BUFFS,
    BUFF_ORDER: BUFF_ORDER,
    SUMMONS: SUMMONS,
    ECONOMY: ECONOMY,
    ADS: ADS,
    waveHp: waveHp,
    waveInterval: waveInterval,
    waveSpeed: waveSpeed,
    bossHp: bossHp,
    propHp: propHp,
    propBudget: propBudget,
    propInterval: propInterval,
    pressure: pressure
  };
}));
