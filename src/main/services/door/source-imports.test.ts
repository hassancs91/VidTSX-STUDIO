import { describe, expect, it } from 'vitest';
import { badSourceImport } from './source-imports';

describe('badSourceImport', () => {
  it('accepts a self-contained file with shipped packages only', () => {
    const code = "import React from 'react';\nimport { AbsoluteFill } from 'remotion';\nimport { fade } from '@remotion/transitions/fade';\nconst s = 'import x from \"./nope\"';\n";
    expect(badSourceImport(code)).toBeNull();
  });

  it('names a relative import', () => {
    expect(badSourceImport("import { Box } from './parts/box';")).toContain('"./parts/box"');
    expect(badSourceImport("import dot from '../dot.png';")).toContain('"../dot.png"');
  });

  it('names an absolute path, a URL and a package the app does not ship', () => {
    expect(badSourceImport("import x from 'C:/work/x';")).toContain('"C:/work/x"');
    expect(badSourceImport("import x from 'https://esm.sh/gsap';")).toContain('"https://esm.sh/gsap"');
    expect(badSourceImport("import gsap from 'gsap';")).toBe('The import "gsap" is not a package the app ships.');
    expect(badSourceImport("const fs = require('fs');")).toContain('"fs"');
    expect(badSourceImport("const m = await import('child_process');")).toContain('"child_process"');
  });
});
