#!/usr/bin/env node
/**
 * serve.mjs — 슈퍼앱 오프라인 시연용 정적 서버 (Node.js 내장 모듈만, 설치·인터넷 불필요)
 *
 *   node tools/serve.mjs [사이트 폴더] [시작 포트] [--no-open]
 *
 * - 이 PC 안(127.0.0.1)에서만 열린다. 다른 PC 에서는 접속할 수 없다.
 * - 포트가 쓰이고 있으면 다음 번호를 쓴다(8765 → 8766 …).
 * - 브라우저의 Web Worker·WASM·JSON 읽기는 file:// 로 열면 막히므로 이 서버로 띄운다.
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { exec } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const noOpen = process.argv.includes('--no-open');
const ROOT = resolve(args[0] ?? join(dirname(fileURLToPath(import.meta.url)), '..', 'site'));
const FIRST_PORT = Number(args[1] ?? 8765);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.whl': 'application/zip',
  '.zip': 'application/zip',
  '.gz': 'application/gzip',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
};

if (!existsSync(join(ROOT, 'index.html'))) {
  console.error(`[시연 서버] 사이트 폴더를 찾지 못했습니다: ${ROOT}`);
  process.exit(1);
}

const server = createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  let rel;
  try {
    rel = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  let file = resolve(ROOT, '.' + rel);
  if (file !== ROOT && !file.startsWith(ROOT + sep)) {
    res.writeHead(404).end('not found');
    return;
  }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file) || !statSync(file).isFile()) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('not found');
    return;
  }
  res.writeHead(200, {
    'content-type': TYPES[extname(file).toLowerCase()] ?? 'application/octet-stream',
    'content-length': statSync(file).size,
    'cache-control': 'no-cache',
  });
  if (req.method === 'HEAD') res.end();
  else createReadStream(file).pipe(res);
});

function openBrowser(url) {
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => {});
}

let port = FIRST_PORT;
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE' && port < FIRST_PORT + 20) {
    port += 1;
    server.listen(port, '127.0.0.1');
    return;
  }
  console.error('[시연 서버] 시작하지 못했습니다:', err.message);
  process.exit(1);
});
server.on('listening', () => {
  const url = `http://127.0.0.1:${port}/`;
  console.log('');
  console.log('  국가기술표준원 슈퍼앱 — 오프라인 시연 서버 (Node.js)');
  console.log(`  주소: ${url}`);
  console.log('  인터넷 없이 동작합니다. 이 창을 닫으면 종료됩니다.');
  console.log('');
  if (!noOpen) openBrowser(url);
});
server.listen(port, '127.0.0.1');
