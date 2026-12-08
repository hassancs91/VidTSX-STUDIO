// The plain message a confined render ends with when its TSX reached for a
// file outside itself (T127): it names the file the way the caller wrote it
// where that can be told (the path inside an `/asset?path=` URL, a file://
// path, the argument of an absolute staticFile()), else the refused URL.

const STATIC_FILE_ABSOLUTE = /staticFile\(\) does not support (?:absolute|relative) paths - got "([^"]+)"/;
const FILE_URL = /file:\/\/[^\s"'`)<>]+/;
const ASSET_URL = /\S*\/asset(?:-root)?\/?[^\s"'`)<>]*/;

/** The file a refused URL points at, as readable as it can be made. */
export function refusedName(url: string): string {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'file:') return decodeURIComponent(parsed.pathname.replace(/^\/(?=[A-Za-z]:)/, ''));
    const inside = parsed.searchParams.get('path');
    if (inside) return inside;
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return url;
  }
}

/** What was refused: the first report, else the first refused-looking thing in the render's error. */
export function refusedTarget(reports: readonly string[], errorText: string | undefined): string | null {
  // A CSP report can carry only a scheme ("file") where the URL is withheld.
  const usable = reports.find((r) => /^[a-z][a-z0-9+.-]*:\/\//i.test(r));
  if (usable) return refusedName(usable);
  const text = errorText ?? '';
  const staticFile = STATIC_FILE_ABSOLUTE.exec(text);
  if (staticFile) return staticFile[1];
  const fileUrl = FILE_URL.exec(text);
  if (fileUrl) return refusedName(fileUrl[0].replace(/[.,;]+$/, ''));
  const assetUrl = ASSET_URL.exec(text);
  if (assetUrl) return refusedName(assetUrl[0].replace(/[.,;]+$/, ''));
  if (reports.length > 0) return reports[0];
  return null;
}

/** The message the job ends with. */
export function confinedRefusalMessage(target: string): string {
  return `This TSX tried to load "${target}", which is outside its own files. ` +
    'TSX sent through outside access can only use its own files and the packages that come with the app.';
}
