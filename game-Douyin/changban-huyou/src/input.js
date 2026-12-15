/**
 * 输入：多点触控虚拟摇杆 + 技能按钮 + 键盘（浏览器调试）。
 * 只做几何命中与状态收集，具体动作交给 App 分发。
 */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Input = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var hasNode = typeof module === 'object' && module.exports && typeof require === 'function';
  var Layout = hasNode ? require('./layout.js') : root.CBH.Layout;
  var L = Layout.L;

  function InputSystem(app) {
    this.app = app;
    this.pointers = {};
    this.joyId = null;
    this.joyOrigin = null;
    this.move = { x: 0, y: 0 };
    this.keys = {};
    this.pendingDash = false;
    this.pendingShield = false;
    this.pendingTaunt = false;
    this.enabled = true;
    // 从兵营拖到棋盘：按下兵符 → 移动超过阈值 → 拖拽放置
    this.drag = null;
  }

  InputSystem.prototype.attach = function () {
    var self = this;
    this.app.platform.onPointer(function (p) { self.onPointer(p); });
    if (!this.app.platform.isTT && root.addEventListener) {
      root.addEventListener('keydown', function (e) { self.onKey(e, true); });
      root.addEventListener('keyup', function (e) { self.onKey(e, false); });
    }
  };

  InputSystem.prototype.onPointer = function (p) {
    if (!this.enabled) return;
    var pt = this.app.renderer.screenToLogical(p.x, p.y);
    var app = this.app;

    if (p.type === 'down') {
      this.handleDown(p.id, pt.x, pt.y);
    } else if (p.type === 'move') {
      if (this.joyId === p.id && this.joyOrigin) {
        this.updateJoystick(pt.x, pt.y);
      } else if (this.drag && this.drag.id === p.id) {
        var ddx = pt.x - this.drag.x;
        var ddy = pt.y - this.drag.y;
        if (!this.drag.active && ddx * ddx + ddy * ddy > 14 * 14) {
          this.drag.active = app.beginPlace(this.drag.slot);
          if (!this.drag.active) { this.drag = null; return; }
        }
        if (this.drag.active) app.updatePlaceHover(pt.x, pt.y);
      } else if (app.placeMode) {
        app.updatePlaceHover(pt.x, pt.y);
      } else if (app.moveMode) {
        app.updateMoveHover(pt.x, pt.y);
      } else if (app.core.state === 'upgrade' && !app.platform.isTT) {
        app.hoverUpgrade = Layout.hitUpgrade(pt.x, pt.y);
      }
    } else if (p.type === 'up') {
      if (this.drag && this.drag.id === p.id) {
        var drag = this.drag;
        this.drag = null;
        if (drag.active) {
          app.commitPlace(pt.x, pt.y);
          this.joyId = null;
          delete this.pointers[p.id];
          return;
        }
      }
      if (this.joyId === p.id) {
        this.joyId = null;
        this.joyOrigin = null;
        this.move.x = 0;
        this.move.y = 0;
      }
      delete this.pointers[p.id];
    }
  };

  InputSystem.prototype.companionAt = function (x, y) {
    var list = this.app.core.companions || [];
    var best = null;
    var bd = 36;
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.down) continue;
      var dx = c.x - x;
      var dy = c.y - y;
      var d = Math.sqrt(dx * dx + dy * dy);
      if (d < bd) { bd = d; best = c; }
    }
    return best;
  };

  InputSystem.prototype.handleDown = function (id, x, y) {
    var app = this.app;
    var core = app.core;
    this.pointers[id] = { x: x, y: y };

    // 设置面板优先，避免点穿
    if (app.settingsOpen) {
      var S = L.settings;
      if (Layout.inRect(x, y, S.audio)) { app.action('toggleSetting', 'audio'); return; }
      if (Layout.inRect(x, y, S.shake)) { app.action('toggleSetting', 'shake'); return; }
      if (Layout.inRect(x, y, S.damage)) { app.action('toggleSetting', 'damage'); return; }
      if (Layout.inRect(x, y, S.close)) { app.action('closeSettings'); return; }
      return;
    }

    if (app.shopOpen) {
      var SP = L.shopPanel;
      if (Layout.inCircle(x, y, SP.close)) { app.action('closeShop'); return; }
      var si = Layout.hitShopItem(x, y);
      if (si >= 0) { app.action('buyShop', si); return; }
      return;
    }

    if (app.mockAd && app.mockAd.active) {
      if (app.mockAd.remain <= 0 && Layout.inRect(x, y, L.mockAd.skip)) {
        app.action('mockAdClaim');
      }
      return;
    }

    if (app.screen === 'menu') {
      if (Layout.inCircle(x, y, L.menu.audio)) { app.action('toggleAudio'); return; }
      if (Layout.inCircle(x, y, L.menu.settings)) { app.action('openSettings'); return; }
      var d = Layout.hitDifficulty(x, y);
      if (d >= 0) { app.action('setDifficulty', d); return; }
      if (Layout.inRect(x, y, L.menu.start)) { app.action('start'); return; }
      if (Layout.inRect(x, y, L.menu.howto)) { app.action('howto'); return; }
      return;
    }
    if (app.screen === 'tutorial') {
      if (Layout.inRect(x, y, L.tutorial.go)) { app.action('tutorialGo'); return; }
      if (Layout.inRect(x, y, L.tutorial.back)) { app.action('tutorialBack'); return; }
      return;
    }

    if (core.state === 'paused') {
      if (Layout.inCircle(x, y, L.pauseMenu.audio)) { app.action('toggleAudio'); return; }
      if (Layout.inCircle(x, y, L.pauseMenu.settings)) { app.action('openSettings'); return; }
      if (Layout.inRect(x, y, L.pauseMenu.resume)) { app.action('resume'); return; }
      if (Layout.inRect(x, y, L.pauseMenu.restart)) { app.action('restart'); return; }
      if (Layout.inRect(x, y, L.pauseMenu.home)) { app.action('home'); return; }
      return;
    }

    if (core.state === 'upgrade') {
      var idx = Layout.hitUpgrade(x, y);
      if (idx >= 0) app.action('chooseUpgrade', idx);
      return;
    }

    if (core.state === 'win' || core.state === 'lose') {
      var R = L.result;
      if (core.state === 'lose' && !core.reviveUsed && Layout.inRect(x, y, R.revive)) {
        app.action('mockRevive');
        return;
      }
      if (!app.adCoinsUsed) {
        var adRect = core.state === 'win' ? { x: 140, y: 760, w: 440, h: 46 } : R.adCoins;
        if (Layout.inRect(x, y, adRect)) {
          app.action('mockCoins');
          return;
        }
      }
      if (Layout.inRect(x, y, R.restart)) { app.action('restart'); return; }
      if (Layout.inRect(x, y, R.home)) { app.action('home'); return; }
      return;
    }

    if (core.state !== 'battle') return;

    // 放置模式：点兵营=取消/换兵符，点棋盘=落子，点其它空白=取消
    if (app.placeMode) {
      var pslot = Layout.hitTray(x, y);
      if (pslot >= 0) { app.action('trayTap', pslot); return; }
      var pcell = Layout.cellAt(x, y);
      if (pcell) { app.placeAtCell(pcell.col, pcell.row); return; }
      var isSkill = Layout.inCircle(x, y, L.dash) || Layout.inCircle(x, y, L.shield) || Layout.inCircle(x, y, L.taunt);
      if (!isSkill) app.cancelPlace();
    }

    // 换位模式：点空格移动，点同一名友军取消，点空白/技能取消后可继续操作
    if (app.moveMode) {
      var tapped = this.companionAt(x, y);
      if (tapped && tapped.id === app.moveMode.cid) { app.cancelMove(); return; }
      var mcell = Layout.cellAt(x, y);
      if (mcell) { app.moveAtCell(mcell.col, mcell.row); return; }
      if (tapped) { app.beginMove(tapped.id); return; }
      var mSkill = Layout.inCircle(x, y, L.dash) || Layout.inCircle(x, y, L.shield) || Layout.inCircle(x, y, L.taunt);
      if (!mSkill) app.cancelMove();
    }

    if (Layout.inCircle(x, y, L.pause)) {
      app.action('pause');
      return;
    }
    if (Layout.inCircle(x, y, L.dash)) {
      app.action('skill', 'dash');
      return;
    }
    if (Layout.inCircle(x, y, L.shield)) {
      app.action('skill', 'shield');
      return;
    }
    if (Layout.inCircle(x, y, L.taunt)) {
      app.action('skill', 'taunt');
      return;
    }
    if (Layout.inRect(x, y, L.recruit)) {
      app.action('recruit');
      return;
    }
    var slot = Layout.hitTray(x, y);
    if (slot >= 0) {
      // 记下起点：不移动就是点选/合成，拖出 14px 就变成放置拖拽
      this.drag = { id: id, slot: slot, x: x, y: y, active: false };
      app.action('trayTap', slot);
      return;
    }
    if (Layout.inRect(x, y, L.shop)) {
      app.action('openShop');
      return;
    }
    // 点已出阵友军 → 进入换位（不抢摇杆）
    var friend = this.companionAt(x, y);
    if (friend) { app.beginMove(friend.id); return; }
    // 摇杆只认第一根手指：第二根手指点战场不会把摇杆抢走
    if (this.joyId == null && y > 160 && y < 905) {
      this.joyId = id;
      this.joyOrigin = { x: x, y: y };
      this.updateJoystick(x, y);
    }
  };

  InputSystem.prototype.updateJoystick = function (x, y) {
    var dx = x - this.joyOrigin.x;
    var dy = y - this.joyOrigin.y;
    var max = L.joystickRadius;
    var dead = max * L.joystickDead;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len < dead) {
      this.move.x = 0;
      this.move.y = 0;
      return;
    }
    var k = Math.min(1, (len - dead) / (max - dead));
    // 小幅推杆也要立刻走起来：k^0.82 把中低段抬起来，避免「推了半天人不动」
    k = Math.pow(k, 0.82);
    this.move.x = (dx / len) * k;
    this.move.y = (dy / len) * k;
  };

  InputSystem.prototype.onKey = function (e, down) {
    var code = e.code || e.key;
    var key = (e.key || '').toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(key) >= 0) e.preventDefault();
    this.keys[code] = down;
    if (!down) return;
    if (e.repeat) return;

    if (key === ' ') this.pendingDash = true;
    else if (key === 'j') this.pendingDash = true;
    else if (key === 'k' || key === 'l') this.pendingShield = true;
    else if (key === 'e') this.pendingTaunt = true;
    else if (key === 'escape' && this.app.placeMode) {
      this.app.cancelPlace();
    } else if (key === 'escape' && this.app.moveMode) {
      this.app.cancelMove();
    } else if (key === 'escape' || key === 'p') {
      var st = this.app.core.state;
      if (st === 'battle') this.app.action('pause');
      else if (st === 'paused') this.app.action('resume');
    } else if (key === 'enter') {
      if (this.app.screen === 'menu') this.app.action('start');
      else if (this.app.screen === 'tutorial') this.app.action('tutorialGo');
      else if (this.app.core.state === 'win' || this.app.core.state === 'lose') this.app.action('restart');
    } else if (key === 'r') {
      if (this.app.screen === 'battle') this.app.action('restart');
    } else if (key === 'm') {
      this.app.action('toggleAudio');
    } else if (key === '1' || key === '2' || key === '3') {
      if (this.app.screen === 'menu') this.app.action('setDifficulty', Number(key) - 1);
    }
  };

  InputSystem.prototype.poll = function () {
    var kx = 0, ky = 0;
    if (this.keys.KeyA || this.keys.ArrowLeft) kx -= 1;
    if (this.keys.KeyD || this.keys.ArrowRight) kx += 1;
    if (this.keys.KeyW || this.keys.ArrowUp) ky -= 1;
    if (this.keys.KeyS || this.keys.ArrowDown) ky += 1;
    var mx = this.move.x + kx;
    var my = this.move.y + ky;
    var len = Math.sqrt(mx * mx + my * my);
    if (len > 1) { mx /= len; my /= len; }
    var out = {
      moveX: mx,
      moveY: my,
      dash: this.pendingDash,
      shield: this.pendingShield,
      taunt: this.pendingTaunt
    };
    this.pendingDash = false;
    this.pendingShield = false;
    this.pendingTaunt = false;
    return out;
  };

  InputSystem.prototype.getJoystickDraw = function () {
    if (this.joyId == null || !this.joyOrigin) return null;
    return {
      ox: this.joyOrigin.x,
      oy: this.joyOrigin.y,
      dx: this.move.x * L.joystickRadius,
      dy: this.move.y * L.joystickRadius
    };
  };

  return { InputSystem: InputSystem };
});
