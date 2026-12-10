// Removing ONE installed transition or filter (B-inv-9): what is left on disk,
// read back through the real installer and the real loaders of both kinds, and
// every refusal — a built-in, an unknown id, an id that is not a safe
// `<pack>/<item>` pair, a pack folder that is a link out of the packs folder.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { inspectPackPackage, type PackPackageDeps } from './pack-package';
import { installPackPackage } from './pack-install';
import { isPathInside, removeInstalledPackItem } from './pack-item-remove';
import { scanTransitionRoots } from './transition-packs';
import { scanFilterRoots } from './filter-packs';
import {
  GOOD_COMPONENT,
  packFiles,
  packFilterFiles,
  packManifest,
  singleManifest,
  transitionEntries,
  writeTestPackage,
} from './test-pack-package-builder';

let dir: string;
let deps: PackPackageDeps;

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pack-item-remove-'));
  await fs.mkdir(path.join(dir, 'builtin', 'core', 'transitions'), { recursive: true });
  await fs.writeFile(
    path.join(dir, 'builtin', 'core', 'pack.json'),
    JSON.stringify({ formatVersion: 1, id: 'core', name: 'Core', version: '1.0.0', transitions: transitionEntries(['push-left']) }),
  );
  await fs.writeFile(path.join(dir, 'builtin', 'core', 'transitions', 'push-left.tsx'), GOOD_COMPONENT);
  deps = { appVersion: '1.1.0', builtinRoot: path.join(dir, 'builtin'), installedRoot: path.join(dir, 'installed') };
});

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});

const at = (name: string): string => path.join(dir, name);
const installed = (...parts: string[]): string => path.join(deps.installedRoot, ...parts);

async function exists(target: string): Promise<boolean> {
  try {
    await fs.access(target);
    return true;
  } catch {
    return false;
  }
}

const readManifest = async (packId: string): Promise<Record<string, unknown>> =>
  JSON.parse(await fs.readFile(installed(packId, 'pack.json'), 'utf-8')) as Record<string, unknown>;

// Sorted: the loaders list built-ins first, then each pack in its manifest's order.
const transitions = async (): Promise<string[]> =>
  (await scanTransitionRoots(deps.builtinRoot, deps.installedRoot, deps.appVersion)).map((t) => t.kind).sort();
const filters = async (): Promise<string[]> =>
  (await scanFilterRoots(deps.builtinRoot, deps.installedRoot, deps.appVersion)).map((f) => f.kind).sort();

/** `demo` 1.0.0 with the transitions wipe + slide, installed by the real installer. */
async function installDemo(): Promise<void> {
  await writeTestPackage(at('demo.vidtsxpack'), { manifest: packManifest('demo', '1.0.0'), files: packFiles() });
  await installPackPackage(at('demo.vidtsxpack'), deps);
}

const remove = (type: 'transition' | 'filter', kind: string) => removeInstalledPackItem({ type, kind }, deps);

