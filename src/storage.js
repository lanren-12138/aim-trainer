// 持久化模块（骨架占位，由 dsh 实现完整版并补测试）
export const MODES = ['static', 'grid', 'moving'];
export const DEFAULT_SETTINGS = { duration: 60, targetSize: 'medium', sound: true };

const PREFIX = 'aimtrainer:';

function getStore(storage) {
  return storage ?? globalThis.localStorage;
}

function readJson(store, key, fallback) {
  try {
    const raw = store.getItem(PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

export function loadSettings(storage = globalThis.localStorage) {
  const saved = readJson(getStore(storage), 'settings', {});
  return { ...DEFAULT_SETTINGS, ...(saved && typeof saved === 'object' ? saved : {}) };
}

export function saveSettings(settings, storage = globalThis.localStorage) {
  const merged = { ...DEFAULT_SETTINGS, ...(settings || {}) };
  getStore(storage).setItem(PREFIX + 'settings', JSON.stringify(merged));
  return merged;
}

export function getBest(mode, storage = globalThis.localStorage) {
  const raw = getStore(storage).getItem(PREFIX + 'best:' + mode);
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function getHistory(storage = globalThis.localStorage) {
  const list = readJson(getStore(storage), 'history', []);
  return Array.isArray(list) ? list : [];
}

export function recordRun(record, storage = globalThis.localStorage) {
  const store = getStore(storage);
  const history = [record, ...getHistory(store)].slice(0, 10);
  store.setItem(PREFIX + 'history', JSON.stringify(history));
  const prev = getBest(record.mode, store);
  const score = Number(record.score) || 0;
  const isNewBest = score > prev;
  const best = isNewBest ? score : prev;
  if (isNewBest) store.setItem(PREFIX + 'best:' + record.mode, String(best));
  return { isNewBest, best };
}

export function clearAll(storage = globalThis.localStorage) {
  const store = getStore(storage);
  for (let i = store.length - 1; i >= 0; i--) {
    const key = store.key(i);
    if (key && key.startsWith(PREFIX)) store.removeItem(key);
  }
}
