// 统计模块（骨架占位，由 dsh 实现完整版并补测试）
export function createStats() {
  return { shots: 0, hits: 0, combo: 0, maxCombo: 0, reactionTimes: [] };
}

export function recordShot(stats, hit, reactionMs) {
  stats.shots += 1;
  if (hit) {
    stats.hits += 1;
    stats.combo += 1;
    if (stats.combo > stats.maxCombo) stats.maxCombo = stats.combo;
    if (Number.isFinite(reactionMs) && reactionMs > 0) stats.reactionTimes.push(reactionMs);
  } else {
    stats.combo = 0;
  }
  return stats;
}

export function summarize(stats) {
  const accuracy = stats.shots ? Math.round((stats.hits / stats.shots) * 1000) / 10 : 0;
  const avgReactionMs = stats.reactionTimes.length
    ? Math.round(stats.reactionTimes.reduce((a, b) => a + b, 0) / stats.reactionTimes.length)
    : 0;
  return { shots: stats.shots, hits: stats.hits, accuracy, avgReactionMs, maxCombo: stats.maxCombo };
}
