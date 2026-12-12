// list_feedback / view_feedback / answer_feedback: the list names the open
// items, a viewed item carries its anchors, the drawing in project pixels and
// the frame picture, an answer reaches the store, and every failure comes
// back as a plain tool error.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StudioFeedbackItem } from '../../../../shared/types/studio-feedback';
import type { StudioToolContext } from './types';

const loadFeedback = vi.fn();
const answerFeedbackItem = vi.fn();
const readFeedbackImage = vi.fn();
const loadProject = vi.fn();
vi.mock('../project-feedback', () => ({ loadFeedback, answerFeedbackItem, readFeedbackImage }));
vi.mock('../project-store', () => ({ loadProject }));

const { buildFeedbackTools } = await import('./feedback-tools');
const { formatFeedbackList, FEEDBACK_LIST_CAP } = await import('./feedback-listing');

interface ToolLike {
  name: string;
  description?: string;
  handler: (args: Record<string, unknown>, extra: unknown) => Promise<{ content: Array<{ type: string; text?: string; data?: string; mimeType?: string }>; isError?: boolean }>;
}

const FORMAT = { fps: 30, width: 1920, height: 1080 };

function item(over: Partial<StudioFeedbackItem>): StudioFeedbackItem {
  return { id: 1, time: 2, frame: 60, text: '', status: 'open', createdAt: 'x', updatedAt: 'x', ...over };
}

const ITEMS: StudioFeedbackItem[] = [
  item({
    id: 1,
    time: 65.5,
    frame: 1965,
    text: 'Move the logo up',
    drawing: {
      strokes: [
        { tool: 'arrow', color: '#ff3b30', w: 0.01, pts: [[0.1, 0.5], [0.5, 0.25]] },
        { tool: 'box', color: '#ff3b30', w: 0.01, pts: [[0.5, 0.5], [0.75, 0.75]] },
      ],
    },
    image: 'feedback/1.png',
    anchors: [
      { clipId: 'c1', trackId: 'v2', kind: 'tsx', shotId: 'title', shotVersion: 2, shotFrame: 15, name: 'Title card' },
      { clipId: 'c2', trackId: 'v1', kind: 'video', assetId: 'talk', sourceTime: 12, name: 'talk.mp4' },
    ],
  }),
  item({ id: 2, time: 3, end: 6, text: 'Too slow here', status: 'done', reply: 'Cut 1.2 s' }),
];

function setup(over: { proposalId?: string | null; openProposalId?: string } = {}) {
  const events: Array<Record<string, unknown>> = [];
  const ctx = {
    req: {
      projectId: 'p1',
      assets: [],
      shots: [],
      reviewOpen: over.openProposalId !== undefined,
      ...(over.openProposalId ? { openProposal: { id: over.openProposalId, kind: 'cut-plan', itemCount: 1 } } : {}),
    },
    signal: new AbortController().signal,
    emit: (e: Record<string, unknown>) => events.push(e),
    state: { proposalId: over.proposalId ?? null, generatedShots: new Map(), importedAssets: new Map() },
  } as unknown as StudioToolContext;
  const tools = Object.fromEntries((buildFeedbackTools(ctx) as unknown as ToolLike[]).map((t) => [t.name, t]));
  return { events, tools };
}

beforeEach(() => {
  loadFeedback.mockReset().mockResolvedValue({ ...FORMAT, items: ITEMS });
  answerFeedbackItem.mockReset();
  readFeedbackImage.mockReset().mockResolvedValue(Buffer.from('PNGDATA'));
  loadProject.mockReset().mockResolvedValue({ settings: FORMAT });
});

