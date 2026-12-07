import { describe, expect, it } from 'vitest';
import { checkMoveRequest, checkPageRequest, checkPriorityRequest } from './validate-queue-request';

describe('queue request checks (T17)', () => {
  it('reads a page request, with defaults', () => {
    expect(checkPageRequest(undefined)).toEqual({ ok: true, value: { offset: 0, limit: 50 } });
    expect(checkPageRequest({ offset: 50, limit: 100 })).toEqual({ ok: true, value: { offset: 50, limit: 100 } });
  });

  it('refuses pages that are too big, negative or not numbers: no request returns every row', () => {
    for (const bad of [{ limit: 101 }, { limit: 0 }, { offset: -1 }, { offset: 1.5 }, { limit: '50' }, 'all', [1]]) {
      expect(checkPageRequest(bad).ok).toBe(false);
    }
  });

  it('reads a move and refuses a bad direction or id', () => {
    expect(checkMoveRequest({ id: 'render_1', direction: 'up' })).toEqual({ ok: true, value: { id: 'render_1', direction: 'up' } });
    expect(checkMoveRequest({ id: 'render_1', direction: 'top' })).toEqual({ ok: false, error: 'A render moves up or down.' });
    expect(checkMoveRequest({ id: "x' OR 1=1 --", direction: 'up' }).ok).toBe(false);
    expect(checkMoveRequest(null).ok).toBe(false);
  });

  it('reads a priority and refuses anything but 0, 1 or 2', () => {
    expect(checkPriorityRequest({ id: 'a', priority: 2 })).toEqual({ ok: true, value: { id: 'a', priority: 2 } });
    for (const p of [3, -1, '2', 1.5, undefined]) {
      expect(checkPriorityRequest({ id: 'a', priority: p })).toEqual({ ok: false, error: 'Priority must be high, normal or low.' });
    }
  });
});
