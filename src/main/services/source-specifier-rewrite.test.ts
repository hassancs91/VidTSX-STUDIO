import { describe, expect, it } from 'vitest';
import { rewriteSourceSpecifier } from './source-specifier-rewrite';

const KIT = '@vidtsx/kit';
const TO = './studio-entry-p-kit-1.0.0/index.tsx';

describe('rewriteSourceSpecifier', () => {
  it('rewrites every import of the module, any quote style and kind', async () => {
    const source = [
      `import { BrowserWindow } from '@vidtsx/kit';`,
      `import {\n  EASINGS,\n} from "@vidtsx/kit";`,
      `export { X } from'@vidtsx/kit';`,
      `const lazy = import('@vidtsx/kit');`,
      `const label = "@vidtsx/kit stays untouched in strings";`,
    ].join('\n');
    const out = await rewriteSourceSpecifier(source, KIT, TO);
    expect(out.split(TO)).toHaveLength(5);
    expect(out).not.toMatch(/from\s*['"]@vidtsx\/kit['"]/);
    expect(out).toContain('stays untouched in strings');
  });

  it('leaves the same words alone when they are shown on screen', async () => {
    const shown = "const code = `\nimport { EASINGS } from '@vidtsx/kit';\n`;\n// from '@vidtsx/kit'\nconst El = () => <p title=\"@vidtsx/kit\">from '@vidtsx/kit'</p>;";
    expect(await rewriteSourceSpecifier(shown, KIT, TO)).toBe(shown);
    const both = `import { EASINGS } from '@vidtsx/kit';\n${shown}`;
    expect(await rewriteSourceSpecifier(both, KIT, TO)).toBe(`import { EASINGS } from '${TO}';\n${shown}`);
  });

  it('throws on a source that does not parse', async () => {
    await expect(rewriteSourceSpecifier("const = '@vidtsx/kit';", KIT, TO)).rejects.toThrow();
  });
});
