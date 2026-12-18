/*
 * 联机客户端：房间 create/join/速配 + op 中继
 * 协议形状对齐参考私服，实现自研。
 */
;(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../core/config.js'));
  } else {
    root.BD = root.BD || {};
    root.BD.Pvp = factory(root.BD.Config);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (C) {
  'use strict';

  function create(opts) {
    opts = opts || {};
    var url = opts.url || C.PVP.defaultUrl;
    var key = opts.key || ('p' + Math.floor(Math.random() * 1e6));
    var ws = null;
    var state = {
      connected: false,
      roomCode: null,
      roomReady: false,
      peerId: null,
      selfId: null,
      status: '未连接',
      lastError: null
    };
    var handlers = {
      onRoom: null,
      onPaired: null,
      onOp: null,
      onPeerLeft: null,
      onStatus: null
    };

    function setStatus(s) {
      state.status = s;
      if (handlers.onStatus) handlers.onStatus(s);
    }

    function send(obj) {
      if (!ws || ws.readyState !== 1) return false;
      try { ws.send(JSON.stringify(obj)); return true; } catch (e) { return false; }
    }

    function connect() {
      if (typeof WebSocket === 'undefined') {
        setStatus('当前环境无 WebSocket');
        return;
      }
      try {
        ws = new WebSocket(url);
      } catch (e) {
        state.lastError = String(e);
        setStatus('连接失败');
        return;
      }
      ws.onopen = function () {
        state.connected = true;
        setStatus('已连接');
      };
      ws.onclose = function () {
        state.connected = false;
        state.roomReady = false;
        setStatus('已断开');
      };
      ws.onerror = function () {
        setStatus('连接错误');
      };
      ws.onmessage = function (ev) {
        var m;
        try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.t === 'room') {
          state.roomCode = m.code;
          state.selfId = m.id;
          state.roomReady = false;
          setStatus('房间 ' + m.code + ' 等待对手');
          if (handlers.onRoom) handlers.onRoom(m);
        } else if (m.t === 'waiting') {
          setStatus('匹配中…');
        } else if (m.t === 'paired') {
          state.roomCode = m.room;
          state.selfId = m.id;
          state.peerId = m.peer;
          state.roomReady = true;
          setStatus('房间 ' + m.room + ' 就绪');
          if (handlers.onPaired) handlers.onPaired(m);
        } else if (m.t === 'room_error') {
          state.lastError = m.msg;
          setStatus(m.msg || '房间错误');
        } else if (m.t === 'op') {
          if (handlers.onOp) handlers.onOp(m.d);
        } else if (m.t === 'peer_left') {
          state.roomReady = false;
          setStatus('对手离开');
          if (handlers.onPeerLeft) handlers.onPeerLeft();
        }
      };
    }

    function createRoom() { return send({ t: 'create', key: key }); }
    function joinRoom(code) { return send({ t: 'join_room', code: String(code), key: key }); }
    function quickMatch() { return send({ t: 'join', key: key }); }
    function leave() { return send({ t: 'leave' }); }
    function sendOp(d) { return send({ t: 'op', d: d }); }
    function sendSpawn(kind, col) { return sendOp({ k: 'spawn', kind: kind, col: col }); }
    function sendMirror(units) { return sendOp({ k: 'mirror', units: units }); }

    function close() {
      try { if (ws) ws.close(); } catch (e) {}
      ws = null;
      state.connected = false;
    }

    return {
      state: state,
      handlers: handlers,
      connect: connect,
      createRoom: createRoom,
      joinRoom: joinRoom,
      quickMatch: quickMatch,
      leave: leave,
      sendOp: sendOp,
      sendSpawn: sendSpawn,
      sendMirror: sendMirror,
      close: close,
      key: key
    };
  }

  /** 协议编解码纯函数，供单测（不依赖 WebSocket） */
  function encode(msg) { return JSON.stringify(msg); }
  function decode(text) { return JSON.parse(text); }

  return { create: create, encode: encode, decode: decode };
});
