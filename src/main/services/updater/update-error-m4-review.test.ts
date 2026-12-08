// Review T27 (worker 41): expected failures for fix task T118. An update
// failure the message table does not know is shown to the user as the raw
// error text (paths, error codes), through the new install path (T26) too.

import { describe, it, expect, vi } from 'vitest';
import { toUserMessage } from './update-error-text';
import { runInstall } from './update-install';

const RAW = 'spawn C:\\Users\\someone\\AppData\\Local\\vidtsx-studio-updater\\pending\\VidTSX-Studio-Setup-9.9.9.exe ENOENT';

describe('update failures in plain words (T118)', () => {
  it.fails('an unknown failure never shows its raw text', () => {
    const shown = toUserMessage(new Error(RAW));
    expect(shown).not.toContain('C:\\Users');
    expect(shown).not.toContain('ENOENT');
  });

  it.fails('a failed "Restart & install" answers the screen in plain words', async () => {
    const log = { info: vi.fn(), error: vi.fn() };
    const res = await runInstall(
      {
        status: () => 'downloaded',
        blockers: async () => [],
        setBlockers: vi.fn(),
        setInstalling: vi.fn(),
        shutdown: async () => {},
        quitAndInstall: () => {
          throw new Error(RAW);
        },
        toUserMessage,
        log,
      },
      { force: false },
    );
    expect(res.success).toBe(false);
    expect(res.error ?? '').not.toContain('ENOENT');
  });
});
