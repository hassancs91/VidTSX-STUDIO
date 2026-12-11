import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { missingBundleEntryMessage } from './bundle-entry-check';

let dir: string;
beforeAll(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'bundle-entry-')); });
afterAll(async () => { await fs.rm(dir, { recursive: true, force: true }); });

describe('missingBundleEntryMessage (STUDIO-B)', () => {
  it('returns null when the entry file exists', async () => {
    const file = path.join(dir, 'v1.tsx');
    await fs.writeFile(file, 'export default () => null;');
    expect(await missingBundleEntryMessage(file)).toBeNull();
  });

  it('names the missing file without its full path', async () => {
    const msg = await missingBundleEntryMessage(path.join(dir, 'GoldCubeMoon-1', 'v1.tsx'));
    expect(msg).toContain('"v1.tsx" is missing');
    expect(msg).not.toContain(dir);
  });

  it('treats a folder where the file should be as missing', async () => {
    const folder = path.join(dir, 'v2.tsx');
    await fs.mkdir(folder);
    expect(await missingBundleEntryMessage(folder)).toContain('"v2.tsx" is missing');
  });
});
