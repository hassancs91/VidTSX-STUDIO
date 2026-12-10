// Library search's Smart mode (bug L2, GPU e2e 2026-11-10): the engine child imports
// `@huggingface/transformers` (src/library-search-engine/embedder.ts), whose Node build
// (dist/transformers.node.mjs) statically imports `onnxruntime-node`, `onnxruntime-common`
// and `sharp`. A packaged build that lacks any of them fails with "Cannot find package"
// and the vector build sits at "0 / 0" forever, with nothing in dev to show it.
// The native halves (onnxruntime's binding, sharp's binding + libvips DLLs) must sit in
// app.asar.unpacked. onnxruntime-web is NOT needed at runtime (the Node build inlines
// the bits it uses) and is 128 MB, so it must stay out.
// Pure function over file lists so a unit test can pin it; scripts/after-pack-check.cjs
// runs it against the real package.

/** Files that must be inside app.asar (paths relative to the asar root, forward slashes). */
export const REQUIRED_IN_ASAR = [
  'node_modules/@huggingface/transformers/package.json',
  'node_modules/@huggingface/transformers/dist/transformers.node.mjs',
  'node_modules/onnxruntime-common/package.json',
  'node_modules/sharp/package.json',
  // sharp 0.35 ships its code in dist/ (lib/ holds only types): the ESM entry is what
  // transformers' `import sharp from "sharp"` loads, the CJS one is package.json `main`.
  // A test (packaging-sharp-review.test.ts) pins these to the installed sharp's own fields.
  'node_modules/sharp/dist/index.mjs',
  'node_modules/sharp/dist/index.cjs',
];

/** Packages that must never ship (never loaded at runtime). */
export const FORBIDDEN_PACKAGES = ['onnxruntime-web'];

/** The native packages that need a `.node` binding in app.asar.unpacked for this platform. */
export function nativePackagesFor(platform, arch) {
  return ['onnxruntime-node', `@img/sharp-${platform}-${arch}`];
}

/**
 * @param {{ asarFiles: string[]; unpackedFiles: string[]; platform: string; arch: string }} input
 *   asarFiles: every path in app.asar (unpacked ones included, as `asar list` prints them);
 *   unpackedFiles: every file under app.asar.unpacked. Both relative, forward slashes.
 * @returns {string[]} problems; empty when the embedding runtime will load.
 */
export function embeddingRuntimeProblems({ asarFiles, unpackedFiles, platform, arch }) {
  const norm = (p) => p.replace(/\\/g, '/').replace(/^\/+/, '');
  const inAsar = new Set(asarFiles.map(norm));
  const unpacked = unpackedFiles.map(norm);
  const problems = [];
  for (const file of REQUIRED_IN_ASAR) {
    if (!inAsar.has(file)) problems.push(`${file} is missing from app.asar`);
  }
  for (const name of nativePackagesFor(platform, arch)) {
    const prefix = `node_modules/${name}/`;
    if (!unpacked.some((f) => f.startsWith(prefix) && f.endsWith('.node'))) {
      problems.push(`${name} has no .node binding in app.asar.unpacked`);
    }
  }
  for (const name of FORBIDDEN_PACKAGES) {
    const prefix = `node_modules/${name}/`;
    if ([...inAsar].some((f) => f.startsWith(prefix)) || unpacked.some((f) => f.startsWith(prefix))) {
      problems.push(`${name} ships but is never loaded (exclude it in electron-builder.yml files)`);
    }
  }
  return problems;
}
