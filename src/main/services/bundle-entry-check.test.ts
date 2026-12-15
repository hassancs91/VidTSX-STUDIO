import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { missingBundleEntryMessage } from './bundle-entry-check';
import { STUDIO_EXPORT_ENTRY_MISSING } from '../../shared/studio/export-entry-error';

let dir: string;
beforeAll(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bundle-entry-')); });
afterAll(async () => { await fs.rm(dir, { recursive: true, force: true }); });

describe('missingBundleEntryMessage (STUDIO-B)', () => {
  it('returns null when the entry file exists', async () => {
    const file = path.join(dir, 'v1.tsx');
    await fs.writeFile(file, 'export default () => null;');
    expect(await missingBundleEntryMessage(file)).toBeNull();
  });

  it('names the missing user file without its full path or "restore it"', async () => {
    const msg = await missingBundleEntryMessage(path.join(dir, 'GoldCubeMoon-1', 'v1.tsx'));
    expect(msg).toContain('"v1.tsx" is missing');
    expect(msg).not.toContain(dir);
    expect(msg).not.toMatch(/restore it/i);
    expect(msg).not.toMatch(/composition/i);
  });

  it('treats a folder where the file should be as missing', async () => {
    const folder = path.join(dir, 'v2.tsx');
    await fs.mkdir(folder);
    expect(await missingBundleEntryMessage(folder)).toContain('"v2.tsx" is missing');
  });

  it('returns the plain Studio message without the internal file name for studio-exports entries', async () => {
    const file = path.join(dir, 'studio-exports', 'studio-entry-myproj-deadbeef.tsx');
    const msg = await missingBundleEntryMessage(file);
    expect(msg).toBe(STUDIO_EXPORT_ENTRY_MISSING);
    expect(msg).not.toContain('studio-entry-');
    expect(msg).not.toContain('.tsx');
  });

  it('returns the plain Studio message for legacy .vidtsx-temp/studio entries left by 1.6.1', async () => {
    const file = path.join(dir, 'resources', '.vidtsx-temp', 'studio', 'studio-entry-u161-35555a73.tsx');
    const msg = await missingBundleEntryMessage(file);
    expect(msg).toBe(STUDIO_EXPORT_ENTRY_MISSING);
    expect(msg).not.toContain('studio-entry-');
  });

  it('returns the plain Studio message when isStudioExport is set regardless of path', async () => {
    const file = path.join(dir, 'somewhere', 'custom.tsx');
    const msg = await missingBundleEntryMessage(file, { isStudioExport: true });
    expect(msg).toBe(STUDIO_EXPORT_ENTRY_MISSING);
    expect(msg).not.toContain('custom.tsx');
  });
});
