import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  MODES,
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  getBest,
  getHistory,
  recordRun,
  clearAll,
} from '../src/storage.js';

class MemoryStorage {
  #data = new Map();

  get length() {
    return this.#data.size;
  }

  key(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.#data.size) return null;
    return [...this.#data.keys()][index];
  }

  getItem(key) {
    const k = String(key);
    return this.#data.has(k) ? this.#data.get(k) : null;
  }

  setItem(key, value) {
    this.#data.set(String(key), String(value));
  }

  removeItem(key) {
    this.#data.delete(String(key));
  }

  clear() {
    this.#data.clear();
  }

  keys() {
    return [...this.#data.keys()];
  }
}

function makeRecord(overrides = {}) {
  return {
    mode: 'static',
    score: 100,
    hits: 1,
    shots: 2,
    accuracy: 50,
    avgReactionMs: 300,
    maxCombo: 1,
    playedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function createThrowingStorage() {
  const boom = () => {
    throw new Error('storage unavailable');
  };
  return {
    get length() {
      return boom();
    },
    key: boom,
    getItem: boom,
    setItem: boom,
    removeItem: boom,
    clear: boom,
  };
}

test('导出常量符合契约', () => {
  assert.deepEqual(MODES, ['static', 'grid', 'moving']);
  assert.deepEqual(DEFAULT_SETTINGS, { duration: 60, targetSize: 'medium', sound: true });
});

test('空存储时 loadSettings 返回默认值', () => {
  const storage = new MemoryStorage();
  assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS);
  // 返回的是新对象，修改不会污染 DEFAULT_SETTINGS
  const loaded = loadSettings(storage);
  assert.notEqual(loaded, DEFAULT_SETTINGS);
  loaded.sound = false;
  assert.deepEqual(DEFAULT_SETTINGS, { duration: 60, targetSize: 'medium', sound: true });
});

test('saveSettings 保存后可读取，且键带 aimtrainer: 前缀', () => {
  const storage = new MemoryStorage();
  const saved = saveSettings({ duration: 30, targetSize: 'large', sound: false }, storage);
  assert.deepEqual(saved, { duration: 30, targetSize: 'large', sound: false });
  assert.deepEqual(loadSettings(storage), { duration: 30, targetSize: 'large', sound: false });
  assert.ok(storage.keys().length > 0);
  assert.ok(storage.keys().every((key) => key.startsWith('aimtrainer:')));
  assert.ok(storage.keys().includes('aimtrainer:settings'));
});

test('saveSettings 合并缺省字段：只传部分字段时其余用默认值', () => {
  const storage = new MemoryStorage();
  const saved = saveSettings({ duration: 120 }, storage);
  assert.deepEqual(saved, { duration: 120, targetSize: 'medium', sound: true });
  assert.deepEqual(loadSettings(storage), { duration: 120, targetSize: 'medium', sound: true });
});

test('非法设置值逐项回退默认值', () => {
  const storage = new MemoryStorage();
  storage.setItem(
    'aimtrainer:settings',
    JSON.stringify({ duration: 45, targetSize: 'huge', sound: 'yes' }),
  );
  assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS);

  storage.setItem(
    'aimtrainer:settings',
    JSON.stringify({ duration: 120, targetSize: 'nope', sound: false }),
  );
  assert.deepEqual(loadSettings(storage), { duration: 120, targetSize: 'medium', sound: false });

  storage.setItem(
    'aimtrainer:settings',
    JSON.stringify({ duration: '60', targetSize: null, sound: 1 }),
  );
  assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS);

  storage.setItem('aimtrainer:settings', JSON.stringify(null));
  assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS);

  storage.setItem('aimtrainer:settings', JSON.stringify([60, 'medium', true]));
  assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS);
});

test('saveSettings 在写入前校验非法值并返回校验后的设置', () => {
  const storage = new MemoryStorage();
  const saved = saveSettings({ duration: 99, targetSize: 'giant', sound: 'loud' }, storage);
  assert.deepEqual(saved, DEFAULT_SETTINGS);
  assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS);

  const partial = saveSettings({ duration: 30, targetSize: 'small', sound: 'no' }, storage);
  assert.deepEqual(partial, { duration: 30, targetSize: 'small', sound: true });
  assert.deepEqual(loadSettings(storage), partial);
});

test('损坏的设置 JSON 安全回退默认值且不抛异常', () => {
  const storage = new MemoryStorage();
  for (const raw of ['{not json', '', 'undefined', '{"duration":', 'NaN']) {
    storage.setItem('aimtrainer:settings', raw);
    assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS);
  }
});

