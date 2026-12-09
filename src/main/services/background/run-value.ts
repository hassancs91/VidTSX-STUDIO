// Start with Windows read-back (T142), pure: find our value in `reg query`
// output for HKCU\...\Run and tell whether its command is this exe with our
// arguments. Electron's own read-back misses a working named entry on some
// Windows, so the value itself is the answer.

/** The key Windows reads at sign-in for the current user. */
export const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';

/** The data of value `name` in `reg query <key> /v <name>` output, or null when it is not there. */
export function parseRegQueryValue(output: string, name: string): string | null {
  for (const line of output.split(/\r?\n/)) {
    const m = /^\s+(.+?) {4}(REG_\w+) {4}(.*)$/.exec(line);
    if (m && m[1].toLowerCase() === name.toLowerCase() && /^REG_(EXPAND_)?SZ$/.test(m[2])) return m[3].trim();
  }
  return null;
}

const samePath = (a: string, b: string): boolean => a.replace(/\//g, '\\').toLowerCase() === b.replace(/\//g, '\\').toLowerCase();

/** Whether a Run command (`"C:\...\VidTSX Studio.exe" --vidtsx-autostart`) is `path` with exactly `args`. */
export function runCommandMatches(data: string, path: string, args: readonly string[]): boolean {
  const text = data.trim();
  let exe: string;
  let rest: string;
  if (text.startsWith('"')) {
    const end = text.indexOf('"', 1);
    if (end < 0) return false;
    exe = text.slice(1, end);
    rest = text.slice(end + 1);
  } else {
    const space = text.search(/\s/);
    exe = space < 0 ? text : text.slice(0, space);
    rest = space < 0 ? '' : text.slice(space);
  }
  const given = rest.trim() === '' ? [] : rest.trim().split(/\s+/);
  return samePath(exe, path) && given.length === args.length && given.every((a, i) => a === args[i]);
}
