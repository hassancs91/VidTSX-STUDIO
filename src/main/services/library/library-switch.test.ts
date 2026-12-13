// The whole move on real folders: started in one run of the app, finished at
// the start of the next.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import type { LibrarySwitchOutcome } from '../../../shared/types/library-folder';
import { COPY_MARKER_REL } from './library-listing';
import { copyPaths } from './library-root-check';
import { LibrarySwitchService } from './library-switch';
import { finishLibrarySwitch, placeCopy } from './library-switch-finish';
import type { LibrarySwitchPlan, SwitchStore } from './library-switch-plan';

let tmp: string;
let oldRoot: string;
let newRoot: string;
let defaultRoot: string;
let override: string | null;
let store: SwitchStore;
let service: LibrarySwitchService;

const currentRoot = () => override ?? defaultRoot;
const exists = (p: string) => fs.lstat(p).then(() => true, () => false);
const read = (...p: string[]) => fs.readFile(path.join(...p), 'utf-8');
const nextStart = () => finishLibrarySwitch({ store, currentRoot, setOverride: (root) => { override = root; } });
const copied = () => vi.waitFor(() => expect(service.isCopying()).toBe(false), { timeout: 10_000 });

function memoryStore(): SwitchStore {
  let plan: LibrarySwitchPlan | null = null;
  let outcome: LibrarySwitchOutcome | null = null;
  return { getPlan: () => plan, setPlan: (p) => { plan = p; }, getOutcome: () => outcome, setOutcome: (o) => { outcome = o; } };
}

beforeEach(async () => {
  tmp = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-library-switch-')));
  defaultRoot = path.join(tmp, 'default');
  oldRoot = defaultRoot;
  newRoot = path.join(tmp, 'new');
  override = null;
  await fs.mkdir(path.join(oldRoot, '.vidtsx'), { recursive: true });
  await fs.writeFile(path.join(oldRoot, '.vidtsx', 'index.json'), 'index');
  await fs.writeFile(path.join(oldRoot, 'a.mp3'), 'a');
  await fs.mkdir(newRoot);
  store = memoryStore();
  service = new LibrarySwitchService({ store, currentRoot, defaultRoot: () => defaultRoot });
});
afterEach(async () => {
  await service.stop();
  await fs.rm(tmp, { recursive: true, force: true });
});