test('storage 不可用时所有函数安全降级且不抛异常', () => {
  const throwing = createThrowingStorage();

  assert.deepEqual(loadSettings(throwing), DEFAULT_SETTINGS);
  assert.deepEqual(saveSettings({ duration: 30, targetSize: 'small', sound: false }, throwing), {
    duration: 30,
    targetSize: 'small',
    sound: false,
  });
  assert.equal(getBest('static', throwing), 0);
  assert.deepEqual(getHistory(throwing), []);
  const result = recordRun(makeRecord({ score: 250 }), throwing);
  assert.deepEqual(result, { isNewBest: true, best: 250 });
  assert.doesNotThrow(() => clearAll(throwing));
});

test('未注入 storage 且 globalThis.localStorage 不可用时的默认路径不抛异常', () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const throwing = createThrowingStorage();
  try {
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('localStorage blocked');
      },
    });
    assert.deepEqual(loadSettings(), DEFAULT_SETTINGS);
    assert.doesNotThrow(() => saveSettings({ duration: 30 }));
    assert.equal(getBest('grid'), 0);
    assert.deepEqual(getHistory(), []);
    assert.doesNotThrow(() => clearAll());
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor);
    else delete globalThis.localStorage;
  }

  // 未注入 storage 时走默认参数路径，也不应抛异常
  assert.doesNotThrow(() => loadSettings());
  assert.doesNotThrow(() => getBest('moving'));
  assert.doesNotThrow(() => getHistory());

  // 传入"存在但每个方法都抛错"的 storage 同样安全
  assert.deepEqual(loadSettings(throwing), DEFAULT_SETTINGS);
});

test('getBest 无记录返回 0，非法存储值返回 0', () => {
  const storage = new MemoryStorage();
  assert.equal(getBest('static', storage), 0);
  assert.equal(getBest('grid', storage), 0);
  assert.equal(getBest('moving', storage), 0);

  for (const raw of ['abc', '-5', 'NaN', 'Infinity', '-Infinity', '', '0', 'null', '{}']) {
    storage.setItem('aimtrainer:best:static', raw);
    assert.equal(getBest('static', storage), 0, `raw=${JSON.stringify(raw)}`);
  }

  storage.setItem('aimtrainer:best:static', '1234');
  assert.equal(getBest('static', storage), 1234);
  storage.setItem('aimtrainer:best:grid', '88.5');
  assert.equal(getBest('grid', storage), 88.5);

  // 非法模式参数返回 0
  assert.equal(getBest('unknown', storage), 0);
  assert.equal(getBest(null, storage), 0);
  assert.equal(getBest(undefined, storage), 0);
});

test('getHistory 对损坏数据/非数组/缺失键返回空数组', () => {
  const storage = new MemoryStorage();
  assert.deepEqual(getHistory(storage), []);

  storage.setItem('aimtrainer:history', '{broken json');
  assert.deepEqual(getHistory(storage), []);

  storage.setItem('aimtrainer:history', JSON.stringify({ not: 'array' }));
  assert.deepEqual(getHistory(storage), []);

  storage.setItem('aimtrainer:history', JSON.stringify('string'));
  assert.deepEqual(getHistory(storage), []);

  storage.setItem('aimtrainer:history', JSON.stringify([null, 1, 'x', makeRecord({ score: 7 })]));
  assert.deepEqual(getHistory(storage), [makeRecord({ score: 7 })]);
});

test('recordRun 写入历史（最新在前）并更新该模式最佳分数', () => {
  const storage = new MemoryStorage();
  const first = makeRecord({ mode: 'static', score: 300 });
  const result = recordRun(first, storage);
  assert.deepEqual(result, { isNewBest: true, best: 300 });
  assert.equal(getBest('static', storage), 300);
  assert.equal(storage.getItem('aimtrainer:best:static'), '300');
  assert.deepEqual(getHistory(storage), [first]);

  const second = makeRecord({ mode: 'grid', score: 150 });
  assert.deepEqual(recordRun(second, storage), { isNewBest: true, best: 150 });
  assert.equal(getBest('grid', storage), 150);
  // 其他模式最佳不受影响
  assert.equal(getBest('static', storage), 300);
  assert.equal(getBest('moving', storage), 0);

  // 历史最新在前，条目字段完整保留
  const history = getHistory(storage);
  assert.equal(history.length, 2);
  assert.deepEqual(history[0], second);
  assert.deepEqual(history[1], first);
});

