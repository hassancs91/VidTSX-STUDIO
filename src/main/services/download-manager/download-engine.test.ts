import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import http from 'http';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import os from 'os';
import path from 'path';
import { createHash } from 'crypto';
import type { AddressInfo } from 'net';
import type { DownloadProgress, DownloadTaskState } from './types';

// Persistence goes through better-sqlite3 + electron's app paths — stub it out
// so the engine can run in a plain Node test environment.
let restoredState: DownloadTaskState[] = [];
vi.mock('./download-state', () => ({
  loadDownloadState: async () => restoredState,
  saveDownloadState: () => {},
  flushDownloadState: async () => {},
}));

import { enqueueDownload, initDownloadEngine, onDownloadProgress, restoreDownloads } from './download-engine';
import { HASH_MISMATCH, WEB_PAGE_INSTEAD_OF_FILE } from './download-checks';

const FILE_BODY = 'x'.repeat(64 * 1024);

let server: http.Server;
let baseUrl: string;
let tmpDir: string;
let rangeRequests: string[] = [];
let flakyRequests = 0;

beforeAll(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'download-engine-test-'));
  // Range-aware server, mimicking HuggingFace/CDN resume semantics
  server = http.createServer((req, res) => {
    // A dead primary host for the mirror-fallback test: 404, never retried.
    if (req.url?.startsWith('/gone/')) {
      res.writeHead(404);
      res.end('not here');
      return;
    }
    // A host that redirects every file to a web page (cdn.vidtsx.com, Dec 2026).
    if (req.url?.startsWith('/redirected/')) {
      res.writeHead(302, { Location: '/landing-page' });
      res.end();
      return;
    }
    if (req.url === '/landing-page') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!DOCTYPE html><html><body>Not the file</body></html>');
      return;
    }
    const range = req.headers.range;
    if (range) rangeRequests.push(range);
    const total = FILE_BODY.length;

    // A flaky host for the RDL-1 test: every answer sends 8 KB more than the
    // range asked from, then drops the connection, until the file is whole.
    if (req.url?.startsWith('/flaky/')) {
      flakyRequests++;
      const start = range ? parseInt(range.replace('bytes=', '').split('-')[0], 10) : 0;
      const end = Math.min(start + 8 * 1024, total);
      res.writeHead(range ? 206 : 200, {
        ...(range ? { 'Content-Range': `bytes ${start}-${total - 1}/${total}` } : {}),
        'Content-Length': String(total - start),
      });
      if (end >= total) {
        res.end(FILE_BODY.slice(start));
        return;
      }
      res.write(FILE_BODY.slice(start, end), () => setTimeout(() => res.socket?.destroy(), 20));
      return;
    }

    if (range) {
      const start = parseInt(range.replace('bytes=', '').split('-')[0], 10);
      if (start >= total) {
        res.writeHead(416, { 'Content-Range': `bytes */${total}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${total - 1}/${total}`,
        'Content-Length': String(total - start),
      });
      res.end(FILE_BODY.slice(start));
      return;
    }

    res.writeHead(200, { 'Content-Length': String(total) });
    res.end(FILE_BODY);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await fs.rm(tmpDir, { recursive: true, force: true });
});

