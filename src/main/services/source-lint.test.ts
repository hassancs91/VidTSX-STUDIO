import { describe, it, expect, vi } from 'vitest';

vi.mock('../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }) },
}));

import { isShotModuleSpecifier } from '../../shared/studio/shot-lint';
import { checkBuiltSource, checkFilterSource, checkShotSource, classifyShotSource } from './source-lint';

const VALID_SHOT = `import React from 'react';
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion';

export const compositionConfig = {
  id: 'shot',
  width: 1920,
  height: 1080,
  fps: 30,
  durationInFrames: 150
};

export default function Shot() {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  return <AbsoluteFill style={{ background: '#111' }}>{frame / fps}</AbsoluteFill>;
}
`;

describe('checkShotSource (acceptance-gate table)', () => {
  it('accepts a react+remotion single-file shot with config and default export', async () => {
    expect(await checkShotSource(VALID_SHOT)).toEqual({ ok: true, errors: [] });
  });

  it('accepts the @vidtsx/kit import (SHOT_QUALITY_DESIGN Q4 — the one widened entry)', async () => {
    const shot = `import { BrowserWindow, EASINGS } from '@vidtsx/kit';\n${VALID_SHOT}`;
    expect(await checkShotSource(shot)).toEqual({ ok: true, errors: [] });
  });

  it("accepts remotion's own subpaths (END_TO_END_PLAN T7: a bundled shot keeps them external)", async () => {
    const shot = [
      "import { NoReactInternals } from 'remotion/no-react';",
      "import { VERSION } from 'remotion/version';",
      VALID_SHOT,
    ].join('\n');
    expect(await checkShotSource(shot)).toEqual({ ok: true, errors: [] });
    expect(isShotModuleSpecifier('remotion/no-react')).toBe(true);
    expect(isShotModuleSpecifier('remotion/version')).toBe(true);
  });

  it('still rejects a remotion subpath that is not one of its entry points, and every other package', async () => {
    for (const spec of ['remotion/foo', 'remotion/dist/esm/no-react.mjs', '@remotion/google-fonts/Inter', 'react-dom']) {
      expect(isShotModuleSpecifier(spec)).toBe(false);
      const result = await checkShotSource(`import x from '${spec}';\n${VALID_SHOT}`);
      expect(result.ok).toBe(false);
      expect(result.errors.join(' ')).toMatch(/only import from 'react', 'remotion', and '@vidtsx\/kit'/);
    }
  });

  it.each([
    ['third-party package', `import _ from 'lodash';`, /only import from 'react', 'remotion', and '@vidtsx\/kit'/],
    ['react subpath', `import { jsx } from 'react/jsx-runtime';`, /only import from/],
    ['remotion subpath', `import { Player } from '@remotion/player';`, /only import from/],
    ['kit subpath', `import { EASINGS } from '@vidtsx/kit/easings';`, /only import from/],
    ['other @vidtsx package', `import x from '@vidtsx/other';`, /only import from/],
    ['relative import', `import { helper } from './helper';`, /single-file/],
    ['parent-relative import', `import x from '../shared';`, /single-file/],
    ['dynamic import', `const m = import('three');`, /only import from/],
    ['require call', `const fs = require('fs');`, /only import from/],
  ])('rejects a %s', async (_label, line, pattern) => {
    const result = await checkShotSource(`${line}\n${VALID_SHOT}`);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(pattern);
  });

  it('rejects a missing default export', async () => {
    const result = await checkShotSource(VALID_SHOT.replace('export default function Shot', 'export function Shot'));
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/default export/);
  });

  it('rejects a missing compositionConfig export', async () => {
    const result = await checkShotSource(VALID_SHOT.replace('export const compositionConfig', 'const compositionConfig'));
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/compositionConfig/);
  });

  it('rejects shown export default / compositionConfig in a template literal when no real export exists', async () => {
    const fakeOnly = `
      import React from 'react';
      const demo = \`
        export const compositionConfig = { id: 'fake', fps: 30, durationInFrames: 30, width: 100, height: 100 };
        export default function Fake() { return null; }
      \`;
      export function Real() { return <pre>{demo}</pre>; }
    `;
    const result = await checkShotSource(fakeOnly);
    expect(result.ok).toBe(false);
    expect(result.errors.join(' ')).toMatch(/default export/);
    expect(result.errors.join(' ')).toMatch(/compositionConfig/);
  });

  it('collects multiple violations at once (one fix-loop round, all reasons)', async () => {
    const result = await checkShotSource(`import x from 'three';\nimport y from './y';\nconst nothing = 1;`);
    expect(result.ok).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(4);
  });
});

