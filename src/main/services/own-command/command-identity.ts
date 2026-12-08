// What makes two own-command jobs "the same command" for an approval (PLAN
// step 6, D9, tightened by T128/T129): the same program file, in the same
// folder, with the same whole argument list. The only normalisation is the
// script: when the script position is known for certain, the script word is
// compared as a resolved path (so `./scripts/x.mjs` and `scripts\x.mjs` are
// one script). Every other argument must match exactly; any difference asks
// again. Pure: paths compare without case on Windows.

import path from 'path';

export interface CommandIdentity {
  /** The real folder it runs in. */
  folder: string;
  /** The resolved program file. */
  program: string;
  /** Arguments up to and including the script (null when the script position is not known for certain). */
  lead: string[] | null;
  /** The script, resolved against the folder (null when `lead` is null). */
  script: string | null;
  /** The whole argument list; an approval binds all of it. */
  args: string[];
}

/** Options that take the next argument as their value, per program. */
const VALUE_FLAGS: Record<string, readonly string[]> = {
  node: ['-r', '--require', '--import', '--loader', '--experimental-loader', '-C', '--conditions', '--title', '--env-file', '--disable-warning', '--unhandled-rejections', '--stack-size', '--max-old-space-size', '--input-type'],
  python: ['-W', '-X', '-Q'],
  deno: ['--config', '-c', '--import-map', '--lock', '--cert', '--location', '--seed', '--v8-flags', '--env-file', '--allow-read', '--allow-write', '--allow-net', '--allow-env', '--allow-run', '--allow-ffi', '--allow-sys'],
  bun: ['--cwd', '--preload', '-r', '--config', '-c', '--env-file', '--tsconfig-override'],
};

/** Options known to take no value: anything else before the script leaves its position uncertain. */
const PLAIN_FLAGS: Record<string, readonly string[]> = {
  node: ['--no-warnings', '--no-deprecation', '--enable-source-maps', '--trace-warnings', '--trace-uncaught', '--trace-deprecation', '--expose-gc', '--preserve-symlinks', '--experimental-vm-modules', '--experimental-strip-types', '--experimental-transform-types', '--abort-on-uncaught-exception', '--inspect', '--inspect-brk', '--no-experimental-fetch'],
  python: ['-u', '-B', '-O', '-OO', '-s', '-S', '-E', '-I', '-v', '-q', '-b', '-bb', '-d', '-P'],
  bash: ['-e', '-u', '-x', '-v', '-o', '--norc', '--noprofile', '-l', '--login'],
  deno: ['-A', '--allow-all', '-q', '--quiet', '--no-check', '--unstable', '--watch', '--no-prompt', '--reload', '-r'],
  bun: ['--bun', '--smol', '--hot', '--watch', '--silent', '--no-install'],
};

/** Options that mean "code follows inline" (or read code from stdin). */
const INLINE_FLAGS: Record<string, readonly string[]> = {
  node: ['-e', '--eval', '-p', '--print', '-i', '--interactive', '-'],
  python: ['-c', '-m', '-'],
  bash: ['-c', '-s', '-i', '-'],
  deno: ['eval', 'repl'],
  bun: ['-e', '--eval', '-p', '--print'],
};

/** Subcommand runners: the subcommand is part of the lead, the file after it is the script. */
const SUBCOMMAND_RUN: Record<string, readonly string[]> = {
  deno: ['run'],
  bun: ['run'],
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

/** Index of the script argument, or null when the command carries code inline, names no script, or its script position is not known for certain. */
export function scriptIndex(family: string, args: readonly string[]): number | null {
  if (family === 'cmd' || family === 'other') return null; // a shell line, or a program whose words we cannot read: exact.
  if (family === 'powershell') {
    // Only `-File <script>` runs a file; every other form is inline code.
    const i = args.findIndex((a) => /^[-/](f|file)$/i.test(a));
    return i >= 0 && i + 1 < args.length && args.slice(0, i).every((a) => a.startsWith('-')) ? i + 1 : null;
  }
  const inline = INLINE_FLAGS[family] ?? [];
  const valued = VALUE_FLAGS[family] ?? [];
  const plain = PLAIN_FLAGS[family] ?? [];
  const runners = SUBCOMMAND_RUN[family];
  let start = 0;
  if (runners) {
    // deno / bun: only `<runner> run <file>` names a file for certain.
    if (!runners.includes(args[0] ?? '')) return null;
    start = 1;
  }
  for (let i = start; i < args.length; i++) {
    const a = args[i];
    const flag = a.split('=')[0];
    if (inline.includes(a) || inline.includes(flag) || (family === 'python' && /^-[A-Za-z]*c/.test(a))) return null;
    if (a.startsWith('-')) {
      if (a.includes('=') || plain.includes(a)) continue;
      if (valued.includes(a)) {
        i++;
        continue;
      }
      return null; // an option whose arity is unknown: the next word may be its value.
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

/** Does a new command match an approved one? Same folder, program and every argument. */
export function sameCommand(approved: CommandIdentity, asked: CommandIdentity, platform: NodeJS.Platform = process.platform): boolean {
  if (fold(approved.folder, platform) !== fold(asked.folder, platform)) return false;
  if (fold(approved.program, platform) !== fold(asked.program, platform)) return false;
  if (approved.args.length !== asked.args.length) return false;
  const aAt = approved.lead === null ? -1 : approved.lead.length - 1;
  const bAt = asked.lead === null ? -1 : asked.lead.length - 1;
  if (aAt !== bAt) return false;
  if (aAt >= 0) {
    // The script word as written may differ; the file it names may not.
    if (approved.script === null || asked.script === null || fold(approved.script, platform) !== fold(asked.script, platform)) return false;
  }
  return approved.args.every((v, i) => i === aAt || v === asked.args[i]);
}
