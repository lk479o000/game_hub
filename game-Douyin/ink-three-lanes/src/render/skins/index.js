/**
 * 皮肤注册表（顺序即「切换皮肤」按钮的循环顺序）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./ink.js'), require('./taoist.js'), require('./shadow.js'));
  } else {
    root.InkLanes = root.InkLanes || {};
    root.InkLanes.SkinList = factory(
      root.InkLanes.Skins.ink, root.InkLanes.Skins.taoist, root.InkLanes.Skins.shadow
    );
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (ink, taoist, shadow) {
  'use strict';

  var list = [ink, taoist, shadow].sort(function (a, b) { return a.order - b.order; });
  var byId = {};
  list.forEach(function (s) { byId[s.id] = s; });

  function next(id) {
    var idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) idx = i;
    return list[(idx + 1) % list.length];
  }

  return { list: list, byId: byId, next: next, first: list[0] };
}));