describe('list_feedback', () => {
  it('lists the open items with the project format, and all on request', async () => {
    const { events, tools } = setup();
    const open = await tools.list_feedback.handler({}, {});
    expect(loadFeedback).toHaveBeenCalledWith('p1', FORMAT);
    expect(open.content[0].text).toContain('1 open of 2 feedback items');
    expect(open.content[0].text).toContain('#1 [open] 1:05.50 "Move the logo up" [drawing: 2 marks]');
    expect(open.content[0].text).not.toContain('#2');
    expect(events[0]).toMatchObject({ kind: 'tool', tool: 'list_feedback' });

    const all = await tools.list_feedback.handler({ status: 'all' }, {});
    expect(all.content[0].text).toContain('#2 [done] 0:03.00–0:06.00 "Too slow here" — reply: "Cut 1.2 s"');
  });

  it('says so when there is no feedback, or none open', async () => {
    const { tools } = setup();
    loadFeedback.mockResolvedValue({ ...FORMAT, items: [] });
    expect((await tools.list_feedback.handler({}, {})).content[0].text).toContain('no feedback');
    loadFeedback.mockResolvedValue({ ...FORMAT, items: [ITEMS[1]] });
    expect((await tools.list_feedback.handler({}, {})).content[0].text).toContain('Every item is answered');
  });

  it('caps a long list', () => {
    const many = Array.from({ length: FEEDBACK_LIST_CAP + 5 }, (_, i) => item({ id: i + 1, text: 'x' }));
    expect(formatFeedbackList(many, false)).toContain('… 5 more not shown.');
  });

  it('answers a broken feedback file as a tool error', async () => {
    const { tools } = setup();
    loadFeedback.mockRejectedValue(new Error('feedback.json is not valid JSON.'));
    const res = await tools.list_feedback.handler({}, {});
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toContain('Could not read the feedback: feedback.json is not valid JSON.');
  });
});

describe('view_feedback', () => {
  it('gives the text, the anchors, the drawing in project pixels and the frame picture', async () => {
    const { tools } = setup();
    const res = await tools.view_feedback.handler({ id: 1 }, {});
    const body = res.content[0].text ?? '';
    expect(body).toContain('Feedback #1 [open] at 1:05.50 on the timeline (frame 1965)');
    expect(body).toContain('The user wrote: "Move the logo up"');
    expect(body).toContain('shot "Title card" id "title" v2 on v2, frame 15 of the shot');
    expect(body).toContain('video "talk.mp4" asset "talk" on v1, 0:12.00 into the file');
    expect(body).toContain('arrow (#ff3b30) from (192, 540) pointing at (960, 270)');
    expect(body).toContain('box (#ff3b30) around x 960–1440, y 540–810');
    expect(res.content[1]).toEqual({ type: 'image', data: Buffer.from('PNGDATA').toString('base64'), mimeType: 'image/png' });
  });

  it('falls back to positions when the picture is missing, and sends no picture for a plain note', async () => {
    const { tools } = setup();
    readFeedbackImage.mockResolvedValue(null);
    const res = await tools.view_feedback.handler({ id: 1 }, {});
    expect(res.content).toHaveLength(1);
    expect(res.content[0].text).toContain('The frame picture is missing');
    const note = await tools.view_feedback.handler({ id: 2 }, {});
    expect(note.content).toHaveLength(1);
    expect(note.content[0].text).toContain('about the whole range');
    expect(note.content[0].text).toContain('Reply so far: "Cut 1.2 s"');
  });

  it('refuses an item that is not there', async () => {
    const { tools } = setup();
    const res = await tools.view_feedback.handler({ id: 9 }, {});
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toContain('There is no feedback item #9');
  });
});

