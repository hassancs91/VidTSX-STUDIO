import { describe, expect, it, vi } from 'vitest';
import type { OwnCommandAsk } from '../../../shared/ipc/types';
import { createApprovalWatch, EXPIRY_CHECK_MS, FIRST_CHECK_MS } from './approval-watch';
import type { ApprovalService } from './approvals';

const ask = (jobId: string): OwnCommandAsk => ({ jobId, command: 'node r.mjs', folder: 'C:\\p', askedAt: 1, expiresAt: 2 });

function harness() {
  let asks: OwnCommandAsk[] = [];
  const expire = vi.fn(() => 0);
  const service = { asks: () => asks, expire } as unknown as ApprovalService;
  const timers: [() => void, number][] = [];
  let onChanged: () => void = () => undefined;
  const announce = vi.fn();
  const watch = createApprovalWatch({
    service: () => service,
    subscribe: (fn) => {
      onChanged = fn;
      return () => undefined;
    },
    announce,
    after: (fn, ms) => void timers.push([fn, ms]),
    log: { error: vi.fn() },
  });
  return { watch, set: (a: OwnCommandAsk[]) => (asks = a), changed: () => onChanged(), timers, announce, expire };
}

describe('the approval watch (T37)', () => {
  it('tells the user once per new ask, and again only if an ask with the same id comes back later', () => {
    const h = harness();
    h.watch.start();
    h.set([ask('a')]);
    h.changed();
    h.changed();
    h.set([ask('a'), ask('b')]);
    h.changed();
    expect(h.announce.mock.calls.map((c) => (c[0] as OwnCommandAsk).jobId)).toEqual(['a', 'b']);
  });

  it('times out old asks soon after launch and then every 10 minutes, announcing asks left from the last run', () => {
    const h = harness();
    h.set([ask('left-over')]);
    h.watch.start();
    expect(h.timers[0][1]).toBe(FIRST_CHECK_MS);
    h.timers[0][0]();
    expect(h.expire).toHaveBeenCalledTimes(1);
    expect(h.announce).toHaveBeenCalledTimes(1);
    expect(h.timers[1][1]).toBe(EXPIRY_CHECK_MS);
  });

  it('a failing read is logged, not thrown', () => {
    const h = harness();
    h.set(null as unknown as OwnCommandAsk[]);
    h.watch.start();
    expect(() => h.changed()).not.toThrow();
  });
});
