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
        items: battle ? battle.board.items().map(function (entry) {
          return { index: entry.index, type: entry.item.type, level: entry.item.level };
        }) : [],
        summary: app.lastSummary
      };
    },
    resetBest: function () {
      try { window.localStorage.removeItem('ember:best'); } catch (error) { /* ignore */ }
      app.best = 0;
    }
  };
}());
