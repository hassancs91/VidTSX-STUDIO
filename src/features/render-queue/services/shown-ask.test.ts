import { describe, expect, it } from 'vitest';
import type { OwnCommandAsk } from '@shared/ipc/types';
import { askAnnouncement, nextAskId, shownAsk } from './shown-ask';

const ask = (jobId: string): OwnCommandAsk => ({ jobId, command: `node job.mjs ${jobId}`, folder: 'C:\\p', askedAt: 1, expiresAt: 2 });
const [a, b, c] = [ask('a'), ask('b'), ask('c')];

describe('the ask the approval prompt shows (T132)', () => {
  it('starts on the first ask and follows its job id, not its place', () => {
    expect(shownAsk([a, b, c], null, null)).toEqual({ ask: a, gone: false, place: 1 });
    expect(shownAsk([a, b, c], 'b', b)).toEqual({ ask: b, gone: false, place: 2 });
    // The first ask is cancelled: still b (now first), never c.
    expect(shownAsk([b, c], 'b', b)).toEqual({ ask: b, gone: false, place: 1 });
  });

  it('an ask that went away is shown as gone, never replaced by another', () => {
    expect(shownAsk([a, c], 'b', b)).toEqual({ ask: b, gone: true, place: 0 });
    expect(shownAsk([], 'b', null)).toEqual({ ask: null, gone: true, place: 0 });
    expect(shownAsk([], null, null)).toEqual({ ask: null, gone: false, place: 0 });
  });

  it('Next moves to the ask after the current one, wrapping; from a gone ask to the first', () => {
    expect(nextAskId([a, b, c], 'a')).toBe('b');
    expect(nextAskId([a, b, c], 'c')).toBe('a');
    expect(nextAskId([a, c], 'b')).toBe('a');
    expect(nextAskId([], 'b')).toBeNull();
  });
});

describe('what the live region reads out (T134)', () => {
  it('names how many commands wait', () => {
    expect(askAnnouncement(1)).toBe('A command needs your approval.');
    expect(askAnnouncement(3)).toBe('3 commands need your approval.');
  });
  it('says nothing with nothing waiting', () => {
    expect(askAnnouncement(0)).toBe('');
    expect(askAnnouncement(-1)).toBe('');
  });
});