describe('checkShotSource: code shown on screen', () => {
  it.each([
    ['a multi-line template literal', "const shown = `\nimport fs from 'node:fs'\nconst x = require('fs')\n`;"],
    ['a string', `const shown = "import fs from 'fs'; require('fs')";`],
    ['a block comment', "/*\nimport fs from 'fs'\n*/"],
    ['a line comment', "// import fs from 'fs'; import('fs')"],
    ['JSX text', "const Shown = () => <pre>\nimport fs from 'fs'\nrequire('fs')\n</pre>;"],
  ])('accepts an import written as text in %s', async (_label, line) => {
    expect(await checkShotSource(`${VALID_SHOT}\n${line}`)).toEqual({ ok: true, errors: [] });
  });

  it.each([
    ['an import over several lines', "import {\n  a,\n  b,\n} from 'three';"],
    ['an import without spaces', "import{a}from'three';"],
    ['a second statement on one line', "const one = 1; import x from 'three';"],
    ['a bare import', "import 'three';"],
    ['a re-export', "export * from 'three';"],
    ['require() inside ${...}', "const s = `x ${require('three')}`;"],
    ['import() inside ${...}', "const s = `x ${import('three')}`;"],
  ])('refuses %s', async (_label, line) => {
    const result = await checkShotSource(`${line}\n${VALID_SHOT}`);
    expect(result.ok).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toContain('Import "three" is not allowed');
  });

  it.each([
    ['import() with ${}', 'import(`./parts/${n}.tsx`)'],
    ['require() with +', "require('./parts/' + n + '.ts')"],
  ])('calls a computed file import a relative import, not a compile error: %s', async (_label, call) => {
    const source = `${VALID_SHOT}\nexport const load = (n) => ${call};`;
    const result = await checkShotSource(source);
    expect(result).toEqual({ ok: false, errors: [expect.stringContaining('Import "./parts/*" is not allowed: a composition is single-file')] });
    expect(await classifyShotSource(source)).toMatchObject({ syntaxError: false, localFiles: ['./parts/*'], packages: [], canConform: false });
  });

  it('refuses an import behind a switched-off constant, which the render bundle still follows', async () => {
    const withDebug = (specifier: string) =>
      VALID_SHOT.replace('const frame', `const DEBUG = false;\n  const debug = DEBUG ? require('${specifier}') : null;\n  const frame`);
    expect((await checkShotSource(withDebug('not-there-pkg'))).errors).toEqual([expect.stringContaining('Import "not-there-pkg" is not allowed')]);
    expect(await classifyShotSource(withDebug('./debug-panel'))).toMatchObject({ localFiles: ['./debug-panel'], canConform: false });
  });

  it('answers a source that does not parse with a plain syntax message, never "no imports"', async () => {
    const result = await checkShotSource(`${VALID_SHOT}\nconst = 1;`);
    expect(result).toMatchObject({ ok: false, unreadable: true });
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).toMatch(/^The source does not compile: .*\(line \d+, column \d+\)$/);
  });
});

describe('the other rule sets read the same way', () => {
  it('a built composition meets the shot rules and the Creator list', async () => {
    expect((await checkBuiltSource(VALID_SHOT)).ok).toBe(true);
    const kit = await checkBuiltSource(`import { x } from '@vidtsx/kit';\n${VALID_SHOT}`);
    expect(kit.errors).toEqual([expect.stringContaining('is not available')]);
    expect((await checkBuiltSource(`import x from 'lodash';\n${VALID_SHOT}`)).errors).toHaveLength(2);
  });

  it('a filter may not import anything, but may mention it', async () => {
    const filter = 'var stdin_default = { id: "x", render() {} };\nexport {\n  stdin_default as default\n};\n';
    expect(await checkFilterSource(`${filter}const help = \`\nimport x from 'y'\n\`;`)).toEqual({ ok: true, errors: [] });
    for (const line of ["import React from 'react';", "import { x } from './core/canvas.js';", "const m = import('x');", "const fs = require('fs');"]) {
      expect((await checkFilterSource(`${line}\n${filter}`)).errors.join(' ')).toContain('no imports at all');
    }
    expect(await checkFilterSource('export default {')).toMatchObject({ ok: false, unreadable: true });
  });

  it('sorts only real imports for Convert, and never offers it for a source that does not parse', async () => {
    const shown = await classifyShotSource(`import gsap from 'gsap';\nconst s = \`\nimport x from './local'\n\`;\n${VALID_SHOT}`);
    expect(shown).toMatchObject({ packages: ['gsap'], localFiles: [], otherErrors: [], canConform: true });
    expect(await classifyShotSource(`${VALID_SHOT}\nconst = 1;`)).toMatchObject({ syntaxError: true, canConform: false });
  });
});
