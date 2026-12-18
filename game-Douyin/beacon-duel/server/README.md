# 烽火对垒 — 联机中继

```bash
python3 pvp_server.py        # 默认 8765
python3 pvp_server.py 9000   # 自定义端口
```

浏览器客户端默认连 `ws://127.0.0.1:8765/pvp`（见 `src/core/config.js` → `PVP.defaultUrl`）。

健康检查：浏览器打开 `http://127.0.0.1:8765/` 应看到 `beacon-duel pvp relay ok`。

抖音真机需公网 `wss://` 网关；首版以浏览器双开验证。
