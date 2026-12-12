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

const { answerFeedbackItem, countOpenFeedback, deleteFeedbackItem, loadFeedback, readFeedbackImage, saveFeedbackImage, saveFeedbackItem, syncFeedbackItems } = await import('./project-feedback');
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

describe('feedback that follows the edit', () => {
  const ANCHOR = { clipId: 'c1', trackId: 'v1', kind: 'video', assetId: 'talk', sourceTime: 7 };

  it('moves an item, marks a moment that was cut out, and keeps the end anchors of a range with nothing left', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 7, end: 9, text: 'trim', anchors: [ANCHOR], endAnchors: [{ ...ANCHOR, sourceTime: 8.967 }] });
    const before = (await loadFeedback('proj', FORMAT)).items[0];
    const moved = await syncFeedbackItems('proj', FORMAT, [{ id, place: { time: 4, end: null, cutOut: true } }]);
    expect(moved.items[0]).toMatchObject({ time: 4, frame: 120, cutOut: true, text: 'trim', updatedAt: before.updatedAt });
    expect(moved.items[0].end).toBeUndefined();
    expect(moved.items[0].endAnchors).toHaveLength(1);
    const back = await syncFeedbackItems('proj', FORMAT, [{ id, place: { time: 7, end: 9, cutOut: false } }]);
    expect(back.items[0]).toMatchObject({ time: 7, end: 9, frame: 210 });
    expect(back.items[0].cutOut).toBeUndefined();
  });

  it('skips an item that was deleted meanwhile and writes nothing for it', async () => {
    await saveFeedbackItem('proj', FORMAT, { time: 1, text: 'a' });
    const stamp = (await fs.stat(file())).mtimeMs;
    const doc = await syncFeedbackItems('proj', FORMAT, [{ id: 99, place: { time: 3, end: null, cutOut: false } }]);
    expect(doc.items[0].time).toBe(1);
    expect((await fs.stat(file())).mtimeMs).toBe(stamp);
  });

  it('refuses a place or an outcome that is not valid, and saves nothing', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 1, text: 'a' });
    await expect(syncFeedbackItems('proj', FORMAT, [{ id, place: { time: -4, end: null, cutOut: false } }])).rejects.toThrow(FeedbackInputError);
    await expect(syncFeedbackItems('proj', FORMAT, [{ id, card: 'approved' }])).rejects.toThrow(FeedbackInputError);
    await expect(syncFeedbackItems('proj', FORMAT, 'everything')).rejects.toThrow(FeedbackInputError);
    expect((await loadFeedback('proj', FORMAT)).items[0].time).toBe(1);
  });

  it('a new end drops the old end anchors, and one moment drops both', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 2, end: 5, endAnchors: [ANCHOR] });
    const changed = await saveFeedbackItem('proj', FORMAT, { id, end: 6 });
    expect(changed.doc.items[0].endAnchors).toBeUndefined();
    const again = await saveFeedbackItem('proj', FORMAT, { id, end: 7, endAnchors: [ANCHOR] });
    expect(again.doc.items[0].endAnchors).toHaveLength(1);
    const moment = await saveFeedbackItem('proj', FORMAT, { id, end: null });
    expect(moment.doc.items[0].end).toBeUndefined();
    expect(moment.doc.items[0].endAnchors).toBeUndefined();
  });
});

describe('an answer that waits in a review card', () => {
  it('stays open with its reply until the card is applied, and opens again when the apply is undone', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 2, text: 'cut this' });
    const answered = await answerFeedbackItem('proj', FORMAT, id, { status: 'done', reply: 'Cut 2–4 s', card: 'prop_1' });
    expect(answered.item).toMatchObject({ status: 'open', card: 'prop_1', reply: 'Cut 2–4 s' });
    const applied = await syncFeedbackItems('proj', FORMAT, [{ id, card: 'applied' }]);
    expect(applied.items[0]).toMatchObject({ status: 'done', card: 'prop_1' });
    const undone = await syncFeedbackItems('proj', FORMAT, [{ id, card: 'reopened' }]);
    expect(undone.items[0]).toMatchObject({ status: 'open', card: 'prop_1' });
  });

  it('stays open and is marked rejected when the card is rejected; the reply is not touched', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 2, text: 'cut this' });
    await answerFeedbackItem('proj', FORMAT, id, { status: 'done', reply: 'Cut 2–4 s', card: 'prop_1' });
    const rejected = await syncFeedbackItems('proj', FORMAT, [{ id, card: 'rejected' }]);
    expect(rejected.items[0]).toMatchObject({ status: 'open', reply: 'Cut 2–4 s', cardRejected: true });
    expect(rejected.items[0].card).toBeUndefined();
    // Without a card there is nothing left to settle.
    const again = await syncFeedbackItems('proj', FORMAT, [{ id, card: 'applied' }]);
    expect(again.items[0]).toMatchObject({ status: 'open', cardRejected: true });
  });

  it('the rejected mark goes away with the next answer and with the user\'s own done mark', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 2, text: 'cut this' });
    await answerFeedbackItem('proj', FORMAT, id, { status: 'done', reply: 'Cut 2–4 s', card: 'prop_1' });
    await syncFeedbackItems('proj', FORMAT, [{ id, card: 'rejected' }]);
    const again = await answerFeedbackItem('proj', FORMAT, id, { status: 'done', reply: 'Cut 2–3 s', card: 'prop_2' });
    expect(again.item.cardRejected).toBeUndefined();
    await syncFeedbackItems('proj', FORMAT, [{ id, card: 'rejected' }]);
    const marked = await saveFeedbackItem('proj', FORMAT, { id, status: 'done' });
    expect(marked.doc.items[0].cardRejected).toBeUndefined();
  });

  it('drops a rejected mark written from outside on an item that is done', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 2, text: 'x' });
    await answerFeedbackItem('proj', FORMAT, id, { status: 'done', reply: 'Fixed' });
    const doc = JSON.parse(await fs.readFile(file(), 'utf8')) as { items: Record<string, unknown>[] };
    doc.items[0].cardRejected = true;
    await fs.writeFile(file(), JSON.stringify(doc), 'utf8');
    expect((await loadFeedback('proj', FORMAT)).items[0].cardRejected).toBeUndefined();
  });

  it("the user's own done mark, and a plain answer, let go of the card", async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 2, text: 'cut this' });
    await answerFeedbackItem('proj', FORMAT, id, { status: 'done', reply: 'In the card', card: 'prop_1' });
    const marked = await saveFeedbackItem('proj', FORMAT, { id, status: 'done' });
    expect(marked.doc.items[0]).toMatchObject({ status: 'done' });
    expect(marked.doc.items[0].card).toBeUndefined();
    await answerFeedbackItem('proj', FORMAT, id, { status: 'done', reply: 'In another card', card: 'prop_2' });
    const plain = await answerFeedbackItem('proj', FORMAT, id, { status: 'done', reply: 'Done in the edit' });
    expect(plain.item.status).toBe('done');
    expect(plain.item.card).toBeUndefined();
  });

  it('refuses a card id that is not one', async () => {
    const { id } = await saveFeedbackItem('proj', FORMAT, { time: 2, text: 'x' });
    await expect(answerFeedbackItem('proj', FORMAT, id, { status: 'done', reply: 'x', card: '../../etc' })).rejects.toThrow(FeedbackInputError);
  });
});
