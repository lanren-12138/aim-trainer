# Aim Trainer · 练枪小游戏

纯前端、零依赖的浏览器练枪小游戏（v1）：原生 ES Module + Canvas + WebAudio，打开即玩，无需构建步骤。
在限时对局中用鼠标移动准星、左键点击靶子命中得分，连续命中累积连击倍率，结束后结算成绩并保存历史最佳。

## 如何运行

环境要求：Node.js 18+（仅用于本地静态服务器，游戏本身零第三方依赖），推荐现代 Chrome / Edge。

```bash
node server.mjs
# 终端会打印地址，默认：http://localhost:5173
```

在浏览器打开终端打印的地址即可。修改端口：

```bash
# Bash / zsh
PORT=8080 node server.mjs

# PowerShell
$env:PORT = 8080; node server.mjs
```

也可以使用 `npm start`（等价于 `node server.mjs`），或 `PORT=0 node server.mjs` 由系统分配随机端口（终端会打印实际地址）。

## 如何玩

### 主菜单

- 选择模式：静态靶（`static`）、网格靶（`grid`）、移动靶（`moving`）。
- 查看各模式的历史最佳分数。
- 打开设置、查看最近历史记录（最近 10 局）。

### 操作

- 开局前有 3-2-1 倒计时；对局中隐藏系统光标，由自定义准星跟随鼠标。
- **鼠标左键**：射击（点击靶子命中，点击空白为脱靶）。
- **Esc 或暂停按钮**：暂停 / 继续；暂停时倒计时冻结、准星不可射击，并可选择退出本局。
- 浏览器标签页切换到后台（`visibilitychange`）时会自动暂停。
- 结算页提供「再来一局」和「返回主菜单」。

### 三种模式

| 模式 | 说明 |
| --- | --- |
| `static` 静态靶 | 靶子在屏幕内随机位置出现，命中后立刻在新位置刷新。 |
| `grid` 网格靶 | 靶子只出现在固定网格位置（4x3 或 5x4），命中后换一个网格位置刷新。 |
| `moving` 移动靶 | 靶子在区域内以固定速度游走、碰边反弹，命中后刷新。 |

### 计分规则

- 每命中一发基础得分为 **100 分**。
- 连续命中累积连击：连击每满 5 次，当次得分倍率 **+0.5**，最高 **3 倍**。
- 脱靶（点击空白）不得分，并清零当前连击。
- HUD 实时显示剩余时间、当前得分、连击与命中率。
- 倒计时结束后自动结算，结果页显示：本局得分、命中数 / 射击数、命中率、平均反应时间（ms）、最高连击，以及是否刷新该模式最佳成绩。

### 设置

- 每局时长：30 / 60 / 120 秒（默认 60 秒）。
- 靶子大小：小 / 中 / 大（默认中）。
- 音效开关：开 / 关（默认开；音效由 WebAudio 现场合成，不加载音频文件）。

设置会自动持久化，并在下一局生效；非法或损坏的数据会安全回退到默认值。

### 历史与最佳成绩

- 主菜单显示最近 10 局的历史（模式、得分、命中率、时间；最新在前）与各模式最佳分数。
- 只有严格高于历史最佳的成绩才会刷新最佳记录（相等分数不算新纪录）。

## 如何测试

```bash
node --test tests/
```

测试使用 Node 内置的 `node:test` 与 `node:assert/strict`，无任何第三方依赖：

- `tests/storage.test.mjs`：默认设置、保存 / 读取、非法值回退、损坏 JSON 容错、storage 不可用降级、最佳分数、历史裁剪到 10 条与顺序、`recordRun` 的 `isNewBest`（含相等分数不刷新）、`clearAll` 仅清理本游戏键。
- `tests/stats.test.mjs`：命中 / 脱靶计数、连击与 `maxCombo`、`reactionMs` 过滤与平均取整、命中率边界（0 枪 / 全中 / 全脱 / 四舍五入到 1 位小数）。
- `tests/smoke.test.mjs`：启动静态服务器，验证 `/`、`/src/game.js`、`/src/style.css`、`/src/storage.js`、`/src/stats.js` 均返回 200 与正确 MIME；校验 `index.html` 引用样式与模块脚本、`src/game.js` 导入 `./storage.js` 与 `./stats.js`；验证 404、目录穿越拒绝与启动日志，并在结束时关闭服务器。

## 文件结构与分工

```
.
├── index.html              # 页面骨架与界面（Codex）
├── server.mjs              # 零依赖静态文件服务器（dsh）
├── package.json            # 元数据与脚本（dsh）
├── README.md               # 项目说明（dsh）
├── docs/
│   ├── SPEC.md             # 产品规格（协调者 i）
│   └── CONTRACT.md         # 模块接口契约（协调者 i）
├── src/
│   ├── game.js             # 玩法、渲染、交互主逻辑（Codex）
│   ├── range.js            # 射击区：靶子刷新、移动、命中判定与特效（Codex）
│   ├── art.js              # 主菜单模式插画绘制（Codex）
│   ├── audio.js            # WebAudio 合成音效（Codex）
│   ├── style.css           # 深色霓虹风格样式（Codex）
│   ├── storage.js          # 持久化模块（dsh）
│   └── stats.js            # 统计模块（dsh）
└── tests/
    ├── storage.test.mjs    # storage.js 单元测试（dsh）
    ├── stats.test.mjs      # stats.js 单元测试（dsh）
    ├── smoke.test.mjs      # 静态服务器与模块集成冒烟测试（dsh）
    └── index.js            # 测试聚合入口，兼容 `node --test tests/`（dsh）
```

| 归属 | 文件 |
| --- | --- |
| Codex（玩法与渲染） | `index.html`、`src/game.js`、`src/style.css` 及自用模块 `src/range.js`、`src/art.js`、`src/audio.js` |
| dsh（平台模块与质量保障） | `src/storage.js`、`src/stats.js`、`server.mjs`、`tests/**`、`README.md`、`package.json` 元数据 |
| 协调者 i | `docs/**`、任务分发、合并与验收 |

模块契约详见 `docs/CONTRACT.md`：游戏侧只通过 `src/storage.js` 的公开 API 读写持久化数据，只通过 `src/stats.js` 记录和汇总统计，不直接读写 `localStorage`。

## 数据存储说明

所有持久化数据保存在浏览器 `localStorage`，键名统一使用 `aimtrainer:` 前缀：

| 键 | 内容 |
| --- | --- |
| `aimtrainer:settings` | JSON 对象：`{ duration, targetSize, sound }` |
| `aimtrainer:best:<mode>` | 某模式最高分，数字字符串；`mode` 为 `static` / `grid` / `moving` |
| `aimtrainer:history` | JSON 数组：最近 10 局记录，最新在前 |

历史记录形状：`{ mode, score, hits, shots, accuracy, avgReactionMs, maxCombo, playedAt }`（`playedAt` 为 ISO 时间字符串）。

健壮性约定：

- 数据读取 / 写入全部经过 `src/storage.js`，对缺失键、损坏 JSON、类型错误、非法字段值以及 `localStorage` 不可用（如隐私模式、配额超限）均安全回退，不抛异常。
- 设置字段非法时逐项回退默认值：`duration` 仅允许 30 / 60 / 120，`targetSize` 仅允许 `small` / `medium` / `large`，`sound` 仅允许布尔值。
- `clearAll()` 只清除 `aimtrainer:` 前缀的键，不会影响同源其他应用的数据。
- 统计计算（命中率、平均反应时间、最高连击）统一由 `src/stats.js` 完成，游戏侧不另写一套。
