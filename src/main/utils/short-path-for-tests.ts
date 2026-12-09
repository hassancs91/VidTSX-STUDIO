// Tests only (T146): the 8.3 short spelling of an existing Windows path, such as
// C:\Users\RUNNER~1 for C:\Users\runneradmin (GitHub's Windows runner gives
// os.tmpdir() in that form). Null off Windows, or when the volume makes no
// short names, so a test can skip instead of passing for the wrong reason.

import { spawnSync } from 'child_process';

export function shortPathOf(longPath: string): string | null {
  if (process.platform !== 'win32') return null;
  const run = spawnSync('cmd.exe', ['/d', '/s', '/c', `"for %I in ("${longPath}") do @echo %~sI"`], {
    encoding: 'utf8',
    windowsVerbatimArguments: true,
  });
  if (run.status !== 0 || typeof run.stdout !== 'string') return null;
  const out = run.stdout.trim();
  return out && out.toLowerCase() !== longPath.toLowerCase() ? out : null;
}
