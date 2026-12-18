/*
 * 应用层：大厅 / 联机 / 战斗 / 暂停 / 结算
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./core/config.js'), require('./core/game.js'), require('./core/ai.js'),
      require('./core/meta.js'), require('./core/rules.js'),
      require('./render/art.js'), require('./render/fx.js'), require('./render/world.js'),
      require('./render/hud.js'), require('./audio.js'), require('./net/pvp.js'),
      require('./assets/loader.js')
    );
  } else {
    root.BD = root.BD || {};
    root.BD.App = factory(
      root.BD.Config, root.BD.Game, root.BD.Ai, root.BD.Meta, root.BD.Rules,
      root.BD.Art, root.BD.Fx, root.BD.World, root.BD.Hud, root.BD.Audio, root.BD.Pvp,
      root.BD.Assets
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (
  C, GameMod, AiMod, Meta, R, A, FxMod, WorldMod, HudMod, AudioMod, PvpMod, Assets
) {
  'use strict';

  var W = C.VIEW.w;
  var H = C.VIEW.h;
  var B = C.LAYOUT.board;

  function inRect(x, y, r) {
    return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }
  function inCircle(x, y, c) {
    if (!c) return false;
    var dx = x - c.cx, dy = y - c.cy;
    return dx * dx + dy * dy <= (c.r + 8) * (c.r + 8);
  }

  function createApp(platform, opts) {
    opts = opts || {};
    var ctx = platform.ctx;
    var fx = FxMod.create();
    var world = WorldMod.create();
    var hud = HudMod.create();
    var meta = Meta.load(platform.storage);
    var audio = AudioMod.create(platform, meta.sound !== false);
    var game = new GameMod.Game({ seed: opts.seed, mode: 'solo' });
    var ai = AiMod.create(game);
    var pvp = null;
    var snapAcc = 0;

    var screen = 'lobby';
    var view = { scale: 1, offX: 0, offY: 0 };
    var selectedTray = -1;
    var drag = null;
    var hit = {};
    var lobbyMsg = '';
    var joinCode = '';
    var time = 0;
    var lastFrame = 0;

    var lobbyRects = {
      solo: { x: 120, y: 430, w: 400, h: 72 },
      endless: { x: 120, y: 520, w: 400, h: 64 },
      pvpCreate: { x: 120, y: 600, w: 400, h: 64 },
      pvpJoin: { x: 120, y: 680, w: 190, h: 64 },
      pvpMatch: { x: 330, y: 680, w: 190, h: 64 },
      adStamina: { x: 120, y: 770, w: 400, h: 56 },
      sound: { x: 120, y: 845, w: 400, h: 52 }
    };
    var pauseRects = {
      resume: { x: 150, y: 560, w: 340, h: 80 },
      home: { x: 150, y: 660, w: 340, h: 72 }
    };
    var resultRects = {
      again: { x: 110, y: 900, w: 200, h: 78 },
      home: { x: 330, y: 900, w: 200, h: 78 }
    };

    function resize() {
      var W = C.VIEW.w, H = C.VIEW.h;
      var vw = platform.viewW, vh = platform.viewH;
      // 对齐参考 fixedwidth：优先铺满宽度，竖直可略裁切/留边
      var s = vw / W;
      if (H * s > vh) s = Math.min(s, vh / H);
      view.scale = s;
      view.offX = (vw - W * s) / 2;
      view.offY = Math.max(0, (vh - H * s) / 2);
    }
    resize();
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', resize);
    }

    Assets.loadManifest();

    function toDesign(x, y) {
      return {
        x: (x - view.offX) / view.scale,
        y: (y - view.offY) / view.scale
      };
    }

    function setScreen(s) {
      screen = s;
      if (s === 'battle') game.hint = null;
    }

    function ensurePvp() {
      if (pvp) return pvp;
      pvp = PvpMod.create({ key: 'bd_' + Math.floor(Math.random() * 1e6) });
      pvp.handlers.onStatus = function (st) { lobbyMsg = st; };
      pvp.handlers.onPaired = function () {
        lobbyMsg = '配对成功，开战';
        startBattle('pvp');
      };
      pvp.handlers.onOp = function (d) {
        if (!d || !game) return;
        if (d.k === 'spawn') game.applyRemoteSpawn(d);
        if (d.k === 'mirror') game.applyRemoteMirror(d.units || []);
      };
      pvp.handlers.onPeerLeft = function () {
        game.hint = '对手离开';
        if (screen === 'battle') setScreen('result');
      };
      pvp.connect();
      return pvp;
    }

    function startBattle(mode) {
      Meta.recoverStamina(meta);
      Meta.syncRank(meta);
      if (!Meta.canStart(meta)) {
        lobbyMsg = '体力不足，请看广告回复';
        return;
      }
      Meta.spendStart(meta);
      Meta.save(platform.storage, meta);
      game.mapId = meta.mapId || C.LAYOUT.mapId || 'julu';
      game.restart(undefined, mode || 'solo');
      ai = AiMod.create(game);
      selectedTray = -1;
      snapAcc = 0;
      setScreen('battle');
      audio.click();
    }

    function finishIfNeeded() {
      if (game.phase === 'result' && screen === 'battle') {
        Meta.applyResult(meta, game.won, game.score, {
          staminaBonus: game.staminaBonus || 0
        });
        Meta.save(platform.storage, meta);
        if (game.won) audio.win(); else audio.lose();
        setScreen('result');
      }
    }

    function boardCellAt(dx, dy) {
      var col = Math.floor((dx - B.x) / B.cell);
      var row = Math.floor((dy - B.y) / B.cell);
      if (col < 0 || col >= B.cols || row < 0 || row >= B.rows) return null;
      return { col: col, row: row };
    }

    function trayIndexAt(dx, dy) {
      var T = C.LAYOUT.tray;
      if (dy < T.y || dy > T.y + T.h) return -1;
      for (var i = 0; i < T.count; i++) {
        var x = T.x + i * (T.slot + T.gap);
        if (dx >= x && dx <= x + T.slot) return i;
      }
      return -1;
    }

    function consumeEvents() {
      var evs = game.events.splice(0, game.events.length);
      for (var i = 0; i < evs.length; i++) {
        var ev = evs[i];
        if (ev.type === 'merge') { audio.merge(); fx.burst(B.x + ev.col * B.cell + 32, B.y + ev.row * B.cell + 32, '#c4a35a'); }
        if (ev.type === 'recruit') audio.recruit();
        if (ev.type === 'hit') {
          audio.hit();
          if (ev.world) fx.damage(ev.x, ev.y, ev.dmg);
          else fx.damage(B.x + (ev.x || 0) * B.cell + 32, B.y + (ev.y || 0) * B.cell + 32, ev.dmg);
        }
        if (ev.type === 'kill') fx.burst(W / 2, H / 2, '#a8342a');
      }
    }

    function step(dt) {
      time += dt;
      if (screen === 'battle') {
        game.tick(dt);
        if (game.mode === 'solo') ai.tick(dt); // endless/pvp 不跑 AICtr
        if (game.mode === 'pvp' && pvp && pvp.state.roomReady) {
          snapAcc += dt * 1000;
          if (snapAcc >= C.PVP.snapshotMs) {
            snapAcc = 0;
            pvp.sendMirror(game.exportHalfSnapshot('player'));
          }
        }
        fx.tick(dt);
        consumeEvents();
        finishIfNeeded();
        if (game.hint && time % 3 < dt) game.hint = null;
      }
    }

    function renderLobby() {
      A.paperBg(ctx, W, H);
      ctx.fillStyle = A.P.ink;
      ctx.font = 'bold 52px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText('烽火对垒', W / 2, 180);
      ctx.font = '20px "Songti SC", serif';
      ctx.fillStyle = '#5a4030';
      ctx.fillText('守塔对战：各自守沿道 · 先失守者负', W / 2, 240);
      ctx.fillText('体力 ' + meta.stamina + '/' + meta.staminaMax + ' · ' + meta.rankName + ' · 星' + meta.rankStars, W / 2, 290);
      ctx.fillText('地图 ' + (meta.mapName || '巨鹿') + ' · 最高分 ' + meta.bestScore + ' · 币' + meta.coins, W / 2, 330);

      A.sealBtn(ctx, lobbyRects.solo.x, lobbyRects.solo.y, lobbyRects.solo.w, lobbyRects.solo.h, '人机对战', true);
      A.sealBtn(ctx, lobbyRects.endless.x, lobbyRects.endless.y, lobbyRects.endless.w, lobbyRects.endless.h, '无尽模式', false);
      A.sealBtn(ctx, lobbyRects.pvpCreate.x, lobbyRects.pvpCreate.y, lobbyRects.pvpCreate.w, lobbyRects.pvpCreate.h, '联机·创建房间', false);
      A.sealBtn(ctx, lobbyRects.pvpJoin.x, lobbyRects.pvpJoin.y, lobbyRects.pvpJoin.w, lobbyRects.pvpJoin.h, '加入', false);
      A.sealBtn(ctx, lobbyRects.pvpMatch.x, lobbyRects.pvpMatch.y, lobbyRects.pvpMatch.w, lobbyRects.pvpMatch.h, '速配', false);
      A.sealBtn(ctx, lobbyRects.adStamina.x, lobbyRects.adStamina.y, lobbyRects.adStamina.w, lobbyRects.adStamina.h, '看广告 +5 体力', false);
      A.sealBtn(ctx, lobbyRects.sound.x, lobbyRects.sound.y, lobbyRects.sound.w, lobbyRects.sound.h, meta.sound ? '音效：开' : '音效：关', false);

      if (lobbyMsg) {
        ctx.fillStyle = A.P.cinnabar;
        ctx.font = '18px "Songti SC", serif';
        ctx.fillText(lobbyMsg, W / 2, 900);
      }
      if (pvp && pvp.state.roomCode) {
        ctx.fillStyle = A.P.sky;
        ctx.fillText('房间号 ' + pvp.state.roomCode, W / 2, 940);
      }
      ctx.fillStyle = '#8a7040';
      ctx.font = '14px sans-serif';
      ctx.fillText('build ' + C.BUILD, W / 2, 1240);
    }

    function renderBattle() {
      A.paperBg(ctx, W, H);
      world.draw(ctx, game);
      hit = hud.draw(ctx, game, meta, {
        selectedTray: selectedTray,
        roomCode: pvp && pvp.state.roomCode
      }) || {};
      fx.draw(ctx);
      if (drag && drag.piece) {
        var def = C.UNITS[drag.piece.type];
        A.glyphTile(ctx, drag.x - 30, drag.y - 30, 60, def.glyph, def.accent, drag.piece.level);
      }
    }

    function renderPause() {
      renderBattle();
      ctx.fillStyle = 'rgba(20,12,8,0.55)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#f5ead2';
      ctx.font = 'bold 40px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText('暂停', W / 2, 400);
      A.sealBtn(ctx, pauseRects.resume.x, pauseRects.resume.y, pauseRects.resume.w, pauseRects.resume.h, '继续', true);
      A.sealBtn(ctx, pauseRects.home.x, pauseRects.home.y, pauseRects.home.w, pauseRects.home.h, '回大厅', false);
    }

    function renderResult() {
      A.paperBg(ctx, W, H);
      ctx.fillStyle = game.won ? A.P.moss : A.P.cinnabar;
      ctx.font = 'bold 48px "Songti SC", serif';
      ctx.textAlign = 'center';
      ctx.fillText(game.won ? '胜' : '败', W / 2, 280);
      ctx.fillStyle = A.P.ink;
      ctx.font = '24px "Songti SC", serif';
      ctx.fillText('评分 ' + (game.rating || '-') + ' · 分数 ' + (game.score || 0), W / 2, 360);
      ctx.fillText('波次 ' + game.wavesCleared + ' · 击破 ' + game.kills, W / 2, 420);
      A.sealBtn(ctx, resultRects.again.x, resultRects.again.y, resultRects.again.w, resultRects.again.h, '再来', true);
      A.sealBtn(ctx, resultRects.home.x, resultRects.home.y, resultRects.home.w, resultRects.home.h, '大厅', false);
    }

    function render() {
      var dpr = platform.dpr || 1;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, platform.viewW, platform.viewH);
      ctx.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.offX, dpr * view.offY);
      if (screen === 'lobby') renderLobby();
      else if (screen === 'battle') renderBattle();
      else if (screen === 'pause') renderPause();
      else if (screen === 'result') renderResult();
    }

    function onDown(x, y, count) {
      if (count >= 2 && screen === 'battle') { setScreen('pause'); return; }
      var p = toDesign(x, y);
      if (screen === 'lobby') {
        if (inRect(p.x, p.y, lobbyRects.solo)) startBattle('solo');
        else if (inRect(p.x, p.y, lobbyRects.endless)) startBattle('endless');
        else if (inRect(p.x, p.y, lobbyRects.pvpCreate)) {
          ensurePvp();
          pvp.createRoom();
          lobbyMsg = '已创建，等待加入…';
        } else if (inRect(p.x, p.y, lobbyRects.pvpJoin)) {
          ensurePvp();
          var code = joinCode;
          if (typeof prompt === 'function') code = prompt('输入房间号', joinCode || '') || '';
          joinCode = code;
          if (code) pvp.joinRoom(code);
        } else if (inRect(p.x, p.y, lobbyRects.pvpMatch)) {
          ensurePvp();
          pvp.quickMatch();
        } else if (inRect(p.x, p.y, lobbyRects.adStamina)) {
          Meta.watchAdForStamina(platform, meta, function (ok) {
            lobbyMsg = ok ? '体力已回复' : '广告未完成';
            Meta.save(platform.storage, meta);
          });
        } else if (inRect(p.x, p.y, lobbyRects.sound)) {
          meta.sound = !meta.sound;
          audio.setEnabled(meta.sound);
          Meta.save(platform.storage, meta);
        }
        return;
      }
      if (screen === 'pause') {
        if (inRect(p.x, p.y, pauseRects.resume)) setScreen('battle');
        else if (inRect(p.x, p.y, pauseRects.home)) {
          if (pvp) pvp.leave();
          setScreen('lobby');
        }
        return;
      }
      if (screen === 'result') {
        if (inRect(p.x, p.y, resultRects.again)) startBattle(game.mode);
        else if (inRect(p.x, p.y, resultRects.home)) setScreen('lobby');
        return;
      }
      if (screen !== 'battle') return;

      if (hit.recruit && inRect(p.x, p.y, hit.recruit)) {
        if (game.recruit('player')) audio.recruit();
        return;
      }
      if (hit.prop0 && inCircle(p.x, p.y, hit.prop0)) { game.useProp(hit.prop0.key); return; }
      if (hit.prop1 && inCircle(p.x, p.y, hit.prop1)) { game.useProp(hit.prop1.key); return; }
      if (hit.pause && inCircle(p.x, p.y, hit.pause)) { setScreen('pause'); return; }

      var ti = trayIndexAt(p.x, p.y);
      if (ti >= 0 && game.tray[ti]) {
        selectedTray = ti;
        drag = { fromTray: ti, piece: game.tray[ti], x: p.x, y: p.y };
        return;
      }
      var cell = boardCellAt(p.x, p.y);
      if (cell && game.board[R.idx(cell.col, cell.row)]) {
        drag = { fromCell: cell, piece: game.board[R.idx(cell.col, cell.row)], x: p.x, y: p.y };
      }
    }

    function onMove(x, y) {
      if (!drag) return;
      var p = toDesign(x, y);
      drag.x = p.x; drag.y = p.y;
    }

    function onUp(x, y) {
      if (!drag) return;
      var p = toDesign(x, y);
      var cell = boardCellAt(p.x, p.y);
      var ti = trayIndexAt(p.x, p.y);
      var camp = C.LAYOUT.tray.camp;
      var onCamp = camp && p.x >= camp.x && p.x <= camp.x + camp.w
        && p.y >= C.LAYOUT.tray.y && p.y <= C.LAYOUT.tray.y + C.LAYOUT.tray.h;

      if (drag.fromTray != null) {
        if (cell) {
          game.deploy(drag.fromTray, cell.col, cell.row, 'player');
        } else if (ti >= 0) {
          game.mergeTray(drag.fromTray, ti, 'player');
        } else if (onCamp) {
          // 征召栏拖到营 = 丢弃（少量退款）
          var piece = game.tray[drag.fromTray];
          if (piece) {
            game.tray[drag.fromTray] = null;
            game.gold += 1;
            game._emit({ type: 'sell', refund: 1, side: 'player' });
          }
        }
        selectedTray = -1;
      } else if (drag.fromCell) {
        if (cell) {
          game.moveUnit(drag.fromCell.col, drag.fromCell.row, cell.col, cell.row, 'player');
        } else if (ti >= 0) {
          // 棋盘 → 征召栏
          game.recallToTray(drag.fromCell.col, drag.fromCell.row, 'player');
        } else if (onCamp) {
          game.sellUnit(drag.fromCell.col, drag.fromCell.row, 'player');
        }
      }
      drag = null;
    }

    platform.onPointer({
      start: function (pt) { onDown(pt.x, pt.y, pt.count || 1); },
      move: function (pt) { onMove(pt.x, pt.y); },
      end: function (pt) { onUp(pt.x, pt.y); }
    });

    function frame(ts) {
      if (!lastFrame) lastFrame = ts || platform.now() * 1000;
      var now = ts || platform.now() * 1000;
      var dt = Math.min(0.05, (now - lastFrame) / 1000);
      lastFrame = now;
      step(dt);
      render();
      platform.raf(frame);
    }
    platform.raf(frame);

    return {
      game: game,
      meta: meta,
      get screen() { return screen; },
      setScreen: setScreen,
      step: step,
      render: render,
      onDown: onDown,
      onMove: onMove,
      onUp: onUp,
      startBattle: startBattle,
      pvp: function () { return pvp; }
    };
  }

  return { create: createApp };
});
