/** 오프라인 시연 키트 zip 작성기 — 표준 zip 구조(로컬 헤더·중앙 디렉터리·끝 레코드)와 내용 복원 확인 */
import { inflateRawSync, crc32 } from 'node:zlib';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { zip } from './pack-offline';

/** 테스트용 최소 zip 읽기: 끝 레코드 → 중앙 디렉터리 → 로컬 헤더 */
function unzip(buf: Buffer): Record<string, Buffer> {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = buf.readUInt16LE(end + 10);
  let p = buf.readUInt32LE(end + 16);
  const out: Record<string, Buffer> = {};
  for (let i = 0; i < count; i++) {
    expect(buf.readUInt32LE(p)).toBe(0x02014b50);
    const method = buf.readUInt16LE(p + 10);
    const crc = buf.readUInt32LE(p + 16);
    const csize = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8');
    expect(buf.readUInt32LE(local)).toBe(0x04034b50);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const body = buf.subarray(start, start + csize);
    const data = method === 8 ? inflateRawSync(body) : Buffer.from(body);
    expect(crc32(data) >>> 0).toBe(crc);
    out[name] = data;
    p += 46 + nlen;
  }
  return out;
}

describe('오프라인 시연 키트 zip', () => {
  it('글자 파일은 압축, 이미 압축된 파일은 그대로 저장하고 모두 원래대로 풀린다', () => {
    const text = Buffer.from('국가기술표준원 슈퍼앱\r\n'.repeat(200), 'utf8');
    const noise = Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 2654435761) >>> 24));
    const files = unzip(zip([
      { name: 'kats-superapp-demo/START_DEMO.bat', data: text },
      { name: 'kats-superapp-demo/site/x.bin', data: noise },
    ]));
    expect(Object.keys(files)).toEqual(['kats-superapp-demo/START_DEMO.bat', 'kats-superapp-demo/site/x.bin']);
    expect(files['kats-superapp-demo/START_DEMO.bat'].equals(text)).toBe(true);
    expect(files['kats-superapp-demo/site/x.bin'].equals(noise)).toBe(true);
  });

  it('실행 파일: START_DEMO.bat 은 영문·CRLF, serve.ps1·README 는 UTF-8 BOM (Windows 기본 PowerShell·메모장 한글)', () => {
    const bat = readFileSync(join(__dirname, '..', 'offline', 'START_DEMO.bat'));
    expect([...bat].every((b) => b < 0x80)).toBe(true);
    expect(bat.toString('latin1')).not.toMatch(/[^\r]\n/);
    for (const f of ['tools/serve.ps1', 'README.txt']) {
      expect(readFileSync(join(__dirname, '..', 'offline', f)).subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(true);
    }
  });
});
