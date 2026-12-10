// Licence acknowledgements (release 2.0, L1): the stored list of accepted
// licence ids. Contract: an id is kept once, an empty or non-string id is
// refused, and the list is still there after the app restarts.
import { afterEach, describe, expect, it, vi } from 'vitest';

// One fake database file per path: a second `new Database(samePath)` sees the
// rows the first one wrote, which is what a restart looks like.
const store = vi.hoisted(() => ({
  files: new Map<string, Map<string, string>>(),
  opens: 0,
}));

vi.mock('electron', () => ({
  app: {
    getPath: () => 'C:/tmp/licence-acks-test',
    isReady: () => true,
    isPackaged: false,
  },
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: (plain: string) => Buffer.from(plain, 'utf8'),
    decryptString: (buf: Buffer) => buf.toString('utf8'),
  },
}));

vi.mock('better-sqlite3', () => {
  class FakeDatabase {
    rows: Map<string, string>;
    constructor(file: string) {
      store.opens += 1;
      const existing = store.files.get(file);
      this.rows = existing ?? new Map<string, string>();
      if (!existing) store.files.set(file, this.rows);
    }
    pragma(): void {}
    exec(): void {}
    close(): void {}
    transaction<T>(fn: (arg: T) => void) {
      return (arg: T) => fn(arg);
    }
    prepare(sql: string) {
      const rows = this.rows;
      if (sql.startsWith('INSERT')) return { run: (key: string, value: string) => rows.set(key, value) };
      if (sql.startsWith('DELETE')) return { run: (key: string) => rows.delete(key) };
      if (sql.startsWith('UPDATE')) {
        return { run: (value: string, key: string) => { if (rows.has(key)) rows.set(key, value); } };
      }
      if (sql.includes('WHERE key')) {
        return { get: (key: string) => (rows.has(key) ? { value: rows.get(key)! } : undefined) };
      }
      return { all: () => [...rows.entries()].map(([key, value]) => ({ key, value })) };
    }
  }
  return { default: FakeDatabase };
});

import { closeDb, setValue } from './settings-db';
import { addAcceptedLicenceId, getAcceptedLicenceIds, isLicenceId } from './licence-acks';

afterEach(() => {
  closeDb();
  store.files.clear();
  store.opens = 0;
});

describe('licence acknowledgements — stored list', () => {
  it('is empty before anything is accepted', async () => {
    expect(await getAcceptedLicenceIds()).toEqual([]);
  });

  it('stores an accepted id and answers the list after the add', async () => {
    expect(await addAcceptedLicenceId('stabilityai-ai-community')).toEqual(['stabilityai-ai-community']);
    expect(await addAcceptedLicenceId('flux-non-commercial-license')).toEqual([
      'stabilityai-ai-community',
      'flux-non-commercial-license',
    ]);
    expect(await getAcceptedLicenceIds()).toEqual(['stabilityai-ai-community', 'flux-non-commercial-license']);
  });

  it('keeps one copy when the same id is added twice', async () => {
    await addAcceptedLicenceId('gemma');
    expect(await addAcceptedLicenceId('gemma')).toEqual(['gemma']);
    expect(await getAcceptedLicenceIds()).toEqual(['gemma']);
  });

  it.each([
    ['an empty string', ''],
    ['blanks only', '   '],
    ['a number', 42],
    ['undefined', undefined],
    ['null', null],
    ['an object', { licenceId: 'gemma' }],
  ])('refuses %s and stores nothing', async (_label, bad) => {
    expect(isLicenceId(bad)).toBe(false);
    await expect(addAcceptedLicenceId(bad)).rejects.toThrow('A licence id is required.');
    expect(await getAcceptedLicenceIds()).toEqual([]);
  });

  it('survives a restart: the list is read back from the settings store', async () => {
    await addAcceptedLicenceId('creativeml-openrail-m');
    await addAcceptedLicenceId('openrail++');
    const opensBefore = store.opens;

    closeDb(); // the app quits; the next read opens the settings file again

    expect(await getAcceptedLicenceIds()).toEqual(['creativeml-openrail-m', 'openrail++']);
    expect(store.opens).toBe(opensBefore + 1);
    expect(await addAcceptedLicenceId('openrail++')).toEqual(['creativeml-openrail-m', 'openrail++']);
  });

  it('reads a damaged stored value as a clean list', async () => {
    setValue('licenceAcceptedIds', ['gemma', 7, '', 'gemma', null, 'apache-2.0']);
    expect(await getAcceptedLicenceIds()).toEqual(['gemma', 'apache-2.0']);

    setValue('licenceAcceptedIds', 'gemma');
    expect(await getAcceptedLicenceIds()).toEqual([]);
  });
});
