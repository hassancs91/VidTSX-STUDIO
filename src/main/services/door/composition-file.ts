// Reads a submitted TSX file (T29): it must exist, be a file of at most 2 MB,
// and hold the asked composition. A VidTSX TSX file declares one composition
// in `export const compositionConfig` (or gets the default "main").

import fs from 'fs/promises';
import path from 'path';
import { DEFAULT_CONFIG, readCompositionShape, type CompositionConfig } from '../composition-config-parser';

const MAX_FILE_BYTES = 2 * 1024 * 1024;

export type CompositionCheck = { ok: true; config: CompositionConfig } | { ok: false; field: string; error: string };

/** The composition in TSX text, if it matches the asked id. */
export async function compositionIn(text: string, askedId: string | undefined, field = 'compositionId'): Promise<CompositionCheck> {
  const config = (await readCompositionShape(text)).config ?? { ...DEFAULT_CONFIG };
  if (askedId !== undefined && askedId !== config.id) {
    return { ok: false, field, error: `There is no composition "${askedId.slice(0, 80)}" in this TSX (it has "${config.id}").` };
  }
  return { ok: true, config };
}

export async function readCompositionFile(filePath: string, askedId: string | undefined): Promise<CompositionCheck> {
  if (!path.isAbsolute(filePath)) return { ok: false, field: 'filePath', error: '"filePath" must be a full path on this computer.' };
  let text: string;
  try {
    const stat = await fs.stat(filePath);
    if (!stat.isFile()) return { ok: false, field: 'filePath', error: '"filePath" is not a file.' };
    if (stat.size > MAX_FILE_BYTES) return { ok: false, field: 'filePath', error: '"filePath" is over 2 MB.' };
    text = await fs.readFile(filePath, 'utf8');
  } catch {
    return { ok: false, field: 'filePath', error: 'There is no file at "filePath".' };
  }
  return compositionIn(text, askedId);
}
