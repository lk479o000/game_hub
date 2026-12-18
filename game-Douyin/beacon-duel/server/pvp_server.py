#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
烽火对垒 — 真人联机 WebSocket 房间中继（纯标准库）

协议 (JSON 文本帧):
  C->S {"t":"create","key":"..."}
  S->C {"t":"room","code":"1234","id":0}
  C->S {"t":"join_room","code":"1234","key":"..."}
  C->S {"t":"join","key":"..."}          # 速配
  S->C {"t":"waiting"}
  S->C {"t":"paired","room":"1234","id":0,"peer":"..."}
  S->C {"t":"room_error","msg":"..."}
  C->S {"t":"op","d":{...}} / S->C 中继
  S->C {"t":"peer_left"}
  C->S {"t":"leave"}

用法: python3 pvp_server.py [port]
默认端口 8765
"""
from __future__ import annotations

import base64
import hashlib
import json
import random
import struct
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

GUID = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11"
OP_TEXT = 0x1
OP_CLOSE = 0x8
OP_PING = 0x9
OP_PONG = 0xA

_rooms: dict[str, "Room"] = {}
_queue: list["Client"] = []
_lock = threading.Lock()


def _accept_key(key: str) -> str:
    return base64.b64encode(hashlib.sha1((key + GUID).encode("ascii")).digest()).decode("ascii")


def _recv_exact(rfile, n: int) -> bytes:
    buf = b""
    while len(buf) < n:
        chunk = rfile.read(n - len(buf))
        if not chunk:
            raise EOFError("socket closed")
        buf += chunk
    return buf


def read_frame(rfile):
    h = _recv_exact(rfile, 2)
    b1, b2 = h[0], h[1]
    opcode = b1 & 0x0F
    masked = bool(b2 & 0x80)
    length = b2 & 0x7F
    if length == 126:
        length = struct.unpack(">H", _recv_exact(rfile, 2))[0]
    elif length == 127:
        length = struct.unpack(">Q", _recv_exact(rfile, 8))[0]
    mask = _recv_exact(rfile, 4) if masked else b"\x00\x00\x00\x00"
    payload = _recv_exact(rfile, length) if length else b""
    if masked:
        payload = bytes(payload[i] ^ mask[i & 3] for i in range(length))
    return opcode, payload


def encode_frame(data, opcode=OP_TEXT) -> bytes:
    if isinstance(data, str):
        data = data.encode("utf-8")
    out = bytearray()
    out.append(0x80 | opcode)
    n = len(data)
    if n < 126:
        out.append(n)
    elif n < 65536:
        out.append(126)
        out += struct.pack(">H", n)
    else:
        out.append(127)
        out += struct.pack(">Q", n)
    return bytes(out) + data


def gen_code() -> str:
    while True:
        code = f"{random.randint(0, 9999):04d}"
        if code not in _rooms:
            return code


class Client:
    def __init__(self, handler):
        self.handler = handler
        self.rfile = handler.rfile
        self.wfile = handler.wfile
        self.wlock = threading.Lock()
        self.key = "anon"
        self.room: Room | None = None
        self.peer: Client | None = None
        self.alive = True
        self.id = 0

    def send(self, obj):
        if not self.alive:
            return
        data = encode_frame(json.dumps(obj, ensure_ascii=False))
        with self.wlock:
            try:
                self.wfile.write(data)
                self.wfile.flush()
            except Exception:
                self.alive = False

    def close(self):
        self.alive = False


class Room:
    def __init__(self, code: str):
        self.code = code
        self.clients: list[Client] = []

    def add(self, c: Client) -> int:
        c.room = self
        c.id = len(self.clients)
        self.clients.append(c)
        return c.id

    def ready(self) -> bool:
        return len(self.clients) >= 2

    def other(self, c: Client) -> Client | None:
        for o in self.clients:
            if o is not c and o.alive:
                return o
        return None

    def remove(self, c: Client):
        if c in self.clients:
            self.clients.remove(c)
        c.room = None


def pair(a: Client, b: Client, code: str | None = None):
    code = code or gen_code()
    room = Room(code)
    with _lock:
        _rooms[code] = room
    room.add(a)
    room.add(b)
    a.peer = b
    b.peer = a
    a.send({"t": "paired", "room": code, "id": a.id, "peer": b.key})
    b.send({"t": "paired", "room": code, "id": b.id, "peer": a.key})
    print(f"[pvp] paired room={code} {a.key} vs {b.key}")


def cleanup_client(c: Client):
    with _lock:
        if c in _queue:
            _queue.remove(c)
        room = c.room
        if room:
            peer = room.other(c)
            room.remove(c)
            if peer:
                peer.peer = None
                peer.send({"t": "peer_left"})
            if not room.clients:
                _rooms.pop(room.code, None)
    c.close()


def handle_msg(c: Client, msg: dict):
    t = msg.get("t")
    if t == "create":
        c.key = str(msg.get("key") or c.key)
        code = gen_code()
        room = Room(code)
        with _lock:
            _rooms[code] = room
        room.add(c)
        c.send({"t": "room", "code": code, "id": c.id})
        print(f"[pvp] create room={code} by {c.key}")
    elif t == "join_room":
        c.key = str(msg.get("key") or c.key)
        code = str(msg.get("code") or "")
        with _lock:
            room = _rooms.get(code)
        if not room:
            c.send({"t": "room_error", "msg": "房间不存在"})
            return
        if room.ready():
            c.send({"t": "room_error", "msg": "房间已满"})
            return
        host = room.clients[0]
        room.add(c)
        c.peer = host
        host.peer = c
        host.send({"t": "paired", "room": code, "id": host.id, "peer": c.key})
        c.send({"t": "paired", "room": code, "id": c.id, "peer": host.key})
        print(f"[pvp] join room={code} {c.key}")
    elif t == "join":
        c.key = str(msg.get("key") or c.key)
        with _lock:
            if _queue:
                other = _queue.pop(0)
            else:
                _queue.append(c)
                other = None
        if other:
            pair(other, c)
        else:
            c.send({"t": "waiting"})
    elif t == "op":
        if c.peer and c.peer.alive:
            c.peer.send({"t": "op", "d": msg.get("d")})
    elif t == "leave":
        cleanup_client(c)


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        print("[http]", fmt % args)

    def do_GET(self):
        if self.path.split("?")[0] not in ("/", "/pvp"):
            self.send_error(404)
            return
        key = self.headers.get("Sec-WebSocket-Key")
        if not key:
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            body = b"beacon-duel pvp relay ok\n"
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        accept = _accept_key(key)
        self.send_response(101, "Switching Protocols")
        self.send_header("Upgrade", "websocket")
        self.send_header("Connection", "Upgrade")
        self.send_header("Sec-WebSocket-Accept", accept)
        self.end_headers()
        client = Client(self)
        print("[pvp] client connected")
        try:
            while client.alive:
                opcode, payload = read_frame(self.rfile)
                if opcode == OP_CLOSE:
                    break
                if opcode == OP_PING:
                    client.wfile.write(encode_frame(payload, OP_PONG))
                    client.wfile.flush()
                    continue
                if opcode != OP_TEXT:
                    continue
                try:
                    msg = json.loads(payload.decode("utf-8"))
                except Exception:
                    continue
                handle_msg(client, msg)
        except Exception as e:
            print(f"[pvp] client end: {e!r}")
        finally:
            cleanup_client(client)


def main():
    import sys
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    httpd = ThreadingHTTPServer(("0.0.0.0", port), Handler)
    print(f"烽火对垒 PvP 中继 ws://0.0.0.0:{port}/pvp")
    print("Ctrl+C 停止")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n已停止")


if __name__ == "__main__":
    main()
