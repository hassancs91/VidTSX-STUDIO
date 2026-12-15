// Content-creator gap 3: an outside editor (Claude Code) writes project.json
// while the Studio has the project open. The Studio's save must not overwrite
// that newer file, and the editor must be able to ask whether it happened.

import { describe, expect, it, vi } from 'vitest';
import path from 'path';

vi.mock('electron', () => ({ app: { getPath: () => 'C:/fake', isPackaged: false }, shell: { trashItem: async () => {} } }));
vi.mock('../settings', () => ({ getStudioProjectsRoot: async () => 'C:/fake/studio' }));

import { STUDIO_SCHEMA_VERSION, type StudioProject } from '../../../shared/types/studio';
import { ProjectChangedOutsideError } from './project-disk-state';
import { createProjectWriter, type ProjectFs } from './project-writer';

const DIR = 'C:/fake/projects/p1';
const JSON_PATH = path.join(DIR, 'project.json');

function makeProject(name: string): StudioProject {
  return {
    schemaVersion: STUDIO_SCHEMA_VERSION, id: 'p1', name,
    createdAt: '2026-12-11T09:00:00.000Z', updatedAt: '2026-12-11T09:00:00.000Z',
    settings: { width: 1920, height: 1080, fps: 30, agent: {} },
    assets: [], timeline: { tracks: [] }, proposals: [], shots: [],
  };
}

/** An in-memory disk whose clock ticks on every write, like real mtimes. */
function fakeDisk() {
  let clock = 1000;
  const files = new Map<string, { data: string; mtimeMs: number }>();
  const pfs: ProjectFs = {
    readFile: async (p) => {
      const f = files.get(p);
      if (!f) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return f.data;
    },
    writeFile: async (p, data) => void files.set(p, { data, mtimeMs: ++clock }),
    rename: async (from, to) => {
      const f = files.get(from);
      if (!f) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      files.delete(from);
      files.set(to, f);
    },
    stat: async (p) => {
      const f = files.get(p);
      if (!f) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return { mtimeMs: f.mtimeMs };
    },
  };
  /** Something that is not this app writes the file. */
  const writeOutside = (name: string) => files.set(JSON_PATH, { data: JSON.stringify(makeProject(name)), mtimeMs: ++clock });
  const nameOnDisk = () => (JSON.parse(files.get(JSON_PATH)?.data ?? '{}') as StudioProject).name;
  return { pfs, writeOutside, nameOnDisk };
}

function setup() {
  const disk = fakeDisk();
  disk.writeOutside('original');
  const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
  let snapSeq = 0;
  const snapshots: StudioProject[] = [];
  const writeSnapshot = vi.fn(async (project: StudioProject) => {
    snapshots.push(project);
    return `project.2026-12-15T12-00-0${++snapSeq}-000Z.json`;
  });
  const writer = createProjectWriter({
    fs: disk.pfs,
    projectDir: async () => DIR,
    writeSnapshot,
    log,
    retryDelaysMs: [10],
  });
  return { ...disk, writer, log, writeSnapshot, snapshots };
}

