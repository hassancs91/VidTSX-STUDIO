import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  STUDIO_EXPORT_CONTEXT_MISSING,
  STUDIO_EXPORT_ENTRY_MISSING,
} from '../../../shared/studio/export-entry-error';
import {
  protectedStudioExportPaths,
  pruneStudioExportEntries,
  STUDIO_EXPORT_ENTRY_TTL_MS,
} from './export-entry-prune';

const DAY_MS = 24 * 60 * 60 * 1000;

let root: string;
let dir: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-sweep-'));
  // Spaces + non-English letters in userData path (Item 1 risk check).
  dir = path.join(root, 'İsmail Öztürk Profile', 'studio-exports');
  await fs.mkdir(dir, { recursive: true });
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

async function writeAgedFile(name: string, ageMs: number, now: number): Promise<string> {
  const full = path.join(dir, name);
  await fs.writeFile(full, 'x', 'utf-8');
  const t = new Date(now - ageMs);
  await fs.utimes(full, t, t);
  return full;
}

async function writeAgedDir(name: string, ageMs: number, now: number): Promise<string> {
  const full = path.join(dir, name);
  await fs.mkdir(full, { recursive: true });
  await fs.writeFile(path.join(full, 'index.tsx'), 'export {};', 'utf-8');
  const t = new Date(now - ageMs);
  await fs.utimes(full, t, t);
  return full;
}

async function exists(p: string): Promise<boolean> {
  return fs.stat(p).then(() => true, () => false);
}

describe('protectedStudioExportPaths', () => {
  it('keeps queued, rendering, and retryable failed/cancelled jobs; drops done, attached, and non-retryable errors', () => {
    const keep = protectedStudioExportPaths([
      { filePath: 'a.tsx', status: 'queued' },
      { filePath: 'b.tsx', status: 'rendering' },
      { filePath: 'c.tsx', status: 'error', error: 'Disk full' },
      { filePath: 'd.tsx', status: 'cancelled' },
      { filePath: 'e.tsx', status: 'done' },
      { filePath: 'f.tsx', status: 'error', attached: true, error: 'Stopped' },
      { filePath: 'g.tsx', status: 'error', error: STUDIO_EXPORT_ENTRY_MISSING },
      { filePath: 'h.tsx', status: 'error', error: STUDIO_EXPORT_CONTEXT_MISSING },
      { filePath: '', status: 'queued' },
    ]);
    expect(keep).toEqual(['a.tsx', 'b.tsx', 'c.tsx', 'd.tsx']);
  });
});

describe('pruneStudioExportEntries', () => {
  it('keeps an old named entry, its context sidecar, and its project companions; deletes old unnamed ones', async () => {
    const now = Date.now();
    const oldAge = STUDIO_EXPORT_ENTRY_TTL_MS + DAY_MS;

    // Named waiting project "proj-keep"
    const keepEntry = await writeAgedFile('studio-entry-proj-keep-11223344.tsx', oldAge, now);
    const keepCtx = await writeAgedFile('studio-entry-proj-keep-11223344.tsx.json', oldAge, now);
    const keepShot = await writeAgedFile('studio-entry-proj-keep-shot-s1-v1.tsx', oldAge, now);
    const keepKit = await writeAgedDir('studio-entry-proj-keep-kit-1.0.0', oldAge, now);
    const keepMaskJson = await writeAgedFile('studio-entry-proj-keep-mask-a1.json', oldAge, now);
    const keepMaskBin = await writeAgedFile('studio-entry-proj-keep-mask-a1.bin', oldAge, now);
    // An older, different hash for the same project (unnamed) should still be swept
    const oldSameProjEntry = await writeAgedFile('studio-entry-proj-keep-deadbeef.tsx', oldAge, now);
    const oldSameProjCtx = await writeAgedFile('studio-entry-proj-keep-deadbeef.tsx.json', oldAge, now);
    // Stills folder is not needed by a queued render job and should be swept when old
    const oldStills = await writeAgedDir('studio-entry-proj-keep-stills', oldAge, now);

    // Unnamed old project "proj-gone"
    const goneEntry = await writeAgedFile('studio-entry-proj-gone-aabbccdd.tsx', oldAge, now);
    const goneCtx = await writeAgedFile('studio-entry-proj-gone-aabbccdd.tsx.json', oldAge, now);
    const goneShot = await writeAgedFile('studio-entry-proj-gone-shot-s1-v1.tsx', oldAge, now);
    const goneWrapper = await writeAgedFile('_vidtsx_root_12345678.tsx', oldAge, now);

    // Unnamed entry that is 6 days old (under the 7-day TTL) must stay
    const recentEntry = await writeAgedFile('studio-entry-proj-recent-99887766.tsx', 6 * DAY_MS, now);

    const removed = await pruneStudioExportEntries(dir, {
      keepPaths: [keepEntry],
      now,
    });

    expect(await exists(keepEntry)).toBe(true);
    expect(await exists(keepCtx)).toBe(true);
    expect(await exists(keepShot)).toBe(true);
    expect(await exists(keepKit)).toBe(true);
    expect(await exists(keepMaskJson)).toBe(true);
    expect(await exists(keepMaskBin)).toBe(true);
    expect(await exists(recentEntry)).toBe(true);

    expect(await exists(oldSameProjEntry)).toBe(false);
    expect(await exists(oldSameProjCtx)).toBe(false);
    expect(await exists(oldStills)).toBe(false);
    expect(await exists(goneEntry)).toBe(false);
    expect(await exists(goneCtx)).toBe(false);
    expect(await exists(goneShot)).toBe(false);
    expect(await exists(goneWrapper)).toBe(false);
    expect(removed).toContain('studio-entry-proj-gone-aabbccdd.tsx');
  });

  it('returns empty array when folder does not exist', async () => {
    expect(await pruneStudioExportEntries(path.join(root, 'missing-dir'), { keepPaths: [] })).toEqual([]);
  });
});
