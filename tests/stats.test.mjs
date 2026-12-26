import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createStats, recordShot, summarize } from '../src/stats.js';

test('createStats 返回初始统计结构', () => {
  const stats = createStats();
  assert.deepEqual(stats, { shots: 0, hits: 0, combo: 0, maxCombo: 0, reactionTimes: [] });
  // 每次调用返回独立对象
  const other = createStats();
  assert.notEqual(stats, other);
  stats.shots = 99;
  assert.equal(other.shots, 0);
});

test('recordShot 原地修改 stats 并返回同一对象', () => {
  const stats = createStats();
  const returned = recordShot(stats, true, 250);
  assert.equal(returned, stats);
  assert.equal(stats.shots, 1);
  assert.equal(stats.hits, 1);
  assert.equal(stats.combo, 1);
  assert.deepEqual(stats.reactionTimes, [250]);
});

test('命中/脱靶计数正确', () => {
  const stats = createStats();
  recordShot(stats, true, 200);
  recordShot(stats, true, 300);
  recordShot(stats, false, 150);
  recordShot(stats, false, 250);

  assert.equal(stats.shots, 4);
  assert.equal(stats.hits, 2);
  assert.equal(stats.combo, 0);
  assert.equal(stats.maxCombo, 2);
  assert.deepEqual(stats.reactionTimes, [200, 300]);

  const summary = summarize(stats);
  assert.deepEqual(summary, {
    shots: 4,
    hits: 2,
    accuracy: 50,
    avgReactionMs: 250,
    maxCombo: 2,
  });
});

test('连击累积，脱靶清零，maxCombo 记录最长连击', () => {
  const stats = createStats();
  recordShot(stats, true, 100);
  recordShot(stats, true, 100);
  recordShot(stats, true, 100);
  assert.equal(stats.combo, 3);
  assert.equal(stats.maxCombo, 3);

  recordShot(stats, false, 100);
  assert.equal(stats.combo, 0);
  assert.equal(stats.maxCombo, 3);

  recordShot(stats, true, 100);
  recordShot(stats, true, 100);
  assert.equal(stats.combo, 2);
  assert.equal(stats.maxCombo, 3);

  recordShot(stats, false, 100);
  assert.equal(stats.combo, 0);

  // 更长的连击刷新 maxCombo
  for (let i = 0; i < 5; i++) recordShot(stats, true, 100);
  assert.equal(stats.combo, 5);
  assert.equal(stats.maxCombo, 5);

  // 连续脱靶不会把 maxCombo 清零
  recordShot(stats, false, 100);
  recordShot(stats, false, 100);
  assert.equal(stats.combo, 0);
  assert.equal(stats.maxCombo, 5);
  assert.equal(summarize(stats).maxCombo, 5);
});

test('reactionMs 只记录有限正数，且仅命中时计入', () => {
  const stats = createStats();
  recordShot(stats, true, 250);
  recordShot(stats, true, 0);
  recordShot(stats, true, -10);
  recordShot(stats, true, NaN);
  recordShot(stats, true, Infinity);
  recordShot(stats, true, -Infinity);
  recordShot(stats, true, '300');
  recordShot(stats, true, null);
  recordShot(stats, true, undefined);
  recordShot(stats, true, 333.3);
  recordShot(stats, false, 100);

  assert.equal(stats.shots, 11);
  assert.equal(stats.hits, 10);
  assert.deepEqual(stats.reactionTimes, [250, 333.3]);
});

test('avgReactionMs 取整，无样本为 0', () => {
  const empty = createStats();
  assert.equal(summarize(empty).avgReactionMs, 0);

  const onlyMisses = createStats();
  recordShot(onlyMisses, false, 120);
  recordShot(onlyMisses, false, 180);
  assert.equal(summarize(onlyMisses).avgReactionMs, 0);

  const halfUp = createStats();
  recordShot(halfUp, true, 200);
  recordShot(halfUp, true, 301); // 平均 250.5 -> 251
  assert.equal(summarize(halfUp).avgReactionMs, 251);

  const down = createStats();
  recordShot(down, true, 100);
  recordShot(down, true, 101); // 平均 100.5 -> 101
  assert.equal(summarize(down).avgReactionMs, 101);

  const one = createStats();
  recordShot(one, true, 250.4);
  assert.equal(summarize(one).avgReactionMs, 250);

  const oneHalf = createStats();
  recordShot(oneHalf, true, 250.5);
  assert.equal(summarize(oneHalf).avgReactionMs, 251);
});

