import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { readCompositionFile } from './composition-file';

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'door-comp-'));
  writeFileSync(path.join(dir, 'a.tsx'), "export const compositionConfig = { id: 'intro', width: 640, height: 360, fps: 25, durationInFrames: 50 };\nexport default () => null;\n");
  writeFileSync(path.join(dir, 'plain.tsx'), 'export default () => null;\n');
  mkdirSync(path.join(dir, 'folder.tsx'));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('readCompositionFile', () => {
  it('reads the composition the file declares', async () => {
    const r = await readCompositionFile(path.join(dir, 'a.tsx'), 'intro');
    expect(r).toMatchObject({ ok: true, config: { id: 'intro', width: 640, height: 360, fps: 25 } });
  });
  it('a file without a config is the default "main"', async () => {
    expect(await readCompositionFile(path.join(dir, 'plain.tsx'), undefined)).toMatchObject({ ok: true, config: { id: 'main' } });
  });
  it('an unknown composition names compositionId', async () => {
    expect(await readCompositionFile(path.join(dir, 'a.tsx'), 'other')).toMatchObject({ ok: false, field: 'compositionId' });
  });
  it.each([['missing.tsx'], ['folder.tsx']])('refuses %s naming filePath', async (name) => {
    expect(await readCompositionFile(path.join(dir, name), undefined)).toMatchObject({ ok: false, field: 'filePath' });
  });
  it('refuses a relative path', async () => {
    expect(await readCompositionFile('a.tsx', undefined)).toMatchObject({ ok: false, field: 'filePath' });
  });
});
