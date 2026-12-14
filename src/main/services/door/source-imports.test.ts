import { describe, expect, it } from 'vitest';
import { badSourceImport, sourceImportRefusal } from './source-imports';

describe('badSourceImport', () => {
  it('accepts a self-contained file with shipped packages only', async () => {
    const code = "import React from 'react';\nimport { AbsoluteFill } from 'remotion';\nimport { fade } from '@remotion/transitions/fade';\nconst s = 'import x from \"./nope\"';\n";
    expect(await badSourceImport(code)).toBeNull();
  });

  it('names a relative import', async () => {
    expect(await badSourceImport("import { Box } from './parts/box';")).toContain('"./parts/box"');
    expect(await badSourceImport("import dot from '../dot.png';")).toContain('"../dot.png"');
  });

  it('names an absolute path, a URL and a package the app does not ship', async () => {
    expect(await badSourceImport("import x from 'C:/work/x';")).toContain('"C:/work/x"');
    expect(await badSourceImport("import x from 'https://esm.sh/gsap';")).toContain('"https://esm.sh/gsap"');
    expect(await badSourceImport("import gsap from 'gsap';")).toBe('The import "gsap" is not a package the app ships.');
    expect(await badSourceImport("const fs = require('fs');")).toContain('"fs"');
    expect(await badSourceImport("const m = await import('child_process');")).toContain('"child_process"');
  });

  it('names a file path put together at run time, as the source\'s own fault', async () => {
    for (const code of ['export const a = (n) => import(`./parts/${n}.tsx`);', "export const a = (n) => require('./parts/' + n);"]) {
      const refusal = await sourceImportRefusal(code);
      expect(refusal?.error).toContain('The import "./parts/*" points to another file.');
      expect(refusal?.status).toBeUndefined();
    }
  });
});
