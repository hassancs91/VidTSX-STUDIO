// The one real form of a path, even when its last parts do not exist yet.
//
// `fs.promises.realpath` follows junctions and links and, on Windows, turns an
// 8.3 short name (C:\Users\RUNNER~1) into the long one (C:\Users\runneradmin),
// but it throws on a missing leaf, which is the ordinary case for a file about
// to be written. So the existing head is resolved and the missing tail joined
// back on. Two spellings of one place give one answer, so containment checks
// compare like with like (T146).

import fs from 'fs/promises';
import path from 'path';

export async function realPathDeep(target: string): Promise<string> {
  const resolved = path.resolve(target);
  let head = resolved;
  const tail: string[] = [];
  for (;;) {
    try {
      return path.join(await fs.realpath(head), ...tail);
    } catch {
      const parent = path.dirname(head);
      if (parent === head) return resolved; // Nothing on this path exists.
      tail.unshift(path.basename(head));
      head = parent;
    }
  }
}
