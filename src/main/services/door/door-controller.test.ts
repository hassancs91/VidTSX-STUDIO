import { describe, expect, it, vi } from 'vitest';
import type http from 'http';
import { createDoorController, type DoorStoreLike } from './door-controller';
import type { ListenResult } from './door-listen';

function memoryStore(init: Partial<{ enabled: boolean; port: number }> = {}) {
  const data = { enabled: init.enabled ?? false, port: init.port ?? 47811, token: null as { token: string; createdAt: number } | null, copied: null as string | null };
  const store: DoorStoreLike = {
    readEnabled: () => data.enabled,
    writeEnabled: (on) => {
      data.enabled = on;
    },
    readPort: () => data.port,
    writePort: (p) => {
      data.port = p;
    },
    readToken: () => data.token,
    writeToken: (token, createdAt) => {
      data.token = { token, createdAt };
    },
    readCopiedSetup: () => data.copied,
    writeCopiedSetup: (f) => {
      data.copied = f;
    },
  };
  return { store, data };
}

function setup(opts: { busyPorts?: number[]; canEncrypt?: boolean; enabled?: boolean } = {}) {
  const { store, data } = memoryStore({ enabled: opts.enabled });
  const listened: number[] = [];
  let getToken: () => string | null = () => null;
  const closed: number[] = [];
  const lines: string[] = [];
  const c = createDoorController({
    store,
    canEncrypt: () => opts.canEncrypt ?? true,
    buildHandler: (g) => {
      getToken = g;
      return () => undefined;
    },
    listen: async (_h, port): Promise<ListenResult> => {
      if (opts.busyPorts?.includes(port)) return { ok: false, busy: true, error: `Port ${port} is busy (another program uses it). Pick another port.` };
      listened.push(port);
      return { ok: true, server: { port } as unknown as http.Server, port };
    },
    close: async (s) => {
      closed.push((s as unknown as { port: number }).port);
    },
    now: () => 1000,
    log: { info: (m, meta) => lines.push(m + JSON.stringify(meta ?? {})), warn: (m, meta) => lines.push(m + JSON.stringify(meta ?? {})) },
  });
  return { c, data, listened, closed, lines, token: () => getToken() };
}

describe('door controller', () => {
  it('is off by default: nothing listens, no token is made', async () => {
    const t = setup();
    const state = await t.c.startAtLaunch();
    expect(state).toMatchObject({ enabled: false, running: false, port: 47811, hasToken: false });
    expect(t.listened).toEqual([]);
  });

  it('turning on makes a token once and listens on the saved port', async () => {
    const t = setup();
    const r = await t.c.set({ enabled: true });
    expect(r.success).toBe(true);
    expect(r.state).toMatchObject({ enabled: true, running: true, hasToken: true, tokenCreatedAt: 1000 });
    expect(t.listened).toEqual([47811]);
    const first = t.c.revealToken();
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    await t.c.set({ enabled: false });
    await t.c.set({ enabled: true });
    expect(t.c.revealToken()).toBe(first);
    expect(t.closed).toEqual([47811]);
  });

  it('opens at launch when left on', async () => {
    const t = setup({ enabled: true });
    expect((await t.c.startAtLaunch()).running).toBe(true);
  });

  it('a regenerated token replaces the old one for the running server at once', async () => {
    const t = setup();
    await t.c.set({ enabled: true });
    const old = t.token();
    const r = await t.c.regenerate();
    expect(r.success).toBe(true);
    expect(t.token()).not.toBe(old);
    expect(t.token()).toBe(t.c.revealToken());
  });

  it('a busy port leaves the door off and says which port; another port then works', async () => {
    const t = setup({ busyPorts: [47811] });
    const r = await t.c.set({ enabled: true });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error).toContain('Port 47811 is busy');
    expect(r.state).toMatchObject({ enabled: false, running: false, problem: expect.stringContaining('47811') });
    const moved = await t.c.set({ port: '47900' });
    expect(moved.success).toBe(true);
    const on = await t.c.set({ enabled: true });
    expect(on.state).toMatchObject({ running: true, port: 47900 });
    expect(on.state.problem).toBeUndefined();
  });

  it('moving a running door to a busy port turns it off with the reason', async () => {
    const t = setup({ busyPorts: [50000] });
    await t.c.set({ enabled: true });
    const r = await t.c.set({ port: 50000 });
    expect(r.success).toBe(false);
    expect(r.state).toMatchObject({ running: false, enabled: false, port: 50000 });
  });

  it('a busy port at launch keeps the door off with the reason', async () => {
    const t = setup({ enabled: true, busyPorts: [47811] });
    const s = await t.c.startAtLaunch();
    expect(s).toMatchObject({ running: false, problem: expect.stringContaining('47811') });
  });

  it.each([[80], ['abc'], [70000], [1.5]])('refuses port %s with a plain message and keeps the old one', async (port) => {
    const t = setup();
    const r = await t.c.set({ port });
    expect(r).toMatchObject({ success: false, error: 'The port must be a whole number from 1024 to 65535.' });
    expect(t.data.port).toBe(47811);
  });

  it('refuses a broken change', async () => {
    const t = setup();
    expect((await t.c.set(null)).success).toBe(false);
    expect((await t.c.set({ enabled: 'yes' })).success).toBe(false);
  });

  it('stays off when the token cannot be stored encrypted (safe default)', async () => {
    const t = setup({ canEncrypt: false });
    const r = await t.c.set({ enabled: true });
    expect(r.success).toBe(false);
    expect(t.listened).toEqual([]);
    expect(t.data.token).toBeNull();
    expect((await t.c.regenerate()).success).toBe(false);
  });

  it('never writes the token into a log line', async () => {
    const t = setup();
    await t.c.set({ enabled: true });
    await t.c.regenerate();
    const token = t.c.revealToken() ?? '';
    expect(t.lines.join('\n')).not.toContain(token);
  });

  it('the setup command: none before a token, current once copied, stale after a new token or port (T34)', async () => {
    const t = setup();
    expect(t.c.copySetupCommand()).toBeNull();
    expect(t.c.state().setupCommand).toBe('never');
    await t.c.set({ enabled: true });
    expect(t.c.state().setupCommand).toBe('never');
    const command = t.c.copySetupCommand() ?? '';
    expect(command).toContain('127.0.0.1:47811/mcp');
    expect(command).toContain(`Bearer ${t.c.revealToken()}`);
    expect(t.data.copied).not.toContain(t.c.revealToken());
    expect(t.c.state().setupCommand).toBe('current');
    await t.c.regenerate();
    expect(t.c.state().setupCommand).toBe('stale');
    expect(t.c.copySetupCommand()).toContain(`Bearer ${t.c.revealToken()}`);
    expect(t.c.state().setupCommand).toBe('current');
    await t.c.set({ port: 50000 });
    expect(t.c.state().setupCommand).toBe('stale');
    expect(t.c.copySetupCommand()).toContain('127.0.0.1:50000/mcp');
    expect(t.lines.join(' ')).not.toContain(t.c.revealToken() ?? 'x');
  });

  it('runs changes one at a time', async () => {
    const t = setup();
    const spy = vi.fn();
    await Promise.all([t.c.set({ enabled: true }).then(spy), t.c.set({ enabled: true }).then(spy)]);
    expect(t.listened).toEqual([47811]);
    expect(spy).toHaveBeenCalledTimes(2);
  });
});
