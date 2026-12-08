// What makes two own-command jobs "the same command" for an approval (PLAN
// step 6, D9): the same program file and the same script file in the same
// folder; arguments after the script may change. Everything before the
// script (interpreter options such as `node -r x`) must match exactly. A
// command that carries code inline (`node -e`, `python -c`, `powershell
// -Command`, `cmd /c`, `bash -c`) or names no script must match exactly as a
// whole. Pure: paths compare without case on Windows.

import path from 'path';

export interface CommandIdentity {
  /** The real folder it runs in. */
  folder: string;
  /** The resolved program file. */
  program: string;
  /** Arguments up to and including the script; the rest may change. Null = the whole list must match. */
  lead: string[] | null;
  /** The script, resolved against the folder (null when the whole list must match). */
  script: string | null;
  /** The whole argument list (compared when `lead` is null). */
  args: string[];
}

/** Options that take the next argument as their value, per program. */
const VALUE_FLAGS: Record<string, readonly string[]> = {
  node: ['-r', '--require', '--import', '--loader', '--experimental-loader', '-C', '--conditions', '--title', '--env-file'],
  python: ['-W', '-X', '-Q'],
};

/** Options that mean "code follows inline" (or read code from stdin). */
const INLINE_FLAGS: Record<string, readonly string[]> = {
  node: ['-e', '--eval', '-p', '--print', '-i', '--interactive', '-'],
  python: ['-c', '-m', '-'],
  bash: ['-c', '-s', '-i', '-'],
  deno: ['eval', 'repl'],
  bun: ['-e', '--eval', '-p', '--print'],
};

const FAMILY: Record<string, string> = {
  node: 'node', nodejs: 'node', python: 'python', python3: 'python', py: 'python', pythonw: 'python',
  bash: 'bash', sh: 'bash', zsh: 'bash', dash: 'bash', 'git-bash': 'bash',
  powershell: 'powershell', pwsh: 'powershell', cmd: 'cmd', deno: 'deno', bun: 'bun',
};

export function programFamily(programFile: string): string {
  const base = path.win32.basename(programFile).toLowerCase().replace(/\.(exe|com)$/, '');
  return FAMILY[base] ?? FAMILY[base.replace(/[\d.]+$/, '')] ?? 'other';
}

/** Index of the script argument, or null when the command carries code inline / names no script. */
export function scriptIndex(family: string, args: readonly string[]): number | null {
  if (family === 'cmd') return null; // cmd /c is a shell line: always exact.
  if (family === 'powershell') {
    // Only `-File <script>` runs a file; every other form is inline code.
    const i = args.findIndex((a) => /^[-/](f|file)$/i.test(a));
    return i >= 0 && i + 1 < args.length && args.slice(0, i).every((a) => a.startsWith('-')) ? i + 1 : null;
  }
  const inline = INLINE_FLAGS[family] ?? ['-e', '--eval', '-c', '-p', '--print', 'eval', '-'];
  const valued = VALUE_FLAGS[family] ?? [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    const flag = a.split('=')[0];
    if (inline.includes(a) || inline.includes(flag) || (family === 'python' && /^-[A-Za-z]*c/.test(a))) return null;
    if (a.startsWith('-')) {
      if (valued.includes(a)) i++;
      continue;
    }
    return i;
  }
  return null;
}

export function commandIdentity(folder: string, programFile: string, args: readonly string[]): CommandIdentity {
  const at = scriptIndex(programFamily(programFile), args);
  if (at === null) return { folder, program: programFile, lead: null, script: null, args: [...args] };
  return {
    folder,
    program: programFile,
    lead: args.slice(0, at + 1),
    script: path.resolve(folder, args[at]),
    args: [...args],
  };
}

const fold = (s: string, platform: NodeJS.Platform) => (platform === 'win32' ? path.win32.normalize(s).toLowerCase() : path.posix.normalize(s));

/** Does a new command match an approved one? */
export function sameCommand(approved: CommandIdentity, asked: CommandIdentity, platform: NodeJS.Platform = process.platform): boolean {
  if (fold(approved.folder, platform) !== fold(asked.folder, platform)) return false;
  if (fold(approved.program, platform) !== fold(asked.program, platform)) return false;
  if (approved.lead === null || asked.lead === null) {
    return approved.lead === null && asked.lead === null && sameList(approved.args, asked.args);
  }
  if (approved.script === null || asked.script === null || fold(approved.script, platform) !== fold(asked.script, platform)) return false;
  // The lead's last item is the script as written: compare it by its resolved path (above).
  return sameList(approved.lead.slice(0, -1), asked.lead.slice(0, -1));
}

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}
