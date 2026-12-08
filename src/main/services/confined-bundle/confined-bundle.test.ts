// T127: the pieces that keep door source to its own files — the bundle mark,
// the page's CSP, the Node download gate, the refusal reports, the message
// and how a confined job ends.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import express from 'express';
import type { AddressInfo } from 'net';

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false, getAppPath: () => os.tmpdir() } }));

import { CONFINED_MARK, confinedBundleId, isBundleDirConfined, markBundleConfined } from './confined-marker';
import { confinedBundleCsp } from './confined-csp';
import { confinedDownloadGate, isOwnBundleFile } from './confined-download-gate';
import { noteRefusal, refusalReportRouter, takeRefusals } from './confined-refusals';
import { confinedRefusalMessage, refusedName, refusedTarget } from './confined-refusal-message';
import { confinedOutcome } from './confined-outcome';
import { confinedHeaders } from './confined-serve';

const ID = 'v2-0123abcd-1733650000000';
const ORIGIN = 'http://127.0.0.1:3100';
const SERVE = `${ORIGIN}/bundles/${ID}`;

let dir: string;
beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'confined-'));
});
afterEach(() => {
  fs.rmSync(dir, { recursive: true, force: true });
  takeRefusals(ID);
});

describe('confined mark', () => {
  it('marks a bundle folder and finds it from the serve URL', async () => {
    fs.mkdirSync(path.join(dir, ID));
    expect(confinedBundleId(SERVE, dir)).toBeNull();
    await markBundleConfined(path.join(dir, ID));
    expect(fs.existsSync(path.join(dir, ID, CONFINED_MARK))).toBe(true);
    expect(isBundleDirConfined(path.join(dir, ID))).toBe(true);
    expect(confinedBundleId(SERVE, dir)).toBe(ID);
  });

  it('is never confined for a URL that is not one of our bundles', () => {
    expect(confinedBundleId('http://127.0.0.1:3100/asset?path=C:/x.png', dir)).toBeNull();
    expect(confinedBundleId('not a url', dir)).toBeNull();
  });
});

describe('confined CSP', () => {
  const csp = confinedBundleCsp(ORIGIN, ID);
  it('allows only the bundle path, fonts and in-page data', () => {
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain(`img-src ${SERVE}/ data: blob:`);
    expect(csp).toContain(`connect-src ${SERVE}/ ${ORIGIN}/fonts data: blob:`);
    expect(csp).toContain(`report-uri /door-refused/${ID}`);
  });
  it('never names the asset routes, the origin alone, file: or a wildcard', () => {
    expect(csp).not.toMatch(/\/asset|'self'|file:|\*/);
    expect(csp).not.toMatch(new RegExp(`${ORIGIN.replace(/[.]/g, '\\.')}(?:[ ;]|$)`));
  });
  it('is added to a marked bundle only', async () => {
    const serve = vi.fn((_q: unknown, res: { end: () => void }) => res.end());
    const plain = confinedHeaders(path.join(dir, 'none'), ORIGIN, ID, serve as never);
    expect(plain).toBe(serve);
    fs.mkdirSync(path.join(dir, ID));
    await markBundleConfined(path.join(dir, ID));
    const wrapped = confinedHeaders(path.join(dir, ID), ORIGIN, ID, serve as never);
    const setHeader = vi.fn();
    wrapped({} as never, { setHeader, end: () => {} } as never, () => {});
    expect(setHeader).toHaveBeenCalledWith('Content-Security-Policy', confinedBundleCsp(ORIGIN, ID));
  });
});

describe('download gate', () => {
  it('lets through the bundle own files and data: URLs', () => {
    expect(isOwnBundleFile(`${SERVE}/public/a.mp3`, SERVE)).toBe(true);
    expect(isOwnBundleFile('data:audio/wav;base64,AAAA', SERVE)).toBe(true);
    expect(confinedDownloadGate(SERVE)(`${SERVE}/x.wav`)).toBeUndefined();
  });

  it.each([
    `${ORIGIN}/asset?path=C%3A%2FUsers%2Fx%2Fsong.mp3`,
    `${SERVE}/../../asset?path=C:/x.mp3`,
    `${ORIGIN}/bundles/v2-ffffffff-1/x.mp3`,
    'http://localhost:3100/bundles/' + ID + '/x.mp3',
    'http://127.0.0.1.nip.io:3100/bundles/' + ID + '/x.mp3',
    'https://example.com/a.mp3',
    'file:///C:/x.mp3',
  ])('refuses %s, records it and throws', (src) => {
    expect(() => confinedDownloadGate(SERVE)(src)).toThrow(/refused/);
    expect(takeRefusals(ID)).toEqual([src]);
  });
});

