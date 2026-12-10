import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { BUNDLED_CLAUDE_EXE_SEGMENTS } from '../../engine/providers/claude-bundled-path';
import { logEngine } from '../../logging/log-engine';

const log = logEngine.createLogger('ClaudeSignIn');

/**
 * Bug C1 (GPU e2e): the app only runs its OWN copy of claude.exe, so a user
 * signs in with that copy. Started by hand, it is an ordinary interactive
 * Claude Code: ~30 min later it auto-updated itself and renamed the app's exe
 * to `claude.exe.old.<n>`, and every Claude-subscription feature broke.
 *
 * Both variables are read by the bundled CLI (2.1.286, `ybe()` in claude.exe):
 * DISABLE_AUTOUPDATER turns the background updater off; DISABLE_UPDATES also
 * refuses `claude update` / `/upgrade` typed in that window.
 */
export const CLAUDE_NO_UPDATE_ENV = {
  DISABLE_AUTOUPDATER: '1',
  DISABLE_UPDATES: '1',
} as const;

/** `claude auth login` = Claude Code's own sign-in (browser), then exits. */
export const CLAUDE_SIGN_IN_ARGS = ['auth', 'login'] as const;

const WINDOW_TITLE = 'Claude sign-in (VidTSX)';

export interface ClaudeExeLocation {
  platform: NodeJS.Platform;
  packaged: boolean;
  /** `process.resourcesPath` (packaged) */
  resourcesPath: string;
  /** `app.getAppPath()` (dev: the repo root that holds node_modules) */
  appPath: string;
}

/** The exe the app runs (claude-provider.ts), or null where none ships. */
export function resolveBundledClaudeExe(loc: ClaudeExeLocation): string | null {
  if (loc.platform !== 'win32') return null;
  const root = loc.packaged ? path.join(loc.resourcesPath, 'app.asar.unpacked') : loc.appPath;
  return path.join(root, ...BUNDLED_CLAUDE_EXE_SEGMENTS);
}

export interface ClaudeSignInLaunch {
  command: string;
  args: string[];
  env: NodeJS.ProcessEnv;
}

/**
 * A new console window (`start`) that runs the bundled exe with updates off
 * and stays open (`cmd /k`) so the user can read the result. The command line
 * is passed verbatim: `cmd /s /c "<line>"` strips the outer quotes, and
 * `cmd /k ""<exe>" a b"` strips the outer pair again, leaving `"<exe>" a b`.
 */
export function buildClaudeSignInLaunch(
  exePath: string,
  baseEnv: NodeJS.ProcessEnv,
  cliArgs: readonly string[] = CLAUDE_SIGN_IN_ARGS,
): ClaudeSignInLaunch {
  if (!path.isAbsolute(exePath)) throw new Error(`Claude Code path is not absolute: ${exePath}`);
  // cmd expands %VAR% even inside quotes, and a quote would end the argument.
  if (/["%]/.test(exePath)) throw new Error(`Claude Code path has characters cmd cannot quote: ${exePath}`);
  for (const arg of cliArgs) {
    if (!/^[A-Za-z0-9_./:=-]+$/.test(arg)) throw new Error(`Unsafe sign-in argument: ${arg}`);
  }
  const inner = `""${exePath}" ${cliArgs.join(' ')}"`;
  const line = `"start "${WINDOW_TITLE}" cmd.exe /d /k ${inner}"`;
  const env: NodeJS.ProcessEnv = { ...baseEnv, ...CLAUDE_NO_UPDATE_ENV };
  // Started from a Claude Code session (dev), the CLI would think it is nested.
  delete env.CLAUDECODE;
  return { command: 'cmd.exe', args: ['/d', '/s', '/c', line], env };
}

export type ClaudeSignInResult = { success: true } | { success: false; error: string };

/** Open the sign-in window. Never waits for the sign-in itself. */
export async function launchClaudeSignIn(loc: ClaudeExeLocation): Promise<ClaudeSignInResult> {
  const exePath = resolveBundledClaudeExe(loc);
  if (!exePath) {
    return { success: false, error: 'In-app sign-in is Windows-only for now. Run `claude auth login` in a terminal.' };
  }
  if (!fs.existsSync(exePath)) {
    log.warn('Bundled Claude Code is missing', { exePath });
    return {
      success: false,
      error: 'The Claude Code program that ships with VidTSX is missing. Reinstall VidTSX, then sign in again.',
    };
  }
  const launch = buildClaudeSignInLaunch(exePath, process.env);
  log.info('Opening Claude sign-in window (updates off)', { exePath });
  return await new Promise<ClaudeSignInResult>((resolve) => {
    const child = spawn(launch.command, launch.args, {
      env: launch.env,
      windowsVerbatimArguments: true,
      stdio: 'ignore',
    });
    child.once('error', (err) => resolve({ success: false, error: `Could not open the sign-in window: ${err.message}` }));
    child.once('spawn', () => {
      child.unref();
      resolve({ success: true });
    });
  });
}
