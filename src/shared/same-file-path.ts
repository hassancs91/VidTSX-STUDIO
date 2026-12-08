// Two file paths name the same file on Windows: slashes and letter case do
// not matter (D:\a\B.tsx is d:/a/b.tsx). Used to find a screen's queue rows.

export function sameFilePath(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const norm = (p: string) => p.replace(/\\/g, '/').toLowerCase();
  return norm(a) === norm(b);
}
