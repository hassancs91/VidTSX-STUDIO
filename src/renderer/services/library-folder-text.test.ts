import { describe, expect, it } from 'vitest';
import type { LibraryFolderCheck, LibraryFolderState, LibrarySwitchState } from '@shared/types/library-folder';
import { adviceFor, changeText, missingText, progressPercent, sizeText } from './library-folder-text';

const check = (extra: Partial<LibraryFolderCheck>): LibraryFolderCheck => ({ path: 'D:\\Library', kind: 'empty', ...extra });
const labels = (c: LibraryFolderCheck, toDefault = false) => adviceFor(c, toDefault).choices.map((x) => x.label);
const change = (extra: Partial<LibrarySwitchState>): LibrarySwitchState => ({
  mode: 'copy', to: 'D:\\Library', status: 'copying', filesDone: 1, filesTotal: 4, bytesDone: 1024, bytesTotal: 4096, ...extra,
});

describe('adviceFor', () => {
  it('says what a copy does before it starts', () => {
    const advice = adviceFor(check({ copy: { files: 1412, bytes: 3.1 * 1024 ** 3, links: 0 } }), false);
    expect(advice.lines).toEqual([
      'Your library will be copied to D:\\Library. 1,412 files, 3.1 GB.',
      'The old folder stays as it is. Keep it until you have checked the new one.',
    ]);
    expect(advice.choices.find((c) => c.main)).toMatchObject({ label: 'Copy my library here', action: 'copy' });
  });

  it('offers a copy for an empty folder only', () => {
    expect(labels(check({ kind: 'missing' }))).toEqual(['Create folder']);
    expect(labels(check({ kind: 'library' }))).toEqual(['Use this library']);
    expect(labels(check({ kind: 'other' }))).toEqual(['Use this folder as it is']);
    expect(labels(check({}))).toEqual(['Start with an empty library']);
  });

  it('shows the reason in place of a choice that cannot work', () => {
    expect(adviceFor(check({ kind: 'other', problem: 'No.' }), false)).toEqual({ lines: [], problem: 'No.', choices: [] });
    const full = adviceFor(check({ copy: { files: 1, bytes: 1, links: 0, problem: 'No space.' } }), false);
    expect(full.problem).toBe('No space.');
    expect(full.choices.map((c) => c.action)).toEqual(['use']);
  });

  it('names links that are left out', () => {
    expect(adviceFor(check({ copy: { files: 1, bytes: 1, links: 1 } }), false).lines.at(-1)).toBe("1 link to other places won't be copied.");
  });

  it('warns that the default folder lacks the newer files', () => {
    expect(adviceFor(check({ kind: 'library' }), true).lines).toContain('Files you added since the switch are not in it.');
  });
});

describe('the state in words', () => {
  it('describes each stage', () => {
    expect(changeText(change({}))).toBe('Copying to D:\\Library. 1 of 4 files, 1.0 KB of 4.0 KB.');
    expect(changeText(change({ filesTotal: 0 }))).toContain('Looking at the files.');
    expect(changeText(change({ status: 'stopped', error: 'The drive is full.' }))).toBe('The copy to D:\\Library stopped. The drive is full.');
    expect(changeText(change({ status: 'ready' }))).toContain('when it restarts');
  });

  it('counts progress, also for a library of empty files', () => {
    expect(progressPercent(change({}))).toBe(25);
    expect(progressPercent(change({ bytesTotal: 0 }))).toBe(25);
    expect(progressPercent(change({ bytesTotal: 0, filesTotal: 0 }))).toBe(0);
  });

  it('names the missing folder, and only then', () => {
    const state = { root: 'E:\\lib', missing: true } as LibraryFolderState;
    expect(missingText(state)?.detail).toContain('E:\\lib is not available');
    expect(missingText({ ...state, missing: false })).toBeNull();
    expect(missingText(null)).toBeNull();
  });

  it('writes sizes', () => {
    expect([0, 1023, 1536, 200 * 1024 ** 2].map(sizeText)).toEqual(['0 B', '1023 B', '1.5 KB', '200 MB']);
  });
});
