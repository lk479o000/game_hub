/**
 * 存档读写与容错。storage 由平台适配器提供（localStorage / tt 存储）。
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./config.js'));
  } else {
    root.SlapStorm = root.SlapStorm || {};
    root.SlapStorm.Save = factory(root.SlapStorm.Config);
  }
}(typeof globalThis !== 'undefined' ? globalThis : this, function (CONFIG) {
  'use strict';

  function read(storage, key) {
    if (!storage || !storage.get) return null;
    try {
      var raw = storage.get(key || CONFIG.saveKey);
      if (!raw) return null;
      var data = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!data || typeof data !== 'object') return null;
      if (data.v !== 1 && data.v !== 2 && data.v !== 3 && data.v !== 4 && data.v !== 5) return null;
      return data;
    } catch (error) {
      return null;
    }
  }

  function write(storage, data, key) {
    if (!storage || !storage.set || !data) return false;
    try {
      storage.set(key || CONFIG.saveKey, JSON.stringify(data));
      return true;
    } catch (error) {
      return false;
    }
  }

  function clear(storage, key) {
    if (!storage) return false;
    try {
      if (storage.remove) storage.remove(key || CONFIG.saveKey);
      else storage.set(key || CONFIG.saveKey, '');
      return true;
    } catch (error) {
      return false;
    }
  }

  return { read: read, write: write, clear: clear };
}));
