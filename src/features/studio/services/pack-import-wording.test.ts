import { describe, expect, it } from 'vitest';
import type { InspectedPackage } from '@shared/ipc/types';
import { importActionLine, importInstallLabel, isRestoreImport } from './pack-import-wording';

const pack = (over: Partial<InspectedPackage> = {}): InspectedPackage => ({
  format: 'pack',
  packId: 'vol',
  name: 'Volume 01',
  version: '1.0.0',
  action: 'new',
  items: [],
  problems: [],
  ...over,
});

describe('a re-import that restores removed items (X243)', () => {
  const restore = pack({ action: 'update', installedVersion: '1.0.0' });

  it('is an update whose two versions are equal', () => {
    expect(isRestoreImport(restore)).toBe(true);
    expect(isRestoreImport(pack({ action: 'update', installedVersion: '0.9.0' }))).toBe(false);
    expect(isRestoreImport(pack({ action: 'same', installedVersion: '1.0.0' }))).toBe(false);
    expect(isRestoreImport(pack({ action: 'new' }))).toBe(false);
  });

  it('says what it restores, never "from 1.0.0 to 1.0.0"', () => {
    expect(importActionLine(restore)).toBe('Restore the removed items of "Volume 01" (version 1.0.0).');
    expect(importInstallLabel(restore, false)).toBe('Restore');
  });
});

describe('importActionLine', () => {
  it('words a real update with both versions', () => {
    expect(importActionLine(pack({ action: 'update', installedVersion: '0.9.0' }))).toBe(
      'Updates the "vol" pack from 0.9.0 to 1.0.0.',
    );
    expect(importActionLine(pack({ format: 'single', packId: 'imported', action: 'update', installedVersion: '0.9.0' }))).toBe(
      'Updates Imported from 0.9.0 to 1.0.0.',
    );
  });

  it('keeps the other lines as they were', () => {
    expect(importActionLine(pack())).toBe('Installs as a new pack, "vol".');
    expect(importActionLine(pack({ format: 'single', packId: 'imported' }))).toBe('Installs into Imported.');
    expect(importActionLine(pack({ action: 'same', installedVersion: '1.0.0' }))).toBe('Version 1.0.0 is already installed.');
    expect(importActionLine(pack({ action: 'downgrade', installedVersion: '2.0.0' }))).toBeNull();
  });
});

describe('importInstallLabel', () => {
  it('names the button after what the install does', () => {
    expect(importInstallLabel(pack(), false)).toBe('Install');
    expect(importInstallLabel(pack({ action: 'update', installedVersion: '0.9.0' }), false)).toBe('Update');
    expect(importInstallLabel(pack({ action: 'same', installedVersion: '1.0.0' }), false)).toBe('Installed');
    expect(importInstallLabel(pack({ action: 'downgrade', installedVersion: '2.0.0' }), false)).toBe('Install the older version');
    expect(importInstallLabel(null, false)).toBe('Install');
  });

  it('says Installing… while it runs, whatever the action', () => {
    expect(importInstallLabel(pack({ action: 'update', installedVersion: '1.0.0' }), true)).toBe('Installing…');
    expect(importInstallLabel(null, true)).toBe('Installing…');
  });
});
