import { describe, expect, it } from 'vitest';
import { checkSettingsChange } from './settings-change';
import type { FolderFs } from './folder-match';

const fsx: FolderFs = { realpath: async (p) => p, isDirectory: async (p) => p.toLowerCase().startsWith('c:\\ok') };

describe('checkSettingsChange', () => {
  it('takes a boolean switch and a list of existing full-path folders (deduplicated)', async () => {
    expect(await checkSettingsChange({ enabled: true }, fsx)).toEqual({ ok: true, change: { enabled: true } });
    const r = await checkSettingsChange({ folders: ['C:\\ok\\a', 'c:\\OK\\A', 'C:\\ok\\b'] }, fsx);
    expect(r).toEqual({ ok: true, change: { folders: ['C:\\ok\\a', 'C:\\ok\\b'] } });
  });

  it('refuses anything else and saves nothing', async () => {
    for (const bad of [null, [], { enabled: 'yes' }, { other: 1 }, { folders: 'C:\\ok' }, { folders: ['relative'] }, { folders: ['\\\\host\\share'] },
      { folders: ['C:\\ok\\..\\x'] }, { folders: ['C:\\missing'] }, { folders: Array.from({ length: 51 }, (_, i) => `C:\\ok\\${i}`) }]) {
      expect((await checkSettingsChange(bad, fsx)).ok, JSON.stringify(bad)).toBe(false);
    }
  });
});
