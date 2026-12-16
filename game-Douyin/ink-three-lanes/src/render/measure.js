/**
 * 绘图操作记录器：把 Canvas2D 调用折算成几何外接框。
 *
 * 用途：验证「三套皮肤同尺寸」——同一单位 box 交给不同皮肤的 painter，
 * 记录它们真正画出来的范围，断言不越界、且外接框与规范 box 完全一致。
 * 同时被浏览器端（window.SkinMetrics）与 Node 单测复用。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.Measure = factory();
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function matrixMultiply(m, n) {
    return [
      m[0] * n[0] + m[2] * n[1],
      m[1] * n[0] + m[3] * n[1],
      m[0] * n[2] + m[2] * n[3],
      m[1] * n[2] + m[3] * n[3],
      m[0] * n[4] + m[2] * n[5] + m[4],
      m[1] * n[4] + m[3] * n[5] + m[5]
    ];
  }

  function Recorder() {
    this.matrix = [1, 0, 0, 1, 0, 0];
    this.stack = [];
    this.path = [];
    this.minX = Infinity;
    this.minY = Infinity;
    this.maxX = -Infinity;
    this.maxY = -Infinity;
    this.ops = 0;
    this.font = '10px sans-serif';
    this.textAlign = 'start';
    this.textBaseline = 'alphabetic';
    this.fillStyle = '#000';
    this.strokeStyle = '#000';
    this.lineWidth = 1;
    this.globalAlpha = 1;
    this.globalCompositeOperation = 'source-over';
    this.lineCap = 'butt';
    this.lineJoin = 'miter';
    this.shadowBlur = 0;
    this.shadowColor = 'transparent';
    this.shadowOffsetX = 0;
    this.shadowOffsetY = 0;
    this.imageSmoothingEnabled = true;
    this.canvas = { width: 480, height: 854 };
  }

  Recorder.prototype.point = function (x, y) {
    var m = this.matrix;
    var px = m[0] * x + m[2] * y + m[4];
    var py = m[1] * x + m[3] * y + m[5];
    if (px < this.minX) this.minX = px;
    if (py < this.minY) this.minY = py;
    if (px > this.maxX) this.maxX = px;
    if (py > this.maxY) this.maxY = py;
  };

  Recorder.prototype.corner = function (x, y) {
    this.point(x, y);
  };

  Recorder.prototype.save = function () { this.stack.push(this.matrix.slice()); };
  Recorder.prototype.restore = function () {
    if (this.stack.length) this.matrix = this.stack.pop();
  };

  Recorder.prototype.translate = function (x, y) {
    this.matrix = matrixMultiply(this.matrix, [1, 0, 0, 1, x, y]);
  };
  Recorder.prototype.scale = function (x, y) {
    this.matrix = matrixMultiply(this.matrix, [x, 0, 0, y, 0, 0]);
  };
  Recorder.prototype.rotate = function (rad) {
    var c = Math.cos(rad);
    var s = Math.sin(rad);
    this.matrix = matrixMultiply(this.matrix, [c, s, -s, c, 0, 0]);
  };
  Recorder.prototype.transform = function (a, b, c, d, e, f) {
    this.matrix = matrixMultiply(this.matrix, [a, b, c, d, e, f]);
  };
  Recorder.prototype.setTransform = function (a, b, c, d, e, f) {
    this.matrix = [a, b, c, d, e, f];
  };
  Recorder.prototype.resetTransform = function () { this.matrix = [1, 0, 0, 1, 0, 0]; };

  Recorder.prototype.beginPath = function () { this.path = []; };
  Recorder.prototype.closePath = function () {};
  Recorder.prototype.moveTo = function (x, y) { this.path.push([x, y]); };
  Recorder.prototype.lineTo = function (x, y) { this.path.push([x, y]); };
  Recorder.prototype.quadraticCurveTo = function (cx, cy, x, y) {
    this.path.push([cx, cy], [x, y]);
  };
  Recorder.prototype.bezierCurveTo = function (c1x, c1y, c2x, c2y, x, y) {
    this.path.push([c1x, c1y], [c2x, c2y], [x, y]);
  };
  Recorder.prototype.arc = function (x, y, r) {
    this.path.push([x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]);
  };
  Recorder.prototype.ellipse = function (x, y, rx, ry) {
    this.path.push([x - rx, y - ry], [x + rx, y - ry], [x + rx, y + ry], [x - rx, y + ry]);
  };
  Recorder.prototype.arcTo = function (x1, y1, x2, y2) {
    this.path.push([x1, y1], [x2, y2]);
  };
  Recorder.prototype.rect = function (x, y, w, h) {
    this.path.push([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
  };

  Recorder.prototype.commitPath = function () {
    for (var i = 0; i < this.path.length; i++) this.point(this.path[i][0], this.path[i][1]);
    this.path = [];
    this.ops++;
  };
  Recorder.prototype.fill = function () { this.commitPath(); };
  Recorder.prototype.stroke = function () { this.commitPath(); };
  Recorder.prototype.clip = function () { this.path = []; };

  Recorder.prototype.fillRect = function (x, y, w, h) {
    this.corner(x, y); this.corner(x + w, y + h);
    this.ops++;
  };
  Recorder.prototype.strokeRect = function (x, y, w, h) {
    this.corner(x, y); this.corner(x + w, y + h);
    this.ops++;
  };
  Recorder.prototype.clearRect = function () {};

  function fontSizeOf(font) {
    var m = /(\d+(?:\.\d+)?)px/.exec(String(font || ''));
    return m ? parseFloat(m[1]) : 10;
  }

  Recorder.prototype.measureText = function (text) {
    var size = fontSizeOf(this.font);
    var str = String(text);
    var cjk = /[\u4e00-\u9fff]/.test(str);
    var unit = cjk ? 0.96 : 0.56;
    return { width: str.length * size * unit };
  };

  Recorder.prototype.fillText = function (text, x, y) {
    var size = fontSizeOf(this.font);
    var w = this.measureText(text).width;
    var left = x;
    if (this.textAlign === 'center') left = x - w / 2;
    else if (this.textAlign === 'right' || this.textAlign === 'end') left = x - w;
    var top = y - size * 0.8;
    if (this.textBaseline === 'middle') top = y - size / 2;
    else if (this.textBaseline === 'top' || this.textBaseline === 'hanging') top = y;
    else if (this.textBaseline === 'bottom') top = y - size;
    this.corner(left, top);
    this.corner(left + w, top + size);
    this.ops++;
  };
  Recorder.prototype.strokeText = Recorder.prototype.fillText;

  Recorder.prototype.drawImage = function () {
    var args = arguments;
    var dx = 0, dy = 0, dw = 0, dh = 0;
    if (args.length === 3) {
      dw = args[1]; dh = args[2];
    } else if (args.length === 5) {
      dx = args[1]; dy = args[2]; dw = args[3]; dh = args[4];
    } else if (args.length === 9) {
      dx = args[5]; dy = args[6]; dw = args[7]; dh = args[8];
    }
    this.corner(dx, dy);
    this.corner(dx + dw, dy + dh);
    this.ops++;
  };

  Recorder.prototype.createLinearGradient = function () {
    return { addColorStop: function () {} };
  };
  Recorder.prototype.createRadialGradient = function () {
    return { addColorStop: function () {} };
  };
  Recorder.prototype.createPattern = function () { return null; };
  Recorder.prototype.setLineDash = function () {};
  Recorder.prototype.getLineDash = function () { return []; };

  Recorder.prototype.reset = function () {
    this.matrix = [1, 0, 0, 1, 0, 0];
    this.stack = [];
    this.path = [];
    this.minX = Infinity;
    this.minY = Infinity;
    this.maxX = -Infinity;
    this.maxY = -Infinity;
    this.ops = 0;
    this.font = '10px sans-serif';
    this.textAlign = 'start';
    this.textBaseline = 'alphabetic';
  };

  Recorder.prototype.result = function () {
    if (this.ops === 0) return { x: 0, y: 0, w: 0, h: 0, ops: 0 };
    return {
      x: this.minX,
      y: this.minY,
      w: this.maxX - this.minX,
      h: this.maxY - this.minY,
      ops: this.ops
    };
  };

  /**
   * 用某个 painter 在固定 box 里画一个单位，返回实际绘制外接框。
   * draw(ctx, box) 由调用方提供（皮肤模块的 hero/monster/... 方法）。
   */
  function measureDraw(draw, box) {
    var rec = new Recorder();
    draw(rec, box);
    return rec.result();
  }

  return { Recorder: Recorder, measureDraw: measureDraw };
}));
