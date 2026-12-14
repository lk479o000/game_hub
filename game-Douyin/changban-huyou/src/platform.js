/**
 * 平台适配：抖音小游戏（tt）优先，浏览器自动降级。
 * 统一提供 canvas / 尺寸 / 触摸 / 存储 / 音频 / 震动 / 帧循环。
 */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Platform = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  function getTT() {
    return (root && typeof root.tt !== 'undefined' && root.tt && typeof root.tt.createCanvas === 'function') ? root.tt : null;
  }

  function createStorage(tt) {
    if (tt && typeof tt.getStorageSync === 'function') {
      return {
        get: function (key, fallback) {
          try {
            var v = tt.getStorageSync(key);
            return v === '' || v == null ? fallback : v;
          } catch (e) { return fallback; }
        },
        set: function (key, value) {
          try { tt.setStorageSync(key, value); } catch (e) { /* ignore */ }
        }
      };
    }
    var ls = null;
    try { ls = root.localStorage; } catch (e) { ls = null; }
    return {
      get: function (key, fallback) {
        try {
          var v = ls && ls.getItem(key);
          return v == null ? fallback : v;
        } catch (e) { return fallback; }
      },
      set: function (key, value) {
        try { if (ls) ls.setItem(key, String(value)); } catch (e) { /* ignore */ }
      }
    };
  }

  function createTT(tt) {
    var canvas = tt.createCanvas();
    var sys = {};
    try { sys = tt.getSystemInfoSync() || {}; } catch (e) { sys = {}; }
    var width = sys.windowWidth || sys.screenWidth || 375;
    var height = sys.windowHeight || sys.screenHeight || 667;
    var dpr = Math.min(sys.pixelRatio || 2, 3);
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);

    var pointerHandler = null;
    var resizeHandler = null;

    function emitTouches(list, type) {
      if (!pointerHandler) return;
      for (var i = 0; i < list.length; i++) {
        var t = list[i];
        pointerHandler({
          type: type,
          id: t.identifier != null ? t.identifier : i,
          x: t.clientX != null ? t.clientX : (t.x || 0),
          y: t.clientY != null ? t.clientY : (t.y || 0)
        });
      }
    }

    if (typeof tt.onTouchStart === 'function') {
      tt.onTouchStart(function (res) { emitTouches(res.changedTouches || res.touches || [], 'down'); });
      tt.onTouchMove(function (res) { emitTouches(res.touches || res.changedTouches || [], 'move'); });
      tt.onTouchEnd(function (res) { emitTouches(res.changedTouches || [], 'up'); });
      if (typeof tt.onTouchCancel === 'function') {
        tt.onTouchCancel(function (res) { emitTouches(res.changedTouches || [], 'up'); });
      }
    }

    if (typeof tt.onWindowResize === 'function') {
      tt.onWindowResize(function (res) {
        try {
          var s = tt.getSystemInfoSync() || {};
          width = (res && res.windowWidth) || s.windowWidth || width;
          height = (res && res.windowHeight) || s.windowHeight || height;
          dpr = Math.min((res && res.pixelRatio) || s.pixelRatio || dpr, 3);
          canvas.width = Math.floor(width * dpr);
          canvas.height = Math.floor(height * dpr);
          if (resizeHandler) resizeHandler(width, height, dpr);
        } catch (e) { /* ignore */ }
      });
    }

    if (typeof tt.onShow === 'function') {
      tt.onShow(function () { if (root.__cbhOnShow) root.__cbhOnShow(); });
    }
    if (typeof tt.onHide === 'function') {
      tt.onHide(function () { if (root.__cbhOnHide) root.__cbhOnHide(); });
    }

    var raf = (typeof root.requestAnimationFrame === 'function')
      ? function (cb) { return root.requestAnimationFrame(cb); }
      : function (cb) { return root.setTimeout(function () { cb(Date.now()); }, 16); };
    var caf = (typeof root.cancelAnimationFrame === 'function')
      ? function (id) { return root.cancelAnimationFrame(id); }
      : function (id) { return root.clearTimeout(id); };

    return {
      kind: 'tt',
      isTT: true,
      canvas: canvas,
      getSize: function () { return { width: width, height: height, dpr: dpr }; },
      onPointer: function (fn) { pointerHandler = fn; },
      onResize: function (fn) { resizeHandler = fn; },
      storage: createStorage(tt),
      raf: raf,
      caf: caf,
      now: function () {
        if (root.performance && typeof root.performance.now === 'function') return root.performance.now();
        return Date.now();
      },
      vibrate: function (type) {
        try {
          if (typeof tt.vibrateShort === 'function') tt.vibrateShort({ type: type || 'light' });
        } catch (e) { /* ignore */ }
      },
      toast: function (text) {
        try {
          if (typeof tt.showToast === 'function') tt.showToast({ title: text, icon: 'none', duration: 1400 });
        } catch (e) { /* ignore */ }
      },
      createAudio: function (bank, isEnabled, volume) {
        var pool = [];
        var cursor = 0;
        function ctx() {
          if (!pool.length && typeof tt.createInnerAudioContext === 'function') {
            for (var i = 0; i < 4; i++) {
              try {
                var ac = tt.createInnerAudioContext();
                ac.volume = volume;
                pool.push(ac);
              } catch (e) { /* ignore */ }
            }
          }
          return pool.length ? pool[cursor++ % pool.length] : null;
        }
        return {
          kind: 'tt',
          play: function (name) {
            if (!isEnabled()) return;
            var sound = bank[name];
            if (!sound) return;
            var ac = ctx();
            if (!ac) return;
            try {
              ac.stop();
              ac.src = 'data:audio/wav;base64,' + sound.base64;
              ac.play();
            } catch (e) { /* ignore */ }
          },
          unlock: function () {}
        };
      }
    };
  }

  function createBrowser() {
    var doc = root.document;
    var canvas = doc.getElementById('game-canvas');
    if (!canvas) {
      canvas = doc.createElement('canvas');
      canvas.id = 'game-canvas';
      doc.body.appendChild(canvas);
    }
    canvas.style.position = 'fixed';
    canvas.style.left = '0';
    canvas.style.top = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.touchAction = 'none';
    canvas.style.background = '#171310';

    var pointerHandler = null;
    var resizeHandler = null;

    function size() {
      return {
        width: root.innerWidth || doc.documentElement.clientWidth || 375,
        height: root.innerHeight || doc.documentElement.clientHeight || 667,
        dpr: Math.min(root.devicePixelRatio || 1, 3)
      };
    }

    var s = size();
    canvas.width = Math.floor(s.width * s.dpr);
    canvas.height = Math.floor(s.height * s.dpr);

    function rel(e) {
      var r = canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    canvas.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      if (canvas.setPointerCapture) {
        try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      }
      var p = rel(e);
      if (pointerHandler) pointerHandler({ type: 'down', id: e.pointerId, x: p.x, y: p.y });
    });
    canvas.addEventListener('pointermove', function (e) {
      e.preventDefault();
      var p = rel(e);
      if (pointerHandler) pointerHandler({ type: 'move', id: e.pointerId, x: p.x, y: p.y });
    });
    function up(e) {
      e.preventDefault();
      var p = rel(e);
      if (pointerHandler) pointerHandler({ type: 'up', id: e.pointerId, x: p.x, y: p.y });
    }
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
    canvas.addEventListener('pointerleave', function (e) {
      if (e.buttons === 0) up(e);
    });
    canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

    root.addEventListener('resize', function () {
      var n = size();
      canvas.width = Math.floor(n.width * n.dpr);
      canvas.height = Math.floor(n.height * n.dpr);
      if (resizeHandler) resizeHandler(n.width, n.height, n.dpr);
    });

    var AudioCtor = root.AudioContext || root.webkitAudioContext;
    return {
      kind: 'browser',
      isTT: false,
      canvas: canvas,
      getSize: size,
      onPointer: function (fn) { pointerHandler = fn; },
      onResize: function (fn) { resizeHandler = fn; },
      storage: createStorage(null),
      raf: function (cb) { return root.requestAnimationFrame(cb); },
      caf: function (id) { return root.cancelAnimationFrame(id); },
      now: function () { return root.performance ? root.performance.now() : Date.now(); },
      vibrate: function (type) {
        try {
          if (root.navigator && typeof root.navigator.vibrate === 'function') {
            root.navigator.vibrate(type === 'heavy' ? 30 : 12);
          }
        } catch (e) { /* ignore */ }
      },
      toast: function () {},
      createAudio: function (bank, isEnabled, volume) {
        var actx = null;
        var buffers = {};
        var decoding = false;

        function ensure() {
          if (!AudioCtor) return null;
          if (!actx) {
            try { actx = new AudioCtor(); } catch (e) { actx = null; }
          }
          if (actx && actx.state === 'suspended' && actx.resume) actx.resume();
          return actx;
        }

        function decodeAll() {
          if (decoding || !actx) return;
          decoding = true;
          Object.keys(bank).forEach(function (name) {
            var bytes = bank[name].wav;
            var copy = new Uint8Array(bytes.length);
            copy.set(bytes);
            try {
              actx.decodeAudioData(copy.buffer, function (buf) {
                buffers[name] = buf;
              }, function () { /* ignore */ });
            } catch (e) { /* ignore */ }
          });
        }

        return {
          kind: 'browser',
          play: function (name) {
            if (!isEnabled()) return;
            var ctx = ensure();
            if (!ctx) return;
            if (!decoding) decodeAll();
            var buf = buffers[name];
            if (!buf) return;
            try {
              var src = ctx.createBufferSource();
              src.buffer = buf;
              var gain = ctx.createGain();
              gain.gain.value = volume;
              src.connect(gain);
              gain.connect(ctx.destination);
              src.start(0);
            } catch (e) { /* ignore */ }
          },
          unlock: function () { ensure(); decodeAll(); }
        };
      }
    };
  }

  function create() {
    var tt = getTT();
    return tt ? createTT(tt) : createBrowser();
  }

  return { create: create, getTT: getTT };
});
