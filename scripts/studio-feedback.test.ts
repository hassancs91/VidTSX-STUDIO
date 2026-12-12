import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
// @ts-expect-error — a plain .mjs script, no types
import { FeedbackScriptError, answerFeedback, formatList, listFeedback, main, parseArgs } from './studio-feedback.mjs';

let folder: string;

const project = {
  name: 'Demo',
  assets: [{ id: 'a1', kind: 'video', path: 'D:/media/talk.mp4' }],
  shots: [{ id: 'hello', name: 'Hello card', activeVersion: 3 }],
};

const feedback = {
  version: 1,
  _comment: 'keep me',
  projectId: 'demo',
  fps: 30,
  width: 1920,
  height: 1080,
  updatedAt: '2026-12-11T10:00:00.000Z',
  items: [
    {
      id: 2,
      time: 65.5,
      frame: 1965,
      text: 'Logo is too low',
      status: 'open',
      createdAt: 'x',
      updatedAt: 'x',
      image: 'feedback/2.png',
      drawing: { strokes: [{ tool: 'arrow', color: '#ff3b30', w: 0.01, pts: [[0, 0], [1, 1]] }] },
      anchors: [
        { clipId: 'c1', trackId: 'v2', kind: 'tsx', shotId: 'hello', shotVersion: 2, shotFrame: 15, name: 'Hello card' },
        { clipId: 'c2', trackId: 'v1', kind: 'video', assetId: 'a1', sourceTime: 12, name: 'talk.mp4' },
        { clipId: 'c3', trackId: 'v3', kind: 'tsx', shotId: 'gone', shotVersion: 1 },
      ],
    },
    { id: 1, time: 3, frame: 90, text: 'Old note', status: 'done', reply: 'Fixed', createdAt: 'x', updatedAt: 'x' },
  ],
};

async function write(name: string, value: unknown): Promise<void> {
  await fs.mkdir(path.dirname(path.join(folder, name)), { recursive: true });
  await fs.writeFile(path.join(folder, name), typeof value === 'string' ? value : JSON.stringify(value), 'utf8');
}

async function readFeedbackFile(): Promise<typeof feedback> {
  return JSON.parse(await fs.readFile(path.join(folder, 'feedback', 'feedback.json'), 'utf8'));
}

beforeEach(async () => {
  folder = await fs.mkdtemp(path.join(os.tmpdir(), 'studio-feedback-script-'));
  await write('project.json', project);
  await write('feedback/feedback.json', feedback);
});

afterEach(async () => {
  await fs.rm(folder, { recursive: true, force: true });
});