describe('moving the library with its files', () => {
  it('copies now, switches at the next start, and keeps the old folder', async () => {
    await service.start(newRoot, 'copy');
    await copied();
    expect(service.state().change).toMatchObject({ status: 'ready', filesDone: 2, filesTotal: 2 });
    expect(await fs.readdir(newRoot)).toEqual([]); // nothing there before the switch
    expect(override).toBeNull();

    await fs.writeFile(path.join(oldRoot, 'later.mp3'), 'added before the restart');
    await nextStart();
    expect(override).toBe(newRoot);
    expect(await read(newRoot, '.vidtsx', 'index.json')).toBe('index');
    expect(await read(newRoot, 'later.mp3')).toBe('added before the restart');
    expect((await fs.readdir(oldRoot)).sort()).toEqual(['.vidtsx', 'a.mp3', 'later.mp3']);
    expect((await fs.readdir(tmp)).sort()).toEqual(['default', 'new']); // no leftovers
    expect(service.state()).toMatchObject({ root: newRoot, isDefault: false, missing: false, change: null, outcome: { ok: true, to: newRoot } });
    service.outcomeSeen();
    expect(service.state().outcome).toBeNull();
  });

  it('puts nothing in a folder that got files meanwhile, and stays on the old library', async () => {
    await service.start(newRoot, 'copy');
    await copied();
    await fs.writeFile(path.join(newRoot, 'mine.txt'), 'mine');
    await nextStart();
    expect(override).toBeNull();
    expect(await fs.readdir(newRoot)).toEqual(['mine.txt']);
    expect(store.getOutcome()).toMatchObject({ ok: false, error: expect.stringContaining('no longer empty') });
    expect(store.getPlan()?.status).toBe('stopped');

    // Emptied again, it can be continued.
    await fs.rm(path.join(newRoot, 'mine.txt'));
    service.resume();
    await copied();
    await nextStart();
    expect(override).toBe(newRoot);
  });

  it('finishes when the last start crashed after the folder was in place but before the setting', async () => {
    await service.start(newRoot, 'copy');
    await copied();
    await placeCopy(copyPaths(newRoot).staging, newRoot);
    await nextStart();
    expect(override).toBe(newRoot);
    expect(await read(newRoot, 'a.mp3')).toBe('a');
  });

  it('shows a copy cut off by a crash as stopped, then continues it', async () => {
    store.setPlan({ id: 'x', mode: 'copy', from: oldRoot, to: newRoot, override: newRoot, status: 'copying' });
    await nextStart();
    expect(service.state().change).toMatchObject({ status: 'stopped', error: expect.stringContaining('closed') });
    expect(override).toBeNull();
    service.resume();
    await copied();
    expect(service.state().change?.status).toBe('ready');
    expect(service.state().change?.error).toBeUndefined();
  });

  it('keeps the old library when its drive or the copy is gone at the next start', async () => {
    await service.start(newRoot, 'copy');
    await copied();
    await fs.rm(copyPaths(newRoot).staging, { recursive: true });
    await nextStart();
    expect(override).toBeNull();
    expect(store.getOutcome()?.error).toContain("copy can't be found");
    expect(await read(oldRoot, 'a.mp3')).toBe('a');
  });

  it('cancel removes only the unfinished copy', async () => {
    await service.start(newRoot, 'copy');
    await copied();
    await service.cancel();
    expect((await fs.readdir(tmp)).sort()).toEqual(['default', 'new']);
    expect(await read(oldRoot, 'a.mp3')).toBe('a');
    expect(service.state().change).toBeNull();
  });

  it("cancel does not delete a folder that isn't the Studio's copy any more", async () => {
    await service.start(newRoot, 'copy');
    await copied();
    const { staging } = copyPaths(newRoot);
    await fs.rm(path.join(staging, COPY_MARKER_REL));
    await expect(service.cancel()).rejects.toThrow("isn't the Studio's copy");
    expect(await exists(path.join(staging, 'a.mp3'))).toBe(true);
  });

  it('refuses a second change, and a copy into a folder with files', async () => {
    await fs.writeFile(path.join(newRoot, 'x.txt'), '');
    await expect(service.start(newRoot, 'copy')).rejects.toThrow('empty folder');
    expect(store.getPlan()).toBeNull();
    await service.start(newRoot, 'use');
    await expect(service.start(path.join(tmp, 'other'), 'use')).rejects.toThrow('already waiting');
  });
});

describe('using a folder as it is', () => {
  it('switches at the next start and changes no file in it', async () => {
    await fs.mkdir(path.join(newRoot, 'brands'));
    await service.start(newRoot, 'use');
    expect(service.state().change).toMatchObject({ mode: 'use', status: 'ready' });
    await nextStart();
    expect(override).toBe(newRoot);
    expect(await fs.readdir(newRoot)).toEqual(['brands']);
  });

  it('never makes a folder that does not exist', async () => {
    const none = path.join(tmp, 'none');
    await expect(service.start(none, 'use')).rejects.toThrow("doesn't exist yet");
    expect(await exists(none)).toBe(false);
  });

  it('keeps the old folder when the new one is gone at the next start', async () => {
    await service.start(newRoot, 'use');
    await fs.rmdir(newRoot);
    await nextStart();
    expect(override).toBeNull();
    expect(await exists(newRoot)).toBe(false);
    expect(store.getPlan()).toBeNull();
    expect(store.getOutcome()?.ok).toBe(false);
  });

  it('goes back to the default folder', async () => {
    override = newRoot;
    await service.start(null, 'use');
    await nextStart();
    expect(override).toBeNull();
    expect(service.state().isDefault).toBe(true);
  });
});

describe('a missing library folder', () => {
  it('is told to every screen when it goes and when it comes back', async () => {
    override = path.join(tmp, 'usb');
    const told: boolean[] = [];
    service.onState((s) => told.push(s.missing));
    expect(service.look().missing).toBe(true);
    service.look();
    await fs.mkdir(override);
    expect(service.look().missing).toBe(false);
    expect(told).toEqual([true, false]);
  });
});
