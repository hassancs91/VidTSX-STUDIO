import { describe, expect, it, vi } from 'vitest';
import { createTrayController, type QueueSnapshot, type TrayHandle } from './tray-controller';
import type { TrayAction, TrayModel } from './tray-menu-model';

function setup(opts: { makeThrows?: boolean; readThrows?: boolean } = {}) {
  const shown: TrayModel[] = [];
  let onAction: ((a: TrayAction) => void) | null = null;
  let onOpen: (() => void) | null = null;
  let listener: ((s: QueueSnapshot) => void) | null = null;
  const destroy = vi.fn();
  const unsubscribe = vi.fn();
  const run = vi.fn();
  const log = { info: vi.fn(), error: vi.fn() };
  const handle: TrayHandle = {
    show: (model, act) => {
      shown.push(model);
      onAction = act;
    },
    destroy,
  };
  const controller = createTrayController({
    makeTray: (open) => {
      if (opts.makeThrows) throw new Error('no notification area');
      onOpen = open;
      return handle;
    },
    readQueue: () => {
      if (opts.readThrows) throw new Error('queue db damaged');
      return { jobs: [{ status: 'rendering' }, { status: 'queued' }], paused: false };
    },
    subscribeQueue: (fn) => {
      listener = fn;
      return unsubscribe;
    },
    run,
    log,
  });
  return {
    controller, shown, destroy, unsubscribe, run, log,
    click: (a: TrayAction) => onAction?.(a),
    open: () => onOpen?.(),
    emit: (s: QueueSnapshot) => listener?.(s),
  };
}

describe('tray controller', () => {
  it('creates the icon with the queue state and follows queue changes', () => {
    const t = setup();
    expect(t.controller.ensure()).toBe(true);
    expect(t.controller.isReady()).toBe(true);
    expect(t.shown[0].tooltip).toBe('VidTSX Studio — 1 rendering, 1 waiting');
    t.emit({ jobs: [{ status: 'done' }, { status: 'queued' }], paused: true });
    expect(t.controller.model()?.entries).toContainEqual({ kind: 'status', label: 'Queue paused · 1 waiting' });
    expect(t.controller.ensure()).toBe(true);
    expect(t.shown).toHaveLength(2);
  });

  it('runs menu actions and the icon click as open', () => {
    const t = setup();
    t.controller.ensure();
    t.click('pause');
    t.click('quit');
    t.open();
    expect(t.run.mock.calls.map((c) => c[0])).toEqual(['pause', 'quit', 'open']);
  });

  it('a failing action is logged, not thrown', () => {
    const t = setup();
    t.controller.ensure();
    t.run.mockImplementation(() => { throw new Error('boom'); });
    expect(() => t.click('resume')).not.toThrow();
    expect(t.log.error).toHaveBeenCalledWith('A tray menu action failed', expect.any(Error), { action: 'resume' });
  });

  it('reports not ready and logs the reason when the icon cannot be made', () => {
    const t = setup({ makeThrows: true });
    expect(t.controller.ensure()).toBe(false);
    expect(t.controller.isReady()).toBe(false);
    expect(t.log.error).toHaveBeenCalledWith(expect.stringContaining('closing the window will quit the app'), expect.any(Error));
  });

  it('still shows the icon when the queue cannot be read', () => {
    const t = setup({ readThrows: true });
    expect(t.controller.ensure()).toBe(true);
    expect(t.shown[0].tooltip).toBe('VidTSX Studio — Nothing rendering');
  });

  it('destroy removes the icon and stops listening', () => {
    const t = setup();
    t.controller.ensure();
    t.controller.destroy();
    expect(t.destroy).toHaveBeenCalled();
    expect(t.unsubscribe).toHaveBeenCalled();
    expect(t.controller.isReady()).toBe(false);
  });

  it('adds and removes the ready update entry, before and after the icon exists', () => {
    const t = setup();
    t.controller.setUpdate({ version: '2.0.1' });
    expect(t.shown).toHaveLength(0);
    t.controller.ensure();
    expect(t.controller.model()?.entries).toContainEqual({ kind: 'action', id: 'install-update', label: 'Restart to install update 2.0.1…' });
    t.controller.setUpdate({ version: '2.0.1' });
    expect(t.shown).toHaveLength(1);
    t.emit({ jobs: [], paused: false });
    expect(t.controller.model()?.entries.some((e) => e.kind === 'action' && e.id === 'install-update')).toBe(true);
    t.controller.setUpdate(null);
    expect(t.controller.model()?.entries.some((e) => e.kind === 'action' && e.id === 'install-update')).toBe(false);
    t.click('install-update');
    expect(t.run).toHaveBeenCalledWith('install-update');
  });
});
