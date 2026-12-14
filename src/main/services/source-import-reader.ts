// Reads the module specifiers a TSX or JS source really imports, from
// esbuild's parse of it: static (type-only ones excepted), bare, re-export,
// `import()` and `require()`, also inside `${...}`. Text that only looks like
// an import (a template literal, a string, a comment, JSX text) is never one.
// Every import is marked external, so no other file is read. The rules about
// WHICH imports are allowed live with the callers.

import * as esbuild from 'esbuild';

export interface ReadImportsOptions {
  /** Default `tsx`; pack filters are plain `js`. */
  loader?: 'tsx' | 'js';
  /**
   * `preserve` (default) leaves JSX alone, so the list holds only what the
   * author wrote. `automatic` compiles it and adds the JSX runtime's import.
   */
  jsx?: 'preserve' | 'automatic';
  /** esbuild `define` entries, for a caller that looks for other names in `output`. */
  define?: Record<string, string>;
}

export type ReadImportsResult =
  | { ok: true; specifiers: string[]; output: string }
  /** `cause` is esbuild's error: the source's own, or the compiler not running. */
  | { ok: false; cause: unknown };

export async function readSourceImports(code: string, options: ReadImportsOptions = {}): Promise<ReadImportsResult> {
  const specifiers: string[] = [];
  try {
    const result = await esbuild.build({
      stdin: { contents: code, loader: options.loader ?? 'tsx', sourcefile: 'source.tsx' },
      bundle: true,
      write: false,
      format: 'esm',
      // `browser` would set NODE_ENV to "development" and skip the imports of a
      // production-only branch, which the render bundle takes.
      platform: 'neutral',
      jsx: options.jsx ?? 'preserve',
      logLevel: 'silent',
      // Keep imports whose names go unused; only `import type` is dropped.
      tsconfigRaw: { compilerOptions: { verbatimModuleSyntax: true } },
      define: options.define,
      plugins: [
        {
          name: 'collect-imports',
          setup(build) {
            build.onResolve({ filter: /.*/ }, (args) => {
              specifiers.push(args.path);
              return { path: args.path, external: true };
            });
          },
        },
      ],
    });
    return { ok: true, specifiers, output: result.outputFiles?.[0]?.text ?? '' };
  } catch (cause) {
    return { ok: false, cause };
  }
}
