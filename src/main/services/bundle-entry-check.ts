/**
 * The plain message for a bundle whose entry file is not on disk, or null when it is.
 *
 * Why: Sentry STUDIO-B: a render of a project whose v1.tsx was gone reached the
 * user as a raw "ENOENT: no such file or directory, access 'C:\Users\...'" and was
 * reported as a crash. A missing file is the project's state, not an app fault.
 */
import fs from 'fs/promises';
import path from 'path';

export async function missingBundleEntryMessage(entryFilePath: string): Promise<string | null> {
  try {
    const st = await fs.stat(entryFilePath);
    if (st.isFile()) return null;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT' && code !== 'ENOTDIR') throw err;
  }
  const name = path.basename(entryFilePath);
  return `The composition file "${name}" is missing from its project folder. It may have been moved, renamed or deleted: restore it, or open the project again.`;
}
