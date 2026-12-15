// Reads a TSX/JS composition's real exports, component name, and `compositionConfig`
// by compiling with esbuild and parsing ESM exports with es-module-lexer — never
// searching raw source text with regexes, and never using `eval` or `new Function`.
//
// Text inside strings, template literals, comments, or JSX is never mistaken for
// `compositionConfig` or `export default`. Results are cached by content hash so
// preview + export checks share one parse.

import { createHash } from 'crypto';
import * as esbuild from 'esbuild';
import { init, parse, type ExportSpecifier } from 'es-module-lexer';
import { firstCompileError, isCompileFailure } from './door/source-compile';
import { readObjectLiteral } from './js-literal-reader';
import { findTopLevelInitializer, readSingleIdentifierAt } from './js-source-scanner';

export interface CompositionConfig {
  id: string;
  durationInSeconds?: number;
  durationInFrames: number;
  fps: number;
  width: number;
  height: number;
}

export const DEFAULT_CONFIG: CompositionConfig = {
  id: 'main',
  durationInFrames: 300,
  fps: 30,
  width: 1920,
  height: 1080,
};

export type CompositionShape =
  | {
      ok: true;
      exports: string[];
      hasDefault: boolean;
      hasConfig: boolean;
      config: CompositionConfig | null;
      configError?: string;
      componentName: string;
    }
  | {
      ok: false;
      exports: string[];
      hasDefault: false;
      hasConfig: false;
      config: null;
      configError: string;
      componentName: 'UserComponent';
      cause: unknown;
    };

const MAX_CACHE_ENTRIES = 256;
const shapeCache = new Map<string, CompositionShape>();

function cloneShape(shape: CompositionShape): CompositionShape {
  if (!shape.ok) {
    return { ...shape, exports: [...shape.exports] };
  }
  return {
    ...shape,
    exports: [...shape.exports],
    config: shape.config ? { ...shape.config } : null,
  };
}

function cacheGet(key: string): CompositionShape | undefined {
  const hit = shapeCache.get(key);
  if (!hit) return undefined;
  // Refresh LRU order.
  shapeCache.delete(key);
  shapeCache.set(key, hit);
  return cloneShape(hit);
}

function cacheSet(key: string, value: CompositionShape): CompositionShape {
  if (shapeCache.size >= MAX_CACHE_ENTRIES) {
    const oldest = shapeCache.keys().next().value;
    if (oldest !== undefined) shapeCache.delete(oldest);
  }
  shapeCache.set(key, value);
  return cloneShape(value);
}

function resolveComponentName(compiled: string, exports: readonly ExportSpecifier[]): string {
  const def = exports.find((e) => e.n === 'default');
  if (def?.ln) {
    if (def.ln !== 'source_default') return def.ln;
    const initPos = findTopLevelInitializer(compiled, 'source_default');
    if (initPos !== null) {
      const target = readSingleIdentifierAt(compiled, initPos);
      if (target) return target;
    }
    return 'UserComponent';
  }
  const named = exports.map((e) => e.n).filter((n) => n !== 'compositionConfig' && n !== 'default');
  const pascalComponent = named.find((n) => /^[A-Z][A-Za-z0-9_$]*[a-z]/.test(n));
  const upperNamed = named.find((n) => /^[A-Z]/.test(n));
  return pascalComponent ?? upperNamed ?? named[0] ?? 'UserComponent';
}

