// The import check for TSX source sent through the door (T30, T122): one
// self-contained file, so no relative or absolute file imports, no URLs, no
// webpack reach-outs (require.context, import.meta, AMD define, ...), and
// packages only from the ones the app ships, named by a plain package path
// (no `..`, `.`, backslash, query or loader prefix). Imports are read from the
// parsed source (esbuild, every import marked external so no file is read),
// so layout (multi-line, `from'x'`) cannot hide one. The message names the
// import. The render bundle enforces the same rule on resolved files
// (bundle-confine.ts); this check gives the caller a clear answer before
// anything is stored.

import { randomBytes } from 'crypto';
import * as esbuild from 'esbuild';
import { isShippedPackage } from './shipped-packages';
import { compileRefusal } from './source-compile';

/** Webpack features that read files without an import statement. */
const REACH_OUTS = [
  'import.meta',
  'require.context',
  'require.ensure',
  'require.include',
  'require.resolve',
  'require.resolveWeak',
  'require.cache',
  'define',
  'System',
  '__webpack_require__',
  '__non_webpack_require__',
] as const;

const isFileLike = (spec: string) => spec.startsWith('.') || spec.startsWith('/') || spec.startsWith('\\') || /^[a-zA-Z]:/.test(spec);
const isUrl = (spec: string) => /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(spec);
/** `pkg`, `@scope/pkg`, then plain subpath segments; never `.`/`..`, `\`, `?`, `!`, `%`. */
const PLAIN_PACKAGE_PATH = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*(?:\/[A-Za-z0-9_~@+-][A-Za-z0-9._~@+-]*)*$/;
const hasDotSegment = (spec: string) => spec.split('/').some((part) => part === '.' || part === '..');
const shown = (spec: string) => spec.slice(0, 120);

/** Every import the parsed source makes, and the reach-outs it uses. */
async function readImports(code: string): Promise<{ ok: true; specs: string[]; reachOuts: string[] } | { ok: false; error: string; status?: number }> {
  const nonce = randomBytes(6).toString('hex');
  const marker = (i: number) => `__vidtsx_reach_${nonce}_${i}__`;
  const define = Object.fromEntries(REACH_OUTS.map((name, i) => [name, marker(i)]));
  const specs: string[] = [];
  try {
    const result = await esbuild.build({
      stdin: { contents: code, loader: 'tsx', sourcefile: 'source.tsx' },
      bundle: true,
      write: false,
      format: 'esm',
      jsx: 'automatic',
      logLevel: 'silent',
      // Keep imports whose names go unused; only `import type` is dropped.
      tsconfigRaw: { compilerOptions: { verbatimModuleSyntax: true } },
      define,
      plugins: [
        {
          name: 'door-collect-imports',
          setup(build) {
            build.onResolve({ filter: /.*/ }, (args) => {
              specs.push(args.path);
              return { path: args.path, external: true };
            });
          },
        },
      ],
    });
    const out = result.outputFiles?.[0]?.text ?? '';
    return { ok: true, specs, reachOuts: REACH_OUTS.filter((_, i) => out.includes(marker(i))) };
  } catch (err) {
    return compileRefusal(err, 'read imports');
  }
}

/** null when every import is allowed, else a message naming the first bad one. */
export async function badSourceImport(code: string): Promise<string | null> {
  return (await sourceImportRefusal(code))?.error ?? null;
}

/** null when every import is allowed, else the refusal: 400 for the source,
 *  500 (status set) when the compiler itself did not run (T140). */
export async function sourceImportRefusal(code: string): Promise<{ error: string; status?: number } | null> {
  const read = await readImports(code);
  if (!read.ok) return { error: read.error, status: read.status };
  const error = importError(read);
  return error ? { error } : null;
}

function importError(read: { specs: string[]; reachOuts: string[] }): string | null {
  for (const spec of read.specs) {
    if (isFileLike(spec)) {
      return `The import "${shown(spec)}" points to another file. Source must be one self-contained file: put that code in it, and give media by URL.`;
    }
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(spec)) {
      return `The import "${shown(spec)}" loads code from a URL. Import only packages the app ships.`;
    }
    if (!isShippedPackage(spec)) {
      return `The import "${shown(spec)}" is not a package the app ships.`;
    }
    if (isUrl(spec) || hasDotSegment(spec) || !PLAIN_PACKAGE_PATH.test(spec)) {
      return `The import "${shown(spec)}" is not a plain package path. Import a shipped package or its subpath without "..", "." or "\\".`;
    }
  }
  const reach = read.reachOuts[0];
  if (reach) {
    return `The source uses "${reach}", which can reach files outside it. Source must be one self-contained file: give media by URL.`;
  }
  return null;
}