test('命中率边界：0 枪为 0，全中 100，全脱 0', () => {
  const none = createStats();
  assert.deepEqual(summarize(none), {
    shots: 0,
    hits: 0,
    accuracy: 0,
    avgReactionMs: 0,
    maxCombo: 0,
  });

  const allHits = createStats();
  for (let i = 0; i < 5; i++) recordShot(allHits, true, 200);
  assert.equal(summarize(allHits).accuracy, 100);

  const allMisses = createStats();
  for (let i = 0; i < 4; i++) recordShot(allMisses, false, 200);
  const summary = summarize(allMisses);
  assert.equal(summary.accuracy, 0);
  assert.equal(summary.hits, 0);
  assert.equal(summary.shots, 4);
  assert.equal(summary.maxCombo, 0);
});

test('命中率保留 1 位小数并四舍五入', () => {
  const cases = [
    { hits: 1, shots: 3, expected: 33.3 },
    { hits: 2, shots: 3, expected: 66.7 },
    { hits: 1, shots: 6, expected: 16.7 },
    { hits: 5, shots: 6, expected: 83.3 },
    { hits: 1, shots: 7, expected: 14.3 },
    { hits: 2, shots: 7, expected: 28.6 },
    { hits: 1, shots: 8, expected: 12.5 },
    { hits: 3, shots: 8, expected: 37.5 },
    { hits: 1, shots: 9, expected: 11.1 },
    { hits: 1, shots: 16, expected: 6.3 },
    { hits: 15, shots: 16, expected: 93.8 },
    { hits: 1, shots: 100, expected: 1 },
    { hits: 99, shots: 100, expected: 99 },
  ];

  for (const { hits, shots, expected } of cases) {
    const stats = createStats();
    for (let i = 0; i < hits; i++) recordShot(stats, true, 100);
    for (let i = hits; i < shots; i++) recordShot(stats, false, 100);
    const summary = summarize(stats);
    assert.equal(summary.accuracy, expected, `${hits}/${shots}`);
    assert.equal(summary.shots, shots);
    assert.equal(summary.hits, hits);
    // 数值保留最多 1 位小数
    assert.equal(Math.round(summary.accuracy * 10) / 10, summary.accuracy);
  }
});

test('summarize 返回契约字段且不修改 stats', () => {
  const stats = createStats();
  recordShot(stats, true, 120);
  recordShot(stats, false, 80);
  const snapshot = JSON.parse(JSON.stringify(stats));
  const summary = summarize(stats);

  assert.deepEqual(Object.keys(summary).sort(), [
    'accuracy',
    'avgReactionMs',
    'hits',
    'maxCombo',
    'shots',
  ]);
  assert.deepEqual(stats, snapshot);
});

test('summarize 对异常 stats 结构安全降级', () => {
  assert.deepEqual(summarize(null), {
    shots: 0,
    hits: 0,
    accuracy: 0,
    avgReactionMs: 0,
    maxCombo: 0,
  });
  assert.deepEqual(summarize({}), {
    shots: 0,
    hits: 0,
    accuracy: 0,
    avgReactionMs: 0,
    maxCombo: 0,
  });
  // reactionTimes 中混入非法值也不会污染平均
  assert.deepEqual(summarize({ shots: 2, hits: 2, maxCombo: 2, reactionTimes: [100, 200, NaN, -1] }), {
    shots: 2,
    hits: 2,
    accuracy: 100,
    avgReactionMs: 150,
    maxCombo: 2,
  });
});
