/**
 * 浏览器预览启动 + 自动化验证辅助。
 * 游戏本身不依赖这里；仅预览与截图脚本使用。
 */
(function () {
  'use strict';

  var canvas = document.getElementById('game');
  var adapter = new EmberWatch.WebAdapter(canvas);
  var app = new EmberWatch.App(adapter);
  app.start();

  window.__EMBER__ = { app: app, adapter: adapter, canvas: canvas };
  var C = window.EmberWatch.Config;

  function pickType(battle) {
    // 先补齐场上没有的种类，再按商店顺序补数量（和机器人策略一致）
    var counts = {};
    battle.board.items().forEach(function (entry) {
      counts[entry.item.type] = (counts[entry.item.type] || 0) + 1;
    });
    var best = null;
    var bestScore = 1e9;
    battle.shopTypes.forEach(function (type, index) {
      if (battle.buyBlockReason(type)) return;
      if (battle.coins < C.priceOf(type)) return;
      var score = (counts[type] || 0) * 10 + index;
      if (score < bestScore) {
        bestScore = score;
        best = type;
      }
    });
    return best;
  }

  /** 主动购买版自动操作：随时买/放/合（战斗中也能买），钱花不出去再开波 */
  function autoPlay(battle) {
    // 祭坛优先：第一次买直接放祭坛，拿 2 阶起步
    if (battle.state === 'prep' && battle.altarIndex >= 0 && !battle.altarUsed
      && battle.board.isEmpty(battle.altarIndex)) {
      var altarType = pickType(battle);
      if (altarType && battle.coins >= C.priceOf(altarType)) {
        battle.buy(altarType, battle.altarIndex);
      }
    }
    var cap = battle.boardCap();
    var acted = false;
    var guard = 0;
    while (guard < 12) {
      guard++;
      var items = battle.board.items();
      var pairs = battle.board.mergeablePairs();
      if (items.length >= cap) {
        if (pairs.length && battle.merge(pairs[0][0], pairs[0][1]).ok) {
          acted = true;
          continue;
        }
        // 棋盘满：只剩「买下即合成」一条路（同种 1 阶，新买的直接叠上去）
        if (battle.state === 'prep') break;
        var mergeType = null;
        for (var mt = 0; mt < battle.shopTypes.length; mt++) {
          var cand = battle.shopTypes[mt];
          if (battle.coins < C.priceOf(cand)) continue;
          if (battle.mergeTargetFor(cand) < 0) continue;
          mergeType = cand;
          break;
        }
        if (mergeType && battle.buy(mergeType, battle.mergeTargetFor(mergeType)).ok) {
          acted = true;
          continue;
        }
        break;
      }
      var type = pickType(battle);
      var cell = battle.firstEmptyCell();
      if (!type || cell < 0) break;
      if (!battle.buy(type, cell).ok) break;
      acted = true;
    }
    if (battle.state === 'prep') {
      battle._autoIdle = acted ? 0 : (battle._autoIdle || 0) + 1;
      var full = battle.board.items().length >= cap;
      if (full || battle._autoIdle > 1) {
        battle._autoIdle = 0;
        battle.startWave();
      }
      return;
    }
    if (battle.hornCooldown <= 0 && battle.enemies.length >= 4) battle.useHorn();
    // 金币优先留给买符印，其次才是补给（和机器人策略一致）
    if (battle.baseHp <= battle.maxHp * 0.55 && battle.supplyState('repair').ok) {
      battle.useSupply('repair');
    }
    if ((battle.enemies.length >= 5 || battle.boss()) && battle.supplyState('sprint').ok) {
      battle.useSupply('sprint');
    }
  }

  function clearIntro() {
    app.introCard = null;
    app.introQueue.length = 0;
  }

  window.__QA__ = {
    app: app,
    markAllSeen: function () {
      app.markAllSeen();
      clearIntro();
    },
    openLevels: function () {
      app.openLevels();
    },
    openLoadout: function (index) {
      app.openLoadout(index);
    },
    toggleLoadout: function (type) {
      app.addLoadout(type);
    },
    removeLoadout: function (type) {
      app.removeLoadout(type);
    },
    startLevel: function (levelIndex, loadout, seed) {
      app.startBattle(levelIndex, loadout, seed);
      return app.battle.getSummary();
    },
    /** 主动购买流程：选商店符印 → 点空格放下 → 开始波次 */
    selectShop: function (type) {
      app.shopType = type;
      app.advanceTutorial('select');
      return app.shopType;
    },
    placeAt: function (index) {
      app.onCellTap(index);
      return app.battle ? app.battle.board.at(index) : null;
    },
    startWave: function () {
      app.startWave();
      return app.battle ? app.battle.state : null;
    },
    sellAt: function (index) {
      app.selection = index;
      app.sellSelected();
      return app.battle ? app.battle.coins : null;
    },
    /** 撤销最近一次出售（准备阶段 5 秒窗口） */
    undoSell: function () {
      app.undoSell();
      return app.battle ? app.battle.canUndoSell() : false;
    },
    /** 战场补给：修补 / 疾风（第 1 波后金币消耗口） */
    useSupply: function (id) {
      app.useSupply(id);
      return app.battle ? app.battle.supplies[id] : null;
    },
    /** 战斗中展开/收起商店（取消购买限制后的核心入口） */
    toggleShop: function () {
      app.toggleShop();
      return { open: !!app.shopOpenUi, visible: app.shopVisible() };
    },
    /** 用商店买一枚：优先空格，没有空格就找同种 1 阶叠上去 */
    buyNow: function (type) {
      var battle = app.battle;
      if (!battle) return null;
      var cell = battle.firstEmptyCell();
      if (cell < 0) cell = battle.mergeTargetFor(type);
      if (cell < 0) return { ok: false, reason: 'noRoom' };
      var result = battle.buy(type, cell);
      app.consumeEvents();
      return result;
    },
    tutorialState: function () {
      return {
        active: app.tutorialActive(),
        step: app.tutorialCurrent(),
        seen: app.tutorialSeen,
        canStart: app.canStartWave()
      };
    },
    skipTutorial: function () {
      app.skipTutorial();
      return app.tutorialSeen;
    },
    /** mock 广告：返回剩余倒计时（0 表示已立即结算） */
    playAd: function (kind) {
      app.startAd(kind);
      return app.ad ? app.ad.remaining : 0;
    },
    adState: function () {
      return app.ad ? { kind: app.ad.kind, remaining: app.ad.remaining } : null;
    },
    finishAd: function () {
      app.finishAd();
      return app.battle ? app.battle.getSummary() : null;
    },
    monthCard: function () {
      app.monthCardAction();
      return app.monthCardStatus();
    },
    monthCardStatus: function () {
      return app.monthCardStatus();
    },
    dismissIntro: function () {
      app.dismissIntro();
    },
    clearIntro: clearIntro,
    resetPerf: function () {
      app.perf = null;
      return true;
    },
    autoplay: function (seconds) {
      var battle = app.battle;
      if (!battle) return null;
      clearIntro();
      var dt = 1 / 30;
      var elapsed = 0;
      var botTimer = 0;
      var tick = 0;
      while (!battle.isTerminal() && elapsed < seconds) {
        botTimer += dt;
        if (botTimer >= 0.35) {
          botTimer = 0;
          autoPlay(battle);
        }
        battle.update(dt);
        tick++;
        if (tick % 4 === 0) app.consumeEvents();
        elapsed += dt;
      }
      app.consumeEvents();
      app.time += elapsed;
      app.toast = null;
      if (battle.isTerminal() && app.screen === 'playing') app.finish();
      return battle.getSummary();
    },
    idle: function (seconds) {
      var battle = app.battle;
      if (!battle) return null;
      clearIntro();
      var dt = 1 / 30;
      var elapsed = 0;
      while (!battle.isTerminal() && elapsed < seconds) {
        // 准备阶段不自动开波：挂机脚本直接点开始，模拟“什么都不买就开打”
        if (battle.state === 'prep') battle.startWave();
        battle.update(dt);
        elapsed += dt;
      }
      app.consumeEvents();
      app.time += elapsed;
      app.toast = null;
      if (battle.isTerminal() && app.screen === 'playing') app.finish();
      return battle.getSummary();
    },
    /** 让守夜人原地停住一会儿，便于做合成/充能相关的确定性断言 */
    holdHero: function (seconds) {
      if (app.battle) app.battle.hero.holdTimer = Math.max(0.2, seconds || 3);
    },
    /** 在指定格摆同种同阶符印（可指定充能），用于合成规则截图 */
    seedPair: function (type, level, cells, charges) {
      var battle = app.battle;
      if (!battle) return;
      for (var i = 0; i < cells.length; i++) {
        battle.board.remove(cells[i]);
        var item = battle.board.createItem(type, level);
        item.charge = charges ? (charges[i] || 0) : 0;
        battle.board.place(cells[i], item);
      }
      battle.drainEvents();
    },
    /** 清空棋盘（用于验证没有符印时会失败） */
    bareBattle: function (seed) {
      app.startBattle(app.levelIndex, app.loadout, seed || 4242);
      clearIntro();
      app.battle.board.reset();
      app.battle.startWave();
      app.battle.drainEvents();
    },
    state: function () {
      var battle = app.battle;
      return {
        screen: app.screen,
        paused: app.paused,
        speed: app.speed,
        level: app.levelIndex + 1,
        levelName: battle ? battle.level.name : C.LEVELS[app.levelIndex].name,
        unlocked: app.unlocked,
        loadout: app.loadout.slice(),
        introCard: app.introCard ? app.introCard.type : null,
        seen: app.seenSigils.slice(),
        best: typeof app.totalBest === 'function' ? app.totalBest() : 0,
        levelBest: app.lastSummary
          ? app.lastSummary.score
          : (app.levelBestOf ? app.levelBestOf(C.LEVELS[app.levelIndex]) : 0),
        layout: battle ? battle.layout.id : null,
        layoutName: battle ? battle.layout.name : null,
        rule: battle && battle.level.rule ? battle.level.rule.id : null,
        ruleName: battle && battle.level.rule ? battle.level.rule.name : null,
        maxHp: battle ? battle.maxHp : null,
        enemyCount: battle ? battle.enemies.length : 0,
        shopTypes: battle ? battle.shopTypes.slice() : [],
        shopType: app.shopType,
        // v2.9：稀有度 / 护送 / 暴击 / 钉住（供浏览器端到端断言）
        rarity: battle ? battle.shopTypes.map(function (type) {
          var r = C.rarityOf(type);
          return r ? r.name + '·' + r.label : '';
        }) : [],
        escorts: battle && battle.escorts ? battle.escorts.length : 0,
        escortArrived: battle ? battle.escortArrived : 0,
        escortLost: battle ? battle.escortLost : 0,
        lanternLit: battle && battle.lanternLit ? battle.lanternLit() : false,
        lampShield: battle ? battle.lampShield : 0,
        finishHp: (battle && battle.level.rule && battle.level.rule.finishHp) || 0,
        crits: battle ? battle.crits : 0,
        pins: battle ? battle.pins : 0,
        tutorial: {
          active: app.tutorialActive(),
          step: app.tutorialCurrent() ? app.tutorialCurrent().id : null,
          seen: app.tutorialSeen,
          canStart: app.canStartWave()
        },
        ad: app.ad ? { kind: app.ad.kind, remaining: +app.ad.remaining.toFixed(2) } : null,
        adUses: battle ? battle.adUses : null,
        monthCard: app.monthCardStatus(),
        sold: battle ? battle.sold : 0,
        refunded: battle ? battle.refunded : 0,
        lastSell: battle && battle.lastSell
          ? { index: battle.lastSell.index, refund: battle.lastSell.refund } : null,
        supplies: battle ? {
          repair: battle.supplyState('repair'),
          sprint: battle.supplyState('sprint')
        } : null,
        supplyUses: battle ? battle.supplyUses : 0,
        interestEarned: battle ? battle.interestEarned : 0,
        coins: battle ? battle.coins : null,
        // v2.14：局外天赋（开始页 / 天赋页 / 战斗开局数值都读这一份）
        talents: app.talents,
        marks: app.marksAvailable ? app.marksAvailable() : 0,
        cleared: app.cleared ? app.cleared.length : 0,
        talentPower: battle ? battle.talentPower : 1,
        talentSpeed: battle ? battle.talentSpeed : 1,
        affixSpawns: battle ? battle.affixSpawns : 0,
        // v2.15：符印羁绊（携带页/战斗内都读这一份）
        synergies: battle ? battle.activeSynergies().map(function (def) { return def.id; })
          : C.synergyOf(app.loadout).map(function (def) { return def.id; }),
        toast: app.toast ? app.toast.text : null,
        baseHp: battle ? battle.baseHp : null,
        wave: battle ? battle.wave : null,
        totalWaves: battle ? battle.totalWaves : null,
        battleState: battle ? battle.state : null,
        prepRemaining: battle ? +battle.prepRemaining().toFixed(2) : 0,
        prepPaused: battle ? !!battle.prepPaused : false,
        levelCount: C.LEVELS.length,
        shopOpen: battle ? battle.shopOpen() : false,
        shopVisible: app.shopVisible ? app.shopVisible() : false,
        shopOpenUi: !!app.shopOpenUi,
        boardCap: battle ? battle.boardCap() : 0,
        typeLimit: battle ? battle.level.typeLimit : 0,
        liveBuys: battle ? battle.liveBuys : 0,
        mergeBuys: battle ? battle.mergeBuys : 0,
        altarIndex: battle ? battle.altarIndex : -1,
        altarUsed: battle ? !!battle.altarUsed : false,
        resistBlocked: battle ? Math.round(battle.resistBlocked) : 0,
        perks: battle && battle.level.rule ? (battle.level.rule.perks || []) : [],
        resist: battle && battle.level.rule ? (battle.level.rule.resist || {}) : {},
        shopClosed: battle ? !!battle.shopClosed : false,
        settleTimer: battle ? +battle.settleTimer.toFixed(2) : 0,
        spawnSides: battle ? battle.enemies.map(function (e) { return e.spawnSide; }) : [],
        spawnSideCount: battle ? battle.spawnSideCount : null,
        spawnClearance: battle ? battle.enemies.map(function (e) {
          var sx = e.spawnX === undefined ? e.x : e.spawnX;
          var sy = e.spawnY === undefined ? e.y : e.spawnY;
          return +(Math.max(Math.abs(sx), Math.abs(sy)) - battle.layout.leakRadius).toFixed(2);
        }) : [],
        enemies: battle ? battle.enemies.length : 0,
        tiers: battle ? battle.enemies.map(function (e) { return e.tier; }) : [],
        projectiles: battle ? battle.projectiles.length : 0,
        campfireHits: battle ? battle.campfireHits : 0,
        charges: battle ? battle.charges : 0,
        fires: battle ? battle.fires : 0,
        heroBuff: battle ? battle.heroBuffTimer : 0,
        frost: battle ? battle.frostTimer : 0,
        hero: battle ? {
          x: battle.hero.x, y: battle.hero.y, index: battle.hero.index,
          reaction: battle.hero.reaction, entries: battle.hero.entries
        } : null,
        items: battle ? battle.board.items().map(function (entry) {
          return {
            index: entry.index, type: entry.item.type, level: entry.item.level,
            charge: entry.item.charge || 0, need: C.SIGILS[entry.item.type].need
          };
        }) : [],
        summary: app.lastSummary
      };
    },
    /** 构造一个用于截图/录屏的高强度战斗场景（不改规则，只摆状态） */
    scenario: function () {
      app.markAllSeen();
      app.startBattle(5, ['spear', 'bow', 'flame', 'herb', 'haste', 'frost'], 987654321);
      var battle = app.battle;
      clearIntro();

      // 用「主动购买」摆出 5~7 枚符印（截图里能看到商店上限与价格）
      battle.coins = 90;
      var want = battle.shopTypes.concat(battle.shopTypes, battle.shopTypes);
      for (var wi = 0; wi < want.length; wi++) {
        if (wi >= battle.layout.placeable.length) break;
        if (battle.buyBlockReason(want[wi])) continue;
        battle.buy(want[wi], battle.layout.placeable[wi]);
      }

      battle.wave = 6;
      battle.waveCleared = 5;
      battle.waveTotal = 40;
      battle.state = 'fighting';
      battle.spawnQueue = [];
      battle.spawnInterval = 1.2;
      battle.coins = 42;
      battle.baseHp = 72;
      battle.kills = 58;
      battle.eliteKills = 7;
      battle.frostTimer = 2.6;
      battle.frostFactor = 0.4;
      battle.heroBuffTimer = 3.4;
      battle.heroBuffScale = 1.65;

      // 符印充能：一半满充待发、一半充能中（截图能看到进度条差异）
      battle.board.items().forEach(function (entry, i) {
        entry.item.charge = i % 2 === 0 ? C.SIGILS[entry.item.type].need : 1;
      });

      // 主角正在两格之间连续行走
      var path = battle.layout.patrol;
      var from = C.worldOf(path[0], battle.layout);
      var to = C.worldOf(path[1], battle.layout);
      battle.hero.index = path[0];
      battle.hero.pathPos = 0;
      battle.hero.x = from.x;
      battle.hero.y = from.y;
      battle.hero.prevX = from.x;
      battle.hero.prevY = from.y;
      battle.hero.to = to;
      battle.hero.moving = true;
      battle.hero.facing = 1;
      battle.hero.holdTimer = 0.1;

      // 怪物排成一条长队：还在森林里的、半路的、已经撞在结界上的
      var squad = [
        ['treant', 0.5, -4.3, 1],
        ['runner', -1.6, -3.5, 1],
        ['mite', 1.9, -3.1, 1],
        ['brute', -2.4, -2.2, 1],
        ['shaman', 2.2, -1.7, 1],
        ['spore', -1.3, -1.1, 1],
        ['runner', 1.7, -0.9, 1],
        ['mite', -0.5, -2.6, 1],
        ['brute', -1.62, 0.2, 1]
      ];
      battle.enemies = [];
      var spread = battle.layout.leakRadius / C.LEAK_RADIUS;
      squad.forEach(function (row) {
        var enemy = battle.spawnEnemy(row[0]);
        enemy.x = row[1] * spread;
        enemy.y = row[2] * spread;
        enemy.maxHp = Math.round(enemy.maxHp * row[3]);
        enemy.hp = Math.round(enemy.maxHp * 0.72);
        enemy.damage = Math.max(1, Math.round(enemy.damage * 0.4));
      });

      // 留一批待出场敌人，保证画面持续有战斗
      ['mite', 'runner', 'spore', 'mite', 'runner', 'mite', 'spore', 'brute',
        'mite', 'runner', 'mite', 'spore', 'runner', 'mite', 'spore', 'mite',
        'runner', 'mite', 'spore', 'mite'].forEach(function (type) {
        battle.spawnQueue.push(type);
      });

      battle.drainEvents();
      app.toast = null;
      return battle.getSummary();
    },
    /** 解锁全部关卡并写入最高分（用于关卡选择页截图） */
    unlockAll: function (bests) {
      app.unlocked = C.LEVELS.length - 1;
      try {
        window.localStorage.setItem('ember:progress', String(app.unlocked));
        (bests || []).forEach(function (score, index) {
          var level = C.LEVELS[index];
          if (!level) return;
          app.levelBest[level.id] = score;
          window.localStorage.setItem('ember:best:' + level.id, String(score));
        });
      } catch (error) { /* ignore */ }
    },
    resetProgress: function () {
      try { window.localStorage.clear(); } catch (error) { /* ignore */ }
      app.unlocked = 0;
      app.levelBest = {};
      app.seenSigils = [];
      app.screen = 'start';
      app.battle = null;
      clearIntro();
    }
  };
}());
