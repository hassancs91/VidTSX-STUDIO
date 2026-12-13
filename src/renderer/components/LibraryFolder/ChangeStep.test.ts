import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { LibrarySwitchState } from '@shared/types/library-folder';
import { ChangeStep } from './ChangeStep';

const api = { stop: async () => true, resume: async () => true, cancel: async () => true, error: null };
const html = (extra: Partial<LibrarySwitchState>) => renderToStaticMarkup(createElement(ChangeStep, {
  api, onClose: () => undefined,
  change: { mode: 'copy', to: 'D:\\Library', status: 'copying', filesDone: 1, filesTotal: 4, bytesDone: 1, bytesTotal: 4, ...extra },
}));

describe('ChangeStep', () => {
  it('shows progress with a way to stop or keep working', () => {
    const out = html({});
    expect(out).toContain('1 of 4 files');
    expect(out).toContain('You can keep working.');
    expect(out).toMatch(/Stop<.*Hide</);
  });

  it('gives the reason a copy stopped, and both ways on', () => {
    const out = html({ status: 'stopped', error: 'The drive is full. Free some space, then continue.' });
    expect(out).toContain('The Studio still uses the old folder.');
    expect(out).toContain('The drive is full.');
    expect(out).toMatch(/Remove the unfinished copy<.*Continue</);
  });

  it('says a library was copied only when it was', () => {
    expect(html({ status: 'ready' })).toContain('Your library is copied and checked.');
    const use = html({ status: 'ready', mode: 'use' });
    expect(use).not.toContain('copied');
    expect(use).toContain('Restart now');
  });
});
