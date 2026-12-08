/**
 * pack-offline.ts — 인터넷 없는 발표장용 시연 키트(dist/offline-demo.zip)를 만든다.
 *
 *   kats-superapp-demo/
 *     START_DEMO.bat     더블클릭 → 로컬 서버 → 브라우저 (Node.js 있으면 serve.mjs, 없으면 PowerShell serve.ps1)
 *     README.txt         사용법 (한국어)
 *     tools/serve.mjs · tools/serve.ps1
 *     site/              빌드된 사이트 전체 (dist/, 묶음 파일 제외)
 *
 * 외부 도구 없이 Node.js 내장 zlib 으로 zip 을 쓴다(Windows 탐색기 압축 풀기와 호환되도록 파일 이름은 영문만).
 */
import { deflateRawSync, crc32 } from 'node:zlib';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const OUT = join(DIST, 'offline-demo.zip');
const TOP = 'kats-superapp-demo';
const SKIP = new Set(['site.tar.gz', 'offline-demo.zip']);

export interface ZipEntry {
  name: string;
  data: Buffer;
}

/** 최소 zip 작성기 (deflate, 4GB 미만, 이름은 UTF-8 플래그) */
export function zip(entries: ZipEntry[], date = new Date()): Buffer {
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  const dosDate = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const deflated = deflateRawSync(e.data, { level: 9 });
    const stored = deflated.length >= e.data.length;
    const body = stored ? e.data : deflated;
    const crc = crc32(e.data) >>> 0;
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0);
    head.writeUInt16LE(20, 4);
    head.writeUInt16LE(0x0800, 6);
    head.writeUInt16LE(stored ? 0 : 8, 8);
    head.writeUInt16LE(dosTime, 10);
    head.writeUInt16LE(dosDate, 12);
    head.writeUInt32LE(crc, 14);
    head.writeUInt32LE(body.length, 18);
    head.writeUInt32LE(e.data.length, 22);
    head.writeUInt16LE(name.length, 26);
    head.writeUInt16LE(0, 28);
    locals.push(head, name, body);
    const cen = Buffer.alloc(46);
    cen.writeUInt32LE(0x02014b50, 0);
    cen.writeUInt16LE(20, 4);
    cen.writeUInt16LE(20, 6);
    cen.writeUInt16LE(0x0800, 8);
    cen.writeUInt16LE(stored ? 0 : 8, 10);
    cen.writeUInt16LE(dosTime, 12);
    cen.writeUInt16LE(dosDate, 14);
    cen.writeUInt32LE(crc, 16);
    cen.writeUInt32LE(body.length, 20);
    cen.writeUInt32LE(e.data.length, 24);
    cen.writeUInt16LE(name.length, 28);
    cen.writeUInt32LE(offset, 42);
    centrals.push(cen, name);
    offset += head.length + name.length + body.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

function listFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? listFiles(p) : [p];
  });
}

function main() {
  if (!existsSync(join(DIST, 'index.html'))) {
    console.error('[pack-offline] dist/ 가 없습니다. 먼저 npm run build 를 실행하세요.');
    process.exit(1);
  }
  const entries: ZipEntry[] = [];
  for (const f of ['START_DEMO.bat', 'README.txt', 'tools/serve.mjs', 'tools/serve.ps1']) {
    entries.push({ name: `${TOP}/${f}`, data: readFileSync(join(ROOT, 'offline', f)) });
  }
  for (const p of listFiles(DIST).sort()) {
    const rel = relative(DIST, p).split('\\').join('/');
    if (SKIP.has(rel)) continue;
    if (!/^[\x20-\x7e]+$/.test(rel)) throw new Error(`영문이 아닌 파일 이름은 넣지 않습니다(Windows 압축 풀기 호환): ${rel}`);
    entries.push({ name: `${TOP}/site/${rel}`, data: readFileSync(p) });
  }
  const buf = zip(entries);
  writeFileSync(OUT, buf);
  console.log(`[pack-offline] dist/offline-demo.zip — 파일 ${entries.length}개, ${(buf.length / 1048576).toFixed(1)}MB`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
