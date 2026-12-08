// Review T35, finding T122: TSX source sent through the door can still reach
// files outside itself. The import check reads imports with a one-line regex,
// so a multi-line import, `from"x"` with no space, and a shipped package's
// subpath that climbs out (`world-atlas/../../..`, which webpack resolves to
// any file on the same drive) all pass, and the render bundle then inlines that
// file (a .json as data, an image as an asset). Expected failures until T122.

import { describe, expect, it } from 'vitest';
import { badSourceImport } from './source-imports';

describe('badSourceImport refuses every way out of the file (T122)', () => {
  it.fails('refuses a relative import written over several lines', () => {
    const code = "import {\n  version,\n} from '../settings/secret.json';\nexport default () => null;\n";
    expect(badSourceImport(code)).not.toBeNull();
  });

  it.fails('refuses an absolute import with no space after "from"', () => {
    expect(badSourceImport("import data from'C:/Users/someone/.claude/.credentials.json';")).not.toBeNull();
  });

  it.fails('refuses a shipped package subpath that climbs out of node_modules', () => {
    expect(badSourceImport("import data from 'world-atlas/../../../../../../Users/someone/secret.json';")).not.toBeNull();
  });

  it.fails('refuses webpack file reach-outs that are not import statements', () => {
    expect(badSourceImport("const all = require.context('C:/Users', true, /\\.png$/);")).not.toBeNull();
    expect(badSourceImport("const img = new URL('../../../Pictures/me.png', import.meta.url).href;")).not.toBeNull();
  });
});
