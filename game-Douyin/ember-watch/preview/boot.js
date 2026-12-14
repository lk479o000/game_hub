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

  window.__QA__ = {
    app: app,
    startBattle: function (seed) {
      app.startBattle(seed);
    },
    autoplay: function (seconds) {
      var battle = app.battle;
      if (!battle) return null;
      var dt = 1 / 30;
      var elapsed = 0;
      var botTimer = 0;
      while (!battle.isTerminal() && elapsed < seconds) {
        botTimer += dt;
        if (botTimer >= 0.35) {
          botTimer = 0;
          autoPlay(battle);
        }
        battle.update(dt);
        battle.drainEvents();
        elapsed += dt;
      }
      app.time += elapsed;
      app.toast = null;
      if (battle.isTerminal() && app.screen === 'playing') app.finish();
      return battle.getSummary();
    },
    idle: function (seconds) {
      var battle = app.battle;
      if (!battle) return null;
      var dt = 1 / 30;
      var elapsed = 0;
      while (!battle.isTerminal() && elapsed < seconds) {
        battle.update(dt);
        battle.drainEvents();
        elapsed += dt;
      }
      app.time += elapsed;
      app.toast = null;
      if (battle.isTerminal() && app.screen === 'playing') app.finish();
      return battle.getSummary();
    },
    seedPair: function (type, level, cells) {
      var battle = app.battle;
      if (!battle) return;
      for (var i = 0; i < cells.length; i++) {
        battle.board.remove(cells[i]);
        battle.board.place(cells[i], battle.board.createItem(type, level));
      }
    },
    state: function () {
      var battle = app.battle;
      return {
        screen: app.screen,
        paused: app.paused,
        speed: app.speed,
        best: app.best,
        coins: battle ? battle.coins : null,
        baseHp: battle ? battle.baseHp : null,
        wave: battle ? battle.wave : null,
        battleState: battle ? battle.state : null,
        enemies: battle ? battle.enemies.length : 0,
        tiers: battle ? battle.enemies.map(function (e) { return e.tier; }) : [],
        projectiles: battle ? battle.projectiles.length : 0,
        campfireHits: battle ? battle.campfireHits : 0,
        hero: battle ? {
          x: battle.hero.x, y: battle.hero.y, index: battle.hero.index,
          reaction: battle.hero.reaction, entries: battle.hero.entries
        } : null,
        items: battle ? battle.board.items().map(function (entry) {
          return { index: entry.index, type: entry.item.type, level: entry.item.level };
        }) : [],
        summary: app.lastSummary
      };
    },
    /** 构造一个用于截图/录屏的高强度战斗场景（不改规则，只摆状态） */
    scenario: function () {
      app.startBattle(987654321);
      var battle = app.battle;
      battle.wave = 6;
      battle.waveCleared = 5;
      battle.waveTotal = 60;
      battle.state = 'fighting';
      battle.phaseTimer = 0;
      battle.spawnQueue = [];
      battle.spawnInterval = 1.2;
      battle.coins = 140;
      battle.baseHp = 100;
      battle.kills = 41;
      battle.eliteKills = 5;

      var setup = [
        [0, 'spear', 3], [1, 'bow', 3], [2, 'flame', 3],
        [3, 'spear', 2], [5, 'bow', 2], [6, 'flame', 2],
        [7, 'herb', 2], [8, 'herb', 1]
      ];
      setup.forEach(function (row) {
        var item = battle.board.createItem(row[1], row[2]);
        item.cd = 0.08 + Math.random() * 0.25;
        battle.board.place(row[0], item);
      });

      // 场上摆出三档怪物：首领 + 精英 + 普通，部分已在冲撞、部分还在赶路
      var squad = [
        ['treant', 0, -1.66, 6],
        ['brute', 1.62, 0.3, 4],
        ['brute', -2.1, -1.25, 4],
        ['shaman', 0, 1.79, 4],
        ['runner', -1.62, 1.05, 3],
        ['runner', 2.35, -1.95, 3],
        ['mite', -2.25, 2.1, 3],
        ['spore', 0.85, -2.65, 3],
        ['mite', 2.2, 2.3, 3]
      ];
      battle.enemies = [];
      squad.forEach(function (row) {
        var enemy = battle.spawnEnemy(row[0]);
        enemy.x = row[1];
        enemy.y = row[2];
        enemy.maxHp = Math.round(enemy.maxHp * row[3]);
        enemy.hp = enemy.maxHp;
        // 展示场景把冲撞伤害减半，保证 10 秒录屏里篝火不会被推平
        enemy.damage = Math.max(1, Math.round(enemy.damage * 0.5));
      });

      // 留一批待出场敌人，保证画面持续有战斗、不会提前结算
      var queue = [
        'mite', 'runner', 'spore', 'mite', 'runner', 'mite', 'spore', 'mite',
        'runner', 'mite', 'spore', 'mite', 'runner', 'spore', 'mite', 'runner',
        'mite', 'spore', 'mite', 'runner', 'mite', 'spore', 'runner', 'mite',
        'spore', 'mite', 'runner', 'mite', 'spore', 'mite'
      ];
      queue.forEach(function (type) { battle.spawnQueue.push(type); });

      battle.drainEvents();
      app.toast = { text: '第 6 波 · 首领来袭', tone: 'info', life: 2.4 };
      return battle.getSummary();
    },
    resetBest: function () {
      try { window.localStorage.removeItem('ember:best'); } catch (error) { /* ignore */ }
      app.best = 0;
    }
  };
}());
