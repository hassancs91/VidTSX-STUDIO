import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SDCLI_MARKER_FILE, SDCLI_RELEASE_TAG, serializeSdCliMarker } from './sdcli-builds';

const h = vi.hoisted(() => ({
  files: new Map<string, string>(),
  norm: (p: string): string => p.replace(/\\/g, '/'),
}));

vi.mock('electron', () => ({ app: { getPath: () => 'C:/ud' } }));
vi.mock('fs', () => {
  const api = {
    existsSync: (p: string): boolean => h.files.has(h.norm(p)),
    readFileSync: (p: string): string => {
      const text = h.files.get(h.norm(p));
      if (text === undefined) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return text;
    },
  };
  return { default: api, ...api };
});
vi.mock('../utils/paths', () => ({ getBinariesDir: () => 'C:/app/resources/binaries' }));

import { getSdCliBinaryPath, getSdCliEngineState, isSdCliInstalled, readSdCliMarker } from './sdimage-models';

const EXE = process.platform === 'win32' ? 'sd-cli.exe' : 'sd-cli';
const USER_EXE = `C:/ud/sd-cli/${EXE}`;
const DROP_IN_EXE = `C:/app/resources/binaries/${EXE}`;
const MARKER = `C:/ud/sd-cli/${SDCLI_MARKER_FILE}`;

beforeEach(() => {
  h.files.clear();
});

describe('sd-cli on disk', () => {
  it('nothing on disk: missing, not installed, the path points at the drop-in folder', () => {
    expect(getSdCliEngineState()).toBe('missing');
    expect(isSdCliInstalled()).toBe(false);
    expect(h.norm(getSdCliBinaryPath())).toBe(DROP_IN_EXE);
    expect(readSdCliMarker()).toBeNull();
  });

  it('the dev drop-in alone counts as installed and is never outdated', () => {
    h.files.set(DROP_IN_EXE, '');
    expect(getSdCliEngineState()).toBe('missing');
    expect(isSdCliInstalled()).toBe(true);
    expect(h.norm(getSdCliBinaryPath())).toBe(DROP_IN_EXE);
  });

  it('an in-app engine with the marker of the pinned release is current', () => {
    h.files.set(USER_EXE, '');
    h.files.set(MARKER, serializeSdCliMarker('cuda12'));
    expect(getSdCliEngineState()).toBe('current');
    expect(isSdCliInstalled()).toBe(true);
    expect(h.norm(getSdCliBinaryPath())).toBe(USER_EXE);
    expect(readSdCliMarker()).toEqual({ releaseTag: SDCLI_RELEASE_TAG, build: 'cuda12' });
  });

  it('an in-app engine with no marker (the 1.1.1 engine) is outdated and not installed', () => {
    h.files.set(USER_EXE, '');
    expect(getSdCliEngineState()).toBe('outdated');
    expect(isSdCliInstalled()).toBe(false);
  });

  it('an outdated in-app engine is not rescued by a drop-in: the in-app folder wins', () => {
    h.files.set(USER_EXE, '');
    h.files.set(DROP_IN_EXE, '');
    expect(isSdCliInstalled()).toBe(false);
    expect(h.norm(getSdCliBinaryPath())).toBe(USER_EXE);
  });

  it('a marker of another release, or one that is not ours, is outdated', () => {
    h.files.set(USER_EXE, '');
    h.files.set(MARKER, JSON.stringify({ releaseTag: 'master-0000-old', build: 'vulkan' }));
    expect(getSdCliEngineState()).toBe('outdated');
    h.files.set(MARKER, 'not json');
    expect(getSdCliEngineState()).toBe('outdated');
    expect(readSdCliMarker()).toBeNull();
  });

  it('a marker with no exe next to it (an install that was removed half way) is missing', () => {
    h.files.set(MARKER, serializeSdCliMarker('vulkan'));
    expect(getSdCliEngineState()).toBe('missing');
    expect(isSdCliInstalled()).toBe(false);
  });
});
