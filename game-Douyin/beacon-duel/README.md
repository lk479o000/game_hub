# 烽火对垒（beacon-duel）

镜像半场汉字合成对战 —— 抖音小游戏 + 浏览器预览。  
支持**人机**与**真人联机**。美术为程序化占位；V2 按清单 1:1 替换自有资源。

## 运行

```bash
# 浏览器
npm start          # http://127.0.0.1:5174
# 另开终端：联机中继
npm run pvp        # ws://127.0.0.1:8765/pvp

# 测试
npm test
```

抖音开发者工具：打开本目录（`compileType: game`）。

## 交接 / 给下一个 AI

先读 **[docs/HANDOFF.md](./docs/HANDOFF.md)**，规则只认 `docs/reference/`。

## 目录

| 路径 | 说明 |
|------|------|
| `docs/HANDOFF.md` | 进度 + 接手说明 |
| `docs/reference/` | **规则唯一源**（从 zyyad 拆解的分类文档） |
| `src/core/` | 配置、规则、对战状态机、AI、局外 meta |
| `src/render/` | Canvas 水墨风渲染 |
| `src/net/pvp.js` | 联机客户端 |
| `server/pvp_server.py` | 联机中继 |
| `docs/美术资源对照清单.md` | 参考 temp 完整路径 ↔ 占位路径 |
| `src/assets/manifest.json` | 机器可读资源索引 |

## 参考边界

规则只跟 `docs/reference/`。工程只读参考 `../beacon-merge-defense/temp/zyyad`，**不复制**其 `game.js` / 音画二进制。
