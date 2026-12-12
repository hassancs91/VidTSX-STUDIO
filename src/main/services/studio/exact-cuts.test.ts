import { describe, expect, it } from 'vitest';
import { buildExactProposal, tidyExactSpans } from './exact-cuts';

describe('tidyExactSpans', () => {
  it('keeps the seconds exactly as given', () => {
    expect(tidyExactSpans([{ start: 5, end: 7, note: 'asked' }], 12)).toEqual({
      spans: [{ start: 5, end: 7, note: 'asked' }],
      removedSeconds: 2,
      notes: [],
    });
  });

  it('orders ranges, joins overlaps and stops at the end of the file', () => {
    const res = tidyExactSpans([{ start: 9, end: 20 }, { start: 1, end: 3 }, { start: 2, end: 4 }], 12);
    expect(res.spans.map((s) => [s.start, s.end])).toEqual([[1, 4], [9, 12]]);
    expect(res.removedSeconds).toBe(6);
    expect(res.notes).toHaveLength(2);
  });

  it.each([
    ['backwards', { start: 4, end: 3 }],
    ['past the file', { start: 13, end: 15 }],
    ['not a number', { start: Number.NaN, end: 5 }],
  ])('drops a range that is %s and says so', (_name, span) => {
    const res = tidyExactSpans([span], 12);
    expect(res.spans).toEqual([]);
    expect(res.notes[0]).toMatch(/dropped/);
  });
});

describe('buildExactProposal', () => {
  it('makes a cut card whose ranges start accepted as the user\'s own cuts', () => {
    const card = buildExactProposal({ assetId: 'a1', summary: 'Feedback #3', ...tidyExactSpans([{ start: 5, end: 7, note: 'asked' }], 12) });
    expect(card).toMatchObject({ kind: 'cut-plan', status: 'proposed' });
    expect(card.items).toEqual([
      expect.objectContaining({ status: 'accepted', category: 'user_cut', assetId: 'a1', sourceStart: 5, sourceEnd: 7, note: 'asked' }),
    ]);
  });

  it('carries the feedback items its ranges answer, also through a join', () => {
    const tidy = tidyExactSpans([{ start: 1, end: 3, feedbackId: 4 }, { start: 2, end: 5, feedbackId: 6 }, { start: 8, end: 9 }], 12);
    const card = buildExactProposal({ assetId: 'a1', summary: 'Feedback', ...tidy });
    expect(card.items.map((i) => i.feedbackIds)).toEqual([[4, 6], undefined]);
  });
});
