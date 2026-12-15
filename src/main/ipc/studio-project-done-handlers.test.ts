// Marking a project done from its card: what is saved, what is refused,
// `updatedAt` preserved, and a closed editor's waiting save does not undo it.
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
import type { StudioProjectDoneSetRequest } from '../../shared/ipc/types';
import { createProject, listProjects, loadProject } from '../services/studio/project-store';
import { projectWriter } from '../services/studio/project-writer';
import { handleStudioProjectDoneSet } from './studio-project-done-handlers';

const event = {} as IpcMainInvokeEvent;
const set = (data: unknown) => handleStudioProjectDoneSet(event, data as StudioProjectDoneSetRequest);
const fileOf = (id: string) => path.join(tmpDir, 'studio', 'projects', id, 'project.json');

beforeAll(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-project-done-test-'));
});
afterAll(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

describe('handleStudioProjectDoneSet', () => {
  it('marks done, keeps updatedAt and unknown fields, shows in list, and unmarks cleanly', async () => {
    const project = await createProject('Finished film', 1920, 1080, 30);
    const doc = { ...project, updatedAt: '2020-01-01T00:00:00.000Z', fromTheFuture: { ok: true } };
    await fs.writeFile(fileOf(project.id), JSON.stringify(doc));

    const marked = await set({ id: project.id, done: true });
    expect(marked.success).toBe(true);
    expect(typeof marked.doneAt).toBe('string');

    const saved = JSON.parse(await fs.readFile(fileOf(project.id), 'utf-8'));
    expect(saved).toEqual({ ...doc, doneAt: marked.doneAt });
    const summary = (await listProjects()).find((p) => p.id === project.id);
    expect(summary).toMatchObject({ doneAt: marked.doneAt, updatedAt: doc.updatedAt });

    const unmarked = await set({ id: project.id, done: false });
    expect(unmarked).toEqual({ success: true });
    const afterUnmark = JSON.parse(await fs.readFile(fileOf(project.id), 'utf-8'));
    expect('doneAt' in afterUnmark).toBe(false);
    expect(afterUnmark.updatedAt).toBe(doc.updatedAt);
  });

  it.each([
    ['string', 'true'],
    ['number', 1],
    ['null', null],
    ['missing', undefined],
    ['object', {}],
  ])('refuses non-boolean done (%s) and writes nothing', async (_label, done) => {
    const project = await createProject('Refused', 1920, 1080, 30);
    const before = await fs.readFile(fileOf(project.id), 'utf-8');
    const res = await set({ id: project.id, done });
    expect(res).toMatchObject({ success: false, reason: 'bad-input' });
    expect(res.error).toBeTruthy();
    expect(await fs.readFile(fileOf(project.id), 'utf-8')).toBe(before);
  });

  it('refuses path-traversal or missing id', async () => {
    expect(await set({ id: '../escape', done: true })).toMatchObject({ success: false, reason: 'bad-input' });
    expect(await set(undefined)).toMatchObject({ success: false, reason: 'bad-input' });
  });

  it('returns not-found for an unknown project and creates no folder', async () => {
    expect(await set({ id: 'nobody', done: true })).toMatchObject({ success: false, reason: 'not-found' });
    await expect(fs.access(path.dirname(fileOf('nobody')))).rejects.toThrow();
  });

  it("survives a closed editor's waiting hand-off save", async () => {
    const project = await createProject('Closing', 1920, 1080, 30);
    projectWriter.handOff({ ...project, name: 'Edited before close' });
    const res = await set({ id: project.id, done: true });
    expect(res.success).toBe(true);
    await vi.waitFor(() => expect(projectWriter.pendingIds()).toEqual([]));
    expect(await loadProject(project.id)).toMatchObject({
      name: 'Edited before close',
      doneAt: res.doneAt,
    });
  });
});