describe('project.json changed outside the Studio', () => {
  it('the editor saves as before while nothing else touches the file', async () => {
    const { writer, nameOnDisk } = setup();
    const { project } = await writer.load('p1');
    expect(await writer.changedOnDisk('p1')).toBe(false);
    await writer.save({ ...project, name: 'edit 1' });
    await writer.save({ ...project, name: 'edit 2' });
    expect(nameOnDisk()).toBe('edit 2');
    expect(await writer.changedOnDisk('p1')).toBe(false);
  });

  it('refuses the editor\'s save after an outside write, keeps the outside file, and saves the dropped edit as a version', async () => {
    const { writer, writeOutside, nameOnDisk, log, writeSnapshot, snapshots } = setup();
    const { project } = await writer.load('p1');
    writeOutside('from claude code');
    expect(await writer.changedOnDisk('p1')).toBe(true);
    const err = await writer.save({ ...project, name: 'stale editor copy' }).catch((e) => e);
    expect(err).toBeInstanceOf(ProjectChangedOutsideError);
    expect((err as ProjectChangedOutsideError).keptVersion).toBe('project.2026-12-15T12-00-01-000Z.json');
    expect(nameOnDisk()).toBe('from claude code');
    expect(writeSnapshot).toHaveBeenCalledTimes(1);
    expect(snapshots[0].name).toBe('stale editor copy');
    expect(log.warn).toHaveBeenCalledWith(expect.stringMatching(/changed outside/), {
      id: 'p1',
      keptVersion: 'project.2026-12-15T12-00-01-000Z.json',
    });
  });

  it('saves again once the editor has loaded the outside change', async () => {
    const { writer, writeOutside, nameOnDisk } = setup();
    await writer.load('p1');
    writeOutside('from claude code');
    const reloaded = await writer.load('p1');
    expect(reloaded.project.name).toBe('from claude code');
    expect(await writer.changedOnDisk('p1')).toBe(false);
    await writer.save({ ...reloaded.project, name: 'edit on top' });
    expect(nameOnDisk()).toBe('edit on top');
  });

  it('drops a closing editor\'s unsaved edit when the file was changed outside, keeping it as a version', async () => {
    const { writer, writeOutside, nameOnDisk, log, writeSnapshot, snapshots } = setup();
    const { project } = await writer.load('p1');
    writeOutside('from claude code');
    writer.handOff({ ...project, name: 'unsaved at close' });
    await writer.drain(200);
    expect(nameOnDisk()).toBe('from claude code');
    expect(writer.pendingIds()).toEqual([]);
    expect(writeSnapshot).toHaveBeenCalledTimes(1);
    expect(snapshots[0].name).toBe('unsaved at close');
    expect(log.warn).toHaveBeenCalledWith(expect.stringMatching(/Dropped a handed-off/), {
      id: 'p1',
      keptVersion: 'project.2026-12-15T12-00-01-000Z.json',
    });
  });

  it('writes no version when the refused document equals the file on disk (even with different updatedAt or key order)', async () => {
    const { writer, pfs, writeSnapshot } = setup();
    const { project } = await writer.load('p1');
    // Rewrite project.json outside with reversed key order and a newer updatedAt, same content.
    const sameContent = {
      shots: project.shots,
      proposals: project.proposals,
      timeline: project.timeline,
      assets: project.assets,
      settings: project.settings,
      updatedAt: '2026-12-15T15:00:00.000Z',
      createdAt: project.createdAt,
      name: project.name,
      id: project.id,
      schemaVersion: project.schemaVersion,
    };
    await pfs.writeFile(JSON_PATH, JSON.stringify(sameContent));

    const err = await writer.save({ ...project }).catch((e) => e);
    expect(err).toBeInstanceOf(ProjectChangedOutsideError);
    expect((err as ProjectChangedOutsideError).keptVersion).toBeUndefined();
    expect(writeSnapshot).not.toHaveBeenCalled();

    writer.handOff({ ...project });
    await writer.drain(200);
    expect(writeSnapshot).not.toHaveBeenCalled();
  });

  it('still refuses to overwrite disk if keeping the version fails', async () => {
    const { writer, writeOutside, nameOnDisk, writeSnapshot } = setup();
    const { project } = await writer.load('p1');
    writeSnapshot.mockRejectedValueOnce(new Error('ENOSPC'));
    writeOutside('from claude code');
    const err = await writer.save({ ...project, name: 'stale edit' }).catch((e) => e);
    expect(err).toBeInstanceOf(ProjectChangedOutsideError);
    expect((err as ProjectChangedOutsideError).keptVersion).toBeUndefined();
    expect(nameOnDisk()).toBe('from claude code');
  });

  it('a project this app never opened is not reported as changed', async () => {
    const { writer } = setup();
    expect(await writer.changedOnDisk('p1')).toBe(false);
  });
});

describe('an outside write that cannot be read', () => {
  it('fails the load, still counts as changed, and is not saved over', async () => {
    const { writer, pfs, nameOnDisk, writeOutside } = setup();
    const { project } = await writer.load('p1');
    await pfs.writeFile(JSON_PATH, '{ "half": ');
    await expect(writer.load('p1')).rejects.toThrow();
    expect(await writer.changedOnDisk('p1')).toBe(true);
    await expect(writer.save({ ...project, name: 'stale editor copy' })).rejects.toBeInstanceOf(ProjectChangedOutsideError);
    expect(await pfs.readFile(JSON_PATH)).toBe('{ "half": ');
    writeOutside('repaired');
    expect((await writer.load('p1')).project.name).toBe('repaired');
    expect(await writer.changedOnDisk('p1')).toBe(false);
    expect(nameOnDisk()).toBe('repaired');
  });
});
