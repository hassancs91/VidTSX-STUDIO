// Setting tags from a project card: what is saved, what is refused, and that a
// closed editor's waiting save does not undo it.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

let tmpDir = '';
vi.mock('electron', () => ({
  app: { getPath: () => tmpDir, isPackaged: false },
  shell: { trashItem: async () => {} },
}));
vi.mock('../services/settings', () => ({ getStudioProjectsRoot: async () => path.join(tmpDir, 'studio') }));

import type { IpcMainInvokeEvent } from 'electron';
import type { StudioProjectTagsSetRequest } from '../../shared/ipc/types';
import { createProject, listProjects, loadProject } from '../services/studio/project-store';
import { projectWriter } from '../services/studio/project-writer';
import { handleStudioProjectTagsSet } from './studio-project-tags-handlers';

const event = {} as IpcMainInvokeEvent;
const set = (data: unknown) => handleStudioProjectTagsSet(event, data as StudioProjectTagsSetRequest);
const fileOf = (id: string) => path.join(tmpDir, 'studio', 'projects', id, 'project.json');

beforeAll(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-project-tags-test-'));
});
afterAll(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

describe('handleStudioProjectTagsSet', () => {
  it('saves clean tags, keeps updatedAt and every other field, and shows in the list', async () => {
    const project = await createProject('Tagged', 1920, 1080, 30, 'acme', 'shorts');
    // A field this build does not know is in the file.
    const doc = { ...project, updatedAt: '2020-01-01T00:00:00.000Z', fromTheFuture: { a: 1 } };
    await fs.writeFile(fileOf(project.id), JSON.stringify(doc));

    expect(await set({ id: project.id, tags: [' Client A ', 'client a', 'promo'] })).toEqual({ success: true, tags: ['Client A', 'promo'] });

    expect(JSON.parse(await fs.readFile(fileOf(project.id), 'utf-8'))).toEqual({ ...doc, tags: ['Client A', 'promo'] });
    const summary = (await listProjects()).find((p) => p.id === project.id);
    expect(summary).toMatchObject({ tags: ['Client A', 'promo'], presetId: 'shorts', brandId: 'acme', updatedAt: doc.updatedAt });
  });

  it('no tags left takes the field out of the file', async () => {
    const project = await createProject('Cleared', 1920, 1080, 30);
    await set({ id: project.id, tags: ['a'] });
    expect(await set({ id: project.id, tags: [] })).toEqual({ success: true, tags: [] });
    expect('tags' in JSON.parse(await fs.readFile(fileOf(project.id), 'utf-8'))).toBe(false);
  });

  it.each([
    ['tags that are not a list', 'promo'],
    ['a tag that is not text', ['ok', 5]],
    ['too many tags', Array.from({ length: 21 }, (_, i) => `t${i}`)],
    ['a tag that is too long', ['x'.repeat(41)]],
    ['no tags at all', undefined],
  ])('refuses %s and writes nothing', async (_name, tags) => {
    const project = await createProject('Refused', 1920, 1080, 30);
    const before = await fs.readFile(fileOf(project.id), 'utf-8');
    const res = await set({ id: project.id, tags });
    expect(res).toMatchObject({ success: false, reason: 'bad-input' });
    expect(res.error).toBeTruthy();
    expect(await fs.readFile(fileOf(project.id), 'utf-8')).toBe(before);
  });

  it('refuses an id that could leave the projects folder', async () => {
    expect(await set({ id: '../elsewhere', tags: [] })).toMatchObject({ success: false, reason: 'bad-input' });
    expect(await set(undefined)).toMatchObject({ success: false, reason: 'bad-input' });
  });

  it('says not found for an unknown project, and makes no folder for it', async () => {
    expect(await set({ id: 'nobody', tags: ['a'] })).toMatchObject({ success: false, reason: 'not-found' });
    await expect(fs.access(path.dirname(fileOf('nobody')))).rejects.toThrow();
  });

  it('a broken project file is left alone, with a plain message', async () => {
    const project = await createProject('Broken', 1920, 1080, 30);
    await fs.writeFile(fileOf(project.id), '{ not json');
    expect(await set({ id: project.id, tags: ['a'] })).toEqual({ success: false, reason: 'failed', error: 'The tags could not be saved. Try again.' });
    expect(await fs.readFile(fileOf(project.id), 'utf-8')).toBe('{ not json');
  });

  it("keeps a closed editor's last edit: the tags join the save that is on its way", async () => {
    const project = await createProject('Closing', 1920, 1080, 30);
    projectWriter.handOff({ ...project, name: 'Renamed just before closing' });
    expect((await set({ id: project.id, tags: ['late'] })).success).toBe(true);
    await vi.waitFor(() => expect(projectWriter.pendingIds()).toEqual([]));
    expect(await loadProject(project.id)).toMatchObject({ name: 'Renamed just before closing', tags: ['late'] });
  });
});
