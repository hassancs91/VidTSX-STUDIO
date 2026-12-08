// The import check for TSX source sent through the door (T30): one
// self-contained file, so no relative or absolute file imports, no URLs, and
// packages only from the ones the app ships. The message names the import.

import { collectImportSpecifiers } from '../../../shared/studio/shot-lint';
import { isShippedPackage } from './shipped-packages';

const isFileLike = (spec: string) => spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('\\') || /^[a-zA-Z]:/.test(spec);
const isUrl = (spec: string) => /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(spec);
const shown = (spec: string) => spec.slice(0, 120);

/** null when every import is allowed, else a message naming the first bad one. */
export function badSourceImport(code: string): string | null {
  for (const spec of collectImportSpecifiers(code)) {
    if (isFileLike(spec)) {
      return `The import "${shown(spec)}" points to another file. Source must be one self-contained file: put that code in it, and give media by URL.`;
    }
    if (isUrl(spec)) {
      return `The import "${shown(spec)}" loads code from a URL. Import only packages the app ships.`;
    }
    if (!isShippedPackage(spec)) {
      return `The import "${shown(spec)}" is not a package the app ships.`;
    }
  }
  return null;
}
