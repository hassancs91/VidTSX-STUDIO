// Plain messages and retry rules for missing prepared Studio export files.
// Shared between main (bundle check, queue retry) and renderer (Queue row).

export const STUDIO_EXPORT_ENTRY_MISSING =
  "This export's prepared files are gone, often after an app update. Open the project and export again.";

export const STUDIO_EXPORT_CONTEXT_MISSING =
  'This export was prepared by an older version. Open the project and export again.';

export function isNonRetryableExportError(error: string | undefined): error is string {
  return error === STUDIO_EXPORT_ENTRY_MISSING || error === STUDIO_EXPORT_CONTEXT_MISSING;
}

/**
 * True when `entryFilePath` looks like an internal prepared Studio export entry
 * (either the 1.6.2+ `<userData>/studio-exports` folder or the older
 * `<appRoot>/.vidtsx-temp/studio` folder).
 */
export function isStudioExportEntryPath(entryFilePath: string): boolean {
  const normalized = entryFilePath.replace(/\\/g, '/');
  const slash = normalized.lastIndexOf('/');
  const base = slash >= 0 ? normalized.slice(slash + 1) : normalized;
  if (!/^studio-entry-.+\.tsx$/i.test(base)) return false;
  const dir = slash >= 0 ? normalized.slice(0, slash).toLowerCase() : '';
  return dir.endsWith('/studio-exports') || dir === 'studio-exports' || dir.endsWith('/.vidtsx-temp/studio') || dir === '.vidtsx-temp/studio';
}
