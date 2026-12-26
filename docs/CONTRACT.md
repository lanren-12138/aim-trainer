# 模块契约（Integration Contract）

所有源码为原生 ES Module + 原生 CSS + HTML，无构建、无第三方依赖。`package.json` 含 `"type": "module"`。

## 文件归属（互不越界）

| 归属 | 文件 |
| --- | --- |
| Codex（玩法与渲染） | `index.html`、`src/game.js`、`src/style.css`（可新增 `src/audio.js`、`src/render.js` 等自用文件） |
| dsh（平台模块与质量） | `src/storage.js`、`src/stats.js`、`server.mjs`、`tests/**`、`README.md`、`package.json`（仅脚本字段） |

公共说明文档 `docs/**` 由协调者维护，worker 不要改。需要改契约时在报告里说明，由协调者裁决。

## 1. `src/storage.js`（dsh 负责）

纯浏览器端模块；所有函数接受可选 `storage` 参数（默认 `globalThis.localStorage`）以便 Node 测试注入内存实现。
localStorage key 前缀统一 `aimtrainer:`。损坏的 JSON / 缺失键必须安全回退，不抛异常。

```js
export const MODES = ['static', 'grid', 'moving'];
export const DEFAULT_SETTINGS = { duration: 60, targetSize: 'medium', sound: true };
// duration: 30 | 60 | 120; targetSize: 'small' | 'medium' | 'large'; sound: boolean

// 读取设置：与默认值合并并校验非法值（非法值回退默认）
export function loadSettings(storage = globalThis.localStorage) // -> { duration, targetSize, sound }

// 保存设置（合并、校验后写入）并返回保存后的设置对象
export function saveSettings(settings, storage = globalThis.localStorage) // -> { duration, targetSize, sound }

// 某模式最高分，无记录返回 0
export function getBest(mode, storage = globalThis.localStorage) // -> number

// 最近历史，数组，最新在前，最多 10 条
// record 形状: { mode, score, hits, shots, accuracy, avgReactionMs, maxCombo, playedAt }
export function getHistory(storage = globalThis.localStorage) // -> record[]

// 保存一局记录：写入历史（裁剪到 10 条、最新在前）并更新该模式最高分
// 返回 { isNewBest: boolean, best: number }
export function recordRun(record, storage = globalThis.localStorage) // -> { isNewBest, best }

// 清空本游戏全部数据
export function clearAll(storage = globalThis.localStorage) // -> void
```

## 2. `src/stats.js`（dsh 负责）

纯函数/纯数据模块，不依赖 DOM：

```js
// 新一局统计
export function createStats() // -> { shots: 0, hits: 0, combo: 0, maxCombo: 0, reactionTimes: [] }

// 记录一次射击。hit: boolean；reactionMs: number（有限正数才计入反应时间）。
// 命中：shots+1, hits+1, combo+1, maxCombo 取最大, reactionMs 有效则入队；脱靶：shots+1, combo 重置为 0。
// 返回 stats 本身（原地修改）。
export function recordShot(stats, hit, reactionMs) // -> stats

// 汇总：accuracy 为 0-100 保留 1 位小数（shots=0 时为 0），avgReactionMs 取整（无样本为 0）
export function summarize(stats) // -> { shots, hits, accuracy, avgReactionMs, maxCombo }
```

## 3. `server.mjs`（dsh 负责）

零依赖 Node 静态文件服务器：默认端口 5173（`process.env.PORT` 可覆盖），服务项目根目录，`/` 映射 `index.html`，正确 MIME（html/js/css/json/svg/png/ico/txt），防目录穿越，缺失文件 404，启动时打印 `http://localhost:<port>`。

## 4. `index.html` + `src/game.js` + `src/style.css`（Codex 负责）

- `index.html` 必须引用 `./src/style.css` 与 `<script type="module" src="./src/game.js"></script>`。
- `src/game.js` 必须从同目录导入且只通过以下公开 API 使用平台模块：
  - `import { DEFAULT_SETTINGS, loadSettings, saveSettings, getBest, getHistory, recordRun } from './storage.js'`
  - `import { createStats, recordShot, summarize } from './stats.js'`
- 每局开始调用 `createStats()`；每次点击调用 `recordShot(stats, hit, reactionMs)`；结算调用 `summarize(stats)`，并用其结果组装 record 调用 `recordRun(record)`（`playedAt` 用 `new Date().toISOString()`）。
- 不直接读写 `localStorage`（持久化全部走 storage.js）。

## 5. 测试（dsh 负责）

`tests/` 下用 Node 内置 `node:test` + `node:assert/strict`，运行 `node --test tests/` 必须通过：
- `storage.test.mjs`：默认值、保存/读取、非法值回退、损坏 JSON 容错、最佳分数、历史裁剪 10 条与顺序、`recordRun` 的 `isNewBest`、`clearAll`（注入内存 storage）。
- `stats.test.mjs`：命中/脱靶计数、连击与 maxCombo、反应时间过滤与平均、命中率边界（0 枪、全中、全脱）。
- `smoke.test.mjs`：启动 `server.mjs`（随机端口或测试端口）请求 `/`、`/src/game.js`、`/src/style.css`、`/src/storage.js`、`/src/stats.js` 返回 200；检查 `index.html` 引用了 style.css 与 game.js；检查 `src/game.js` 包含对 `./storage.js`、`./stats.js` 的导入。