describe('removeInstalledPackItem', () => {
  it('removes one transition and leaves the rest of its pack as it was', async () => {
    await installDemo();
    const before = await readManifest('demo');

    expect(await remove('transition', 'demo/wipe')).toEqual({
      ok: true,
      removed: { type: 'transition', kind: 'demo/wipe', packId: 'demo', itemId: 'wipe', packRemoved: false },
    });

    expect(await transitions()).toEqual(['core/push-left', 'demo/slide']);
    expect(await exists(installed('demo', 'transitions', 'wipe.tsx'))).toBe(false);
    expect(await exists(installed('demo', 'transitions', 'slide.tsx'))).toBe(true);
    const after = await readManifest('demo');
    expect((after.transitions as Array<{ id: string }>).map((t) => t.id)).toEqual(['slide']);
    expect({ ...after, transitions: undefined }).toEqual({ ...before, transitions: undefined });
    // No temp file and no parked folder is left behind.
    expect((await fs.readdir(installed('demo'))).sort()).toEqual(['pack.json', 'transitions']);
    expect(await fs.readdir(deps.installedRoot)).toEqual(['demo']);
  });

  it("removes the pack's folder with its last item", async () => {
    await installDemo();
    await remove('transition', 'demo/wipe');

    expect(await remove('transition', 'demo/slide')).toMatchObject({ ok: true, removed: { kind: 'demo/slide', packRemoved: true } });

    expect(await exists(installed('demo'))).toBe(false);
    expect(await fs.readdir(deps.installedRoot)).toEqual([]);
    expect(await transitions()).toEqual(['core/push-left']);
  });

  it('answers not-found the second time and touches nothing else', async () => {
    await installDemo();
    await remove('transition', 'demo/wipe');
    const manifest = await fs.readFile(installed('demo', 'pack.json'), 'utf-8');

    expect(await remove('transition', 'demo/wipe')).toMatchObject({ ok: false, code: 'not-found' });

    expect(await fs.readFile(installed('demo', 'pack.json'), 'utf-8')).toBe(manifest);
    expect(await transitions()).toEqual(['core/push-left', 'demo/slide']);
  });

  it('answers not-found for an unknown pack, an unknown item, and the other kind', async () => {
    await installDemo();
    expect(await remove('transition', 'nope/wipe')).toMatchObject({ ok: false, code: 'not-found' });
    expect(await remove('transition', 'demo/nope')).toMatchObject({ ok: false, code: 'not-found' });
    // `demo/wipe` is a transition: asking for the FILTER of that name removes nothing.
    expect(await remove('filter', 'demo/wipe')).toMatchObject({ ok: false, code: 'not-found' });
    expect(await transitions()).toEqual(['core/push-left', 'demo/slide', 'demo/wipe']);
  });

  it('refuses a built-in, also when an installed folder carries the same pack id', async () => {
    // The loaders skip this folder whole (built-ins win): it is not what the tab lists.
    await fs.mkdir(installed('core', 'transitions'), { recursive: true });
    await fs.copyFile(path.join(deps.builtinRoot, 'core', 'pack.json'), installed('core', 'pack.json'));
    await fs.writeFile(installed('core', 'transitions', 'push-left.tsx'), GOOD_COMPONENT);

    const outcome = await remove('transition', 'core/push-left');

    expect(outcome).toMatchObject({ ok: false, code: 'built-in' });
    expect(await exists(path.join(deps.builtinRoot, 'core', 'transitions', 'push-left.tsx'))).toBe(true);
    expect(await exists(installed('core', 'transitions', 'push-left.tsx'))).toBe(true);
    expect(await transitions()).toEqual(['core/push-left']);
  });

  it('refuses an id that is not a safe <pack>/<item> pair', async () => {
    await installDemo();
    await fs.mkdir(at('evil'), { recursive: true });
    await fs.writeFile(at('evil/wipe.tsx'), GOOD_COMPONENT);
    const crafted = ['../evil/wipe', 'demo/../wipe', '..\\evil/wipe', 'demo', 'demo/wipe/extra', 'Demo/Wipe', '', 'crossfade', 'demo/', '/wipe', 'C:/wipe'];

    for (const kind of crafted) {
      expect(await remove('transition', kind), kind).toMatchObject({ ok: false, code: 'invalid-id' });
    }
    expect(await removeInstalledPackItem({ type: 'caption' as 'transition', kind: 'demo/wipe' }, deps)).toMatchObject({ ok: false, code: 'invalid-id' });
    expect(await removeInstalledPackItem({ type: 'transition', kind: 7 as unknown as string }, deps)).toMatchObject({ ok: false, code: 'invalid-id' });

    expect(await exists(at('evil/wipe.tsx'))).toBe(true);
    expect(await transitions()).toEqual(['core/push-left', 'demo/slide', 'demo/wipe']);
  });

  it('refuses a pack folder that is a link out of the packs folder', async () => {
    // A real pack, laid out OUTSIDE the installed root, reached through a link inside it.
    const outside = at('elsewhere');
    await fs.mkdir(path.join(outside, 'transitions'), { recursive: true });
    await fs.writeFile(
      path.join(outside, 'pack.json'),
      JSON.stringify({ formatVersion: 1, id: 'linked', name: 'Linked', version: '1.0.0', transitions: transitionEntries(['wipe']) }),
    );
    await fs.writeFile(path.join(outside, 'transitions', 'wipe.tsx'), GOOD_COMPONENT);
    await fs.mkdir(deps.installedRoot, { recursive: true });
    await fs.symlink(outside, installed('linked'), 'junction');

    expect(await remove('transition', 'linked/wipe')).toMatchObject({ ok: false, code: 'outside-packs-folder' });

    expect(await exists(path.join(outside, 'transitions', 'wipe.tsx'))).toBe(true);
    expect(JSON.parse(await fs.readFile(path.join(outside, 'pack.json'), 'utf-8'))).toMatchObject({ transitions: [{ id: 'wipe' }] });
    expect(await exists(installed('linked'))).toBe(true);
  });

  it('removes one filter of a pack that also holds transitions', async () => {
    await writeTestPackage(at('both.vidtsxpack'), {
      manifest: packManifest('both', '1.0.0', { transitions: ['wipe'], filters: ['noir'] }),
      files: { ...packFiles(['wipe']), ...packFilterFiles(['noir']) },
    });
    await installPackPackage(at('both.vidtsxpack'), deps);
    expect(await filters()).toEqual(['both/noir']);

    expect(await remove('filter', 'both/noir')).toEqual({
      ok: true,
      removed: { type: 'filter', kind: 'both/noir', packId: 'both', itemId: 'noir', packRemoved: false },
    });

    expect(await filters()).toEqual([]);
    expect(await transitions()).toEqual(['both/wipe', 'core/push-left']);
    // An absent array, not an empty one: the filter loader passes the pack over silently.
    expect('filters' in (await readManifest('both'))).toBe(false);
    expect(await exists(installed('both', 'filters'))).toBe(false);
  });

  it('removes a single-imported transition, and the same file installs again', async () => {
    await writeTestPackage(at('a.vidtsxtransition'), { manifest: singleManifest(), files: { 'swirl.tsx': GOOD_COMPONENT } });
    await installPackPackage(at('a.vidtsxtransition'), deps);
    expect(await transitions()).toEqual(['core/push-left', 'imported/swirl']);

    expect(await remove('transition', 'imported/swirl')).toMatchObject({ ok: true, removed: { packId: 'imported', packRemoved: true } });
    expect(await transitions()).toEqual(['core/push-left']);

    expect((await installPackPackage(at('a.vidtsxtransition'), deps)).installed).toMatchObject({ kinds: ['imported/swirl'] });
    expect(await transitions()).toEqual(['core/push-left', 'imported/swirl']);
  });

  it('keeps a folder that still holds something of another pack type', async () => {
    await fs.mkdir(installed('mix', 'transitions'), { recursive: true });
    await fs.writeFile(
      installed('mix', 'pack.json'),
      JSON.stringify({ formatVersion: 1, id: 'mix', name: 'Mix', version: '1.0.0', templates: [{ id: 'pop' }], transitions: transitionEntries(['wipe']) }),
    );
    await fs.writeFile(installed('mix', 'transitions', 'wipe.tsx'), GOOD_COMPONENT);

    expect(await remove('transition', 'mix/wipe')).toMatchObject({ ok: true, removed: { packRemoved: false } });

    const manifest = await readManifest('mix');
    expect(manifest.templates).toEqual([{ id: 'pop' }]);
    expect('transitions' in manifest).toBe(false);
  });

  it('lets the same pack version put a removed item back', async () => {
    await installDemo();
    expect(await inspectPackPackage(at('demo.vidtsxpack'), deps)).toMatchObject({ action: 'same' });
    await remove('transition', 'demo/wipe');

    // Not "already installed": the installed pack is missing an item of this package.
    expect(await inspectPackPackage(at('demo.vidtsxpack'), deps)).toMatchObject({ action: 'update', installedVersion: '1.0.0' });
    expect((await installPackPackage(at('demo.vidtsxpack'), deps)).installed).toMatchObject({ packId: 'demo' });
    expect(await transitions()).toEqual(['core/push-left', 'demo/slide', 'demo/wipe']);
    expect(await inspectPackPackage(at('demo.vidtsxpack'), deps)).toMatchObject({ action: 'same' });
  });
});

describe('isPathInside', () => {
  it('is true for the root and below it, false beside and above it', () => {
    const root = path.join(os.tmpdir(), 'packs');
    expect(isPathInside(root, root)).toBe(true);
    expect(isPathInside(root, path.join(root, 'demo', 'transitions', 'wipe.tsx'))).toBe(true);
    expect(isPathInside(root, path.join(root, '..', 'packs-other', 'x'))).toBe(false);
    expect(isPathInside(root, path.join(root, '..'))).toBe(false);
    expect(isPathInside(root, path.join(root, '..dots'))).toBe(true);
  });
});
