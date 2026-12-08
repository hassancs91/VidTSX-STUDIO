import { describe, expect, it, vi } from 'vitest';
import { createApprovalNotice, noticeText } from './approval-notice';

const ask = { jobId: 'j1', command: 'node r.mjs E01', folder: 'C:\\p', callerName: 'claude-code', askedAt: 1, expiresAt: 2 };

function harness(onScreen: boolean, notifies = true) {
  const clicks: (() => void)[] = [];
  const openAsk = vi.fn();
  const notify = vi.fn((_a: unknown, _t: unknown, onClick: () => void) => {
    clicks.push(onClick);
    return notifies;
  });
  const announce = createApprovalNotice({ windowOnScreen: () => onScreen, notify, openAsk, log: { info: vi.fn(), error: vi.fn() } });
  return { announce, notify, openAsk, clicks };
}

describe('the approval notification (T37)', () => {
  it('with the window on screen, the in-app prompt is enough', () => {
    const h = harness(true);
    expect(h.announce(ask)).toBe('in-app');
    expect(h.notify).not.toHaveBeenCalled();
  });

  it('with the window closed to the tray, a notification whose click opens the ask', () => {
    const h = harness(false);
    expect(h.announce(ask)).toBe('notified');
    h.clicks[0]();
    expect(h.openAsk).toHaveBeenCalledWith('j1');
  });

  it('no notifications on this system: the ask still waits in the app', () => {
    expect(harness(false, false).announce(ask)).toBe('not-shown');
  });

  it('says who asks and what, shortening a long command', () => {
    expect(noticeText(ask).body).toContain('claude-code wants to run "node r.mjs E01"');
    expect(noticeText({ ...ask, command: 'x'.repeat(300) }).body.length).toBeLessThan(220);
  });
});
