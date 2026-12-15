'use strict';
// 回归检查：工程根目录就是小游戏 miniprogramRoot，任何 Node 专有引用都会让小游戏
// 编译期报 `[Compile JS error] Can't resolve 'node:assert', unknown protocol`。
// 这里直接复用 scripts/check-minigame-pack.mjs 的扫描逻辑。
const nodeRequire = typeof require === 'function' ? require : null;
const test = nodeRequire('node:test');
const assert = nodeRequire('node:assert');

test('小游戏打包：packOptions 已排除 Node 专用目录', async () => {
  const mod = await import('../scripts/check-minigame-pack.mjs');
  const r = mod.scanProject();
  const folders = r.ignore.filter((x) => x.type === 'folder').map((x) => x.value);
  assert.ok(r.ignore.length > 0, 'project.config.json 必须声明 packOptions.ignore');
  for (const must of ['tests', 'scripts', 'node_modules']) {
    assert.ok(folders.includes(must), `必须在 packOptions.ignore 里排除 ${must}`);
  }
});

test('小游戏打包：进入包内的文件没有 node: 协议 / Node 内置模块', async () => {
  const mod = await import('../scripts/check-minigame-pack.mjs');
  const r = mod.scanProject();
  assert.deepEqual(r.packagedViolations, [],
    '打包集合里出现 Node 专有引用：\n' + r.packagedViolations.map((h) => `${h.file}:${h.line} -> ${h.spec}`).join('\n'));
});

test('小游戏打包：全量源码没有「静态可解析」的 Node 引用（含 tests/scripts）', async () => {
  const mod = await import('../scripts/check-minigame-pack.mjs');
  const r = mod.scanProject();
  assert.deepEqual(r.staticViolations, [],
    '存在静态可解析的 Node 引用（请改成条件分支里的变量调用）：\n' +
    r.staticViolations.map((h) => `${h.file}:${h.line} -> ${h.spec}`).join('\n'));
});
