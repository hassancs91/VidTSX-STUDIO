// Refuses own-command lines that load code the folder does not hold (T129):
// package runners that fetch and run a package (npx, npm exec, pnpm dlx,
// bun x, ...), and options that load a file (Remotion's --config, node's
// -r / --require / --import / --loader) when that file lies outside the
// command's folder. An approval binds the exact command (command-identity),
// but a file named from outside the folder (for example a door upload) could
// be swapped under the same words. Pure: returns an error message or null.

import path from 'path';

const RUNNER_PROGRAMS = ['npx', 'pnpx', 'bunx', 'uvx', 'pipx'];
/** Launcher scripts (as node's script) that run anything they are given. */
const RUNNER_SCRIPTS = ['npx-cli.js', 'pnpx.cjs', 'pnpx.js'];
/** Package-manager scripts or programs, and their subcommands that fetch or run other code. */
const MANAGERS: Record<string, readonly string[]> = {
  'npm-cli.js': ['exec', 'x', 'explore', 'create', 'init', 'innit'],
  'pnpm.cjs': ['exec', 'dlx', 'create'],
  'pnpm.js': ['exec', 'dlx', 'create'],
  'yarn.js': ['exec', 'dlx', 'create'],
  'yarn.cjs': ['exec', 'dlx', 'create'],
  npm: ['exec', 'x', 'explore', 'create', 'init', 'innit'],
  pnpm: ['exec', 'dlx', 'create'],
  yarn: ['exec', 'dlx', 'create'],
  bun: ['x', 'create'],
  uv: ['tool'],
};
/** Options whose value names a file of code that gets loaded. */
const LOADING_OPTIONS = ['--config', '-r', '--require', '--import', '--loader', '--experimental-loader', '--preload'];

const baseName = (p: string) => path.win32.basename(p).toLowerCase().replace(/\.(exe|com)$/, '');

const runnerError = (what: string) =>
  `"${what}" fetches or runs other code, so it cannot be sent as a command. Run the project's own script or the tool's file directly (for example "node node_modules/@remotion/cli/remotion-cli.js render ...").`;
const outsideError = (option: string, value: string) =>
  `"${option} ${value}" loads code from outside the command's folder, so it cannot be sent as a command. Keep that file inside the folder.`;

/** A module specifier such as `dotenv/config` is looked up in the folder's packages; a path must stay inside the folder. */
function insideFolder(folder: string, value: string, platform: NodeJS.Platform): boolean {
  const p = platform === 'win32' ? path.win32 : path.posix;
  const isPath = value.startsWith('.') || p.isAbsolute(value) || /^[a-z]:/i.test(value) || value.includes('\\') || /^file:/i.test(value);
  if (!isPath) return !value.split('/').includes('..');
  const file = p.resolve(folder, value.replace(/^file:\/*/i, platform === 'win32' ? '' : '/'));
  const rel = p.relative(folder, file);
  return rel !== '' && !rel.startsWith('..') && !p.isAbsolute(rel);
}

export function codeLoadingError(folder: string, programFile: string, args: readonly string[], platform: NodeJS.Platform = process.platform): string | null {
  const program = baseName(programFile);
  if (RUNNER_PROGRAMS.includes(program)) return runnerError(program);
  const words = args.map((a) => a.toLowerCase());
  // The first word that names a manager (the program itself, or a script node runs), then its subcommand.
  const managerAt = MANAGERS[program] ? -1 : words.findIndex((w) => !w.startsWith('-') && ((/\.c?js$/.test(w) && MANAGERS[path.win32.basename(w)] !== undefined) || RUNNER_SCRIPTS.includes(path.win32.basename(w))));
  const managerName = managerAt === -1 ? program : path.win32.basename(words[managerAt]);
  if (RUNNER_SCRIPTS.includes(managerName)) return runnerError(managerName);
  const subs = MANAGERS[managerName];
  if (subs && (MANAGERS[program] || managerAt >= 0)) {
    const sub = words.slice(managerAt + 1).find((w) => !w.startsWith('-'));
    if (sub !== undefined && subs.includes(sub)) return runnerError(`${managerName.replace(/\.(c?js)$/, '')} ${sub}`);
  }
  for (let i = 0; i < args.length; i++) {
    const [flag, inlineValue] = args[i].includes('=') ? [args[i].slice(0, args[i].indexOf('=')), args[i].slice(args[i].indexOf('=') + 1)] : [args[i], undefined];
    if (!LOADING_OPTIONS.includes(flag)) continue;
    const value = inlineValue ?? args[i + 1];
    if (value === undefined) continue;
    if (!insideFolder(folder, value, platform)) return outsideError(flag, value);
  }
  return null;
}
