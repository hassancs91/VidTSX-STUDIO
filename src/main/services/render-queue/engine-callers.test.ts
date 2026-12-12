// T23: nothing in the main process renders with Remotion outside the render
// queue. Every file that calls the engine directly is listed here with the
// reason it is allowed; a new direct caller fails this test until it goes
// through the queue (`render-queue/queue-door.ts`) or is added with a reason.

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const MAIN = path.resolve(__dirname, '..', '..');
const ENGINE_CALL = /\b(renderStill|renderFrames|renderMedia|renderComposition)\s*\(/;

const ALLOWED: Record<string, string> = {
  'services/remotion-renderer.ts': 'the engine itself',
  'services/webp/webp-render.ts': 'part of the engine (animated WebP), called only by remotion-renderer.ts',
  'services/render-queue/run-render-job.ts': 'the queue service',
  'services/render-queue/run-still.ts': 'the queue service',
  'services/studio/export-engines/audio-pass.ts': 'a Studio export, run by the queue job (runStudioExport)',
  'services/studio/export-engines/passthrough-browser.ts': 'a Studio export, run by the queue job (runStudioExport)',
  'services/studio/export-engines/remotion-engine.ts': 'a Studio export, run by the queue job (runStudioExport)',
  'services/studio/export-engines/shot-layer-render.ts': 'a Studio export, run by the queue job (runStudioExport)',
  'services/media/remotion-render.ts': 'its render runs inside runQueued (heavy job)',
  'services/tsx-builder/render-prepared-frames.ts': 'its stills run inside runQueued (light job)',
  'services/tsx-builder/build-in-order.ts': 'its frames run inside runQueued (light job)',
  'services/studio/shot-stills.ts': 'its stills run inside runQueued (light job)',
  'services/studio/composite-views.ts': 'its stills run inside runQueued (light job)',
  'services/tsx-builder/builder-spike-assets.ts': 'developer measurement spike, only run with VIDTSX_TSX_BUILDER_SPIKE set; not reachable from the app',
  'services/tsx-builder/builder-spike-gl.ts': 'developer measurement spike, only run with VIDTSX_TSX_BUILDER_SPIKE set; not reachable from the app',
  'services/tsx-builder/builder-spike-probes.ts': 'developer measurement spike, only run with VIDTSX_TSX_BUILDER_SPIKE set; not reachable from the app',
};

/** Source without comments, so a comment naming the engine is no call. */
function code(file: string): string {
  return fs
    .readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [full] : [];
  });
}

describe('direct callers of the render engine (T23)', () => {
  const callers = sourceFiles(MAIN)
    .filter((f) => ENGINE_CALL.test(code(f)))
    .map((f) => path.relative(MAIN, f).split(path.sep).join('/'))
    .sort();

  it('are only the engine, the queue, and code that runs inside a queue job', () => {
    const unexpected = callers.filter((f) => !(f in ALLOWED));
    expect(unexpected, 'Route these through render-queue/queue-door.ts (runQueued)').toEqual([]);
  });

  it('every allowed caller still exists and still calls the engine (the list stays true)', () => {
    expect(Object.keys(ALLOWED).sort().filter((f) => !callers.includes(f))).toEqual([]);
  });

  it('the files that claim to queue their work do call runQueued', () => {
    for (const f of ['services/media/remotion-render.ts', 'services/tsx-builder/render-prepared-frames.ts', 'services/tsx-builder/build-in-order.ts', 'services/studio/shot-stills.ts', 'services/studio/composite-views.ts']) {
      expect(code(path.join(MAIN, f)), f).toMatch(/\brunQueued\s*\(/);
    }
  });
});
