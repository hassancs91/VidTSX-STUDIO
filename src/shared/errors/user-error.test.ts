import { describe, expect, it, vi } from 'vitest';
import {
  UserError,
  failWith,
  isUserError,
  rawErrorMessage,
  stripIpcErrorWrapper,
  toUserMessage,
} from './user-error';

class CustomUserFailure extends UserError {
  constructor(message: string) {
    super(message);
    this.name = 'CustomUserFailure';
  }
}

describe('src/shared/errors', () => {
  it('passes UserError and its subclasses straight through', () => {
    const direct = new UserError('Pick a shorter clip.');
    const sub = new CustomUserFailure('This package needs a newer version.');
    expect(isUserError(direct)).toBe(true);
    expect(isUserError(sub)).toBe(true);
    expect(isUserError(new Error('raw'))).toBe(false);
    expect(toUserMessage(direct, 'Fallback.')).toBe('Pick a shorter clip.');
    expect(toUserMessage(sub, 'Fallback.')).toBe('This package needs a newer version.');
  });

  it('maps common OS, network, and API causes to plain sentences', () => {
    const withCode = (code: string, msg = 'syscall failed') =>
      Object.assign(new Error(msg), { code });

    expect(toUserMessage(withCode('ENOTFOUND'), 'Fallback.')).toContain('internet connection');
    expect(toUserMessage(new Error('fetch failed'), 'Fallback.')).toContain('internet connection');
    expect(toUserMessage(withCode('ETIMEDOUT'), 'Fallback.')).toContain('timed out');
    expect(toUserMessage(withCode('ENOSPC'), 'Fallback.')).toContain('free disk space');
    expect(toUserMessage(withCode('EBUSY'), 'Fallback.')).toContain('in use by another program');
    expect(toUserMessage(withCode('EACCES'), 'Fallback.')).toContain('Permission denied');
    expect(toUserMessage(withCode('EPERM'), 'Fallback.')).toContain('Permission denied');
    expect(toUserMessage(withCode('ENOENT'), 'Fallback.')).toContain("couldn't be found");
    expect(toUserMessage(new Error('HTTP 401 Unauthorized'), 'Fallback.')).toContain('API key was refused');
    expect(toUserMessage(Object.assign(new Error('rejected'), { status: 401 }), 'Fallback.')).toContain('API key was refused');
    expect(toUserMessage(new Error('429 Too Many Requests'), 'Fallback.')).toContain('Too many requests');
    expect(toUserMessage(Object.assign(new Error('slow down'), { statusCode: 429 }), 'Fallback.')).toContain('Too many requests');
  });

  it('does not falsely match bare numbers 401 or 429 in unrelated errors', () => {
    expect(toUserMessage(new Error('ffprobe failed at frame 401'), 'Could not import media.')).toBe('Could not import media.');
    expect(toUserMessage(new Error('Unexpected JSON token at byte 429'), 'Could not read project.')).toBe('Could not read project.');
  });

  it('strips Electron IPC invoke wrapper before matching or returning details', () => {
    const wrapped = new Error(
      "Error invoking remote method 'studio:export:prepare': Error: ENOSPC: no space left on device, write",
    );
    expect(stripIpcErrorWrapper(wrapped.message)).toBe('ENOSPC: no space left on device, write');
    expect(toUserMessage(wrapped, 'Could not prepare the export.')).toContain('free disk space');

    const unknownWrapped = new Error(
      "Error invoking remote method 'studio:media:import': TypeError: Cannot read properties of null",
    );
    expect(toUserMessage(unknownWrapped, 'Could not import media.')).toBe('Could not import media.');
    expect(rawErrorMessage(unknownWrapped)).toBe('Cannot read properties of null');
  });

  it('falls back cleanly for unknown errors and never leaks raw stack/paths', () => {
    const err = new Error('SQLITE_CORRUPT: C:\\Users\\Hasan\\db.sqlite at line 42');
    expect(toUserMessage(err, 'Could not save the project.')).toBe('Could not save the project.');
    expect(toUserMessage(null, 'Could not save the project.')).toBe('Could not save the project.');
  });

  it('failWith logs the full error and returns the plain user message', () => {
    const log = { error: vi.fn() };
    const raw = new Error('ffprobe exited with code 1 at C:\\secret\\file.mov');
    const msg = failWith(log, raw, 'Could not import media.', { projectId: 'p1' });
    expect(msg).toBe('Could not import media.');
    expect(log.error).toHaveBeenCalledWith('Could not import media.', raw, { projectId: 'p1' });

    const known = new UserError('The timeline is empty.');
    expect(failWith(log, known, 'Could not prepare export.')).toBe('The timeline is empty.');
  });
});
