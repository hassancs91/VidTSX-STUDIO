import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

let root = '';
vi.mock('./studio-paths', () => ({
  getProjectDir: async (projectId: string) => {
    if (typeof projectId !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(projectId)) {
      throw new Error(`Invalid project id: ${String(projectId)}`);
    }
    return path.join(root, projectId);
  },
}));
vi.mock('../../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info: () => undefined, warn: () => undefined, error: () => undefined }) },
}));

const { answerFeedbackItem, countOpenFeedback, deleteFeedbackItem, loadFeedback, readFeedbackImage, saveFeedbackImage, saveFeedbackItem } = await import('./project-feedback');
const { FeedbackInputError } = await import('./project-feedback-validate');

const FORMAT = { fps: 30, width: 1080, height: 1920 };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('pixels')]);
const STROKE = { tool: 'arrow', color: '#FF3B30', w: 0.01, pts: [[0.1, 0.2], [0.5, 0.6]] };
const file = () => path.join(root, 'proj', 'feedback', 'feedback.json');

beforeAll(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-feedback-'));
});
beforeEach(async () => {
  await fs.rm(path.join(root, 'proj'), { recursive: true, force: true });
  await fs.mkdir(path.join(root, 'proj'), { recursive: true });
});
afterAll(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('feedback store', () => {
  it('gives an empty list for a project with no feedback yet, and writes nothing', async () => {
    const doc = await loadFeedback('proj', FORMAT);
    expect(doc.items).toEqual([]);
    expect(doc).toMatchObject({ version: 1, projectId: 'proj', fps: 30, width: 1080, height: 1920 });
    await expect(fs.stat(file())).rejects.toThrow();
  });

  it('creates items with rising ids, sorted by time, with the frame number worked out', async () => {
    const a = await saveFeedbackItem('proj', FORMAT, { time: 4.5, text: 'slower here' });
    const b = await saveFeedbackItem('proj', FORMAT, { time: 1, end: 2.5, text: 'too busy' });
    expect([a.id, b.id]).toEqual([1, 2]);
    expect(b.doc.items.map((i) => i.id)).toEqual([2, 1]);
    expect(b.doc.items[0]).toMatchObject({ time: 1, end: 2.5, frame: 30, status: 'open', text: 'too busy' });
    const onDisk = JSON.parse(await fs.readFile(file(), 'utf8'));
    expect(onDisk.items).toHaveLength(2);
    expect(onDisk._comment).toMatch(/status/);
  });

  it('changes only the fields it is given, so a reply written from outside survives', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 2, text: 'move the logo' });
    const onDisk = JSON.parse(await fs.readFile(file(), 'utf8'));
    onDisk.items[0].status = 'done';
    onDisk.items[0].reply = 'Moved it 40 px up in v2.';
    await fs.writeFile(file(), JSON.stringify(onDisk), 'utf8');

    const { doc } = await saveFeedbackItem('proj', FORMAT, { id, text: 'move the logo up' });
    expect(doc.items[0]).toMatchObject({ text: 'move the logo up', status: 'done', reply: 'Moved it 40 px up in v2.' });
  });

  it('keeps a drawing, pictures it, and removes the picture with the drawing', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 3, drawing: { strokes: [STROKE] } });
    const withImage = await saveFeedbackImage('proj', FORMAT, id, PNG);
    expect(withImage.items[0].image).toBe('feedback/1.png');
    expect(withImage.items[0].drawing?.strokes[0].color).toBe('#ff3b30');
    const png = path.join(root, 'proj', 'feedback', '1.png');
    expect((await fs.readFile(png)).equals(PNG)).toBe(true);

    const { doc } = await saveFeedbackItem('proj', FORMAT, { id, drawing: null });
    expect(doc.items[0].drawing).toBeUndefined();
    expect(doc.items[0].image).toBeUndefined();
    await expect(fs.stat(png)).rejects.toThrow();
  });

  it('deletes an item and its picture; deleting one that is gone changes nothing', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 3, drawing: { strokes: [STROKE] } });
    await saveFeedbackImage('proj', FORMAT, id, PNG);
    const doc = await deleteFeedbackItem('proj', FORMAT, id);
    expect(doc.items).toEqual([]);
    await expect(fs.stat(path.join(root, 'proj', 'feedback', '1.png'))).rejects.toThrow();
    expect((await deleteFeedbackItem('proj', FORMAT, 99)).items).toEqual([]);
  });

  it('turns a range whose end is not after its start into one moment', async () => {
    const { doc } = await saveFeedbackItem('proj', FORMAT, { time: 5, end: 5 });
    expect(doc.items[0].end).toBeUndefined();
  });

  it('keeps every item when saves arrive together', async () => {
    await Promise.all([0, 1, 2, 3, 4].map((n) => saveFeedbackItem('proj', FORMAT, { time: n, text: `note ${n}` })));
    const doc = await loadFeedback('proj', FORMAT);
    expect(doc.items.map((i) => i.id).sort()).toEqual([1, 2, 3, 4, 5]);
  });
});