describe('download engine finalizePath', () => {
  it('renames the temp file to finalizePath before emitting completed', async () => {
    const finalPath = path.join(tmpDir, 'model.bin');
    const partPath = `${finalPath}.part`;

    // Snapshot file state at the exact moment the completed event is emitted —
    // this is what a renderer-triggered folder rescan would observe.
    let atCompleted: { finalExists: boolean; partExists: boolean } | null = null;
    const unsub = onDownloadProgress((p: DownloadProgress) => {
      if (p.id === 'test-finalize' && p.status === 'completed') {
        atCompleted = {
          finalExists: existsSync(finalPath),
          partExists: existsSync(partPath),
        };
      }
    });

    try {
      await enqueueDownload({
        id: 'test-finalize',
        url: `${baseUrl}/model.bin`,
        destPath: partPath,
        finalizePath: finalPath,
      });
    } finally {
      unsub();
    }

    expect(atCompleted).toEqual({ finalExists: true, partExists: false });
    expect(await fs.readFile(finalPath, 'utf8')).toBe(FILE_BODY);
  });

  it('fails instead of completing when finalization is impossible', async () => {
    const partPath = path.join(tmpDir, 'broken.bin.part');
    const finalPath = path.join(tmpDir, 'no-such-dir', 'broken.bin');

    let sawCompleted = false;
    let sawFailed = false;
    const unsub = onDownloadProgress((p: DownloadProgress) => {
      if (p.id !== 'test-finalize-fail') return;
      if (p.status === 'completed') sawCompleted = true;
      if (p.status === 'failed') sawFailed = true;
    });

    try {
      await expect(
        enqueueDownload({
          id: 'test-finalize-fail',
          url: `${baseUrl}/broken.bin`,
          destPath: partPath,
          finalizePath: finalPath,
        }),
      ).rejects.toThrow();
    } finally {
      unsub();
    }

    expect(sawCompleted).toBe(false);
    expect(sawFailed).toBe(true);
  });

  it('completes normally without finalizePath (legacy behavior)', async () => {
    const destPath = path.join(tmpDir, 'plain.bin');

    await enqueueDownload({
      id: 'test-plain',
      url: `${baseUrl}/plain.bin`,
      destPath,
    });

    expect(await fs.readFile(destPath, 'utf8')).toBe(FILE_BODY);
  });
});

describe('resuming from existing .part files', () => {
  it('resumes a partial .part via Range instead of starting from scratch', async () => {
    const finalPath = path.join(tmpDir, 'resume.bin');
    const partPath = `${finalPath}.part`;
    const half = FILE_BODY.length / 2;
    await fs.writeFile(partPath, FILE_BODY.slice(0, half));
    rangeRequests = [];

    await enqueueDownload({
      id: 'test-resume-partial',
      url: `${baseUrl}/resume.bin`,
      destPath: partPath,
      finalizePath: finalPath,
    });

    expect(rangeRequests).toContain(`bytes=${half}-`);
    expect(await fs.readFile(finalPath, 'utf8')).toBe(FILE_BODY);
  });

  it('completes and finalizes immediately when the .part already holds the full file (HTTP 416)', async () => {
    const finalPath = path.join(tmpDir, 'already-done.bin');
    const partPath = `${finalPath}.part`;
    await fs.writeFile(partPath, FILE_BODY);

    await enqueueDownload({
      id: 'test-resume-complete',
      url: `${baseUrl}/already-done.bin`,
      destPath: partPath,
      finalizePath: finalPath,
    });

    expect(existsSync(partPath)).toBe(false);
    expect(await fs.readFile(finalPath, 'utf8')).toBe(FILE_BODY);
  });
});

describe('restoreDownloads startup heal', () => {
  it('finalizes a completed-but-unrenamed .part left by an older version', async () => {
    const finalPath = path.join(tmpDir, 'orphan.gguf');
    const partPath = `${finalPath}.part`;
    await fs.writeFile(partPath, FILE_BODY);

    // Legacy row: no finalizePath (the rename used to live outside the engine)
    restoredState = [
      {
        options: {
          id: 'sdimage-model-orphan',
          url: `${baseUrl}/orphan.gguf`,
          destPath: partPath,
          metadata: { modelId: 'orphan', type: 'sdimage-model' },
        },
        status: 'completed',
        downloadedBytes: FILE_BODY.length,
        totalBytes: FILE_BODY.length,
        updatedAt: new Date().toISOString(),
        retryCount: 0,
      },
    ];

    await restoreDownloads();

    expect(existsSync(partPath)).toBe(false);
    expect(await fs.readFile(finalPath, 'utf8')).toBe(FILE_BODY);
  });
});

