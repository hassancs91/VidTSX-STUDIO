// Where TSX source sent through the door lives (T30): checked (imports, then
// the compiler), then written under a generated name in the box's own work
// folder. A caller's `sourceName` only lends its letters and digits to the
// name, so it can never leave the folder. The file goes when its queue row is
// cleared, and a launch sweep removes any file no row holds.

import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import type { DoorSubmit } from './submit-check';
import { sourceImportRefusal } from './source-imports';
import { compileSource, type CompileCheck } from './source-compile';

export type StoreOutcome = { ok: true; filePath: string; text: string } | { ok: false; field: string; error: string; status?: number };

export interface SourceStore {
  store(submit: DoorSubmit): Promise<StoreOutcome>;
  /** True for a file this store wrote (a path inside its folder). */
  owns(filePath: string): boolean;
  /** Remove stored files and what the app made beside them (paths outside
   *  the folder are ignored); returns the number of sources removed. */
  remove(filePaths: string[]): Promise<number>;
  /** Remove every stored file not in `kept`. */
  sweep(kept: string[]): Promise<number>;
}

export interface SourceStoreDeps {
  folder: () => string;
  compile?: (code: string) => Promise<CompileCheck>;
  log?: { warn(message: string, meta?: Record<string, unknown>): void };
}

/** `<letters from the caller's name>-<uuid>.tsx`; never a path. */
export function storedSourceName(sourceName: string | undefined, id: string = randomUUID()): string {
  const base = (sourceName ?? '').replace(/\.tsx$/i, '').replace(/[^A-Za-z0-9_-]+/g, '').slice(0, 40);
  return `${base ? `${base}-` : ''}${id}.tsx`;
}

/** The stem of a name storedSourceName made; the render's own
 *  `_vidtsx_root_*` wrapper files beside it never match. */
const STORED_STEM = /^(?:[A-Za-z0-9_-]{1,40}-)?[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A stored file's stem, or null. Files the app makes beside a source share
 *  its stem (`<stem>.thumb.gif`), so they go with it. */
const stemOf = (name: string): string | null => {
  const stem = name.split('.')[0];
  return STORED_STEM.test(stem) && name.length > stem.length ? stem.toLowerCase() : null;
};

const same = (a: string, b: string) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();

export function createSourceStore(deps: SourceStoreDeps): SourceStore {
  const compile = deps.compile ?? compileSource;
  const owns = (filePath: string) => same(path.dirname(path.resolve(filePath)), deps.folder()) && /^[^.]+\.tsx$/i.test(path.basename(filePath)) && stemOf(path.basename(filePath)) !== null;
  const namesIn = async (): Promise<string[]> => {
    try {
      return await fs.readdir(deps.folder());
    } catch {
      return [];
    }
  };
  /** Remove every stored file whose stem matches; counts the sources removed. */
  const removeStems = async (match: (stem: string) => boolean) => {
    let removed = 0;
    for (const name of await namesIn()) {
      const stem = stemOf(name);
      if (!stem || !match(stem)) continue;
      const gone = await unlink(path.join(deps.folder(), name));
      if (/^[^.]+\.tsx$/i.test(name)) removed += gone;
    }
    return removed;
  };
  const unlink = async (filePath: string) => {
    try {
      await fs.unlink(filePath);
      return 1;
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') {
        deps.log?.warn('Could not remove a stored door source', { file: path.basename(filePath), error: err instanceof Error ? err.message : String(err) });
      }
      return 0;
    }
  };

  return {
    owns,
    async store(submit) {
      const text = submit.source ?? '';
      const badImport = await sourceImportRefusal(text);
      if (badImport) return { ok: false, field: 'source', ...badImport };
      const compiled = await compile(text);
      if (!compiled.ok) return { ok: false, field: 'source', error: compiled.error, status: compiled.status };
      const folder = deps.folder();
      const filePath = path.join(folder, storedSourceName(submit.sourceName));
      if (!owns(filePath)) return { ok: false, field: 'sourceName', error: '"sourceName" is not a usable name.' };
      await fs.mkdir(folder, { recursive: true });
      await fs.writeFile(filePath, text, { encoding: 'utf8', flag: 'wx' });
      return { ok: true, filePath, text };
    },
    async remove(filePaths) {
      const stems = filePaths.filter(owns).map((p) => stemOf(path.basename(p)));
      return stems.length === 0 ? 0 : removeStems((stem) => stems.includes(stem));
    },
    async sweep(kept) {
      const keep = kept.filter(owns).map((p) => stemOf(path.basename(p)));
      return removeStems((stem) => !keep.includes(stem));
    },
  };
}
