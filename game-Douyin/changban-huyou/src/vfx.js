/**
 * 汉字特效运行时：消费 spec/vfx-contract.json，把「状态」翻译成可判定的节点变换与粒子。
 *
 * 手册里的三层在这里的对应关系：
 *   node-tween    → 字块节点 scale / scaleX / scaleY / 位移 / 旋转 / 颜色 / 描边
 *   vertex-shader → glyph-deform：逐字横向压缩（glyphScaleX），Canvas 无顶点着色器
 *   particle      → 箭 / 墨水 / 尘土粒子，全部来自对象池
 *   hit-feedback  → 受击目标抖动 ±offset + 水墨粒子 + 屏幕震动
 *
 * 本模块不碰 Canvas 绘制细节，只产出 sample(key)；renderer 负责画。
 * 所有时长、倍率、粒子数都来自契约，逻辑层不得硬编码。
 */
(function (root, factory) {
  'use strict';
  var mod = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = mod;
  root.CBH = root.CBH || {};
  root.CBH.Vfx = mod;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  var hasNode = typeof module === 'object' && module.exports && typeof require === 'function';
  // Node/抖音走 require 链；浏览器直接用 <script src="spec/vfx-contract.js"> 注入的全局
  var Contract = hasNode ? require('./vfx-contract.js') : root.CBH_VFX_CONTRACT;

  var TAU = Math.PI * 2;
  var NUM = ['scale', 'scaleX', 'scaleY', 'glyphScaleX', 'glyphScaleY', 'stroke', 'dx', 'dy', 'advance', 'rot', 'alpha'];

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  function baseSample() {
    return {
      state: 'idle', active: false, t: 0,
      scale: 1, scaleX: 1, scaleY: 1,
      glyphScaleX: 1, glyphScaleY: 1,
      color: null, stroke: 0,
      dx: 0, dy: 0, rot: 0, alpha: 1,
      shaking: false
    };
  }

  function hashKey(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = (h * 16777619) >>> 0;
    }
    return h;
  }

  function parseHex(hex) {
    if (!hex || hex.charAt(0) !== '#') return null;
    var s = hex.slice(1);
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    var n = parseInt(s, 16);
    if (isNaN(n)) return null;
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function mixColor(from, to, p) {
    var a = parseHex(from), b = parseHex(to);
    if (!b) return null;
    if (!a) return to;
    var r = Math.round(a.r + (b.r - a.r) * p);
    var g = Math.round(a.g + (b.g - a.g) * p);
    var bl = Math.round(a.b + (b.b - a.b) * p);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1);
  }

  function ease(name, p) {
    if (p <= 0) return 0;
    if (p >= 1) return 1;
    switch (name) {
      case 'linear': return p;
      case 'inQuad': return p * p;
      case 'outQuad': return 1 - (1 - p) * (1 - p);
      case 'inOutQuad': return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      case 'outCubic': return 1 - Math.pow(1 - p, 3);
      default: return p * p * (3 - 2 * p);
    }
  }

  function findLayer(layers, type) {
    if (!layers) return null;
    for (var i = 0; i < layers.length; i++) if (layers[i].type === type) return layers[i];
    return null;
  }

  function GlyphFx(contract) {
    this.contract = contract || Contract;
    this.units = this.contract.units || {};
    this.bindings = (this.contract.bindings && this.contract.bindings.events) || {};
    this.maxSameType = (this.contract.defaults && this.contract.defaults.maxSameTypeOnScreen) || 20;
    this.instances = [];
    this.feedbacks = [];
    this.particles = [];
    this.pool = { arrow: [], ink: [], dust: [] };
    this.time = 0;
    this.onShake = null;
    this.stats = {
      triggered: 0,
      recycled: 0,
      particlesSpawned: 0,
      pooledReuse: 0,
      peakSameType: 0,
      lastDuration: 0
    };
  }

  GlyphFx.prototype.stateDef = function (unitKey, state) {
    var u = this.units[unitKey];
    if (!u || !u.states) return null;
    return u.states[state] || null;
  };

  GlyphFx.prototype.glyphOf = function (unitKey) {
    var u = this.units[unitKey];
    return u ? u.glyph : unitKey;
  };

  /* --------------------------- 时间轴采样 --------------------------- */

  GlyphFx.prototype.sampleTimeline = function (layer, t) {
    var out = {};
    for (var c = 0; c < NUM.length; c++) out[NUM[c]] = undefined;
    out.scale = 1; out.scaleX = 1; out.scaleY = 1;
    out.glyphScaleX = 1; out.glyphScaleY = 1;
    out.stroke = 0; out.dx = 0; out.dy = 0; out.advance = 0; out.rot = 0; out.alpha = 1;
    out.color = null;

    var timeline = layer.timeline || [];
    for (var i = 0; i < timeline.length; i++) {
      var entry = timeline[i];
      if (t < entry.t) break;
      var dur = entry.duration || 0;
      var p = dur > 0 ? clamp((t - entry.t) / dur, 0, 1) : 1;
      var e = ease(entry.ease || 'inOutQuad', p);
      var startColor = out.color;
      for (var k = 0; k < NUM.length; k++) {
        var ch = NUM[k];
        if (entry[ch] == null) continue;
        out[ch] = out[ch] + (entry[ch] - out[ch]) * e;
      }
      if (entry.color != null) out.color = mixColor(startColor || entry.color, entry.color, e);
    }
    return out;
  };

  /** 逐字压缩包络：0.08→0.18 压到 0.70，0.18→0.25 回弹 */
  GlyphFx.prototype.deformFactor = function (params, t) {
    if (!params) return 0;
    var from = params.from || 0;
    var dur = params.duration || 0;
    var rel = params.releaseAt;
    var relDur = params.releaseDuration || 0;
    var p;
    if (t < from) p = 0;
    else if (t < from + dur) p = dur > 0 ? (t - from) / dur : 1;
    else if (rel == null) p = 1;
    else if (t < rel + relDur) p = relDur > 0 ? 1 - (t - rel) / relDur : 0;
    else p = 0;
    return ease(params.ease || 'inOutQuad', clamp(p, 0, 1));
  };

  GlyphFx.prototype.sampleInstance = function (inst) {
    var out = baseSample();
    out.state = inst.state;
    out.active = true;
    out.t = inst.t;
    var tween = findLayer(inst.layers, 'node-tween');
    if (tween) {
      var ch = this.sampleTimeline(tween, inst.t);
      for (var k = 0; k < NUM.length; k++) out[NUM[k]] = ch[NUM[k]];
      out.color = ch.color;
    }
    var deform = findLayer(inst.layers, 'glyph-deform');
    if (deform && deform.params) {
      var f = this.deformFactor(deform.params, inst.t);
      var amount = deform.params.amount || 0;
      var axis = deform.params.axis || 'x';
      if (axis === 'x' || axis === 'xy') out.glyphScaleX = Math.min(out.glyphScaleX, 1 - amount * f);
      if (axis === 'y' || axis === 'xy') out.glyphScaleY = Math.min(out.glyphScaleY, 1 - amount * f);
    }
    if (out.advance) {
      out.dx += Math.cos(inst.angle || 0) * out.advance;
      out.dy += Math.sin(inst.angle || 0) * out.advance;
    }
    return out;
  };

  /** 渲染层唯一入口：任意 key 都能取到当前变换（没有特效时是呼吸 idle） */
  GlyphFx.prototype.sample = function (key, unitKey) {
    var out = baseSample();
    var inst = this.instanceOf(key);
    if (inst) {
      out = this.sampleInstance(inst);
    } else if (unitKey) {
      var idle = this.stateDef(unitKey, 'idle');
      var layer = idle && findLayer(idle.layers, 'node-tween');
      if (layer) {
        var phase = (hashKey(key) % 1000) / 1000;
        var loop = idle.totalDuration || 2.4;
        var t = (this.time + phase * loop) % loop;
        var ch = this.sampleTimeline(layer, t);
        for (var k = 0; k < NUM.length; k++) out[NUM[k]] = ch[NUM[k]];
        out.state = 'idle';
      }
    }

    var fb = this.feedbackOf(key);
    if (fb) {
      var p = fb.duration > 0 ? clamp(fb.t / fb.duration, 0, 1) : 1;
      out.dx += Math.sin(p * Math.PI * 6) * fb.offset;
      out.dy += Math.cos(p * Math.PI * 4) * fb.offset * 0.7;
      out.shaking = true;
    }
    return out;
  };

  GlyphFx.prototype.instanceOf = function (key) {
    for (var i = this.instances.length - 1; i >= 0; i--) {
      if (this.instances[i].key === key) return this.instances[i];
    }
    return null;
  };

  GlyphFx.prototype.feedbackOf = function (key) {
    for (var i = this.feedbacks.length - 1; i >= 0; i--) {
      if (this.feedbacks[i].targetKey === key) return this.feedbacks[i];
    }
    return null;
  };

  /* --------------------------- 触发 --------------------------- */

  GlyphFx.prototype.countSameType = function (unitKey, state) {
    var n = 0;
    for (var i = 0; i < this.instances.length; i++) {
      if (this.instances[i].unitKey === unitKey && this.instances[i].state === state) n++;
    }
    return n;
  };

  GlyphFx.prototype.trigger = function (unitKey, state, opts) {
    opts = opts || {};
    var def = this.stateDef(unitKey, state);
    if (!def) return null;
    var key = opts.key || unitKey;

    // 同一个 key 同时只保留一个状态表现，避免缩放叠乘导致不可判定
    for (var i = this.instances.length - 1; i >= 0; i--) {
      if (this.instances[i].key === key) this.instances.splice(i, 1);
    }

    var counts = def.countsAsEffect !== false && (!def.performance || def.performance.countsAsEffect !== false);
    if (counts) {
      while (this.countSameType(unitKey, state) >= this.maxSameType) {
        var oldest = -1;
        for (var k = 0; k < this.instances.length; k++) {
          var it = this.instances[k];
          if (it.unitKey !== unitKey || it.state !== state) continue;
          if (oldest < 0 || it.t > this.instances[oldest].t) oldest = k;
        }
        if (oldest < 0) break;
        this.instances.splice(oldest, 1);
        this.stats.recycled++;
      }
      var now = this.countSameType(unitKey, state);
      if (now + 1 > this.stats.peakSameType) this.stats.peakSameType = now + 1;
    }

    var inst = {
      key: key,
      unitKey: unitKey,
      state: state,
      def: def,
      layers: def.layers || [],
      t: 0,
      dur: def.totalDuration || 0,
      angle: opts.angle || 0,
      x: opts.x || 0,
      y: opts.y || 0,
      targetKey: opts.targetKey || null,
      targetX: opts.targetX != null ? opts.targetX : (opts.x || 0),
      targetY: opts.targetY != null ? opts.targetY : (opts.y || 0),
      fired: []
    };
    this.instances.push(inst);
    this.stats.triggered++;

    // emitAt = 0 的层立即触发（受击抖动、身死墨点）
    for (var l = 0; l < inst.layers.length; l++) {
      var layer = inst.layers[l];
      if (layer.emitAt != null && layer.emitAt <= 0) {
        this.emitLayer(inst, layer, l);
      }
    }
    return inst;
  };

  GlyphFx.prototype.stop = function (key) {
    for (var i = this.instances.length - 1; i >= 0; i--) {
      if (this.instances[i].key === key) this.instances.splice(i, 1);
    }
  };

  GlyphFx.prototype.stopAll = function () {
    this.instances.length = 0;
    this.feedbacks.length = 0;
    for (var i = 0; i < this.particles.length; i++) this.release(this.particles[i]);
    this.particles.length = 0;
  };

  /* --------------------------- 事件绑定 --------------------------- */

  GlyphFx.prototype.resolveUnit = function (binding, ev) {
    if (binding.unit) return binding.unit;
    if (binding.unitField && ev[binding.unitField]) return ev[binding.unitField];
    if (binding.unitMap) {
      var map = this.contract[binding.unitMap] || {};
      return map[ev[binding.mapField]];
    }
    return null;
  };

  GlyphFx.prototype.handleEvents = function (events) {
    if (!events || !events.length) return 0;
    var n = 0;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      var binding = this.bindings[ev.type];
      if (!binding) continue;
      var unitKey = this.resolveUnit(binding, ev);
      if (!unitKey) continue;
      var key = binding.key || (binding.keyPrefix + ev[binding.idField]);
      if (!key || key.indexOf('undefined') >= 0) continue;

      var opts = { key: key, x: ev.x || 0, y: ev.y || 0 };
      if (ev.angle != null) opts.angle = ev.angle;
      if (ev.targetId != null) opts.targetKey = 'e' + ev.targetId;
      if (ev.tx != null) {
        opts.targetX = ev.tx;
        opts.targetY = ev.ty;
        opts.angle = Math.atan2(ev.ty - (ev.y || 0), ev.tx - (ev.x || 0));
      }
      if (this.trigger(unitKey, binding.state, opts)) n++;
    }
    return n;
  };

  /* --------------------------- 发射 / 粒子 --------------------------- */

  GlyphFx.prototype.emitLayer = function (inst, layer, index) {
    if (inst.fired[index]) return;
    inst.fired[index] = true;
    if (layer.type === 'particle') {
      this.emitParticles(inst, layer);
    } else if (layer.type === 'hit-feedback') {
      var tx = inst.targetX;
      var ty = inst.targetY;
      var targetKey = layer.target === 'self' ? inst.key : (inst.targetKey || inst.key);
      this.feedbacks.push({
        targetKey: targetKey,
        t: 0,
        duration: layer.duration || 0.1,
        offset: layer.offset || 0,
        x: layer.target === 'self' ? inst.x : tx,
        y: layer.target === 'self' ? inst.y : ty
      });
      this.burst(layer.particleType || 'ink', layer.particleCount || 0,
        layer.target === 'self' ? inst.x : tx,
        layer.target === 'self' ? inst.y : ty,
        layer.particleLife || 0.12, 150);
      if (layer.screenShake && this.onShake) this.onShake(layer.screenShake);
    }
  };

  GlyphFx.prototype.emitParticles = function (inst, layer) {
    var count = layer.count || 1;
    var angle = inst.angle || 0;
    var dir = layer.direction || 'forward';
    for (var i = 0; i < count; i++) {
      var a;
      if (dir === 'right') a = 0;
      else if (dir === 'radial') a = rnd(0, TAU);
      else if (dir === 'back') a = angle + Math.PI + rnd(-0.25, 0.25);
      else if (dir === 'up') a = -Math.PI / 2;
      else a = angle + rnd(-0.12, 0.12);
      this.spawnParticle(
        layer.particleType || 'ink',
        inst.x, inst.y,
        a,
        (layer.speed || 200) * rnd(0.88, 1.12),
        (layer.life || 0.2) * rnd(0.9, 1.1),
        layer.size || 5,
        layer.color || '#241C17'
      );
    }
  };

  GlyphFx.prototype.burst = function (type, count, x, y, life, speed) {
    for (var i = 0; i < count; i++) {
      this.spawnParticle(type, x, y, rnd(0, TAU), speed * rnd(0.55, 1.15), life * rnd(0.85, 1.2),
        type === 'ink' ? rnd(3, 6) : 4, type === 'ink' ? '#3A2A20' : '#6A5440');
    }
  };

  GlyphFx.prototype.spawnParticle = function (type, x, y, angle, speed, life, size, color) {
    var p = this.pool[type] && this.pool[type].length ? this.pool[type].pop() : {};
    if (p.__reused) this.stats.pooledReuse++;
    p.__reused = true;
    p.type = type;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * speed;
    p.vy = Math.sin(angle) * speed;
    p.angle = angle;
    p.life = life;
    p.maxLife = life;
    p.size = size;
    p.color = color;
    p.rot = rnd(0, TAU);
    p.spin = rnd(-6, 6);
    this.particles.push(p);
    this.stats.particlesSpawned++;
    return p;
  };

  GlyphFx.prototype.release = function (p) {
    var bucket = this.pool[p.type];
    if (!bucket) return;
    var cap = (this.contract.defaults && this.contract.defaults.poolSize && this.contract.defaults.poolSize[p.type]) || 64;
    if (bucket.length < cap) bucket.push(p);
  };

  /* --------------------------- 更新 --------------------------- */

  GlyphFx.prototype.update = function (dt) {
    if (!(dt > 0)) return;
    if (dt > 0.05) dt = 0.05;
    this.time += dt;
    var i, l;

    for (i = this.instances.length - 1; i >= 0; i--) {
      var inst = this.instances[i];
      var prev = inst.t;
      inst.t += dt;
      for (l = 0; l < inst.layers.length; l++) {
        var layer = inst.layers[l];
        if (layer.emitAt == null) continue;
        if (layer.emitAt > 0 && prev < layer.emitAt && inst.t >= layer.emitAt) {
          this.emitLayer(inst, layer, l);
        }
      }
      if (inst.t >= inst.dur) this.instances.splice(i, 1);
    }

    for (i = this.feedbacks.length - 1; i >= 0; i--) {
      this.feedbacks[i].t += dt;
      if (this.feedbacks[i].t >= this.feedbacks[i].duration) this.feedbacks.splice(i, 1);
    }

    for (i = this.particles.length - 1; i >= 0; i--) {
      var p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        this.release(p);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      if (p.type === 'arrow') {
        p.vx *= Math.exp(-0.6 * dt);
        p.vy *= Math.exp(-0.6 * dt);
      } else {
        p.vx *= Math.exp(-2.6 * dt);
        p.vy *= Math.exp(-2.6 * dt);
        p.vy += (p.type === 'ink' ? 40 : 120) * dt;
      }
    }
  };

  /* --------------------------- 绘制 --------------------------- */

  GlyphFx.prototype.drawWorld = function (ctx) {
    for (var i = 0; i < this.particles.length; i++) {
      var p = this.particles[i];
      var a = clamp(p.life / p.maxLife, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      if (p.type === 'arrow') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.angle);
        ctx.strokeStyle = 'rgba(44,32,22,0.92)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-16, 0);
        ctx.lineTo(7, 0);
        ctx.stroke();
        ctx.fillStyle = p.color || '#241C17';
        ctx.beginPath();
        ctx.moveTo(12, 0);
        ctx.lineTo(3, -4.5);
        ctx.lineTo(3, 4.5);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(163,52,42,0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-14, 0);
        ctx.lineTo(-20, -4);
        ctx.moveTo(-14, 0);
        ctx.lineTo(-20, 4);
        ctx.stroke();
      } else if (p.type === 'ink') {
        ctx.fillStyle = p.color || '#3A2A20';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.35 + a * 0.65), 0, TAU);
        ctx.fill();
        ctx.globalAlpha = a * 0.35;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.4 - a * 0.4), 0, TAU);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color || '#6A5440';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.6), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  };

  /* --------------------------- 调试 / QA --------------------------- */

  GlyphFx.prototype.snapshot = function () {
    var counts = {};
    for (var i = 0; i < this.particles.length; i++) {
      counts[this.particles[i].type] = (counts[this.particles[i].type] || 0) + 1;
    }
    return {
      time: this.time,
      maxSameType: this.maxSameType,
      instances: this.instances.map(function (it) {
        return {
          key: it.key, unit: it.unitKey, glyph: it.def.unit,
          state: it.state, t: Number(it.t.toFixed(4)), dur: it.dur
        };
      }),
      feedbacks: this.feedbacks.map(function (fb) {
        return { target: fb.targetKey, t: Number(fb.t.toFixed(4)), duration: fb.duration, offset: fb.offset, x: fb.x, y: fb.y };
      }),
      particles: counts,
      particleTotal: this.particles.length,
      stats: {
        triggered: this.stats.triggered,
        recycled: this.stats.recycled,
        particlesSpawned: this.stats.particlesSpawned,
        pooledReuse: this.stats.pooledReuse,
        peakSameType: this.stats.peakSameType,
        pool: { arrow: this.pool.arrow.length, ink: this.pool.ink.length, dust: this.pool.dust.length }
      }
    };
  };

  return { GlyphFx: GlyphFx };
});
