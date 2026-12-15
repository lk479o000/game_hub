/*
 * 应用层：界面流（标题/引导/战斗/暂停/结算）、触控、主循环、事件消费
 * 只依赖 platform 抽象，抖音小游戏与浏览器共用。
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./core/config.js'), require('./core/game.js'), require('./core/records.js'),
      require('./render/art.js'), require('./render/fx.js'), require('./render/world.js'),
      require('./render/hud.js'), require('./audio.js'), require('./core/rng.js')
    );
  } else {
    root.BMD = root.BMD || {};
    root.BMD.App = factory(root.BMD.Config, root.BMD.Game, root.BMD.Records, root.BMD.Art,
      root.BMD.Fx, root.BMD.World, root.BMD.Hud, root.BMD.Audio, root.BMD.Rng);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C, GameMod, Records, A, FxMod, WorldMod, HudMod, AudioMod, Rng) {
  'use strict';

  var P = A.P;
  var W = C.VIEW.w;
  var H = C.VIEW.h;

  function inRect(x, y, r) {
    return r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  }
  function inCircle(x, y, c) {
    if (!c) return false;
    var dx = x - c.cx, dy = y - c.cy;
    return dx * dx + dy * dy <= (c.r + 6) * (c.r + 6);
  }

  function createApp(platform, opts) {
    opts = opts || {};
    var ctx = platform.ctx;
    var fx = FxMod.create();
    var world = WorldMod.create();
    var hud = HudMod.create();
    var records = Records.load(platform.storage);
    var audio = AudioMod.create(platform, records.sound !== false);
    var game = new GameMod.Game({ seed: opts.seed });

    var screen = 'title';
    var view = { scale: 1, offX: 0, offY: 0 };
    var drag = null;
    var selectedTray = -1;
    // 点选换位：第一次点棋盘上的棋子 → 高亮并显示射程；第二次点另一枚 → 互换
    var selectedUnit = null;
    var touch = {};
    var result = null;
    var tutorial = { step: 0, timer: 0 };
    var guidePage = 0;
    var lastHint = '';
    var hintTimer = 0;
    var time = 0;
    var lastFrame = 0;
    var acc = 0;

    // 静态按钮热区（与绘制坐标保持一致，提前定义好以便首帧即可点击）
    var titleRects = {
      start: { x: 210, y: 620, w: 300, h: 96 },
      guide: { x: 210, y: 736, w: 300, h: 76 },
      sound: { x: 210, y: 832, w: 300, h: 64 }
    };
    var guideRects = {
      prev: { x: 80, y: 900, w: 120, h: 64 },
      back: { x: 210, y: 900, w: 130, h: 64 },
      next: { x: 360, y: 900, w: 280, h: 64 }
    };
    var pauseRects = {
      resume: { x: 190, y: 486, w: 340, h: 80 },
      restart: { x: 190, y: 582, w: 340, h: 76 },
      sound: { x: 190, y: 674, w: 340, h: 68 },
      home: { x: 190, y: 758, w: 340, h: 68 }
    };
    var resultRects = {
      again: { x: 150, y: 780, w: 200, h: 78 },
      home: { x: 372, y: 780, w: 200, h: 78 },
      revive: null
    };

    // ---------- 缩放 ----------
    function resize() {
      var vw = platform.viewW, vh = platform.viewH;
      var s = Math.min(vw / W, vh / H);
      view.scale = s;
      view.offX = (vw - W * s) / 2;
      view.offY = (vh - H * s) / 2;
    }
    resize();

    // 窗口尺寸变化必须重算缩放与偏移：横竖屏切换、浏览器地址栏收起、平板分屏、抖音窗口变化。
    // 之前只在 create 时算一次，热区会停在旧尺寸上（E2E 的四尺寸自检就是这么抓到的）。
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('resize', function () { resize(); });
      window.addEventListener('orientationchange', function () { resize(); });
    }
    if (typeof tt !== 'undefined' && tt.onWindowResize) {
      try { tt.onWindowResize(function () { resize(); }); } catch (e) { /* 旧版本基础库忽略 */ }
    }

    function toDesign(x, y) {
      return { x: (x - view.offX) / view.scale, y: (y - view.offY) / view.scale };
    }

    // ---------- 事件消费 ----------
    function toast(msg) {
      lastHint = msg;
      hintTimer = 1.5;
      game.hint = { text: msg, t: 1.5 };
    }

    function consumeEvents() {
      var evs = game.events;
      game.events = [];
      for (var i = 0; i < evs.length; i++) {
        var ev = evs[i];
        switch (ev.type) {
          case 'place':
            audio.play('place');
            world.addRipple(WorldMod.cellRect(ev.lane, ev.col).x + 45, WorldMod.cellRect(ev.lane, ev.col).y + 45, 'rgba(63,111,90,0.5)', 40);
            break;
          case 'swap':
            // 换位反馈：两格涟漪 + 一道双向笔触 + 「换位」浮字，拖拽与点选都走这里
            audio.play('place');
            var sa = WorldMod.cellRect(ev.a.lane, ev.a.col);
            var sb = WorldMod.cellRect(ev.b.lane, ev.b.col);
            world.addSwap(ev.a, ev.b);
            fx.ring(sa.x + sa.w / 2, sa.y + sa.h / 2, 'rgba(63,111,90,0.75)', 40, 4);
            fx.ring(sb.x + sb.w / 2, sb.y + sb.h / 2, 'rgba(63,111,90,0.75)', 40, 4);
            fx.popText((sa.x + sb.x + sa.w) / 2, (sa.y + sb.y) / 2 + 34, '换位', '#3f6f5a', 16);
            break;
          case 'support':
            // 刘备·仁德：绿色光环 + 回血数字
            fx.ring(ev.x, ev.y, 'rgba(63,111,90,0.8)', (ev.radius || 2) * C.LAYOUT.board.cell, 4);
            fx.popText(ev.x, ev.y - 26, '+' + ev.heal, '#3f6f5a', 18);
            break;
          case 'summonAlly':
            audio.play('tap');
            fx.inkBurst(ev.x, ev.y, 10, 'rgba(47,79,122,0.7)', 90);
            fx.popText(ev.x, ev.y - 20, '召', '#2f4f7a', 20);
            break;
          case 'unitGone':
            fx.inkBurst(ev.x, ev.y, 4, 'rgba(47,79,122,0.5)', 50);
            break;
          case 'heal':
            fx.ring(ev.x, ev.y, 'rgba(63,111,90,0.7)', 54, 3);
            fx.popText(ev.x, ev.y - 30, '+' + ev.amount, '#3f6f4a', 14);
            break;
          case 'merge':
            var r1 = WorldMod.cellRect(ev.lane, ev.col);
            var mcx = r1.x + 45, mcy = r1.y + 45;
            var mrar = C.RARITY[ev.rarity || 0];
            var mtier = C.LEVELS.names[ev.level - 1];
            // 4/5 阶用名将音色 + 闪白 + 震屏，把「都伯 → 校尉」做成一次大事件；
            // 1~3 阶保持轻量，否则一局 11 次合成会吵。
            audio.play(ev.level >= 4 ? 'hero' : 'merge');
            fx.ring(mcx, mcy, mrar.glow, 40 + ev.level * 9, ev.level >= 4 ? 6 : 4);
            fx.goldBurst(mcx, mcy, 8 + ev.level * 3);
            fx.popText(mcx, r1.y + 10, mtier, mrar.color, 18 + ev.level * 2);
            if (ev.rarity > (ev.prevRarity || 0)) {
              fx.popText(mcx, r1.y + 34, mrar.name + '·提纯', mrar.color, 13);
            }
            if (ev.level >= 4) {
              fx.whiteFlash(0.14);
              fx.shake(3 + ev.level);
              platform.vibrate();
            }
            break;
          case 'heroForm':
            audio.play('hero');
            fx.ring(ev.x, ev.y, 'rgba(168,52,42,0.9)', 120, 7);
            fx.goldBurst(ev.x, ev.y, 26);
            fx.whiteFlash(0.32);
            fx.shake(6);
            fx.showBanner('名将出世 · ' + C.HEROES[ev.hero].name, C.HEROES[ev.hero].skill.name, P.seal);
            break;
          case 'dig':
            audio.play('place');
            fx.inkBurst(ev.x, ev.y, 14, 'rgba(43,33,24,0.7)', 120);
            world.addRipple(ev.x, ev.y, 'rgba(43,33,24,0.45)', 46);
            break;
          case 'unitAttack':
            // 攻击交给帧动画：刀/枪/骑 3 帧，弓是「拉弓 3 帧 + 射出 2 帧 + 箭矢 + 命中 3 帧」
            world.playAttack(ev);
            if (ev.anim === 'shoot') audio.play('shoot');
            else if (ev.anim === 'thrust') audio.play('thrust');
            else if (ev.anim === 'charge') audio.play('charge');
            else audio.play('slash');
            break;
          case 'dmg':
            fx.damageNumber(ev.x, ev.y, ev.value, ev.kind === 'boss' ? '#8a1f14' : '#7a2a1c',
              ev.kind === 'boss' ? 24 : 20);
            break;
          case 'hurt':
            fx.inkBurst(ev.x, ev.y, 3, 'rgba(120,30,20,0.5)', 50);
            break;
          case 'enemyDead':
            audio.play('enemyDie');
            fx.inkBurst(ev.x, ev.y, ev.boss ? 28 : 9, 'rgba(60,30,20,0.85)', ev.boss ? 190 : 110);
            fx.goldBurst(ev.x, ev.y, ev.boss ? 26 : 5);
            if (ev.boss) { fx.shake(10); fx.whiteFlash(0.3); }
            break;
          case 'unitDead':
            audio.play('unitDie');
            fx.inkBurst(ev.x, ev.y, 12, 'rgba(43,33,24,0.8)', 120);
            fx.shake(2.5);
            break;
          case 'baseHit':
            audio.play('baseHit');
            fx.shake(9);
            fx.whiteFlash(0.18);
            platform.vibrate();
            break;
          case 'waveStart':
            audio.play('wave');
            fx.showBanner('第 ' + ev.wave + ' 波 · ' + ev.title, game.wave.tip, ev.boss ? '#8b2c1d' : P.seal);
            if (ev.boss) { audio.play('boss'); fx.shake(7); }
            break;
          case 'waveClear':
            audio.play('waveClear');
            fx.showBanner('第 ' + ev.wave + ' 波 肃清',
              '+' + ev.gold + ' 馒头   +' + ev.merit + ' 军功' + (ev.frag ? '   字牌「' + ev.frag + '」' : ''), P.jade);
            break;
          case 'waveEnd':
            break;
          case 'bossSpawn':
            audio.play('boss');
            fx.shake(8);
            fx.showBanner('蛮王亲征', '红圈亮起就拖兵让开，再集火中路', '#7a1f16');
            break;
          case 'eliteSpawn':
            audio.play('boss');
            fx.shake(5);
            fx.showBanner('精英督军压阵', '重甲：弓 ×0.5 / 刀骑 ×0.8 / 枪 ×1.8；过墙会一直砸城', '#8a5a18');
            break;
          case 'eliteDown':
            audio.play('waveClear');
            fx.ring(ev.x, ev.y, 'rgba(192,138,50,0.9)', 130, 6);
            fx.goldBurst(ev.x, ev.y, 20);
            fx.showBanner('督军授首', '+3 军功' + (ev.shovel ? '   铲子 ×1' : ''), '#8a5a18');
            break;
          case 'bossWindup':
            audio.play('warn');
            fx.ring(ev.x, ev.y, 'rgba(196,44,30,0.75)', C.ENEMIES.boss.stomp.radius * C.LAYOUT.board.cell, 6);
            break;
          case 'bossEnrage':
            // 半血暴怒：把「破绽」做成一次全屏事件，玩家才知道该集火了
            audio.play('boss');
            fx.shake(9);
            fx.whiteFlash(0.22);
            fx.ring(ev.x, ev.y, 'rgba(196,44,30,0.9)', 170, 8);
            fx.showBanner('蛮王暴怒', '破绽已露：受到伤害 +' + Math.round((ev.taken - 1) * 100) + '%，集火', '#7a1f16');
            break;
          case 'bossWall':
            audio.play('boss');
            fx.shake(12);
            fx.showBanner('蛮王撞城', '每 2.5 秒掉 1 命，快集火', '#7a1f16');
            break;
          case 'bossDown':
            audio.play('waveClear');
            fx.showBanner('蛮王授首', '乘胜追击', P.jade);
            break;
          case 'stomp':
            audio.play('stomp');
            fx.shake(12);
            fx.ring(ev.x, ev.y, 'rgba(120,30,20,0.8)', 150, 8);
            fx.inkBurst(ev.x, ev.y, 22, 'rgba(60,30,20,0.8)', 200);
            break;
          case 'summon':
            fx.inkBurst(ev.x, ev.y, 8, 'rgba(60,30,20,0.6)', 90);
            break;
          case 'skill':
            audio.play('skill');
            fx.shake(11);
            fx.whiteFlash(0.42);
            for (var k = 0; k < 6; k++) {
              fx.embers(120 + Math.random() * 480, 220 + Math.random() * 520, 8);
            }
            fx.showBanner('烽火连天', '全屏灼烧', '#b8452c');
            break;
          case 'heroSkill':
            // 每个武将的技能有自己的形状（anim/heroes）与音色/震屏
            world.playSkill(ev);
            var hdef = C.HEROES[ev.hero];
            fx.ring(ev.x, ev.y, hdef ? hdef.color : 'rgba(168,52,42,0.7)', 140, 6);
            if (ev.hero === 'zhangfei') {
              audio.play('stomp'); fx.shake(7);
              fx.inkBurst(ev.x, ev.y, 14, 'rgba(74,64,56,0.7)', 150);
            } else if (ev.hero === 'guanyu') {
              audio.play('cleave'); fx.shake(5); fx.whiteFlash(0.08);
            } else if (ev.hero === 'zhaoyun') {
              audio.play('pierce'); fx.shake(3);
            } else if (ev.hero === 'huangzhong') {
              audio.play('shoot'); fx.goldBurst(ev.x, ev.y, 10);
            } else if (ev.hero === 'liubei') {
              audio.play('hero');
              fx.ring(ev.x, ev.y, 'rgba(63,122,78,0.6)', 110, 4);
            } else {
              audio.play('hero'); fx.embers(ev.x, ev.y, 12);
            }
            break;
          case 'charge':
            audio.play('charge');
            fx.inkBurst(ev.x, ev.y, 4, 'rgba(120,75,31,0.7)', 80);
            fx.shake(2.5);
            break;
          case 'cleaveHit':
            audio.play('cleave');
            fx.inkBurst(ev.x, ev.y, 3, 'rgba(168,52,42,0.6)', 62);
            break;
          case 'pierceHit':
            audio.play('pierce');
            fx.inkBurst(ev.x + 18, ev.y, 2, 'rgba(47,111,143,0.6)', 54);
            break;
          case 'recruit':
            audio.play('tap');
            // 掉落提示：蓝/橙是抽卡的正反馈，必须说出来；白/绿不打扰
            var rp = ev.piece;
            if (rp && rp.kind === 'unit' && rp.rarity >= 2) {
              var rr = C.RARITY[rp.rarity];
              toast(rr.name + ' · ' + C.UNITS[rp.type].name +
                (rp.level > 1 ? ' ' + C.LEVELS.names[rp.level - 1] : ''));
              if (rp.rarity >= 3) {
                audio.play('hero');
                fx.goldBurst(360, 790, 16);
              }
            }
            break;
          case 'upgrade':
            audio.play('upgrade');
            fx.showBanner('军功升级 · ' + (ev.key === 'blade' ? '兵器' : ev.key === 'drill' ? '操练' : '城防'), 'Lv ' + ev.level, P.gold);
            break;
          case 'adSupply':
            audio.play('coin');
            toast('Mock 广告：+' + ev.gold + ' 馒头');
            break;
          case 'revive':
            audio.play('wave');
            fx.whiteFlash(0.4);
            fx.showBanner('重整旗鼓', '阿斗命条恢复', P.jade);
            break;
          case 'reject':
            audio.play('reject');
            toast(ev.text);
            break;
          case 'win':
            audio.play('win');
            finishRun(true);
            break;
          case 'lose':
            audio.play('lose');
            finishRun(false);
            break;
          default: break;
        }
      }
    }

    function finishRun(won) {
      var cause = null;
      var advice = null;
      if (!won) {
        if (game.lostCause === 'boss') {
          cause = '第 ' + game.wave.id + ' 波 · 蛮王破城';
          advice = '留一次烽火给首领；红圈亮起把兵拖开，破绽期再集火';
        } else {
          cause = '第 ' + game.wave.id + ' 波 · ' + game.breaches + ' 兵破墙';
          if (game.wave.id >= 8) advice = '督军走最外两路：长枪换位过去破甲，弓对它只有一半伤害';
          else if (game.wave.id >= 5) advice = '同兵同阶叠起来：2 阶约等于 2.3 个 1 阶，别只铺 1 阶';
          else advice = '每路最后一格放刀盾，弓站在它身后一格；拖不动的兵可以两枚互点换位';
        }
      }
      var res = {
        won: won,
        cause: cause,
        advice: advice,
        score: game.score,
        elapsed: game.elapsed,
        baseHp: game.baseHp,
        wavesCleared: game.wavesCleared,
        kills: game.kills,
        rating: game.rating ? game.rating.key : 'C'
      };
      var info = Records.submit(platform.storage, res);
      records = info.records;
      result = { res: res, info: info, reveal: 0, revived: game.revives > 0 };
      screen = 'result';
      selectedTray = -1;
      selectedUnit = null;
      drag = null;
    }

    // ---------- 操作 ----------
    function startRun() {
      game.restart((Date.now() % 2147483647) >>> 0);
      fx.clear();
      world.update(0.016);
      screen = 'battle';
      selectedTray = -1;
      selectedUnit = null;
      drag = null;
      result = null;
      tutorial = { step: records.seenGuide ? 3 : 0, timer: 0 };
      lastHint = '';
      hintTimer = 0;
      acc = 0;
    }

    function cellAt(x, y) {
      var B = C.LAYOUT.board;
      var col = Math.floor((x - B.x) / B.cell);
      var lane = Math.floor((y - B.y) / B.cell);
      if (lane < 0 || lane >= B.lanes || col < 0 || col >= B.cols) return null;
      return { lane: lane, col: col, idx: lane * B.cols + col };
    }

    function pieceDragValidity(piece, cell) {
      if (!cell || !piece) return false;
      var idx = cell.idx;
      if (piece.kind === 'shovel') return !game.unlocked[idx];
      if (!game.unlocked[idx]) return false;
      var u = game.board[idx];
      if (piece.kind === 'frag') {
        if (!u) return true;
        return !!u.isFrag;
      }
      if (!u) return true;
      if (u.isFrag) return false;
      return u.type === piece.type && u.level === piece.level && u.level < C.LEVELS.max;
    }

    // 棋盘内拖拽的落点语义：merge（同兵同阶/字牌合体）> move（空格）> swap（换位）
    function boardDragMode(fromLane, fromCol, cell) {
      var B = C.LAYOUT.board;
      if (!game.unlocked[cell.idx]) return null;
      if (cell.lane === fromLane && cell.col === fromCol) return null;
      var src = game.board[fromLane * B.cols + fromCol];
      if (!src) return null;
      var dst = game.board[cell.idx];
      if (!dst) return 'move';
      if (src.isFrag && dst.isFrag) {
        var fa = C.FRAGMENTS[src.frag], fb = C.FRAGMENTS[dst.frag];
        if (fa && fb && fa.hero === fb.hero && fa.index === 0 && fb.index === 1) return 'merge';
      }
      if (!src.isFrag && !dst.isFrag && src.type === dst.type &&
          src.level === dst.level && src.level < C.LEVELS.max) return 'merge';
      return 'swap';
    }

    function onDown(x, y, count) {
      if (count >= 2) {
        if (screen === 'battle') { screen = 'pause'; audio.play('tap'); }
        else if (screen === 'pause') { screen = 'battle'; audio.play('tap'); }
        return;
      }
      var p = toDesign(x, y);

      if (screen === 'title') { handleTitleTap(p); return; }
      if (screen === 'guide') { handleGuideTap(p); return; }
      if (screen === 'pause') { handlePauseTap(p); return; }
      if (screen === 'result') { handleResultTap(p); return; }

      // ---- 战斗中 ----
      audio.resume();

      if (inRect(p.x, p.y, hud.rects.pause)) { screen = 'pause'; audio.play('tap'); return; }
      if (inCircle(p.x, p.y, hud.rects.skill)) { doSkill(); return; }
      if (inRect(p.x, p.y, hud.rects.recruit)) { doRecruit(); return; }
      if (inCircle(p.x, p.y, hud.rects.ad)) { doAdSupply(); return; }
      var i;
      if (hud.rects.upgrades) {
        for (i = 0; i < hud.rects.upgrades.length; i++) {
          if (inRect(p.x, p.y, hud.rects.upgrades[i])) {
            var up = game.buyUpgrade(hud.rects.upgrades[i].key);
            if (!up.ok && up.reason === 'merit') toast('军功不足');
            if (!up.ok && up.reason === 'max') toast('该方向已满级');
            touch.upgrade = hud.rects.upgrades[i].key;
            setTimeout(function () { touch.upgrade = null; }, 120);
            return;
          }
        }
      }

      // 手牌：开始拖拽
      if (hud.rects.tray) {
        for (i = 0; i < hud.rects.tray.length; i++) {
          var tr = hud.rects.tray[i];
          if (inRect(p.x, p.y, tr) && game.tray[i]) {
            drag = { active: false, fromTray: i, piece: game.tray[i], x: p.x, y: p.y, lane: -1, col: -1, valid: false, startX: p.x, startY: p.y };
            return;
          }
        }
      }

      // 棋盘：点已有单位开始拖动 / 点空格落子
      var cell = cellAt(p.x, p.y);
      if (cell) {
        if (game.board[cell.idx]) {
          drag = { active: false, fromBoard: true, fromLane: cell.lane, fromCol: cell.col, x: p.x, y: p.y, lane: cell.lane, col: cell.col, valid: false, mode: null, startX: p.x, startY: p.y };
          return;
        }
        if (selectedTray >= 0) {
          deploySelected(cell.lane, cell.col);
          return;
        }
        // 已选中场上的兵：点空格 = 移动过去（和拖拽等价的一条快捷通道）
        if (selectedUnit) {
          var mv = game.moveUnit(selectedUnit.lane, selectedUnit.col, cell.lane, cell.col);
          if (mv.ok) { selectedUnit = null; audio.play('place'); }
          return;
        }
      }
    }

    function onMove(x, y) {
      if (!drag) return;
      var p = toDesign(x, y);
      drag.x = p.x; drag.y = p.y;
      var d = Math.abs(p.x - drag.startX) + Math.abs(p.y - drag.startY);
      if (d > 12) drag.active = true;
      var cell = cellAt(p.x, p.y);
      if (cell) {
        drag.lane = cell.lane; drag.col = cell.col;
        if (drag.fromBoard) {
          drag.mode = boardDragMode(drag.fromLane, drag.fromCol, cell);
          drag.valid = !!drag.mode;
        } else {
          drag.mode = null;
          drag.valid = pieceDragValidity(drag.piece, cell);
        }
      } else {
        drag.lane = -1; drag.col = -1; drag.valid = false; drag.mode = null;
      }
    }

    function onUp(x, y) {
      if (!drag) return;
      var d = drag;
      drag = null;
      if (!d.active) {
        // 轻点：手牌 → 选中/取消选中；棋子 → 选中它（再点另一枚即换位）
        if (d.fromTray !== undefined) {
          selectedTray = selectedTray === d.fromTray ? -1 : d.fromTray;
          selectedUnit = null;
          audio.play('tap');
          return;
        }
        if (d.fromBoard) {
          if (selectedUnit && (selectedUnit.lane !== d.fromLane || selectedUnit.col !== d.fromCol)) {
            var sr = game.swapUnits(selectedUnit.lane, selectedUnit.col, d.fromLane, d.fromCol);
            if (sr.ok) { selectedUnit = null; return; }
          }
          if (selectedUnit && selectedUnit.lane === d.fromLane && selectedUnit.col === d.fromCol) {
            selectedUnit = null;
            audio.play('tap');
            return;
          }
          selectedUnit = { lane: d.fromLane, col: d.fromCol };
          audio.play('tap');
        }
        return;
      }
      var cell = null;
      var p = toDesign(x, y);
      cell = cellAt(p.x, p.y);
      if (!cell) {
        // 拖到格子外松手：兵牌不会消耗，但要告诉玩家为什么没生效
        if (d.fromTray !== undefined && !tutorial.dropHint) {
          tutorial.dropHint = true;
          toast('要松手在战场方格内才会生效');
        }
        return;
      }
      if (d.fromTray !== undefined) {
        var r = game.deploy(d.fromTray, cell.lane, cell.col);
        if (r.ok) {
          selectedTray = -1;
          if (tutorial.step === 0) { tutorial.step = 1; records.seenGuide = true; Records.save(platform.storage, records); }
        }
      } else if (d.fromBoard) {
        var r2 = game.moveUnit(d.fromLane, d.fromCol, cell.lane, cell.col);
        if (r2.ok) { selectedTray = -1; selectedUnit = null; }
      }
    }

    function deploySelected(lane, col) {
      if (selectedTray < 0) return;
      var r = game.deploy(selectedTray, lane, col);
      if (r.ok) {
        selectedTray = -1;
        selectedUnit = null;
        if (tutorial.step === 0) { tutorial.step = 1; records.seenGuide = true; Records.save(platform.storage, records); }
      }
    }

    function doRecruit() {
      var r = game.recruit();
      if (!r.ok) {
        if (r.reason === 'gold') toast('馒头不足');
        else if (r.reason === 'full') toast('手牌已满，先布阵');
        return;
      }
      if (tutorial.step < 1) tutorial.step = 1;
    }

    function doSkill() {
      var r = game.castSkill();
      if (!r.ok) {
        if (r.reason === 'cd') toast('技能冷却中');
        else if (r.reason === 'noEnemy') toast('没有可灼烧的目标');
      }
    }

    function doAdSupply() {
      var r = game.claimAdSupply();
      if (!r.ok && r.reason === 'used') toast('本局已领取');
      else if (!r.ok) toast('当前不可领取');
    }

    // ---------- 界面按钮 ----------
    function handleTitleTap(p) {
      if (inRect(p.x, p.y, titleRects.start)) { audio.play('tap'); startRun(); return; }
      if (inRect(p.x, p.y, titleRects.guide)) { audio.play('tap'); guidePage = 0; screen = 'guide'; return; }
      if (inRect(p.x, p.y, titleRects.sound)) {
        records.sound = !records.sound;
        audio.setEnabled(records.sound);
        Records.save(platform.storage, records);
        audio.play('tap');
      }
    }

    function handleGuideTap(p) {
      if (inRect(p.x, p.y, guideRects.next)) {
        audio.play('tap');
        if (guidePage < 2) guidePage += 1;
        else { records.seenGuide = true; Records.save(platform.storage, records); screen = 'title'; }
        return;
      }
      if (inRect(p.x, p.y, guideRects.back)) { audio.play('tap'); screen = 'title'; return; }
      if (inRect(p.x, p.y, guideRects.prev) && guidePage > 0) { audio.play('tap'); guidePage -= 1; }
    }

    function handlePauseTap(p) {
      if (inRect(p.x, p.y, pauseRects.resume)) { audio.play('tap'); screen = 'battle'; return; }
      if (inRect(p.x, p.y, pauseRects.restart)) { audio.play('tap'); startRun(); return; }
      if (inRect(p.x, p.y, pauseRects.sound)) {
        records.sound = !records.sound;
        audio.setEnabled(records.sound);
        Records.save(platform.storage, records);
        audio.play('tap');
        return;
      }
      if (inRect(p.x, p.y, pauseRects.home)) { audio.play('tap'); screen = 'title'; }
    }

    function handleResultTap(p) {
      if (inRect(p.x, p.y, resultRects.again)) { audio.play('tap'); startRun(); return; }
      if (inRect(p.x, p.y, resultRects.home)) { audio.play('tap'); screen = 'title'; return; }
      if (resultRects.revive && inRect(p.x, p.y, resultRects.revive)) {
        var r = game.revive();
        if (r.ok) {
          screen = 'battle';
          result = null;
          audio.play('tap');
        } else toast('本局已用过复活');
      }
    }

    // ---------- 绘制 ----------
    function beginFrame() {
      var dpr = platform.dpr || 1;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#241a10';
      ctx.fillRect(0, 0, platform.viewW, platform.viewH);
      var s = view.scale * dpr;
      ctx.setTransform(s, 0, 0, s, view.offX * dpr, view.offY * dpr);
    }

    function drawWorldScene() {
      // 背景（宣纸 + 远山）是静态的：缓存到离屏画布，避免每帧重画 46 条纤维 + 3 层山脊
      ensureBgLayer();
      if (bgLayer) ctx.drawImage(bgLayer, 0, 0, C.VIEW.w, C.VIEW.h);
      else { A.parchment(ctx); A.mountains(ctx, time); }
      A.clouds(ctx, time);
      world.drawBoard(ctx, game, time);
      world.drawWall(ctx, game, time);
      // 选中单位先画射程圈（压在兵牌下面，不挡字）
      world.drawSelection(ctx, game, selectedUnit, time, true);
      for (var i = 0; i < game.board.length; i++) {
        var u = game.board[i];
        if (u) world.drawUnit(ctx, u, Math.floor(i / C.LAYOUT.board.cols), i % C.LAYOUT.board.cols, time, game.passive);
      }
      for (var e = 0; e < game.enemies.length; e++) world.drawEnemy(ctx, game.enemies[e], time);
      // 选中框与职责文字画在兵牌上面
      world.drawSelection(ctx, game, selectedUnit, time, false);
      world.drawMarks(ctx);
      world.drawSkills(ctx);
      world.drawProjectiles(ctx);
      world.drawSwaps(ctx);
      world.drawRipples(ctx);
      fx.drawParticles(ctx);
      hud.drawTop(ctx, game, touch);
      hud.drawTray(ctx, game, drag, touch);
      hud.drawActions(ctx, game, touch);
      hud.drawUpgrades(ctx, game, touch);
      hud.drawFooter(ctx, game, tutorial.step === 1 && tutorial.timer < 8 ? '同兵种同阶叠放＝升阶' : null);
      world.drawDragGhost(ctx, drag, game, time);
      fx.drawNumbers(ctx);
      hud.drawBanner(ctx, fx.banner, time);
      if (hintTimer > 0) hud.drawHint(ctx, { text: lastHint, t: hintTimer });
      drawTutorial();
      if (game.baseHp <= 2) drawDangerVignette();
      fx.drawFlash(ctx);
    }

    // 静态背景缓存：优先 DOM canvas，其次抖音 tt.createCanvas，都不支持就退回每帧直绘
    var bgLayer = null, bgFallback = false;
    function ensureBgLayer() {
      if (bgLayer || bgFallback) return;
      var c = null;
      try {
        if (typeof document !== 'undefined' && document.createElement) c = document.createElement('canvas');
        else if (typeof tt !== 'undefined' && tt && tt.createCanvas) c = tt.createCanvas();
      } catch (e) { c = null; }
      if (!c) { bgFallback = true; return; }
      try {
        c.width = C.VIEW.w;
        c.height = C.VIEW.h;
        var g = c.getContext('2d');
        A.parchment(g);
        A.mountains(g, 0);
        bgLayer = c;
      } catch (e2) { bgFallback = true; }
    }

    function drawTutorial() {
      if (records.seenGuide && tutorial.step >= 3) return;
      if (tutorial.step === 0) {
        var T = C.LAYOUT.tray;
        var bob = Math.sin(time * 4) * 6;
        ctx.save();
        ctx.globalAlpha = 0.9;
        A.text(ctx, '把兵牌拖到战场', 360, T.y - 44 + bob, 22, P.seal, {
          stroke: 'rgba(255,245,225,0.85)', strokeWidth: 5
        });
        // 引导箭头
        ctx.strokeStyle = P.seal;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(T.x + T.slot / 2, T.y - 20 + bob);
        ctx.lineTo(T.x + T.slot / 2, T.y + 6);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(T.x + T.slot / 2 - 8, T.y - 2);
        ctx.lineTo(T.x + T.slot / 2, T.y + 8);
        ctx.lineTo(T.x + T.slot / 2 + 8, T.y - 2);
        ctx.stroke();
        ctx.restore();
      }
    }

    function drawDangerVignette() {
      var g = ctx.createRadialGradient(360, 640, 220, 360, 640, 620);
      g.addColorStop(0, 'rgba(168,52,42,0)');
      g.addColorStop(1, 'rgba(168,52,42,' + (0.18 + Math.abs(Math.sin(time * 3)) * 0.18).toFixed(2) + ')');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }

    // ---- 标题 ----
    function drawTitle() {
      A.parchment(ctx);
      A.mountains(ctx, time);
      A.clouds(ctx, time);

      A.seal(ctx, 360, 132, 62, '三国', '#8b2c1d', -0.03);
      A.text(ctx, '烽 火 · 赤 壁', 360, 248, 76, '#2b2118', {
        weight: '700', stroke: 'rgba(250,240,214,0.8)', strokeWidth: 8
      });
      ctx.strokeStyle = 'rgba(168,52,42,0.5)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(190, 300);
      ctx.lineTo(530, 300);
      ctx.stroke();
      A.text(ctx, '汉 字 塔 防 · 征 兵 合 成 · 守 阿 斗', 360, 330, 18, 'rgba(59,42,26,0.8)', { weight: '400' });

      // 展示盘：四个兵种汉字
      var demo = [
        { glyph: '刀', x: 168, y: 432, c: '#a8342a' },
        { glyph: '枪', x: 300, y: 414, c: '#2f6f8f' },
        { glyph: '弓', x: 432, y: 432, c: '#3f6f4a' },
        { glyph: '骑', x: 552, y: 414, c: '#7a4b1f' }
      ];
      demo.forEach(function (d, i) {
        var float = Math.sin(time * 1.6 + i) * 5;
        ctx.save();
        ctx.translate(d.x, d.y + float);
        ctx.rotate(Math.sin(time + i) * 0.04);
        A.tile(ctx, -39, -39, 78, 78, 'rgba(250,241,219,0.96)', 'rgba(43,33,24,0.32)', 8);
        A.text(ctx, d.glyph, 0, 0, 50, P.ink);
        ctx.strokeStyle = d.c;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-26, 31);
        ctx.lineTo(26, 31);
        ctx.stroke();
        ctx.restore();
      });
      A.text(ctx, '抽兵 · 布阵 · 合成 · 守阿斗', 360, 524, 22, '#4a3520');
      A.text(ctx, C.WAVES.length + ' 波 · 1 首领 · 3 条升级方向 · 1 主动技能', 360, 558, 15, 'rgba(59,42,26,0.64)', { weight: '400' });


      hud.buttonBase(ctx, 210, 620, 300, 96, { top: '#8d5a2c', bottom: '#4c2c12', border: 'rgba(255,226,170,0.7)', r: 16, glow: 'rgba(201,154,63,0.4)' });
      A.text(ctx, '开始征战', 360, 668, 38, '#ffe9bd', { stroke: 'rgba(40,22,8,0.6)', strokeWidth: 5 });
      hud.buttonBase(ctx, 210, 736, 300, 76, { r: 14 });
      A.text(ctx, '玩法引导', 360, 774, 26, '#f3e6c8');
      hud.buttonBase(ctx, 210, 832, 300, 64, { r: 12, top: '#5a5147', bottom: '#332c24' });
      A.text(ctx, '音效：' + (records.sound ? '开' : '关'), 360, 864, 22, '#f0e5cc');

      // 本地纪录
      A.roundRect(ctx, 130, 930, 460, 128, 12);
      ctx.fillStyle = 'rgba(43,33,24,0.1)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(43,33,24,0.22)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      A.text(ctx, '本机战绩', 360, 956, 15, 'rgba(59,42,26,0.65)', { weight: '400' });
      A.text(ctx, '最高分 ' + (records.bestScore || 0), 220, 994, 18, '#4a3520');
      A.text(ctx, '最快 ' + (records.fastestClear ? records.fastestClear + 's' : '—'), 360, 994, 18, '#4a3520');
      A.text(ctx, '评级 ' + (records.bestRating || '—'), 500, 994, 18, '#4a3520');
      A.text(ctx, '累计金币 ' + (records.coins || 0) + ' · 通关 ' + (records.wins || 0) + ' 次', 360, 1030, 14, 'rgba(59,42,26,0.6)', { weight: '400' });

      A.text(ctx, '原创程序化水墨美术 · 仅供玩法验证', 360, 1110, 13, 'rgba(59,42,26,0.5)', { weight: '400' });
      A.text(ctx, '广告 / 支付均为 Mock，无真实广告与内购', 360, 1140, 13, 'rgba(59,42,26,0.5)', { weight: '400' });
      A.seal(ctx, 612, 1080, 46, '样机', 'rgba(168,52,42,0.55)', 0.06);
    }

    // ---- 引导 ----
    var GUIDE = [
      {
        title: '一、征兵与布阵',
        lines: [
          '消耗「馒头」征兵，费用逐次递增；每次随机开出一张兵牌。',
          '刀 / 枪 / 弓 / 骑 + 铲子 + 武将字牌，拖到战场即自动作战。',
          '',
          '职责分工：刀盾扛线减伤、长枪穿透一列、',
          '弓手远射全排、轻骑冲锋贯穿队列。'
        ],
        demo: 'tray'
      },
      {
        title: '二、合成与扩张',
        lines: ['同兵种 + 同阶，叠在一起即可升阶，', '攻击力与攻速大幅提升。', '', '「铲子」可以挖开战场右侧的迷雾，', '扩张可布阵的格子，站位就是优势。'],
        demo: 'merge'
      },
      {
        title: '三、武将、技能与阿斗',
        lines: ['两半字牌按「左字在前」叠放，可合成名将，', '名将会定时释放专属技能。', '', '「烽火连天」是全屏主动技能，有冷却。', '敌兵抵达左侧城墙会扣阿斗命条，命条归零即败。'],
        demo: 'hero'
      }
    ];

    function drawGuide() {
      A.parchment(ctx);
      A.mountains(ctx, time);
      A.clouds(ctx, time);

      A.roundRect(ctx, 52, 96, 616, 900, 16);
      ctx.fillStyle = 'rgba(248,238,214,0.96)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(43,33,24,0.35)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      var g = GUIDE[guidePage];
      A.text(ctx, g.title, 360, 152, 32, '#2b2118');
      ctx.strokeStyle = 'rgba(168,52,42,0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(150, 184);
      ctx.lineTo(570, 184);
      ctx.stroke();

      g.lines.forEach(function (line, i) {
        if (!line) return;
        A.text(ctx, line, 96, 220 + i * 35, 19, 'rgba(43,33,24,0.88)', { align: 'left', weight: '400' });
      });

      drawGuideDemo(g.demo);

      for (var i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(336 + i * 24, 806, 6, 0, Math.PI * 2);
        ctx.fillStyle = i === guidePage ? P.seal : 'rgba(43,33,24,0.22)';
        ctx.fill();
      }

      hud.buttonBase(ctx, 80, 846, 120, 66, { r: 12 });
      A.text(ctx, '返回', 140, 880, 22, '#f3e6c8');
      if (guidePage > 0) {
        hud.buttonBase(ctx, 216, 846, 130, 66, { r: 12 });
        A.text(ctx, '上一页', 281, 880, 22, '#f3e6c8');
      }
      hud.buttonBase(ctx, 366, 846, 274, 66, { top: '#8d5a2c', bottom: '#4c2c12', r: 12, glow: 'rgba(201,154,63,0.32)' });
      A.text(ctx, guidePage < 2 ? '下一页' : '开始征战', 503, 880, 24, '#ffe9bd');
    }

    function drawGuideDemo(kind) {
      A.roundRect(ctx, 100, 380, 520, 396, 12);
      ctx.fillStyle = 'rgba(43,33,24,0.06)';
      ctx.fill();

      if (kind === 'tray') {
        for (var r = 0; r < 2; r++) {
          for (var c = 0; c < 4; c++) {
            A.tile(ctx, 318 + c * 72, 404 + r * 72, 68, 68, 'rgba(240,226,194,0.75)', 'rgba(43,33,24,0.22)', 4);
          }
        }
        var slots = ['刀', '枪', '弓', '骑', '铲'];
        slots.forEach(function (g, i) {
          var x = 136 + i * 96;
          A.tile(ctx, x, 620, 82, 82, 'rgba(250,241,219,0.98)', 'rgba(43,33,24,0.4)', 8);
          A.text(ctx, g, x + 41, 661, 40, P.ink);
        });
        ctx.strokeStyle = P.seal;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(177, 604);
        ctx.lineTo(177, 556);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(167, 568);
        ctx.lineTo(177, 552);
        ctx.lineTo(187, 568);
        ctx.stroke();
        A.text(ctx, '拖到方格', 290, 580, 16, P.seal, { weight: '400' });
        A.text(ctx, '手牌最多 5 张，征兵费逐次上涨', 360, 736, 16, 'rgba(43,33,24,0.7)', { weight: '400' });
      } else if (kind === 'merge') {
        A.tile(ctx, 128, 412, 88, 88, 'rgba(250,241,219,0.98)', 'rgba(43,33,24,0.4)', 8);
        A.text(ctx, '刀', 172, 456, 46, P.ink);
        A.text(ctx, '+', 238, 456, 32, P.ink);
        A.tile(ctx, 268, 412, 88, 88, 'rgba(250,241,219,0.98)', 'rgba(43,33,24,0.4)', 8);
        A.text(ctx, '刀', 312, 456, 46, P.ink);
        A.text(ctx, '=', 368, 456, 32, P.ink);
        A.tile(ctx, 400, 404, 104, 104, 'rgba(250,231,186,1)', 'rgba(168,52,42,0.75)', 8);
        A.text(ctx, '刀', 452, 450, 48, P.ink);
        ctx.beginPath();
        ctx.fillStyle = P.seal;
        ctx.arc(496, 416, 15, 0, Math.PI * 2);
        ctx.fill();
        A.text(ctx, '2', 496, 417, 18, '#fff3dc');
        A.text(ctx, '同兵种 + 同阶 → 升阶（攻速与攻击力同涨）', 360, 550, 16, 'rgba(43,33,24,0.75)', { weight: '400' });

        // 铲子开格
        A.tile(ctx, 150, 610, 76, 76, 'rgba(96,78,52,0.16)', 'rgba(70,54,34,0.34)', 5);
        A.text(ctx, '铲', 188, 648, 36, '#5a4a36');
        A.text(ctx, '→', 250, 648, 28, P.ink);
        for (var i2 = 0; i2 < 3; i2++) {
          A.tile(ctx, 292 + i2 * 80, 610, 76, 76, 'rgba(255,250,235,0.5)', 'rgba(43,33,24,0.25)', 5);
        }
        A.text(ctx, '挖开迷雾格，扩张可布阵区域', 360, 722, 16, 'rgba(43,33,24,0.75)', { weight: '400' });
      } else {
        A.tile(ctx, 128, 406, 88, 88, 'rgba(250,241,219,0.98)', 'rgba(168,52,42,0.5)', 6);
        A.text(ctx, '赵', 172, 450, 46, P.ink);
        A.text(ctx, '+', 238, 450, 30, P.ink);
        A.tile(ctx, 268, 406, 88, 88, 'rgba(250,241,219,0.98)', 'rgba(168,52,42,0.5)', 6);
        A.text(ctx, '云', 312, 450, 46, P.ink);
        A.text(ctx, '→', 386, 450, 28, P.ink);
        A.tile(ctx, 420, 398, 118, 104, 'rgba(250,231,186,1)', '#8f6a24', 8);
        A.text(ctx, '赵云', 479, 450, 32, '#2f6f8f');
        A.text(ctx, '两半字牌按「左在前」顺序叠放 → 名将', 360, 546, 16, 'rgba(43,33,24,0.75)', { weight: '400' });

        A.tile(ctx, 150, 596, 82, 82, 'rgba(139,44,29,0.92)', 'rgba(255,224,170,0.7)', 10);
        A.text(ctx, '火', 191, 637, 38, '#ffe9bd');
        A.text(ctx, '烽火连天：全屏灼烧，30 秒冷却', 360, 706, 16, 'rgba(43,33,24,0.75)', { weight: '400' });
        A.text(ctx, '阿斗命条归零即败', 372, 744, 15, 'rgba(43,33,24,0.7)', { align: 'right', weight: '400' });
        for (var i3 = 0; i3 < 5; i3++) {
          ctx.beginPath();
          ctx.arc(390 + i3 * 24, 744, 8, 0, Math.PI * 2);
          ctx.fillStyle = i3 < 3 ? '#c0392b' : 'rgba(43,33,24,0.2)';
          ctx.fill();
        }
      }
    }

    // ---- 暂停 ----
    function drawPause() {
      drawWorldScene();
      ctx.save();
      ctx.fillStyle = 'rgba(28,18,10,0.68)';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      A.roundRect(ctx, 130, 300, 460, 560, 18);
      ctx.fillStyle = 'rgba(240,228,202,0.98)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(43,33,24,0.4)';
      ctx.lineWidth = 3;
      ctx.stroke();
      A.text(ctx, '暂 停', 360, 366, 40, '#2b2118');
      A.text(ctx, '第 ' + game.wave.id + ' 波 · ' + game.wave.title, 360, 412, 16, 'rgba(59,42,26,0.7)', { weight: '400' });
      A.text(ctx, '分数 ' + game.score + ' · 击杀 ' + game.kills + ' · 命条 ' + game.baseHp + '/' + game.baseMax, 360, 444, 15, 'rgba(59,42,26,0.7)', { weight: '400' });

      hud.buttonBase(ctx, 190, 486, 340, 80, { top: '#8d5a2c', bottom: '#4c2c12', r: 14 });
      A.text(ctx, '继续战斗', 360, 526, 30, '#ffe9bd');
      hud.buttonBase(ctx, 190, 582, 340, 76, { r: 12 });
      A.text(ctx, '重新开始', 360, 620, 26, '#f3e6c8');
      hud.buttonBase(ctx, 190, 674, 340, 68, { r: 12, top: '#5a5147', bottom: '#332c24' });
      A.text(ctx, '音效：' + (records.sound ? '开' : '关'), 360, 708, 22, '#f0e5cc');
      hud.buttonBase(ctx, 190, 758, 340, 68, { r: 12, top: '#5a5147', bottom: '#332c24' });
      A.text(ctx, '返回标题', 360, 792, 22, '#f0e5cc');
      A.text(ctx, '双指点击屏幕也可继续', 360, 838, 13, 'rgba(59,42,26,0.55)', { weight: '400' });
    }

    // ---- 结算 ----
    function drawResult() {
      drawWorldScene();
      var k = result.reveal;
      ctx.save();
      ctx.fillStyle = 'rgba(28,18,10,0.74)';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();

      var won = result.res.won;
      var rating = game.rating || { key: 'C', name: '新兵', color: '#5a4a36' };
      A.roundRect(ctx, 90, 200, 540, 840, 18);
      ctx.fillStyle = 'rgba(244,232,206,0.99)';
      ctx.fill();
      ctx.strokeStyle = won ? 'rgba(168,52,42,0.6)' : 'rgba(43,33,24,0.45)';
      ctx.lineWidth = 3;
      ctx.stroke();

      A.text(ctx, won ? '大 捷' : '失 守', 360, 266, 54, won ? '#8b2c1d' : '#3b2a1a', {
        stroke: 'rgba(250,240,214,0.8)', strokeWidth: 7
      });
      A.text(ctx, won ? '阿斗无恙，凯旋而归' : '阿斗被掳，来日再战', 360, 310, 17, 'rgba(59,42,26,0.72)', { weight: '400' });

      // 评级大印
      var sealScale = 0.55 + k * 0.45;
      ctx.save();
      ctx.translate(360, 396);
      ctx.rotate(-0.07);
      ctx.scale(sealScale, sealScale);
      A.seal(ctx, 0, 0, 112, rating.key, rating.color, 0);
      ctx.restore();
      A.text(ctx, '评级 · ' + rating.name, 360, 470, 18, 'rgba(59,42,26,0.8)');

      var rows = [
        ['得分', result.res.score],
        ['用时', Math.round(result.res.elapsed) + 's'],
        ['波次', result.res.wavesCleared + '/' + C.WAVES.length],
        ['余命', result.res.baseHp + '/' + game.baseMax],
        ['击杀', result.res.kills]
      ];
      // 失败时补一行死因，避免玩家「不知道自己怎么死的」
      if (!won && result.res.cause) rows.push(['死因', result.res.cause]);
      var rowGap = rows.length > 5 ? 34 : 38;
      rows.forEach(function (row, i) {
        var y = 512 + i * rowGap;
        A.text(ctx, row[0], 190, y, 17, 'rgba(59,42,26,0.62)', { align: 'left', weight: '400' });
        A.text(ctx, String(row[1]), 530, y, i === rows.length - 1 && rows.length > 5 ? 15 : 19, '#2b2118', { align: 'right' });
        ctx.strokeStyle = 'rgba(43,33,24,0.1)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(190, y + 19);
        ctx.lineTo(530, y + 19);
        ctx.stroke();
      });

      var info = result.info;
      if (info.newBestScore) A.seal(ctx, 168, 718, 30, '新', '#a8342a');
      if (info.newFastest) A.seal(ctx, 552, 718, 30, '快', '#3f6f5a');
      A.text(ctx, '最高分 ' + records.bestScore + ' · 评级 ' + (records.bestRating || '—'), 360, 716, 16, '#4a3520');
      A.text(ctx, '最快 ' + (records.fastestClear ? records.fastestClear + 's' : '—') + ' · 金币 +' + info.gainedCoins,
        360, 744, 14, 'rgba(59,42,26,0.68)', { weight: '400' });

      hud.buttonBase(ctx, 150, 770, 200, 74, { top: '#8d5a2c', bottom: '#4c2c12', r: 14 });
      A.text(ctx, '再来一局', 250, 807, 25, '#ffe9bd');
      hud.buttonBase(ctx, 372, 770, 200, 74, { r: 12, top: '#5a5147', bottom: '#332c24' });
      A.text(ctx, '返回标题', 472, 807, 23, '#f0e5cc');

      if (!won && game.revives < 1) {
        resultRects.revive = { x: 150, y: 862, w: 422, h: 70 };
        hud.buttonBase(ctx, 150, 862, 422, 70, { top: '#3f6f5a', bottom: '#26453a', r: 12 });
        A.text(ctx, '看广告复活（Mock）', 361, 897, 23, '#eef7e6');
        A.text(ctx, '恢复 3 点命条并清空当前敌军', 361, 946, 13, 'rgba(59,42,26,0.62)', { weight: '400' });
      } else {
        resultRects.revive = null;
        A.text(ctx, won ? '整军再战，试试更快的通关' : '本局已用完复活机会', 360, 892, 14, 'rgba(59,42,26,0.6)', { weight: '400' });
        A.text(ctx, '广告与内购均为 Mock 演示', 360, 930, 13, 'rgba(59,42,26,0.5)', { weight: '400' });
      }
      // 失败时给一条可执行的建议（比「本局已用完复活机会」有用）
      if (!won && result.res.advice) {
        ctx.save();
        A.roundRect(ctx, 120, 958, 480, 36, 8);
        ctx.fillStyle = 'rgba(168,52,42,0.1)';
        ctx.fill();
        ctx.restore();
        A.text(ctx, '建议：' + result.res.advice, 360, 980, 13, '#8b2c1d', { weight: '400' });
      }
      A.text(ctx, '数据仅保存在本机', 360, 1006, 12, 'rgba(59,42,26,0.45)', { weight: '400' });
    }

    function render() {
      beginFrame();
      if (screen === 'title') drawTitle();
      else if (screen === 'guide') drawGuide();
      else if (screen === 'pause') drawPause();
      else if (screen === 'result') drawResult();
      else drawWorldScene();
      drawBuildMark();
    }

    // 版本角标：缓存排查用，任何界面都能看到
    function drawBuildMark() {
      ctx.save();
      ctx.globalAlpha = 0.6;
      A.text(ctx, 'build ' + C.BUILD, W - 8, H - 6, 10, '#4a3a28', {
        align: 'right', stroke: 'rgba(252,244,226,0.9)', strokeWidth: 3
      });
      ctx.restore();
    }

    // ---------- 主循环 ----------
    function step(dt) {
      time += dt;
      if (screen === 'battle') {
        acc += dt;
        var guard = 0;
        while (acc >= C.STEP && guard++ < 8) {
          game.tick(C.STEP);
          acc -= C.STEP;
        }
        consumeEvents();
        if (hintTimer > 0) hintTimer -= dt;
        if (game.hint) {
          game.hint.t -= dt;
          if (game.hint.t <= 0) game.hint = null;
        }
        tutorial.timer += dt;
        if (tutorial.step === 1 && tutorial.timer > 8) tutorial.step = 2;
      } else {
        acc = 0;
      }
      if (screen === 'result' && result) result.reveal = Math.min(1, result.reveal + dt * 2.4);
      fx.update(dt);
      world.update(dt);
    }

    function frame() {
      var now = platform.now();
      if (!lastFrame) lastFrame = now;
      var dt = Math.min(0.05, now - lastFrame);
      lastFrame = now;
      step(dt);
      render();
      platform.raf(frame);
    }

    // ---------- 触控绑定 ----------
    platform.onPointer({
      start: function (p) { onDown(p.x, p.y, p.count); },
      move: function (p) { onMove(p.x, p.y); },
      end: function (p) { onUp(p.x, p.y); }
    });

    if (!opts.manual) {
      resize();
      platform.raf(frame);
    }

    return {
      game: game,
      world: world,
      hud: hud,
      get screen() { return screen; },
      set screen(v) { screen = v; },
      setScreen: function (v) { screen = v; },
      startRun: startRun,
      step: step,
      render: render,
      resize: resize,
      onDown: onDown,
      onMove: onMove,
      onUp: onUp,
      get records() { return records; },
      get result() { return result; },
      get drag() { return drag; },
      get selectedTray() { return selectedTray; },
      get selectedUnit() { return selectedUnit; },
      get time() { return time; },
      view: view
    };
  }

  return { create: createApp };
});