describe('refusal reports', () => {
  async function post(body: string, type: string, id = ID): Promise<number> {
    const app = express();
    app.use(refusalReportRouter());
    const server = app.listen(0, '127.0.0.1');
    await new Promise((r) => server.once('listening', r));
    const port = (server.address() as AddressInfo).port;
    try {
      return await new Promise<number>((resolve, reject) => {
        const req = http.request({ host: '127.0.0.1', port, path: `/door-refused/${id}`, method: 'POST', headers: { 'Content-Type': type } }, (res) => {
          res.resume();
          resolve(res.statusCode ?? 0);
        });
        req.on('error', reject);
        req.end(body);
      });
    } finally {
      server.close();
    }
  }

  it('records the blocked URL of a browser CSP report', async () => {
    const url = `${ORIGIN}/asset?path=C%3A%2Fx.png`;
    expect(await post(JSON.stringify({ 'csp-report': { 'blocked-uri': url } }), 'application/csp-report')).toBe(204);
    expect(takeRefusals(ID)).toEqual([url]);
    expect(takeRefusals(ID)).toEqual([]);
  });

  it('refuses a body that is not a report, and a bundle id that is not one', async () => {
    expect(await post('{"x":1}', 'application/csp-report')).toBe(400);
    expect(await post(JSON.stringify({ 'csp-report': { 'blocked-uri': 'file' } }), 'application/csp-report', 'nope')).toBe(400);
    expect(takeRefusals(ID)).toEqual([]);
  });

  it('keeps at most 20 per bundle', () => {
    for (let i = 0; i < 30; i++) noteRefusal(ID, `${ORIGIN}/asset?path=${i}.png`);
    expect(takeRefusals(ID)).toHaveLength(20);
  });
});

describe('refusal message', () => {
  it('names the file inside an asset URL, a file URL, or a staticFile path', () => {
    expect(refusedName(`${ORIGIN}/asset?path=C%3A%2FUsers%2Fx%2Fa.png`)).toBe('C:/Users/x/a.png');
    expect(refusedName('file:///C:/Users/x/a%20b.png')).toBe('C:/Users/x/a b.png');
    expect(refusedTarget([], 'staticFile() does not support absolute paths - got "C:/x/a.png". Instead…')).toBe('C:/x/a.png');
    expect(refusedTarget([], 'Error loading image with src: file:///C:/x/a.png. Failed 3 times')).toBe('C:/x/a.png');
    expect(refusedTarget([], `Error loading image with src: ${ORIGIN}/asset?path=C%3A%2Fx%2Fa.png. Failed`)).toBe('C:/x/a.png');
  });

  it('prefers a full report, falls back to a bare scheme, and finds nothing in an ordinary error', () => {
    expect(refusedTarget(['file', `${ORIGIN}/asset?path=C%3A%2Fb.png`], 'x')).toBe('C:/b.png');
    expect(refusedTarget(['file'], 'boom')).toBe('file');
    expect(refusedTarget([], 'Cannot read properties of undefined')).toBeNull();
  });

  it('is plain words with the name in quotes', () => {
    expect(confinedRefusalMessage('C:/a.png')).toBe(
      'This TSX tried to load "C:/a.png", which is outside its own files. TSX sent through outside access can only use its own files and the packages that come with the app.',
    );
  });
});

describe('confined outcome', () => {
  it('passes a clean render through', async () => {
    const outcome = { success: true, outputPath: path.join(dir, 'a.mp4') };
    expect(await confinedOutcome(ID, outcome, 0)).toBe(outcome);
  });

  it('fails a finished render that was refused something and removes its video', async () => {
    const video = path.join(dir, 'a.mp4');
    fs.writeFileSync(video, 'x');
    noteRefusal(ID, `${ORIGIN}/asset?path=C%3A%2Fsecret.png`);
    const end = await confinedOutcome(ID, { success: true, outputPath: video }, 0);
    expect(end).toMatchObject({ success: false, error: confinedRefusalMessage('C:/secret.png') });
    expect(fs.existsSync(video)).toBe(false);
  });

  it('rewords a refused-load failure and leaves any other failure alone', async () => {
    const refused = await confinedOutcome(ID, { success: false, error: 'Error loading image with src: file:///C:/s.png. Failed' }, 0);
    expect(refused.error).toBe(confinedRefusalMessage('C:/s.png'));
    const other = { success: false, error: 'The composition threw' };
    expect(await confinedOutcome(ID, other, 0)).toBe(other);
  });
});
