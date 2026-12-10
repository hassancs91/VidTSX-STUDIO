import { describe, expect, it, vi } from 'vitest';
import { createTrayNotice } from './tray-notice';

function setup(opts: { shown?: boolean; notify?: () => boolean; flagThrows?: boolean } = {}) {
  let shown = opts.shown ?? false;
  const notify = vi.fn(opts.notify ?? (() => true));
  const log = { info: vi.fn(), error: vi.fn() };
  const flag = {
    shown: () => {
      if (opts.flagThrows) throw new Error('db locked');
      return shown;
    },
    markShown: () => {
      shown = true;
    },
  };
  return { show: createTrayNotice({ flag, notify, log }), notify, log };
}

describe('tray notice', () => {
  it('shows once, then never again', () => {
    const t = setup();
    expect(t.show()).toBe(true);
    expect(t.show()).toBe(false);
    expect(t.show()).toBe(false);
    expect(t.notify).toHaveBeenCalledTimes(1);
  });

  it('does not show when an earlier run already showed it', () => {
    const t = setup({ shown: true });
    expect(t.show()).toBe(false);
    expect(t.notify).not.toHaveBeenCalled();
  });

  it('logs and does not retry when notifications are not supported or throw', () => {
    const unsupported = setup({ notify: () => false });
    expect(unsupported.show()).toBe(false);
    expect(unsupported.show()).toBe(false);
    expect(unsupported.notify).toHaveBeenCalledTimes(1);
    expect(unsupported.log.info).toHaveBeenCalled();
    const broken = setup({ notify: () => { throw new Error('no toast'); } });
    expect(broken.show()).toBe(false);
    expect(broken.log.error).toHaveBeenCalled();
  });

  it('shows nothing and logs when the flag cannot be read', () => {
    const t = setup({ flagThrows: true });
    expect(t.show()).toBe(false);
    expect(t.notify).not.toHaveBeenCalled();
    expect(t.log.error).toHaveBeenCalled();
  });
});