describe('answer_feedback', () => {
  it('marks the item done with the reply and says how many are left', async () => {
    const { events, tools } = setup();
    answerFeedbackItem.mockResolvedValue({ doc: { items: [{ status: 'done' }, { status: 'open' }] } });
    const res = await tools.answer_feedback.handler({ id: 1, reply: 'Logo is 40 px higher in v3' }, {});
    expect(answerFeedbackItem).toHaveBeenCalledWith('p1', FORMAT, 1, { status: 'done', reply: 'Logo is 40 px higher in v3' });
    expect(res.content[0].text).toBe('Item #1 marked done with your reply. 1 open item left.');
    expect(events[0]).toMatchObject({ kind: 'tool', tool: 'answer_feedback', detail: '#1' });
  });

  it('can reply without closing the item', async () => {
    const { tools } = setup();
    answerFeedbackItem.mockResolvedValue({ doc: { items: [{ status: 'open' }] } });
    const res = await tools.answer_feedback.handler({ id: 1, reply: 'No audio provider is set up', status: 'open' }, {});
    expect(answerFeedbackItem.mock.calls[0][3]).toEqual({ status: 'open', reply: 'No audio provider is set up' });
    expect(res.content[0].text).toContain('left open');
  });

  it('answers a refusal from the store as a tool error', async () => {
    const { tools } = setup();
    answerFeedbackItem.mockRejectedValue(new Error('Feedback item #7 is no longer there.'));
    const res = await tools.answer_feedback.handler({ id: 7, reply: 'x' }, {});
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toContain('Feedback item #7 is no longer there.');
  });

  it('leaves the item open, tied to the card, when a review card was made this turn', async () => {
    const { tools } = setup({ proposalId: 'prop_9' });
    answerFeedbackItem.mockResolvedValue({ doc: { items: [{ status: 'open' }] } });
    const res = await tools.answer_feedback.handler({ id: 1, reply: 'Cut 3.2–5.0 s' }, {});
    expect(answerFeedbackItem.mock.calls[0][3]).toEqual({ status: 'done', reply: 'Cut 3.2–5.0 s', card: 'prop_9' });
    expect(res.content[0].text).toBe('Item #1 has your reply and stays open until the user applies the review card (a rejected card leaves it open). 1 open item left.');
  });

  it('marks done at once what is already in the edit, even in a turn with a card', async () => {
    const { tools } = setup({ proposalId: 'prop_9' });
    answerFeedbackItem.mockResolvedValue({ doc: { items: [{ status: 'done' }] } });
    const res = await tools.answer_feedback.handler({ id: 1, reply: 'Title is red in v2', inReviewCard: false }, {});
    expect(answerFeedbackItem.mock.calls[0][3]).toEqual({ status: 'done', reply: 'Title is red in v2' });
    expect(res.content[0].text).toContain('marked done');
  });

  it('can wait in the card that was already open, and refuses when there is no card at all', async () => {
    const open = setup({ openProposalId: 'prop_old' });
    answerFeedbackItem.mockResolvedValue({ doc: { items: [{ status: 'open' }] } });
    await open.tools.answer_feedback.handler({ id: 1, reply: 'In the card', inReviewCard: true }, {});
    expect(answerFeedbackItem.mock.calls[0][3]).toMatchObject({ card: 'prop_old' });

    answerFeedbackItem.mockClear();
    const none = setup();
    const res = await none.tools.answer_feedback.handler({ id: 1, reply: 'In the card', inReviewCard: true }, {});
    expect(res.isError).toBe(true);
    expect(res.content[0].text).toContain('There is no review card');
    expect(answerFeedbackItem).not.toHaveBeenCalled();
  });
});

describe('what the assistant reads about an item that waits or was cut out', () => {
  it('says so in the list and in the item', async () => {
    const waiting = item({ id: 3, time: 4, text: 'cut this', reply: 'In the card', card: 'prop_9', cutOut: true });
    expect(formatFeedbackList([waiting], false)).toContain('#3 [open, your answer waits in the review card, its moment was cut out of the timeline]');
    loadFeedback.mockResolvedValue({ ...FORMAT, items: [waiting] });
    const { tools } = setup();
    const res = await tools.view_feedback.handler({ id: 3 }, {});
    expect(res.content[0].text).toContain('no longer on the timeline');
    expect(res.content[0].text).toContain('do not act on it again');
  });

  it('says when the user rejected the review card that held the answer', async () => {
    const rejected = item({ id: 4, time: 4, text: 'cut this', reply: 'Cut 3.2–5.0 s', cardRejected: true });
    expect(formatFeedbackList([rejected], false)).toContain('#4 [open, the user rejected the review card with your answer]');
    loadFeedback.mockResolvedValue({ ...FORMAT, items: [rejected] });
    const { tools } = setup();
    const res = await tools.view_feedback.handler({ id: 4 }, {});
    expect(res.content[0].text).toContain('the user rejected that card');
    expect(res.content[0].text).toContain('Reply so far: "Cut 3.2–5.0 s"');
  });

  it('tells the assistant to keep the state out of the reply', () => {
    const { tools } = setup();
    expect(tools.answer_feedback.description).toContain('says only WHAT changed');
  });
});
