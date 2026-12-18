/* Boss/精英技能 + 部分道具辅助（docs/reference/13、15） */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'), require('./rules.js'), require('./maps.js'));
  } else {
    root.BD = root.BD || {};
    root.BD.BossSkills = factory(root.BD.Config, root.BD.Rules, root.BD.Maps);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, R, Maps) {
  'use strict';

  var B = C.LAYOUT.board;

  function playerUnits(game) {
    var out = [];
    var CELLS = B.cols * B.rows;
    for (var i = 0; i < CELLS; i++) {
      var u = game.board[i];
      if (u && u.side === 'player' && u.type !== 'farm' && u.type !== 'shovel') out.push(u);
    }
    return out;
  }

  function tickStatuses(game, dt) {
    var CELLS = B.cols * B.rows;
    for (var i = 0; i < CELLS; i++) {
      var u = game.board[i];
      if (!u) continue;
      if (u.confusedT > 0) u.confusedT = Math.max(0, u.confusedT - dt);
      if (u.stunnedT > 0) u.stunnedT = Math.max(0, u.stunnedT - dt);
      if (u.sealedT > 0) u.sealedT = Math.max(0, u.sealedT - dt);
    }
    for (var e = 0; e < game.enemies.length; e++) {
      var en = game.enemies[e];
      if (en.buffT > 0) {
        en.buffT -= dt;
        if (en.buffT <= 0) {
          if (en._rallyHp) {
            en.maxHp = en._rallyHp;
            en.hp = Math.min(en.hp, en.maxHp);
            delete en._rallyHp;
          }
          if (en._rallySpd) {
            en.speed = en._rallySpd;
            delete en._rallySpd;
          }
        }
      }
    }
    if (game.buffs.fogT > 0) game.buffs.fogT = Math.max(0, game.buffs.fogT - dt);
  }

  function knockbackCreeps(game, steps) {
    for (var i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      if (e.owner !== 'enemy') continue;
      e.pathIndex = Math.max(0, (e.pathIndex || 0) - steps);
      var path = game.map.pathDown;
      var cell = path[e.pathIndex];
      if (cell) {
        var c = R.cellCenter(cell.col, cell.row);
        e.col = cell.col;
        e.row = cell.row;
        e.x = c.x;
        e.y = c.y;
      }
    }
  }

  function mineKillNearest(game) {
    var best = null, bestD = 1e9;
    var path = game.map.pathDown;
    if (!path || !path.length) return false;
    var end = path[path.length - 1];
    var ec = R.cellCenter(end.col, end.row);
    for (var i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      if (e.owner !== 'enemy') continue;
      var d = Math.hypot(e.x - ec.x, e.y - ec.y);
      if (d < bestD) { bestD = d; best = e; }
    }
    if (!best) return false;
    best.hp = 0;
    game.kills++;
    game.gold += best.bounty || 1;
    game.enemies = game.enemies.filter(function (x) { return x.hp > 0; });
    return true;
  }

  function levelTouchRandom(game, allowDown) {
    var units = playerUnits(game);
    if (!units.length) {
      game.hint = '没有可作用的单位';
      return false;
    }
    var u = game.rng.pick(units);
    var maxLv = R.maxLevelOf(u);
    if (allowDown && game.rng.chance(0.5)) {
      u.level = Math.max(1, u.level - 1);
      game.hint = '练兵符：降至' + u.level + '级';
    } else if (u.level < maxLv) {
      u.level += 1;
      game.hint = (allowDown ? '练兵符' : '神兵符') + '：升至' + u.level + '级';
    } else {
      game.hint = '该单位已满级';
      return false;
    }
    var st = R.unitStats(u, game.buffs);
    if (st) { u.hp = st.hp; u.maxHp = st.hp; }
    game._emit({ type: 'propLevel', typeName: u.type, level: u.level });
    return true;
  }

  function castBossSkill(game, boss) {
    var effect = boss.skillEffect;
    if (!effect) return;
    var units = playerUnits(game);
    game.hint = 'Boss·' + (boss.skillName || effect);

    if (effect === 'confuse' || effect === 'charm') {
      var n = Math.min(2, units.length);
      for (var i = 0; i < n; i++) game.rng.pick(units).confusedT = 4;
    } else if (effect === 'revive') {
      game._spawnOnPath('foot', boss.owner);
    } else if (effect === 'rally') {
      for (var r = 0; r < game.enemies.length; r++) {
        var en = game.enemies[r];
        if (en.owner !== boss.owner) continue;
        if (!en._rallyHp) {
          en._rallyHp = en.maxHp;
          en._rallySpd = en.speed;
        }
        en.maxHp = Math.round(en.maxHp * 1.4);
        en.hp = Math.round(en.hp * 1.4);
        en.speed *= 1.3;
        en.buffT = 6;
      }
    } else if (effect === 'demolish') {
      var empties = [];
      for (var row = 0; row < game.map.rows; row++) {
        for (var col = 0; col < game.map.cols; col++) {
          var ii = R.idx(col, row);
          if (Maps.isEmpty(game.map.codeAt(col, row)) && !(game.demolished && game.demolished[ii])) {
            empties.push({ col: col, row: row });
          }
        }
      }
      if (empties.length) {
        var cell = game.rng.pick(empties);
        if (!game.demolished) game.demolished = [];
        game.demolished[R.idx(cell.col, cell.row)] = true;
        game._emit({ type: 'demolish', col: cell.col, row: cell.row });
      }
    } else if (effect === 'rain') {
      game.buffs.atkMult = 0.7;
      game.buffs.atkT = 5;
    } else if (effect === 'summonCavalry') {
      game._spawnOnPath('raider', boss.owner);
      game._spawnOnPath('raider', boss.owner);
    } else if (effect === 'stun') {
      for (var s = 0; s < units.length; s++) {
        var near = units[s];
        var uc = R.cellCenter(near.col, near.row);
        if (Math.hypot(uc.x - boss.x, uc.y - boss.y) / B.cell <= 3) near.stunnedT = 3;
      }
    } else if (effect === 'fog') {
      game.buffs.fogT = 4;
    } else if (effect === 'seal') {
      if (!units.length) return;
      var best = units[0];
      for (var j = 1; j < units.length; j++) if (units[j].level > best.level) best = units[j];
      best.sealedT = 6;
    }
    game._emit({ type: 'bossSkill', name: boss.skillName, effect: effect });
  }

  function tickBossSkills(game, dt) {
    var every = (C.SPAWN && C.SPAWN.skillEvery) || 8;
    for (var i = 0; i < game.enemies.length; i++) {
      var e = game.enemies[i];
      if (!e.boss && !e.elite) continue;
      if (e.owner !== 'enemy') continue;
      e.skillCd = (e.skillCd || 0) - dt;
      if (e.skillCd > 0) continue;
      e.skillCd = every;
      // 降妖符：50% 失败并反噬（buffs.bossFail = {chance, reflect}）
      var bf = game.buffs.bossFail;
      if (bf && game.rng.chance(bf.chance || 0.5)) {
        var dmg = Math.max(1, Math.round(e.maxHp * (bf.reflect || 0.15)));
        e.hp -= dmg;
        game.hint = '降妖符：' + (e.skillName || '技能') + '失败！反噬' + dmg;
        game._emit({ type: 'bossFail', dmg: dmg, name: e.skillName });
        continue;
      }
      castBossSkill(game, e);
    }
    game.enemies = game.enemies.filter(function (x) { return x.hp > 0; });
  }

  return {
    tickStatuses: tickStatuses,
    tickBossSkills: tickBossSkills,
    knockbackCreeps: knockbackCreeps,
    mineKillNearest: mineKillNearest,
    levelTouchRandom: levelTouchRandom,
    castBossSkill: castBossSkill,
    playerUnits: playerUnits
  };
});
