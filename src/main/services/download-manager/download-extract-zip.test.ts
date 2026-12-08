// Zip extraction through unzipper (T104, GHSA-2756-j7rr-9464 "Zip Slip via a
// sibling-prefix path"): a normal zip extracts, and an entry whose path climbs
// out of the destination, including into a sibling folder whose name starts
// with the destination's name, is never written outside it.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }) },
}));

import { extractArchive } from './download-extract';

let root = '';

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buf) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return (crc ^ 0xffffffff) >>> 0;
}

/** A zip of stored (uncompressed) files, built by hand so a name can be anything. */
function zipOf(files: Array<{ name: string; body: string }>): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const data = Buffer.from(f.body, 'utf8');
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, data);
    centrals.push(central, name);
    offset += local.length + name.length + data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'vidtsx-extract-zip-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('extractArchive: zip (T104)', () => {
  it('extracts a zip, folders included', async () => {
    const archive = path.join(root, 'ok.zip');
    writeFileSync(archive, zipOf([{ name: 'hello.txt', body: 'hello from zip' }, { name: 'sub/inner.txt', body: 'inner' }]));
    const dest = path.join(root, 'out');
    await extractArchive(archive, dest, 'zip');
    expect(readFileSync(path.join(dest, 'hello.txt'), 'utf8')).toBe('hello from zip');
    expect(readFileSync(path.join(dest, 'sub', 'inner.txt'), 'utf8')).toBe('inner');
  });

  it('never writes an entry that climbs out of the destination', async () => {
    const archive = path.join(root, 'evil.zip');
    writeFileSync(archive, zipOf([{ name: '../escape.txt', body: 'x' }]));
    const dest = path.join(root, 'nested', 'out');
    mkdirSync(dest, { recursive: true });
    await extractArchive(archive, dest, 'zip').catch(() => undefined);
    expect(existsSync(path.join(root, 'nested', 'escape.txt'))).toBe(false);
  });

  it('never writes into a sibling folder whose name starts with the destination\'s (the advisory)', async () => {
    const archive = path.join(root, 'sibling.zip');
    writeFileSync(archive, zipOf([{ name: '../out-evil/pwned.txt', body: 'x' }]));
    const dest = path.join(root, 'out');
    mkdirSync(dest, { recursive: true });
    await extractArchive(archive, dest, 'zip').catch(() => undefined);
    expect(existsSync(path.join(root, 'out-evil', 'pwned.txt'))).toBe(false);
  });

  it('fails on a file that is not a zip', async () => {
    const archive = path.join(root, 'bad.zip');
    writeFileSync(archive, 'not a zip at all');
    await expect(extractArchive(archive, path.join(root, 'out'), 'zip')).rejects.toBeDefined();
  });
});
