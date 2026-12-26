// 统计模块（纯函数/纯数据，不依赖 DOM）。契约见 docs/CONTRACT.md 第 2 节。

export function createStats() {
  return { shots: 0, hits: 0, combo: 0, maxCombo: 0, reactionTimes: [] };
}

function isValidReactionMs(value) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

export function recordShot(stats, hit, reactionMs) {
  if (!stats || typeof stats !== 'object') return stats;

  stats.shots += 1;
  if (hit) {
    stats.hits += 1;
    stats.combo += 1;
    if (stats.combo > stats.maxCombo) stats.maxCombo = stats.combo;
    if (isValidReactionMs(reactionMs)) stats.reactionTimes.push(reactionMs);
  } else {
    stats.combo = 0;
  }
  return stats;
}

export function summarize(stats) {
  const source = stats && typeof stats === 'object' ? stats : {};
  const shots = Number.isFinite(source.shots) && source.shots > 0 ? source.shots : 0;
  const hits = Number.isFinite(source.hits) && source.hits > 0 ? source.hits : 0;

  let accuracy = 0;
  if (shots > 0) {
    const ratio = Math.min(hits, shots) / shots;
    accuracy = Math.round(ratio * 1000) / 10;
  }

  const reactionTimes = Array.isArray(source.reactionTimes)
    ? source.reactionTimes.filter(isValidReactionMs)
    : [];
  const avgReactionMs = reactionTimes.length
    ? Math.round(reactionTimes.reduce((sum, value) => sum + value, 0) / reactionTimes.length)
    : 0;

  const maxCombo = Number.isFinite(source.maxCombo) && source.maxCombo > 0 ? source.maxCombo : 0;

  return { shots, hits, accuracy, avgReactionMs, maxCombo };
}
