// Lists the text the secret scan reads: every tracked file as it is on disk,
// and every file version ever committed to HEAD's history (each blob once).
// Real env files (`.env`, `.env.local`, …) are never read; `.env.example` is.
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

export const MAX_BYTES = 2 * 1024 * 1024;

/** True for a real env file, which the scan must never open. */
export function isRealEnvFile(path) {
  const name = basename(path);
  return name !== '.env.example' && (name === '.env' || name.startsWith('.env.'));
}

/** Binary data (a NUL in the first 8 KB) is skipped. */
export function looksBinary(buf) {
  return buf.subarray(0, 8192).includes(0);
}

function git(root, args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf-8', maxBuffer: 512 * 1024 * 1024 });
}

/** @returns {{ label: string, path: string, content: string }[]} */
export function trackedFiles(root) {
  const out = [];
  for (const path of git(root, ['ls-files', '-z']).split('\0').filter(Boolean)) {
    if (isRealEnvFile(path)) continue;
    const abs = join(root, path);
    let size;
    try {
      size = statSync(abs).size;
    } catch {
      continue; // deleted in the working tree
    }
    if (size > MAX_BYTES) continue;
    const buf = readFileSync(abs);
    if (looksBinary(buf)) continue;
    out.push({ label: path, path, content: buf.toString('utf-8') });
  }
  return out;
}

/** Every blob reachable from `rev`, read with one `git cat-file --batch`. */
export function historyBlobs(root, rev = 'HEAD') {
  const objects = git(root, ['rev-list', '--objects', rev]).split('\n');
  const pathOf = new Map();
  for (const line of objects) {
    const sp = line.indexOf(' ');
    if (sp > 0) pathOf.set(line.slice(0, sp), line.slice(sp + 1));
  }
  const check = spawnSync('git', ['cat-file', '--batch-check=%(objectname) %(objecttype) %(objectsize)'], {
    cwd: root, input: [...pathOf.keys()].join('\n') + '\n', encoding: 'utf-8', maxBuffer: 512 * 1024 * 1024,
  });
  const wanted = [];
  for (const line of check.stdout.split('\n')) {
    const [sha, type, size] = line.split(' ');
    if (type !== 'blob' || Number(size) > MAX_BYTES) continue;
    const path = pathOf.get(sha) ?? '';
    if (!path || isRealEnvFile(path)) continue;
    wanted.push(sha);
  }
  const batch = spawnSync('git', ['cat-file', '--batch'], {
    cwd: root, input: wanted.join('\n') + '\n', maxBuffer: 4 * 1024 * 1024 * 1024,
  });
  const buf = batch.stdout;
  const out = [];
  let pos = 0;
  while (pos < buf.length) {
    const nl = buf.indexOf(10, pos);
    if (nl < 0) break;
    const [sha, , size] = buf.subarray(pos, nl).toString('utf-8').split(' ');
    const n = Number(size);
    const body = buf.subarray(nl + 1, nl + 1 + n);
    pos = nl + 1 + n + 1; // body + trailing LF
    if (looksBinary(body)) continue;
    const path = pathOf.get(sha) ?? sha;
    out.push({ label: `history:${sha.slice(0, 10)}:${path}`, path, content: body.toString('utf-8') });
  }
  return out;
}
