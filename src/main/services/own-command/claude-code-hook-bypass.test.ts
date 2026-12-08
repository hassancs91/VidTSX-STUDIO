// Review of M6 (T40, worker 51): everyday rewordings of a direct render that
// the Claude Code hook (docs/render-box/claude-code-hook) lets through.
// Fixed by T131 (worker 52).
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
  'ls *.tsx | xargs -n 1 npx remotion render src/index.ts',
  'stdbuf -oL npx remotion render src/index.ts E01',
  'env -i PATH=/usr/bin npx remotion render src/index.ts E01',
  '! npx remotion render src/index.ts E01',
  'while true; do node scripts/render-all.mjs; done',
  'npx @remotion/cli@4.0.435 render src/index.ts E01',
];

const MUST_PASS = [
  'grep -r "remotion render" src',
  'git commit -m "do npx remotion render later"',
  'echo then npx remotion render',
  'cat scripts/render-all.mjs',
  'node --check scripts/render-all.mjs',
  'timeout 5 node --version',
  'pnpm install',
  'yarn add remotion@4.0.435',
];

describe('T131: the render hook catches everyday rewordings', () => {
  it('each of these direct renders is blocked', () => {
    const missed = MUST_BLOCK.filter((line) => hook.findRenderCommand(line) === null);
    expect(missed).toEqual([]);
  });

  it('commands that only mention the words still pass', () => {
    expect(MUST_PASS.filter((line) => hook.findRenderCommand(line) !== null)).toEqual([]);
  });
});
