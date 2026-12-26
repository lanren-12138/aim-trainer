// 零依赖静态文件服务器（原生 Node 内置模块）。
// 契约见 docs/CONTRACT.md 第 3 节：
// - 默认端口 5173，可用 PORT 环境变量覆盖（PORT=0 时由系统分配随机端口）；
// - 服务项目根目录，`/` 映射 index.html；
// - 正确的 MIME、防目录穿越（含 URL 编码形式）、缺失文件 404；
// - 启动时打印 http://localhost:<实际端口>；
// - 作为模块被 import 时不自动监听，导出 createServer / startServer 供测试使用。
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_PORT = 5173;

export const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

export function parsePort(value) {
  if (value === undefined || value === null || value === '') return DEFAULT_PORT;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 0 || port > 65535) return DEFAULT_PORT;
  return port;
}

// 把请求 URL 解析为根目录内的安全绝对路径；越界/畸形返回 { status }。
function resolveTarget(root, requestUrl) {
  let pathname;
  try {
    pathname = new URL(requestUrl || '/', 'http://localhost').pathname;
  } catch {
    return { status: 400 };
  }

  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return { status: 400 };
  }

  if (decoded.includes('\0')) return { status: 400 };
  if (decoded === '/' || decoded === '') decoded = '/index.html';

  // 统一分隔符，防止 Windows 下用 %5c 绕过。
  const normalized = decoded.replace(/\\/g, '/');
  const segments = normalized.split('/').filter((segment) => segment.length > 0);

  if (segments.some((segment) => segment === '..' || segment === '.')) {
    return { status: 403 };
  }
  // 拒绝隐藏文件/目录（如 .git）与盘符/冒号路径。
  if (
    segments.some(
      (segment) => segment.startsWith('.') || segment.includes(':') || /^[A-Za-z]:/.test(segment),
    )
  ) {
    return { status: 403 };
  }

  const rootResolved = path.resolve(root);
  const filePath = path.resolve(rootResolved, ...segments);
  const relative = path.relative(rootResolved, filePath);
  if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative)) {
    return { status: 403 };
  }
  return { filePath };
}

function sendText(res, status, message, method = 'GET', extraHeaders = {}) {
  res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8', ...extraHeaders });
  res.end(method === 'HEAD' ? undefined : message);
}

export function createServer(root = ROOT) {
  const rootResolved = path.resolve(root);

  return http.createServer((req, res) => {
    const method = req.method || 'GET';
    if (method !== 'GET' && method !== 'HEAD') {
      sendText(res, 405, 'Method Not Allowed', method, { Allow: 'GET, HEAD' });
      return;
    }

    const target = resolveTarget(rootResolved, req.url);
    if (target.status) {
      const message =
        target.status === 403 ? 'Forbidden' : target.status === 400 ? 'Bad Request' : 'Not found';
      sendText(res, target.status, message, method);
      return;
    }

    fs.stat(target.filePath, (statError, stat) => {
      if (statError || !stat.isFile()) {
        sendText(res, 404, 'Not found', method);
        return;
      }
      fs.readFile(target.filePath, (readError, data) => {
        if (readError) {
          sendText(res, 404, 'Not found', method);
          return;
        }
        const contentType =
          MIME_TYPES[path.extname(target.filePath).toLowerCase()] || 'application/octet-stream';
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': data.length,
          'Cache-Control': 'no-store',
        });
        res.end(method === 'HEAD' ? undefined : data);
      });
    });
  });
}

export function startServer({ port = parsePort(process.env.PORT), root = ROOT, log = true } = {}) {
  const server = createServer(root);
  return new Promise((resolve, reject) => {
    const onError = (error) => reject(error);
    server.once('error', onError);
    server.listen(port, () => {
      server.removeListener('error', onError);
      const address = server.address();
      const actualPort = address && typeof address === 'object' ? address.port : port;
      const url = `http://localhost:${actualPort}`;
      if (log) console.log(`Aim Trainer running at ${url}`);
      resolve({
        server,
        port: actualPort,
        url,
        close() {
          return new Promise((done, fail) => {
            if (!server.listening) {
              done();
              return;
            }
            server.close((error) => {
              if (error && error.code !== 'ERR_SERVER_NOT_RUNNING') fail(error);
              else done();
            });
            if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
          });
        },
      });
    });
  });
}

function isMainModule() {
  if (!process.argv[1]) return false;
  const self = path.resolve(fileURLToPath(import.meta.url));
  const entry = path.resolve(process.argv[1]);
  return process.platform === 'win32'
    ? self.toLowerCase() === entry.toLowerCase()
    : self === entry;
}

if (isMainModule()) {
  const port = parsePort(process.env.PORT);
  startServer({ port, log: true }).catch((error) => {
    console.error(`Failed to start Aim Trainer server on port ${port}: ${error.message}`);
    process.exitCode = 1;
  });
}
