import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { parsePort, startServer } from '../server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

let handle;

before(async () => {
  handle = await startServer({ port: 0, log: false });
});

after(async () => {
  if (handle) await handle.close();
});

function rawRequest(port, rawPath) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, path: rawPath, method: 'GET', headers: { Connection: 'close' } },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(chunks).toString('utf8') });
        });
      },
    );
    req.on('error', reject);
    req.end();
  });
}

test('parsePort 默认 5173，支持环境变量/0/非法值', () => {
  assert.equal(parsePort(undefined), 5173);
  assert.equal(parsePort(''), 5173);
  assert.equal(parsePort('8080'), 8080);
  assert.equal(parsePort(0), 0);
  assert.equal(parsePort('0'), 0);
  assert.equal(parsePort('abc'), 5173);
  assert.equal(parsePort(-1), 5173);
  assert.equal(parsePort(70000), 5173);
  assert.equal(parsePort(5173.5), 5173);
});

test('核心静态资源均返回 200 且 MIME 正确', async () => {
  const expected = [
    { url: '/', type: /^text\/html\b/, mustInclude: '<html' },
    { url: '/index.html', type: /^text\/html\b/ },
    { url: '/src/game.js', type: /^(text|application)\/javascript\b/ },
    { url: '/src/style.css', type: /^text\/css\b/ },
    { url: '/src/storage.js', type: /^(text|application)\/javascript\b/ },
    { url: '/src/stats.js', type: /^(text|application)\/javascript\b/ },
    { url: '/package.json', type: /^application\/json\b/ },
    { url: '/README.md', type: null },
  ];

  for (const { url, type, mustInclude } of expected) {
    const res = await fetch(`${handle.url}${url}`);
    const body = await res.text();
    assert.equal(res.status, 200, `${url} 应返回 200`);
    assert.ok(body.length > 0, `${url} 响应体不应为空`);
    if (type) {
      assert.match(res.headers.get('content-type') || '', type, `${url} 的 Content-Type 不正确`);
    }
    if (mustInclude) {
      assert.ok(body.toLowerCase().includes(mustInclude), `${url} 内容应包含 ${mustInclude}`);
    }
  }
});

test('未知路径返回 404，目录请求不返回 200', async () => {
  const missing = await fetch(`${handle.url}/does-not-exist-aimtrainer.txt`);
  assert.equal(missing.status, 404);
  assert.match(missing.headers.get('content-type') || '', /^text\/plain\b/);
  await missing.text();

  const missingJs = await fetch(`${handle.url}/src/not-a-real-file.js`);
  assert.equal(missingJs.status, 404);
  await missingJs.text();

  const dir = await fetch(`${handle.url}/src/`);
  assert.equal(dir.status, 404);
  await dir.text();
});

test('目录穿越（含 URL 编码与 Windows 反斜杠形式）被拒绝', async () => {
  // 这些 raw path 在服务端解码后包含 .. 或路径越界，必须被拒绝（403），绝不能返回根目录之外的文件。
  const attacks = [
    '/..%2f..%2fpackage.json',
    '/src/..%2f..%2fserver.mjs',
    '/%2e%2e%5c%2e%2e%5cWindows%5cwin.ini',
    '/..%5c..%5cWindows%5cwin.ini',
    '/%2e%2e/%2e%2e/Windows/win.ini',
    '/.git/config',
    '/%2e%2e%2f%2e%2e%2fetc%2fpasswd',
  ];

  for (const attack of attacks) {
    const res = await rawRequest(handle.port, attack);
    assert.ok(
      res.status === 400 || res.status === 403 || res.status === 404,
      `${attack} 应被拒绝，实际状态 ${res.status}`,
    );
    assert.notEqual(res.status, 200, `${attack} 不能返回 200`);
    assert.ok(!res.body.includes('"scripts"'), `${attack} 不能泄露项目文件`);
    // 明确包含 .. 的路径应返回 403 Forbidden
    if (attack.includes('..')) {
      assert.equal(res.status, 403, `${attack} 应返回 403，实际 ${res.status}`);
    }
  }

  // 畸形百分号编码返回 400
  const malformed = await rawRequest(handle.port, '/%E0%A4%A');
  assert.ok([400, 403, 404].includes(malformed.status));
});

test('服务端只允许 GET/HEAD', async () => {
  const res = await fetch(`${handle.url}/`, { method: 'POST' });
  assert.equal(res.status, 405);
  await res.text();

  const head = await fetch(`${handle.url}/src/storage.js`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
});

test('index.html 引用了 ./src/style.css 与 ./src/game.js（module）', async () => {
  const html = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
  assert.match(html, /href\s*=\s*["']\.\/src\/style\.css["']/, 'index.html 应引用 ./src/style.css');
  assert.match(
    html,
    /<script\b(?=[^>]*\btype\s*=\s*["']module["'])[^>]*\bsrc\s*=\s*["']\.\/src\/game\.js["'][^>]*>/,
    'index.html 应以 type="module" 引用 ./src/game.js',
  );
});

test('src/game.js 导入了 ./storage.js 与 ./stats.js', async () => {
  const source = await fs.readFile(path.join(ROOT, 'src', 'game.js'), 'utf8');
  assert.match(source, /(?:from\s+|import\s*)["']\.\/storage\.js["']/, 'game.js 应导入 ./storage.js');
  assert.match(source, /(?:from\s+|import\s*)["']\.\/stats\.js["']/, 'game.js 应导入 ./stats.js');
});

test('startServer 打印实际监听的 http://localhost:<port>（支持随机端口）', async () => {
  const logs = [];
  const originalLog = console.log;
  let local;
  console.log = (...args) => logs.push(args.join(' '));
  try {
    local = await startServer({ port: 0, log: true });
  } finally {
    console.log = originalLog;
  }

  try {
    assert.ok(local.port > 0, '随机端口应大于 0');
    assert.equal(local.url, `http://localhost:${local.port}`);
    assert.ok(
      logs.some((line) => line.includes(`http://localhost:${local.port}`)),
      `启动日志应包含实际地址，实际日志：${JSON.stringify(logs)}`,
    );
    const res = await fetch(`${local.url}/`);
    assert.equal(res.status, 200);
    await res.text();
  } finally {
    await local.close();
  }
});
