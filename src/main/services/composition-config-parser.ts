// Composition config types, defaults, and parsed shape reader (1.6.2 Item 3).
// The old regex parser is gone: all callers read compositionConfig and exports
// through esbuild + es-module-lexer (`source-shape-reader.ts`).

export {
  DEFAULT_CONFIG,
  readCompositionShape,
  type CompositionConfig,
  type CompositionShape,
} from './source-shape-reader';
