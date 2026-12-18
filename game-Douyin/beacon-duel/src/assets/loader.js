;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./placeholders.js'));
  } else {
    root.BD = root.BD || {};
    root.BD.Assets = factory(root.BD.Placeholders);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (PH) {
  'use strict';

  var cache = Object.create(null);
  var manifest = null;
  var byPath = Object.create(null);

  function indexManifest(m) {
    byPath = Object.create(null);
    var list = (m && m.entries) || [];
    for (var i = 0; i < list.length; i++) {
      byPath[list[i].path] = list[i];
    }
  }

  function metaOf(path) {
    return byPath[path] || null;
  }

  function sizeOf(path) {
    var m = metaOf(path);
    if (m && m.width && m.height) return { w: m.width, h: m.height };
    return { w: 64, h: 64 };
  }

  function loadManifest(cb) {
    if (manifest) { cb && cb(manifest); return Promise.resolve(manifest); }
    if (typeof require === 'function') {
      try {
        manifest = require('./manifest.json');
        indexManifest(manifest);
        cb && cb(manifest);
        return Promise.resolve(manifest);
      } catch (e) { /* fallthrough */ }
    }
    if (typeof fetch === 'function') {
      return fetch('src/assets/manifest.json').then(function (r) { return r.json(); }).then(function (m) {
        manifest = m;
        indexManifest(m);
        cb && cb(m);
        return m;
      }).catch(function () {
        manifest = { entries: [] };
        indexManifest(manifest);
        cb && cb(manifest);
        return manifest;
      });
    }
    manifest = { entries: [] };
    indexManifest(manifest);
    cb && cb(manifest);
    return Promise.resolve(manifest);
  }

  /** 尝试从 assets/ 加载自有文件；失败则按参考像素占位。不读取 temp/zyyad。 */
  function resolveUrl(relPath) {
    return 'assets/' + relPath.replace(/^resources\//, 'resources/');
  }

  function get(path) {
    if (cache[path]) return cache[path];
    var sz = sizeOf(path);
    cache[path] = {
      path: path,
      ready: false,
      placeholder: true,
      img: null,
      width: sz.w,
      height: sz.h
    };
    return cache[path];
  }

  function preload(path, cb) {
    var entry = get(path);
    if (entry.ready) { cb && cb(entry); return; }
    var sz = sizeOf(path);
    entry.width = sz.w;
    entry.height = sz.h;
    if (typeof Image === 'undefined') {
      entry.ready = true;
      entry.placeholder = true;
      cb && cb(entry);
      return;
    }
    var img = new Image();
    img.onload = function () {
      entry.img = img;
      entry.placeholder = false;
      entry.ready = true;
      entry.width = img.naturalWidth || sz.w;
      entry.height = img.naturalHeight || sz.h;
      cb && cb(entry);
    };
    img.onerror = function () {
      entry.img = PH.makeImage(path, sz.w, sz.h);
      entry.placeholder = true;
      entry.ready = true;
      cb && cb(entry);
    };
    img.src = resolveUrl(path);
  }

  function draw(ctx, path, x, y, w, h) {
    var e = get(path);
    var sz = sizeOf(path);
    var dw = w != null ? w : sz.w;
    var dh = h != null ? h : sz.h;
    if (e.img && !e.placeholder) {
      ctx.drawImage(e.img, x, y, dw, dh);
    } else {
      PH.draw(ctx, path, x, y, dw, dh, sz.w, sz.h);
    }
  }

  return {
    loadManifest: loadManifest,
    get: get,
    metaOf: metaOf,
    sizeOf: sizeOf,
    preload: preload,
    draw: draw,
    resolveUrl: resolveUrl
  };
});
