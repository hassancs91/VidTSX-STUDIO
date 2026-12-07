// Review T12 (worker 26): a queue listener that throws (the agent follower,
// later the tray and the door) is swallowed with no log line, so a broken
// listener fails silently. Expected failure until the fix task lands.

import { describe, it, expect, vi } from 'vitest';

const logged = vi.hoisted(() => ({ calls: [] as Array<[string, unknown[]]> }));

vi.mock('electron', () => ({ BrowserWindow: { getAllWindows: () => [] } }));
vi.mock('../../../logging/log-engine', () => {
  const record = (level: string) => (...args: unknown[]) => void logged.calls.push([level, args]);
  const logger = { debug: record('debug'), info: record('info'), warn: record('warn'), error: record('error') };
  return { logEngine: { ...logger, createLogger: () => logger } };
});

import { createWindowEmitter } from './queue-emitter';

describe('queue emitter (review T12)', () => {
  it.fails('logs a listener that throws, and still tells the other listeners', () => {
    const emitter = createWindowEmitter();
    const heard = vi.fn();
    emitter.subscribe({ changed: () => { throw new Error('listener broke'); } });
    emitter.subscribe({ changed: heard });
    emitter.changed([]);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(logged.calls.some(([level]) => level === 'error' || level === 'warn')).toBe(true);
  });
});
