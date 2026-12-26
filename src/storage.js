// 持久化模块（浏览器 localStorage；所有函数支持注入 storage 以便测试）。
// 契约见 docs/CONTRACT.md 第 1 节。

export const MODES = ['static', 'grid', 'moving'];
export const DEFAULT_SETTINGS = { duration: 60, targetSize: 'medium', sound: true };

const PREFIX = 'aimtrainer:';
const SETTINGS_KEY = PREFIX + 'settings';
const HISTORY_KEY = PREFIX + 'history';
const MAX_HISTORY = 10;

const VALID_DURATIONS = [30, 60, 120];
const VALID_TARGET_SIZES = ['small', 'medium', 'large'];

function bestKey(mode) {
  return PREFIX + 'best:' + mode;
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// 解析 storage：显式传入则使用；未传/为 null 时尝试 globalThis.localStorage。
// 某些浏览器隐私模式访问 localStorage 本身就会抛异常，这里必须兜住。
function resolveStorage(storage) {
  if (storage !== undefined && storage !== null) return storage;
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function safeGetItem(store, key) {
  if (!store || typeof store.getItem !== 'function') return null;
  try {
    const raw = store.getItem(key);
    return typeof raw === 'string' ? raw : null;
  } catch {
    return null;
  }
}

function safeSetItem(store, key, value) {
  if (!store || typeof store.setItem !== 'function') return false;
  try {
    store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function safeRemoveItem(store, key) {
  if (!store || typeof store.removeItem !== 'function') return false;
  try {
    store.removeItem(key);
    return true;
  } catch {
    return false;
  }
}

function readJson(store, key, fallback) {
  const raw = safeGetItem(store, key);
  if (raw === null || raw === '') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

// 合并并校验设置：非法字段逐项回退默认值。
function sanitizeSettings(input) {
  const source = isPlainObject(input) ? input : {};
  return {
    duration: VALID_DURATIONS.includes(source.duration)
      ? source.duration
      : DEFAULT_SETTINGS.duration,
    targetSize: VALID_TARGET_SIZES.includes(source.targetSize)
      ? source.targetSize
      : DEFAULT_SETTINGS.targetSize,
    sound: typeof source.sound === 'boolean' ? source.sound : DEFAULT_SETTINGS.sound,
  };
}

export function loadSettings(storage) {
  const store = resolveStorage(storage);
  return sanitizeSettings(readJson(store, SETTINGS_KEY, {}));
}

export function saveSettings(settings, storage) {
  const normalized = sanitizeSettings(settings);
  const store = resolveStorage(storage);
  safeSetItem(store, SETTINGS_KEY, JSON.stringify(normalized));
  return normalized;
}

export function getBest(mode, storage) {
  if (typeof mode !== 'string' || !MODES.includes(mode)) return 0;
  const store = resolveStorage(storage);
  const raw = safeGetItem(store, bestKey(mode));
  if (raw === null || raw === '') return 0;
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export function getHistory(storage) {
  const store = resolveStorage(storage);
  const list = readJson(store, HISTORY_KEY, []);
  if (!Array.isArray(list)) return [];
  return list.filter((item) => isPlainObject(item)).slice(0, MAX_HISTORY);
}

export function recordRun(record, storage) {
  const store = resolveStorage(storage);
  if (!isPlainObject(record) || typeof record.mode !== 'string' || !MODES.includes(record.mode)) {
    const best = isPlainObject(record) ? getBest(record.mode, store) : 0;
    return { isNewBest: false, best };
  }

  const history = [record, ...getHistory(store)].slice(0, MAX_HISTORY);
  safeSetItem(store, HISTORY_KEY, JSON.stringify(history));

  const previousBest = getBest(record.mode, store);
  const numericScore = Number(record.score);
  const score = Number.isFinite(numericScore) && numericScore > 0 ? numericScore : 0;
  const isNewBest = score > previousBest;
  const best = isNewBest ? score : previousBest;
  if (isNewBest) {
    safeSetItem(store, bestKey(record.mode), String(best));
  }
  return { isNewBest, best };
}

export function clearAll(storage) {
  const store = resolveStorage(storage);
  if (!store) return;

  let removedAny = false;
  // 标准 Storage 接口：遍历 key 删除所有本游戏前缀的键。
  try {
    if (
      typeof store.length === 'number' &&
      typeof store.key === 'function' &&
      typeof store.removeItem === 'function'
    ) {
      const keys = [];
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (typeof key === 'string' && key.startsWith(PREFIX)) keys.push(key);
      }
      for (const key of keys) removedAny = safeRemoveItem(store, key) || removedAny;
    }
  } catch {
    // 遍历失败时继续尝试清理已知键。
  }

  // 兜底：即使 storage 不支持 length/key，也清理本模块写入的全部已知键。
  if (!removedAny) {
    const knownKeys = [
      SETTINGS_KEY,
      HISTORY_KEY,
      ...MODES.map((mode) => bestKey(mode)),
    ];
    for (const key of knownKeys) safeRemoveItem(store, key);
  }
}