describe('mirror fallback', () => {
  it('switches to the next mirror when the primary URL fails for good (404)', async () => {
    const destPath = path.join(tmpDir, 'mirrored.bin');
    const statuses: string[] = [];
    const unsub = onDownloadProgress((p: DownloadProgress) => {
      if (p.id === 'test-mirror') statuses.push(p.status);
    });
    try {
      await enqueueDownload({
        id: 'test-mirror',
        url: `${baseUrl}/gone/mirrored.bin`,
        mirrors: [`${baseUrl}/gone/still-gone.bin`, `${baseUrl}/mirrored.bin`],
        destPath,
      });
    } finally {
      unsub();
    }
    expect(await fs.readFile(destPath, 'utf8')).toBe(FILE_BODY);
    expect(statuses).not.toContain('failed');
    expect(statuses[statuses.length - 1]).toBe('completed');
  });

  it('still fails when every mirror is dead', async () => {
    const destPath = path.join(tmpDir, 'never.bin');
    await expect(
      enqueueDownload({
        id: 'test-mirror-dead',
        url: `${baseUrl}/gone/a.bin`,
        mirrors: [`${baseUrl}/gone/b.bin`],
        destPath,
      }),
    ).rejects.toThrow(/HTTP error: 404/);
  });
});

describe('retries on a flaky link (RDL-1)', () => {
  it('keeps retrying while each attempt gets further, past the retry limit', async () => {
    initDownloadEngine({ retryBaseDelayMs: 1, maxRetries: 3 });
    flakyRequests = 0;
    const destPath = path.join(tmpDir, 'flaky.bin');
    try {
      // 64 KB in 8 KB pieces = 7 cuts, more than maxRetries.
      await enqueueDownload({ id: 'test-flaky', url: `${baseUrl}/flaky/flaky.bin`, destPath });
    } finally {
      initDownloadEngine();
    }
    expect(await fs.readFile(destPath, 'utf8')).toBe(FILE_BODY);
    expect(flakyRequests).toBe(8);
  });
});

describe('a web page or a wrong file instead of the download (STUDIO-D)', () => {
  const sha = createHash('sha256').update(FILE_BODY).digest('hex');

  it('refuses a redirect to a web page and fails with a plain message, keeping no file', async () => {
    const destPath = path.join(tmpDir, 'runtime-web-page.zip');
    await expect(
      enqueueDownload({ id: 'test-web-page', url: `${baseUrl}/redirected/runtime.zip`, destPath, sha256: sha }),
    ).rejects.toThrow(WEB_PAGE_INSTEAD_OF_FILE);
    expect(existsSync(destPath)).toBe(false);
  });

  it('tries the next mirror when the primary host sends a web page', async () => {
    const destPath = path.join(tmpDir, 'runtime-mirrored.zip');
    await enqueueDownload({
      id: 'test-web-page-mirror',
      url: `${baseUrl}/redirected/runtime.zip`,
      mirrors: [`${baseUrl}/runtime.zip`],
      destPath,
      sha256: sha,
    });
    expect(await fs.readFile(destPath, 'utf8')).toBe(FILE_BODY);
  });

  it('still saves an HTML response when no hash or extraction says a file is expected', async () => {
    const destPath = path.join(tmpDir, 'page.html');
    await enqueueDownload({ id: 'test-plain-html', url: `${baseUrl}/landing-page`, destPath });
    expect(await fs.readFile(destPath, 'utf8')).toContain('Not the file');
  });

  it('deletes a file whose hash does not match and fails with a plain message', async () => {
    const destPath = path.join(tmpDir, 'wrong-hash.bin');
    await expect(
      enqueueDownload({ id: 'test-wrong-hash', url: `${baseUrl}/wrong-hash.bin`, destPath, sha256: '0'.repeat(64) }),
    ).rejects.toThrow(HASH_MISMATCH);
    expect(existsSync(destPath)).toBe(false);
  });

  it('accepts a matching hash written in upper case', async () => {
    const destPath = path.join(tmpDir, 'upper-hash.bin');
    await enqueueDownload({ id: 'test-upper-hash', url: `${baseUrl}/upper-hash.bin`, destPath, sha256: sha.toUpperCase() });
    expect(await fs.readFile(destPath, 'utf8')).toBe(FILE_BODY);
  });
});