test('recordRun 的 isNewBest：低于或等于历史最佳都不刷新，高于才刷新', () => {
  const storage = new MemoryStorage();

  assert.deepEqual(recordRun(makeRecord({ mode: 'static', score: 300 }), storage), {
    isNewBest: true,
    best: 300,
  });
  // 更低分不刷新
  assert.deepEqual(recordRun(makeRecord({ mode: 'static', score: 200 }), storage), {
    isNewBest: false,
    best: 300,
  });
  assert.equal(getBest('static', storage), 300);
  // 相等分数不刷新（不返回 isNewBest: true）
  assert.deepEqual(recordRun(makeRecord({ mode: 'static', score: 300 }), storage), {
    isNewBest: false,
    best: 300,
  });
  assert.equal(getBest('static', storage), 300);
  // 更高分刷新
  assert.deepEqual(recordRun(makeRecord({ mode: 'static', score: 450 }), storage), {
    isNewBest: true,
    best: 450,
  });
  assert.equal(getBest('static', storage), 450);

  // 其他模式独立计算
  assert.deepEqual(recordRun(makeRecord({ mode: 'moving', score: 100 }), storage), {
    isNewBest: true,
    best: 100,
  });
  assert.deepEqual(recordRun(makeRecord({ mode: 'moving', score: 99 }), storage), {
    isNewBest: false,
    best: 100,
  });
  assert.equal(getBest('static', storage), 450);
});

test('recordRun 将历史裁剪为最多 10 条并保持最新在前', () => {
  const storage = new MemoryStorage();
  for (let i = 1; i <= 12; i++) {
    recordRun(
      makeRecord({
        mode: MODES[i % MODES.length],
        score: i * 10,
        playedAt: `2026-01-01T00:00:${String(i).padStart(2, '0')}.000Z`,
      }),
      storage,
    );
  }

  const history = getHistory(storage);
  assert.equal(history.length, 10);
  assert.deepEqual(
    history.map((item) => item.score),
    [120, 110, 100, 90, 80, 70, 60, 50, 40, 30],
  );
  assert.equal(history[0].playedAt, '2026-01-01T00:00:12.000Z');
  assert.equal(history[9].playedAt, '2026-01-01T00:00:03.000Z');

  // 存储中超出 10 条的脏数据读取时也会被裁剪
  storage.setItem('aimtrainer:history', JSON.stringify(Array.from({ length: 15 }, (_, i) => makeRecord({ score: i }))));
  const trimmed = getHistory(storage);
  assert.equal(trimmed.length, 10);
  assert.equal(trimmed[0].score, 0);
  assert.equal(trimmed[9].score, 9);
});

test('recordRun 对非法 record 安全处理且不破坏已有历史', () => {
  const storage = new MemoryStorage();
  recordRun(makeRecord({ score: 50 }), storage);

  assert.deepEqual(recordRun(null, storage), { isNewBest: false, best: 0 });
  assert.deepEqual(recordRun('bad', storage), { isNewBest: false, best: 0 });
  assert.deepEqual(recordRun({ score: 999 }, storage), { isNewBest: false, best: 0 });
  assert.deepEqual(recordRun(makeRecord({ mode: 'invalid', score: 999 }), storage), {
    isNewBest: false,
    best: 0,
  });
  assert.equal(getBest('static', storage), 50);
  assert.equal(getHistory(storage).length, 1);

  // 非数字/负数分数按 0 处理，不会刷新最佳
  assert.deepEqual(recordRun(makeRecord({ mode: 'static', score: 'abc' }), storage), {
    isNewBest: false,
    best: 50,
  });
  assert.deepEqual(recordRun(makeRecord({ mode: 'static', score: -100 }), storage), {
    isNewBest: false,
    best: 50,
  });
  assert.equal(getBest('static', storage), 50);
});

test('clearAll 只清理 aimtrainer: 前缀的键，其他键保留', () => {
  const storage = new MemoryStorage();
  storage.setItem('aimtrainer:settings', JSON.stringify({ duration: 30, targetSize: 'small', sound: false }));
  storage.setItem('aimtrainer:best:static', '999');
  storage.setItem('aimtrainer:history', JSON.stringify([makeRecord()]));
  storage.setItem('aimtrainer:best:grid', '50');
  storage.setItem('aimtrainer:custom', 'x');
  storage.setItem('other:app', 'keep-me');
  storage.setItem('aimtrainer-other:key', 'keep-me-too');
  storage.setItem('unrelated', '123');

  clearAll(storage);

  assert.deepEqual(
    storage.keys().sort(),
    ['aimtrainer-other:key', 'other:app', 'unrelated'],
  );
  assert.deepEqual(loadSettings(storage), DEFAULT_SETTINGS);
  assert.equal(getBest('static', storage), 0);
  assert.equal(getBest('grid', storage), 0);
  assert.deepEqual(getHistory(storage), []);
});

test('clearAll 在没有 length/key 的简化 storage 上也能清理已知键', () => {
  const data = new Map();
  const storage = {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
  data.set('aimtrainer:settings', JSON.stringify({ duration: 30 }));
  data.set('aimtrainer:history', JSON.stringify([makeRecord()]));
  data.set('aimtrainer:best:static', '100');
  data.set('other:key', 'keep');

  clearAll(storage);
  assert.deepEqual([...data.keys()], ['other:key']);
});
