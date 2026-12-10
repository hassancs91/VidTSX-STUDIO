// Review T35, finding T122: TSX source sent through the door could reach files
// outside itself. The import check used to read imports with a one-line regex,
// so a multi-line import, `from"x"` with no space, and a shipped package's
// subpath that climbs out (`world-atlas/../../..`, which webpack resolves to
// any file on the same drive) all passed, and the render bundle then inlined
// that file (a .json as data, an image as an asset). Fixed by T122: imports are
// read from the parsed source; the bundle also confines resolved files
// (bundle-confine.test.ts).

import { describe, expect, it } from 'vitest';
import { badSourceImport } from './source-imports';

describe('badSourceImport refuses every way out of the file (T122)', () => {
  it('refuses a relative import written over several lines', async () => {
    const code = "import {\n  version,\n} from '../settings/secret.json';\nexport default () => null;\n";
    expect(await badSourceImport(code)).toContain('"../settings/secret.json"');
  });

  it('refuses an absolute import with no space after "from"', async () => {
    expect(await badSourceImport("import data from'C:/Users/someone/.claude/.credentials.json';")).toContain('"C:/Users/someone/.claude/.credentials.json"');
  });

  it('refuses a shipped package subpath that climbs out of node_modules', async () => {
    expect(await badSourceImport("import data from 'world-atlas/../../../../../../Users/someone/secret.json';")).toContain('"world-atlas/../../../../../../Users/someone/secret.json"');
    expect(await badSourceImport("import data from 'world-atlas/..\\\\..\\\\x.json';")).toContain('not a plain package path');
    expect(await badSourceImport("import data from 'world-atlas/./countries-110m.json';")).toContain('not a plain package path');
  });

  it('refuses webpack file reach-outs that are not import statements', async () => {
    expect(await badSourceImport("const all = require.context('C:/Users', true, /\\.png$/);")).toContain('"require.context"');
    expect(await badSourceImport("const img = new URL('../../../Pictures/me.png', import.meta.url).href;")).toContain('"import.meta"');
    expect(await badSourceImport("define(['../x.json'], function (x) { return x; });")).toContain('"define"');
  });

  it('refuses export-from and keeps unused imports in view', async () => {
    expect(await badSourceImport("export * from '../other';")).toContain('"../other"');
    expect(await badSourceImport("export { a } from\"./a\";")).toContain('"./a"');
    expect(await badSourceImport("import unused from '../unused.json';\nexport default () => null;")).toContain('"../unused.json"');
  });

  it('still accepts shipped subpaths, local names and look-alike text', async () => {
    const code = [
      "import { fade } from '@remotion/transitions/fade';",
      "import countries from 'world-atlas/countries-110m.json';",
      "const define = (x: number) => x; define(1);",
      "const s = 'import.meta require.context(\"C:/\")';",
      "export default () => null;",
    ].join('\n');
    expect(await badSourceImport(code)).toBeNull();
  });

  it('answers a parse error plainly instead of passing it', async () => {
    expect(await badSourceImport('import {')).toMatch(/^The source does not compile: .*\(line 1/);
  });
});