describe('studio-feedback script', () => {
  it('lists open items with the files they are about', async () => {
    const list = await listFeedback(folder);
    expect(list.open).toBe(1);
    expect(list.total).toBe(2);
    expect(list.items.map((i: { id: number }) => i.id)).toEqual([2]);
    const item = list.items[0];
    expect(item.imageFile).toBe(path.join(folder, 'feedback', '2.png'));
    expect(item.strokeCount).toBe(1);
    expect(item.drawing).toBeUndefined();
    expect(item.anchors[0].shownFile).toBe(path.join(folder, 'shots', 'hello', 'v2.tsx'));
    expect(item.anchors[0].activeFile).toBe(path.join(folder, 'shots', 'hello', 'v3.tsx'));
    expect(item.anchors[1].assetFile).toBe('D:/media/talk.mp4');
    expect(item.anchors[2].missing).toBe(true);

    const text = formatList(list);
    expect(text).toContain('Demo: 1 open of 2 feedback items');
    expect(text).toContain('#2 [open] at 1:05.50 (frame 1965)');
    expect(text).toContain('was showing v2, frame 15 of the shot');
    expect(text).toContain('now on v3:');
    expect(text).toContain('this shot is no longer in the project');
  });

  it('lists done items too with --all, in time order', async () => {
    const list = await listFeedback(folder, { all: true });
    expect(list.items.map((i: { id: number }) => i.id)).toEqual([1, 2]);
    expect(formatList(list)).toContain('reply: Fixed');
  });

  it('shows an empty list for a project with no feedback yet', async () => {
    await fs.rm(path.join(folder, 'feedback'), { recursive: true });
    expect(await main([folder])).toContain('Nothing to show.');
  });

  it('marks an item done with a reply and changes nothing else', async () => {
    expect(await main([folder, '--done', '2', '--reply', 'Moved it up'])).toBe('Item 2 marked done.');
    const doc = await readFeedbackFile();
    const item = doc.items.find((i) => i.id === 2)!;
    expect(item.status).toBe('done');
    expect(item.reply).toBe('Moved it up');
    expect(item.updatedAt).not.toBe('x');
    expect(item.drawing).toEqual(feedback.items[0].drawing);
    expect(item.anchors).toEqual(feedback.items[0].anchors);
    expect(doc._comment).toBe('keep me');
    expect(doc.items.find((i) => i.id === 1)).toEqual(feedback.items[1]);
    expect((await fs.readdir(path.join(folder, 'feedback'))).sort()).toEqual(['feedback.json']);
  });

  it('reopens an item and keeps its reply', async () => {
    await answerFeedback(folder, 1, { status: 'open' });
    const item = (await readFeedbackFile()).items.find((i) => i.id === 1)!;
    expect(item.status).toBe('open');
    expect(item.reply).toBe('Fixed');
  });

  it('says when an item waits for a review card or lost its moment, and an answer from here lets go of the card', async () => {
    const waiting = { ...feedback, items: [{ ...feedback.items[0], card: 'prop_1', cutOut: true, reply: 'Cut 2–4 s' }] };
    await write('feedback/feedback.json', waiting);
    const listed = await main([folder]);
    expect(listed).toContain('no longer on the timeline');
    expect(listed).toContain('waits there for the review card');
    await main([folder, '--done', '2', '--reply', 'Cut by hand']);
    const item = (await readFeedbackFile()).items[0] as Record<string, unknown>;
    expect(item).toMatchObject({ status: 'done', reply: 'Cut by hand', cutOut: true });
    expect(item.card).toBeUndefined();
  });

  it('says when a reply was proposed and rejected, and an answer from here clears that mark', async () => {
    const rejected = { ...feedback, items: [{ ...feedback.items[0], cardRejected: true, reply: 'Cut 2–4 s' }] };
    await write('feedback/feedback.json', rejected);
    expect(await main([folder])).toContain('the person rejected it: nothing changed');
    await main([folder, '--done', '2', '--reply', 'Cut 2–3 s']);
    const item = (await readFeedbackFile()).items[0] as Record<string, unknown>;
    expect(item).toMatchObject({ status: 'done', reply: 'Cut 2–3 s' });
    expect(item.cardRejected).toBeUndefined();
  });

  it('refuses an item that is not there and leaves the file alone', async () => {
    const before = await fs.readFile(path.join(folder, 'feedback', 'feedback.json'), 'utf8');
    await expect(main([folder, '--done', '9'])).rejects.toThrow(FeedbackScriptError);
    expect(await fs.readFile(path.join(folder, 'feedback', 'feedback.json'), 'utf8')).toBe(before);
  });

  it('refuses a folder that is not a project and a broken feedback file', async () => {
    await expect(main([path.join(folder, 'nope')])).rejects.toThrow(/not a Studio project/);
    await write('feedback/feedback.json', '{ "items": [');
    await expect(main([folder])).rejects.toThrow(/not valid JSON/);
    await expect(main([folder, '--done', '2'])).rejects.toThrow(/not valid JSON/);
  });

  it('refuses bad arguments', () => {
    expect(() => parseArgs([])).toThrow(/project folder/);
    expect(() => parseArgs(['p', '--done', 'abc'])).toThrow(/not an item number/);
    expect(() => parseArgs(['p', '--reply', 'x'])).toThrow(/goes with --done/);
    expect(() => parseArgs(['p', '--done', '1', '--reopen', '2'])).toThrow(/not both/);
    expect(() => parseArgs(['p', '--nope'])).toThrow(/Unknown option/);
    expect(() => parseArgs(['p', '--done', '1', '--reply', 'x'.repeat(5001)])).toThrow(/longer than/);
  });
});
