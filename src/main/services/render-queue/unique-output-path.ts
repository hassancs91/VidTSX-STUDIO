// A default output path that no other job in the queue holds and no file on
// disk already has (T96): `name.mp4` becomes `name-2.mp4`, `name-3.mp4`, ...
// A caller-named output path never comes through here.

import fs from 'fs/promises';

const MAX_TRIES = 1000;

/** How two paths compare on Windows: one separator, any case. */
export function pathKey(p: string): string {
  return p.replace(/\\/g, '/').toLowerCase();
}

async function fileExists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

function withSuffix(p: string, n: number): string {
  const slash = Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
  const dot = p.lastIndexOf('.');
  return dot > slash ? `${p.slice(0, dot)}-${n}${p.slice(dot)}` : `${p}-${n}`;
}

export async function uniqueOutputPath(
  candidate: string,
  takenByJobs: readonly string[],
  exists: (p: string) => Promise<boolean> = fileExists,
): Promise<string> {
  const taken = new Set(takenByJobs.map(pathKey));
  for (let n = 1; n <= MAX_TRIES; n += 1) {
    const next = n === 1 ? candidate : withSuffix(candidate, n);
    if (!taken.has(pathKey(next)) && !(await exists(next))) return next;
  }
  throw new Error(`No free output name next to ${candidate}`);
}
