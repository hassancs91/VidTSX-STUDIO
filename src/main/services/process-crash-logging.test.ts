import { EventEmitter } from 'events';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { error, warn } = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn() }));

vi.mock('electron', () => ({ app: { on: vi.fn() } }));
vi.mock('../../logging/log-engine', () => ({
  logEngine: {
    createLogger: () => ({ debug: () => {}, info: () => {}, warn, error, fatal: () => {} }),
  },
}));

import { classifyProcessGone, registerProcessCrashLogging, type ProcessGoneSource } from './process-crash-logging';

describe('classifyProcessGone', () => {
  it('reports a crash as an error with the process details', () => {
    expect(classifyProcessGone({ kind: 'renderer', reason: 'crashed', exitCode: -1073741819 })).toEqual({
      level: 'error',
      message: 'renderer process exited: crashed (code -1073741819)',
      context: { processKind: 'renderer', processName: undefined, reason: 'crashed', exitCode: -1073741819 },
    });
  });

  it.each(['oom', 'launch-failed', 'integrity-failure', 'abnormal-exit'])('treats %s as an error', (reason) => {
    expect(classifyProcessGone({ kind: 'GPU', reason, exitCode: 1 })?.level).toBe('error');
  });

  it('names a utility worker in the message', () => {
    const r = classifyProcessGone({ kind: 'Utility', reason: 'abnormal-exit', exitCode: 1, name: 'vidtsx-library-search' });
    expect(r?.message).toBe("Utility process 'vidtsx-library-search' exited: abnormal-exit (code 1)");
  });

  it('ignores a clean exit', () => {
    expect(classifyProcessGone({ kind: 'Utility', reason: 'clean-exit', exitCode: 0 })).toBeNull();
  });

  it('keeps a worker the app stopped, and an unknown reason, at warning level', () => {
    expect(classifyProcessGone({ kind: 'Utility', reason: 'killed', exitCode: 1 })?.level).toBe('warn');
    expect(classifyProcessGone({ kind: 'Utility', reason: 'some-future-reason', exitCode: 2 })?.level).toBe('warn');
  });
});

describe('registerProcessCrashLogging', () => {
  let source: EventEmitter;
  beforeEach(() => {
    error.mockReset();
    warn.mockReset();
    source = new EventEmitter();
    registerProcessCrashLogging(source as unknown as ProcessGoneSource);
  });

  it('logs a crashed renderer as an error', () => {
    source.emit('render-process-gone', {}, {}, { reason: 'crashed', exitCode: 5 });
    expect(error).toHaveBeenCalledWith('renderer process exited: crashed (code 5)', undefined, expect.objectContaining({ reason: 'crashed' }));
    expect(warn).not.toHaveBeenCalled();
  });

  it('logs a killed utility worker as a warning, under its service name', () => {
    source.emit('child-process-gone', {}, { type: 'Utility', reason: 'killed', exitCode: 1, serviceName: 'vidtsx-analysis', name: 'Node Utility Process' });
    expect(warn).toHaveBeenCalledWith("Utility process 'vidtsx-analysis' exited: killed (code 1)", expect.any(Object));
    expect(error).not.toHaveBeenCalled();
  });

  it('logs nothing for a clean exit', () => {
    source.emit('child-process-gone', {}, { type: 'GPU', reason: 'clean-exit', exitCode: 0 });
    expect(error).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('never throws when the event carries no details', () => {
    expect(() => source.emit('render-process-gone', {}, {}, undefined)).not.toThrow();
    expect(() => source.emit('child-process-gone', {}, undefined)).not.toThrow();
    expect(error).not.toHaveBeenCalled();
  });
});
