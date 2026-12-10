// Finds the program file a command names (T36), the way Windows would for a
// program started without a shell: a bare name is looked up in the folders
// on PATH as name.exe / name.com; a path is read against the command's
// folder. Batch files and scripts (.cmd, .bat, .ps1, ...) are refused: they
// only run through a shell, which would read && | ; as commands.

import fs from 'fs/promises';
import path from 'path';

export type ProgramCheck = { ok: true; file: string } | { ok: false; error: string };

const RUNNABLE_WIN = ['.exe', '.com'];

export interface ProgramFs {
  isFile(p: string): Promise<boolean>;
}

export const realProgramFs: ProgramFs = {
  isFile: async (p) => {
    try {
      return (await fs.stat(p)).isFile();
    } catch {
      return false;
    }
  },
};

const needsShell = (program: string) =>
  `"${program}" needs a shell to run (a batch file or script), and commands never run through one. Name the program it starts instead, for example "node node_modules/@remotion/cli/remotion-cli.js render ...".`;

export async function resolveProgram(
  program: string,
  folder: string,
  env: NodeJS.ProcessEnv,
  fsx: ProgramFs = realProgramFs,
  platform: NodeJS.Platform = process.platform,
): Promise<ProgramCheck> {
  const p = platform === 'win32' ? path.win32 : path.posix;
  const ext = p.extname(program).toLowerCase();
  if (platform === 'win32' && ext !== '' && !RUNNABLE_WIN.includes(ext)) return { ok: false, error: needsShell(program) };
  const exts = platform === 'win32' && ext === '' ? RUNNABLE_WIN : [''];
  const hasDir = /[\\/]/.test(program);
  const bases = hasDir ? [p.resolve(folder, program)] : pathFolders(env, platform).map((dir) => p.join(dir, program));
  for (const base of bases) {
    for (const e of exts) {
      if (await fsx.isFile(base + e)) return { ok: true, file: base + e };
    }
  }
  if (platform === 'win32' && ext === '') {
    // Only a batch file of that name exists (npx, npm, yarn on Windows).
    for (const base of bases) {
      for (const e of ['.cmd', '.bat']) if (await fsx.isFile(base + e)) return { ok: false, error: needsShell(program) };
    }
  }
  return { ok: false, error: hasDir ? `There is no program at "${program}".` : `"${program}" was not found on this computer's PATH.` };
}

function pathFolders(env: NodeJS.ProcessEnv, platform: NodeJS.Platform): string[] {
  const key = Object.keys(env).find((k) => (platform === 'win32' ? k.toUpperCase() === 'PATH' : k === 'PATH'));
  const raw = key ? env[key] ?? '' : '';
  return raw
    .split(platform === 'win32' ? ';' : ':')
    .map((d) => d.trim().replace(/^"(.*)"$/, '$1'))
    .filter((d) => d !== '' && (platform === 'win32' ? path.win32 : path.posix).isAbsolute(d));
}