describe('feedback store refusals', () => {
  const bad: [string, unknown, RegExp][] = [
    ['no time on a new item', { text: 'x' }, /needs a time/],
    ['a negative time', { time: -1 }, /seconds from 0/],
    ['a time that is not a number', { time: '3' }, /seconds from 0/],
    ['a note that is too long', { time: 1, text: 'x'.repeat(5001) }, /longer than 5,000/],
    ['an unknown status', { time: 1, status: 'maybe' }, /open.*done/],
    ['an unknown tool', { time: 1, drawing: { strokes: [{ ...STROKE, tool: 'spray' }] } }, /unknown tool/],
    ['a colour that is not hex', { time: 1, drawing: { strokes: [{ ...STROKE, color: 'red;drop' }] } }, /colour/],
    ['a point outside the frame', { time: 1, drawing: { strokes: [{ ...STROKE, pts: [[0, 0], [1.5, 0]] }] } }, /outside the frame/],
    ['too many marks', { time: 1, drawing: { strokes: Array.from({ length: 301 }, () => STROKE) } }, /at most 300/],
    ['an item that is not an object', 'note', /item is missing/],
  ];
  for (const [name, patch, message] of bad) {
    it(`refuses ${name} and saves nothing`, async () => {
      const failed = saveFeedbackItem('proj', FORMAT, patch);
      await expect(failed).rejects.toBeInstanceOf(FeedbackInputError);
      await expect(failed).rejects.toThrow(message);
      await expect(fs.stat(file())).rejects.toThrow();
    });
  }

  it('refuses a project id that could leave the projects folder', async () => {
    await expect(saveFeedbackItem('../evil', FORMAT, { time: 1 })).rejects.toThrow(/Invalid project id/);
  });

  it('refuses a bad format', async () => {
    await expect(loadFeedback('proj', { fps: 0, width: 1080, height: 1920 })).rejects.toThrow(/frame rate/);
    await expect(loadFeedback('proj', null)).rejects.toThrow(/format is missing/);
  });

  it('refuses a change to an item that is gone', async () => {
    await expect(saveFeedbackItem('proj', FORMAT, { id: 7, text: 'x' })).rejects.toThrow(/#7 is no longer there/);
  });

  it('drops the picture when the marks change, so it never shows other marks', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 3, drawing: { strokes: [STROKE] } });
    await saveFeedbackImage('proj', FORMAT, id, PNG);
    const { doc } = await saveFeedbackItem('proj', FORMAT, { id, drawing: { strokes: [STROKE, STROKE] } });
    expect(doc.items[0].drawing?.strokes).toHaveLength(2);
    expect(doc.items[0].image).toBeUndefined();
    expect(await readFeedbackImage('proj', id)).toBeNull();
  });

  it('refuses a picture that is not a PNG, or for an item with no drawing', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 1 });
    await expect(saveFeedbackImage('proj', FORMAT, id, Buffer.from('<svg/>'))).rejects.toThrow(/not a PNG/);
    await expect(saveFeedbackImage('proj', FORMAT, id, PNG)).rejects.toThrow(/no drawing/);
  });

  it('says so plainly when feedback.json is broken, and leaves the file alone', async () => {
    await fs.mkdir(path.dirname(file()), { recursive: true });
    await fs.writeFile(file(), '{ not json', 'utf8');
    await expect(loadFeedback('proj', FORMAT)).rejects.toThrow(/not valid JSON/);
    await expect(saveFeedbackItem('proj', FORMAT, { time: 1 })).rejects.toThrow(/not valid JSON/);
    expect(await fs.readFile(file(), 'utf8')).toBe('{ not json');
  });

  it('refuses a file that uses one id twice', async () => {
    await fs.mkdir(path.dirname(file()), { recursive: true });
    await fs.writeFile(file(), JSON.stringify({ items: [{ id: 1, time: 1 }, { id: 1, time: 2 }] }), 'utf8');
    await expect(loadFeedback('proj', FORMAT)).rejects.toThrow(/one item id twice/);
  });
});

