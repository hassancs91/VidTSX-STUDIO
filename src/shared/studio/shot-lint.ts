// Import/single-file lint for generated TSX shots (TSX_SHOTS_DESIGN.md D6/D8).
//
// Shots may import `react`, `remotion`, and `@vidtsx/kit` ONLY, from a single
// file. This is what closes the preview/render gap (the preview can pull
// anything from esm.sh; the render bundle resolves only what is installed —
// the kit is served virtually in preview and copied+pinned at export,
// SHOT_QUALITY_DESIGN Q4) and what makes the export pre-flight's copy step
// safe (no relative imports to break). The lint runs inside the generation
// acceptance gate, so a violation is a fix-loop error the pipeline repairs —
// never a latent export failure.
//
// Pure rules only: the caller passes the specifiers the source really imports,
// read by esbuild in main (main/services/source-import-reader.ts). Never look
// for imports in the text here: a shot may show code on screen.

const ALLOWED_IMPORTS: ReadonlySet<string> = new Set(['react', 'remotion', '@vidtsx/kit']);

/**
 * remotion's own entry points besides the root (its package `exports`). A
 * bundled shot keeps them external (END_TO_END_PLAN T7): `@remotion/google-fonts`
 * imports `remotion/no-react`, and an inlined copy of it resets
 * `window.remotion_delayRenderHandles` mid-render, orphaning every hold. The
 * preview serves both from the Player's copy; the export's webpack aliases both
 * to the app's one copy.
 */
export const REMOTION_SUBPATHS: readonly string[] = ['remotion/no-react', 'remotion/version'];

/** What a shot may import: the three shared modules and remotion's own subpaths. */
export function isShotModuleSpecifier(spec: string): boolean {
  return ALLOWED_IMPORTS.has(spec) || REMOTION_SUBPATHS.includes(spec);
}

export interface ShotLintResult {
  ok: boolean;
  errors: string[];
}

/**
 * The pure half of the shot acceptance gate (the other checks — esbuild
 * transpile and compositionConfig parse — live in main). Rules:
 *   - imports restricted to `react` + `remotion` + `@vidtsx/kit` (no subpaths
 *     except remotion's own `remotion/no-react` and `remotion/version`)
 *   - single file: no relative or absolute import paths
 *   - must default-export the component
 *   - must export `const compositionConfig = { ... }` (parsed in main; the
 *     parser's silent 300-frame fallback is exactly what this gate prevents)
 */
export interface ShotLintOptions {
  /** Caption templates (D13) are overlays spanning the timeline, not standalone
   *  compositions — they have no length/size of their own to declare, so the
   *  config requirement is lifted for them. Every other rule still applies:
   *  single file, react+remotion only, default export. */
  requireCompositionConfig?: boolean;
}

export function lintShotSource(
  code: string,
  specifiers: readonly string[],
  options: ShotLintOptions = {},
): ShotLintResult {
  const errors: string[] = [];

  for (const spec of specifiers) {
    if (spec.startsWith('.') || spec.startsWith('/') || /^[a-zA-Z]:[\\/]/.test(spec)) {
      errors.push(
        `Import "${spec}" is not allowed: a composition is single-file — inline everything, no relative imports.`,
      );
    } else if (!isShotModuleSpecifier(spec)) {
      // "a composition", not "shots": templates, agent packages and transition
      // packs are refused through this same gate.
      errors.push(
        `Import "${spec}" is not allowed: a composition may only import from 'react', 'remotion', and '@vidtsx/kit' (plus remotion's own ${REMOTION_SUBPATHS.map((s) => `'${s}'`).join(' and ')}).`,
      );
    }
  }

  if (!/export\s+default\s/.test(code)) {
    errors.push('The composition must have a default export (its component).');
  }

  if (
    options.requireCompositionConfig !== false &&
    !/export\s+const\s+compositionConfig\s*=/.test(code)
  ) {
    errors.push(
      'The composition must export `const compositionConfig = { ... }` with literal values.',
    );
  }

  return { ok: errors.length === 0, errors };
}
