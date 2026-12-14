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

  function autoPlay(battle) {
    if (battle.coins >= battle.buyCost()) {
      for (var i = 0; i < 9; i++) {
        if (battle.board.isEmpty(i)) {
          battle.buy(i);
          break;
        }
      }
    }
    var pairs = battle.board.mergeablePairs();
    if (pairs.length > 0) {
      var best = pairs[0];
      var bestLevel = -1;
      for (var j = 0; j < pairs.length; j++) {
        var item = battle.board.at(pairs[j][0]);
        if (item.level > bestLevel) {
          bestLevel = item.level;
          best = pairs[j];
        }
      }
      battle.merge(best[0], best[1]);
    }
    if (battle.hornCooldown <= 0 && battle.enemies.length >= 4) battle.useHorn();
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
        coins: battle ? battle.coins : null,
        baseHp: battle ? battle.baseHp : null,
        wave: battle ? battle.wave : null,
        totalWaves: battle ? battle.totalWaves : null,
        battleState: battle ? battle.state : null,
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
      battle.wave = 6;
      battle.waveCleared = 5;
      battle.waveTotal = 40;
      battle.state = 'fighting';
      battle.phaseTimer = 0;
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

      // 6 枚符印：部分满充待发，部分充能中（截图能看到进度条差异）
      var charges = { 0: 2, 2: 1, 6: 2, 8: 1, 1: 4, 3: 3 };
      battle.board.items().forEach(function (entry) {
        entry.item.charge = charges[entry.index] || 0;
      });

      // 主角在棋盘内圈两格之间行走，正好踩在 5 号格上
      battle.hero.index = 5;
      battle.hero.pathPos = 3;
      battle.hero.x = 1;
      battle.hero.y = -0.6;
      battle.hero.to = { x: 1, y: 0 };
      battle.hero.moving = true;
      battle.hero.facing = 1;
      battle.hero.pauseTimer = 0.12;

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
      squad.forEach(function (row) {
        var enemy = battle.spawnEnemy(row[0]);
        enemy.x = row[1];
        enemy.y = row[2];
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