describe('feedback answers', () => {
  it('marks an item done with a reply and changes nothing else; the reply survives a later edit', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 2, text: 'Logo too low', drawing: { strokes: [STROKE] } });
    const before = (await loadFeedback('proj', FORMAT)).items[0];
    const { item } = await answerFeedbackItem('proj', FORMAT, id, { status: 'done', reply: 'Moved it up' });
    expect(item).toMatchObject({ status: 'done', reply: 'Moved it up', text: 'Logo too low', time: 2 });
    expect(item.drawing).toEqual(before.drawing);
    await saveFeedbackItem('proj', FORMAT, { id, text: 'Logo still too low' });
    const reopened = await answerFeedbackItem('proj', FORMAT, id, { status: 'open' });
    expect(reopened.item).toMatchObject({ status: 'open', reply: 'Moved it up', text: 'Logo still too low' });
  });

  it('refuses an item that is gone, a bad status and a reply that is too long, and saves nothing', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 1 });
    const before = await fs.readFile(file(), 'utf8');
    await expect(answerFeedbackItem('proj', FORMAT, 99, { status: 'done' })).rejects.toThrow(FeedbackInputError);
    await expect(answerFeedbackItem('proj', FORMAT, id, { status: 'closed' })).rejects.toThrow(FeedbackInputError);
    await expect(answerFeedbackItem('proj', FORMAT, id, { status: 'done', reply: 'x'.repeat(5001) })).rejects.toThrow(FeedbackInputError);
    expect(await fs.readFile(file(), 'utf8')).toBe(before);
  });

  it('reads the frame picture, or null when there is none', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 1, drawing: { strokes: [STROKE] } });
    expect(await readFeedbackImage('proj', id)).toBeNull();
    await saveFeedbackImage('proj', FORMAT, id, PNG);
    expect((await readFeedbackImage('proj', id))?.equals(PNG)).toBe(true);
  });

  it('counts the open items, and counts none for no file or a broken one', async () => {
    expect(await countOpenFeedback('proj')).toBe(0);
    const a = await saveFeedbackItem('proj', FORMAT, { time: 1 });
    await saveFeedbackItem('proj', FORMAT, { time: 2 });
    await answerFeedbackItem('proj', FORMAT, a.id, { status: 'done', reply: 'ok' });
    expect(await countOpenFeedback('proj')).toBe(1);
    await fs.writeFile(file(), '{ broken', 'utf8');
    expect(await countOpenFeedback('proj')).toBe(0);
    expect(await countOpenFeedback('../escape')).toBe(0);
  });
});
