// Review of M6 (T40, worker 51): everyday rewordings of a direct render that
// the Claude Code hook (docs/render-box/claude-code-hook) lets through.
// Expected-failure until T131.
import path from 'path';
import { pathToFileURL } from 'url';
import { beforeAll, describe, expect, it } from 'vitest';

const HOOK = path.resolve(__dirname, '../../../../docs/render-box/claude-code-hook/vidtsx-render-hook.mjs');

interface HookModule {
  findRenderCommand(line: unknown): string | null;
}

let hook: HookModule;
beforeAll(async () => {
  hook = (await import(/* @vite-ignore */ pathToFileURL(HOOK).href)) as HookModule;
});

const MUST_BLOCK = [
  'for c in E01 E02; do npx remotion render src/index.ts $c; done',
  'if true; then npx remotion render src/index.ts E01; fi',
  'pnpm remotion render src/index.ts E01',
  'yarn remotion render src/index.ts E01',
  'npx remotion@4.0.435 render src/index.ts E01',
  'nice -n 10 npx remotion render src/index.ts E01',
  'timeout 600 npx remotion render src/index.ts E01',
  'node -r dotenv/config scripts/render-all.mjs E01',
  'python3.12 bake.py',
];

describe('T131: the render hook catches everyday rewordings', () => {
  it.fails('each of these direct renders is blocked', () => {
    const missed = MUST_BLOCK.filter((line) => hook.findRenderCommand(line) === null);
    expect(missed).toEqual([]);
  });
});
