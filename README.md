# Aim Trainer · 练枪小游戏

纯前端练枪小游戏（v1 骨架）。完整玩法见 `docs/SPEC.md`，模块契约见 `docs/CONTRACT.md`。

## 运行

```bash
node server.mjs
# 打开 http://localhost:5173
```

## 测试

```bash
node --test tests/
```

## 分工

- Codex：`index.html`、`src/game.js`、`src/style.css`（玩法、渲染、交互）。
- dsh：`src/storage.js`、`src/stats.js`、`server.mjs`、`tests/**`、`README.md`（持久化、统计、服务、测试）。
- 协调者 i：规格、任务分发、合并与验收。
