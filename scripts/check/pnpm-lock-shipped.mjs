// Reads pnpm-lock.yaml (lockfile 9) far enough to answer one question: which
// package versions ship with the app, meaning everything reachable from the
// root's dependencies and optionalDependencies (never devDependencies).
// A line reader, not a YAML parser: the lockfile is machine-written and regular.

const unquote = (s) => s.replace(/^'(.*)'$/, '$1');

/** `name@1.2.3(peer@1)` → { name, version: '1.2.3' }. */
export function splitKey(key) {
  const at = key.indexOf('@', 1);
  const rest = key.slice(at + 1);
  const paren = rest.indexOf('(');
  return { name: key.slice(0, at), version: paren === -1 ? rest : rest.slice(0, paren) };
}

/**
 * @param {string} text contents of pnpm-lock.yaml
 * @returns {{ rootProd: string[], snapshots: Map<string, string[]> }} snapshot keys, each with the keys it depends on
 */
export function readPnpmLock(text) {
  const lines = text.split(/\r?\n/);
  const rootProd = [];
  const snapshots = new Map();
  let section = '';
  let group = '';
  let name = '';
  let current = null;
  for (const line of lines) {
    if (/^\S.*:$/.test(line)) {
      section = line.slice(0, -1);
      group = '';
      continue;
    }
    if (section === 'importers') {
      const g = /^ {4}(\w+):$/.exec(line);
      if (g) group = g[1];
      const n = /^ {6}(\S.*):$/.exec(line);
      if (n) name = unquote(n[1]);
      const v = /^ {8}version: (.+)$/.exec(line);
      if (v && (group === 'dependencies' || group === 'optionalDependencies')) rootProd.push(`${name}@${unquote(v[1])}`);
    } else if (section === 'snapshots') {
      const k = /^ {2}(\S.*?):(?: \{\})?$/.exec(line);
      if (k) {
        current = [];
        snapshots.set(unquote(k[1]), current);
        group = '';
        continue;
      }
      const g = /^ {4}(\w+):/.exec(line);
      if (g) group = g[1];
      const d = /^ {6}(\S.*?): (.+)$/.exec(line);
      if (d && current && (group === 'dependencies' || group === 'optionalDependencies')) {
        current.push(`${unquote(d[1])}@${unquote(d[2])}`);
      }
    }
  }
  if (snapshots.size === 0) throw new Error('pnpm-lock.yaml has no "snapshots" section');
  return { rootProd, snapshots };
}

/**
 * @param {{ rootProd: string[], snapshots: Map<string, string[]> }} lock
 * @returns {Set<string>} keys of every package that ships
 */
export function shippedKeys(lock) {
  const seen = new Set();
  const queue = [...lock.rootProd];
  while (queue.length > 0) {
    const key = queue.pop();
    if (seen.has(key)) continue;
    const deps = lock.snapshots.get(key);
    if (!deps) continue; // a link or a package pnpm skipped for this platform
    seen.add(key);
    queue.push(...deps);
  }
  return seen;
}

/** Shipped versions of one package name, sorted. */
export function shippedVersions(lock, name) {
  const versions = new Set();
  for (const key of shippedKeys(lock)) {
    const k = splitKey(key);
    if (k.name === name) versions.add(k.version);
  }
  return [...versions].sort();
}
