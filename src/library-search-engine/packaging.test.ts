// Bug L2 (GPU e2e 2026-11-10): electron-builder.yml excluded @huggingface/transformers, so library
// search's Smart mode failed in every packaged build ("Cannot find package", vectors 0 / 0 forever).
// These tests pin the packaging rules; scripts/after-pack-check.cjs checks the real package.
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain .mjs build script without type declarations
import { embeddingRuntimeProblems, REQUIRED_IN_ASAR } from '../../scripts/embedding-runtime-check.mjs';

const root = path.resolve(__dirname, '..', '..');

/** The yml's list entries, comments dropped, quotes stripped. */
function ymlEntries(): string[] {
  const text = fs.readFileSync(path.join(root, 'electron-builder.yml'), 'utf-8');
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/#.*$/, '').trim())
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).trim().replace(/^"|"$/g, ''));
}

describe('electron-builder.yml ships the library-search embedding runtime', () => {
  const entries = ymlEntries();

  it('does not exclude @huggingface/transformers or the packages its Node build imports', () => {
    const excluded = entries.filter((e) => e.startsWith('!'));
    for (const name of ['@huggingface/transformers', 'onnxruntime-node', 'onnxruntime-common', 'sharp', '@img']) {
      const whole = [`!node_modules/${name}`, `!node_modules/${name}/**`, `!node_modules/${name}/**/*`];
      expect(excluded.filter((e) => whole.includes(e))).toEqual([]);
    }
    // Trimming transformers is fine (web / min builds, src, types); its Node build is not.
    const trims = excluded.filter((e) => e.startsWith('!node_modules/@huggingface/transformers/'));
    expect(trims.filter((e) => /dist\/\*|transformers\.node\.(mjs|cjs)[,}]|package\.json/.test(e))).toEqual([]);
  });

  it('unpacks the native bindings (onnxruntime-node, sharp + libvips)', () => {
    expect(entries).toContain('node_modules/onnxruntime-node/**');
    expect(entries).toContain('node_modules/@img/**');
  });

  it('keeps onnxruntime-web out (the Node build never imports it)', () => {
    expect(entries).toContain('!node_modules/onnxruntime-web/**/*');
    const nodeBuild = path.join(root, 'node_modules', '@huggingface', 'transformers', 'dist', 'transformers.node.mjs');
    const imports = fs.readFileSync(nodeBuild, 'utf-8').match(/^import .* from "[^".]+";$/gm) ?? [];
    expect(imports.some((line) => line.includes('onnxruntime-web'))).toBe(false);
  });
});

describe('embeddingRuntimeProblems', () => {
  const unpacked = [
    'node_modules/onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime_binding.node',
    'node_modules/@img/sharp-win32-x64/lib/sharp-win32-x64.node',
    'node_modules/@img/sharp-win32-x64/lib/libvips-42.dll',
  ];
  const complete = { asarFiles: [...REQUIRED_IN_ASAR, ...unpacked], unpackedFiles: unpacked, platform: 'win32', arch: 'x64' };

  it('passes a complete package', () => {
    expect(embeddingRuntimeProblems(complete)).toEqual([]);
  });

  it('flags the L2 package (no transformers in the asar)', () => {
    const asarFiles = complete.asarFiles.filter((f: string) => !f.includes('@huggingface/transformers'));
    expect(embeddingRuntimeProblems({ ...complete, asarFiles }).join('\n')).toContain('@huggingface/transformers');
  });

  it('flags a sharp binding left inside the asar', () => {
    const unpackedFiles = unpacked.filter((f) => !f.includes('@img'));
    expect(embeddingRuntimeProblems({ ...complete, unpackedFiles })).toEqual([
      '@img/sharp-win32-x64 has no .node binding in app.asar.unpacked',
    ]);
  });

  it('flags onnxruntime-web shipping', () => {
    const asarFiles = [...complete.asarFiles, 'node_modules/onnxruntime-web/package.json'];
    expect(embeddingRuntimeProblems({ ...complete, asarFiles })[0]).toContain('onnxruntime-web');
  });
});
