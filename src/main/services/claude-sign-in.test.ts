import path from 'path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ info: vi.fn(), warn: vi.fn(), debug: vi.fn(), error: vi.fn() }) },
}));

import {
  buildClaudeSignInLaunch,
  CLAUDE_NO_UPDATE_ENV,
  launchClaudeSignIn,
  resolveBundledClaudeExe,
} from './claude-sign-in';

const EXE = 'C:\\Users\\a b\\AppData\\Local\\Programs\\VidTSX Studio\\resources\\app.asar.unpacked\\node_modules\\@anthropic-ai\\claude-agent-sdk-win32-x64\\claude.exe';

describe('resolveBundledClaudeExe (C1: sign in with the copy the app runs)', () => {
  it('packaged: the unpacked SDK exe under resources', () => {
    const exe = resolveBundledClaudeExe({ platform: 'win32', packaged: true, resourcesPath: 'C:\\App\\resources', appPath: 'C:\\App\\resources\\app.asar' });
    expect(exe).toBe(path.join('C:\\App\\resources', 'app.asar.unpacked', 'node_modules', '@anthropic-ai', 'claude-agent-sdk-win32-x64', 'claude.exe'));
  });

  it('dev: the repo node_modules copy', () => {
    const exe = resolveBundledClaudeExe({ platform: 'win32', packaged: false, resourcesPath: 'x', appPath: 'D:\\repo' });
    expect(exe).toBe(path.join('D:\\repo', 'node_modules', '@anthropic-ai', 'claude-agent-sdk-win32-x64', 'claude.exe'));
  });

  it('no bundled exe off Windows', () => {
    expect(resolveBundledClaudeExe({ platform: 'darwin', packaged: true, resourcesPath: '/r', appPath: '/a' })).toBeNull();
  });
});

describe('buildClaudeSignInLaunch (C1: the sign-in window cannot update the exe)', () => {
  it('turns both Claude Code update switches on and keeps the inherited env', () => {
    const launch = buildClaudeSignInLaunch(EXE, { PATH: 'C:\\Windows', USERPROFILE: 'C:\\Users\\a b' });
    expect(launch.env.DISABLE_AUTOUPDATER).toBe('1');
    expect(launch.env.DISABLE_UPDATES).toBe('1');
    expect(launch.env.PATH).toBe('C:\\Windows');
    expect(launch.env.USERPROFILE).toBe('C:\\Users\\a b');
    expect(CLAUDE_NO_UPDATE_ENV).toEqual({ DISABLE_AUTOUPDATER: '1', DISABLE_UPDATES: '1' });
  });

  it('an inherited DISABLE_AUTOUPDATER=0 cannot switch updates back on', () => {
    const launch = buildClaudeSignInLaunch(EXE, { DISABLE_AUTOUPDATER: '0', DISABLE_UPDATES: '' });
    expect(launch.env.DISABLE_AUTOUPDATER).toBe('1');
    expect(launch.env.DISABLE_UPDATES).toBe('1');
  });

  it('drops CLAUDECODE so a dev launch from a Claude Code session is not treated as nested', () => {
    expect(buildClaudeSignInLaunch(EXE, { CLAUDECODE: '1' }).env.CLAUDECODE).toBeUndefined();
  });

  it('opens a kept-open console that runs `"<exe>" auth login`, quoted for spaces', () => {
    const launch = buildClaudeSignInLaunch(EXE, {});
    expect(launch.command).toBe('cmd.exe');
    expect(launch.args).toEqual([
      '/d', '/s', '/c',
      `"start "Claude sign-in (VidTSX)" cmd.exe /d /k ""${EXE}" auth login""`,
    ]);
  });

  it('refuses paths and args cmd could misread', () => {
    expect(() => buildClaudeSignInLaunch('claude.exe', {})).toThrow(/not absolute/);
    expect(() => buildClaudeSignInLaunch('C:\\%TEMP%\\claude.exe', {})).toThrow(/cannot quote/);
    expect(() => buildClaudeSignInLaunch(EXE, {}, ['auth', 'login & calc'])).toThrow(/Unsafe/);
  });
});

describe('launchClaudeSignIn', () => {
  it('says to reinstall VidTSX when the bundled exe is gone (not "npm install claude-code")', async () => {
    const res = await launchClaudeSignIn({ platform: 'win32', packaged: true, resourcesPath: 'Z:\\no\\such\\dir', appPath: 'Z:\\no' });
    expect(res).toEqual({ success: false, error: expect.stringMatching(/Reinstall VidTSX/) });
  });

  it('off Windows it points at the terminal sign-in', async () => {
    const res = await launchClaudeSignIn({ platform: 'linux', packaged: true, resourcesPath: '/r', appPath: '/a' });
    expect(res).toEqual({ success: false, error: expect.stringMatching(/claude auth login/) });
  });
});