function toCompositionConfig(
  raw: Record<string, unknown>,
): { ok: true; config: CompositionConfig } | { ok: false; reason: string } {
  if (typeof raw.id !== 'string') {
    return { ok: false, reason: 'compositionConfig.id must be a string.' };
  }
  if (raw.fps !== undefined && typeof raw.fps !== 'number') {
    return { ok: false, reason: 'compositionConfig.fps must be a number.' };
  }
  if (raw.width !== undefined && typeof raw.width !== 'number') {
    return { ok: false, reason: 'compositionConfig.width must be a number.' };
  }
  if (raw.height !== undefined && typeof raw.height !== 'number') {
    return { ok: false, reason: 'compositionConfig.height must be a number.' };
  }
  if (raw.durationInFrames !== undefined && typeof raw.durationInFrames !== 'number') {
    return { ok: false, reason: 'compositionConfig.durationInFrames must be a number.' };
  }
  if (raw.durationInSeconds !== undefined && typeof raw.durationInSeconds !== 'number') {
    return { ok: false, reason: 'compositionConfig.durationInSeconds must be a number.' };
  }

  const fps = raw.fps ?? DEFAULT_CONFIG.fps;
  const durationInFrames =
    raw.durationInFrames !== undefined
      ? raw.durationInFrames
      : raw.durationInSeconds !== undefined
        ? Math.round(raw.durationInSeconds * fps)
        : DEFAULT_CONFIG.durationInFrames;

  return {
    ok: true,
    config: {
      id: raw.id,
      durationInSeconds: raw.durationInSeconds,
      durationInFrames,
      fps,
      width: raw.width ?? DEFAULT_CONFIG.width,
      height: raw.height ?? DEFAULT_CONFIG.height,
    },
  };
}

/**
 * Compile and inspect a TSX/JS composition's exports, component name, and `compositionConfig`.
 * Uses `minifySyntax: true` so constant arithmetic (`5 * 30`) folds to literals.
 */
export async function readCompositionShape(source: string): Promise<CompositionShape> {
  const hash = createHash('sha256').update(source).digest('hex');
  const cached = cacheGet(hash);
  if (cached) return cached;

  try {
    const result = await esbuild.build({
      stdin: { contents: source, loader: 'tsx', sourcefile: 'source.tsx' },
      bundle: false,
      write: false,
      format: 'esm',
      jsx: 'transform',
      platform: 'neutral',
      charset: 'utf8',
      minifySyntax: true,
      logLevel: 'silent',
      logOverride: { 'unsupported-require-call': 'silent' },
    });
    const compiled = result.outputFiles?.[0]?.text ?? '';
    await init;
    const [, exportSpecifiers] = parse(compiled);
    const exports = exportSpecifiers.map((e) => e.n);
    const hasDefault = exportSpecifiers.some((e) => e.n === 'default');
    const configExport = exportSpecifiers.find((e) => e.n === 'compositionConfig');
    const hasConfig = Boolean(configExport);
    const componentName = resolveComponentName(compiled, exportSpecifiers);

    if (!configExport) {
      return cacheSet(hash, {
        ok: true,
        exports,
        hasDefault,
        hasConfig: false,
        config: null,
        componentName,
      });
    }

    if (!configExport.ln) {
      return cacheSet(hash, {
        ok: true,
        exports,
        hasDefault,
        hasConfig: true,
        config: null,
        configError: 'compositionConfig must be a plain object literal.',
        componentName,
      });
    }

    const initPos = findTopLevelInitializer(compiled, configExport.ln);
    if (initPos === null) {
      return cacheSet(hash, {
        ok: true,
        exports,
        hasDefault,
        hasConfig: true,
        config: null,
        configError: 'compositionConfig must be a plain object literal.',
        componentName,
      });
    }

    const literal = readObjectLiteral(compiled, initPos);
    if (!literal.ok) {
      return cacheSet(hash, {
        ok: true,
        exports,
        hasDefault,
        hasConfig: true,
        config: null,
        configError: literal.reason,
        componentName,
      });
    }

    const validated = toCompositionConfig(literal.value);
    const shape: CompositionShape = validated.ok
      ? {
          ok: true,
          exports,
          hasDefault,
          hasConfig: true,
          config: validated.config,
          componentName,
        }
      : {
          ok: true,
          exports,
          hasDefault,
          hasConfig: true,
          config: null,
          configError: validated.reason,
          componentName,
        };
    return cacheSet(hash, shape);
  } catch (cause) {
    const isSourceErr = isCompileFailure(cause);
    const shape: CompositionShape = {
      ok: false,
      exports: [],
      hasDefault: false,
      hasConfig: false,
      config: null,
      configError: isSourceErr ? firstCompileError(cause) : 'Could not parse the composition source.',
      componentName: 'UserComponent',
      cause,
    };
    return isSourceErr ? cacheSet(hash, shape) : cloneShape(shape);
  }
}
