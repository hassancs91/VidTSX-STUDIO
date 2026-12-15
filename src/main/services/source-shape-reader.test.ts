import { describe, expect, it } from 'vitest';
import { readCompositionShape } from './source-shape-reader';

describe('readCompositionShape (1.6.2 Item 3)', () => {
  it('ignores compositionConfig and export default shown in template literals, strings, comments, and JSX', async () => {
    const src = `
      import React from 'react';
      // export const compositionConfig = { id: 'comment', fps: 10, durationInFrames: 10, width: 100, height: 100 };
      /* export default function FakeComment() {} */
      const demo1 = "export const compositionConfig = { id: 'str', fps: 12, durationInFrames: 12, width: 100, height: 100 };";
      const demo2 = \`
        export const compositionConfig = { id: 'tpl', fps: 24, durationInFrames: 24, width: 200, height: 200 };
        export default function FakeTpl() { return null; }
      \`;
      export const compositionConfig = {
        id: 'real-shot',
        fps: 60,
        durationInFrames: 180,
        width: 1080,
        height: 1920,
      };
      export default function RealShot() {
        return <pre>{"export const compositionConfig = { id: 'jsx' };"}{demo1}{demo2}</pre>;
      }
    `;
    const shape = await readCompositionShape(src);
    expect(shape.ok).toBe(true);
    expect(shape.hasDefault).toBe(true);
    expect(shape.hasConfig).toBe(true);
    expect(shape.componentName).toBe('RealShot');
    expect(shape.config).toEqual({
      id: 'real-shot',
      fps: 60,
      durationInFrames: 180,
      width: 1080,
      height: 1920,
      durationInSeconds: undefined,
    });
  });

  it('reports hasDefault=false when export default appears only as shown text', async () => {
    const src = `
      const shown = \`export default function Fake() { return null; }\`;
      export const compositionConfig = { id: 'no-def', fps: 30, durationInFrames: 60, width: 1920, height: 1080 };
      export function NamedOnly() { return <pre>{shown}</pre>; }
    `;
    const shape = await readCompositionShape(src);
    expect(shape.ok).toBe(true);
    expect(shape.hasDefault).toBe(false);
    expect(shape.hasConfig).toBe(true);
    expect(shape.componentName).toBe('NamedOnly');
  });

  it('supports nested objects, arrays, apostrophes/quotes in strings, booleans, and null', async () => {
    const src = `
      export const compositionConfig = {
        id: "Hasan's \\"demo\\"",
        fps: 30,
        durationInFrames: 90,
        width: 1920,
        height: 1080,
        nested: { deep: { a: [1, 2, { b: 'ok' }] }, flag: true },
        tags: ['code', 'demo'],
        enabled: true,
        draft: false,
        empty: null,
      };
      export default function Shot() { return null; }
    `;
    const shape = await readCompositionShape(src);
    expect(shape.ok).toBe(true);
    expect(shape.config).toEqual({
      id: 'Hasan\'s "demo"',
      fps: 30,
      durationInFrames: 90,
      width: 1920,
      height: 1080,
      durationInSeconds: undefined,
    });
  });

  it('computes durationInFrames from durationInSeconds', async () => {
    const src = `
      export const compositionConfig = {
        id: 'sec',
        fps: 30,
        durationInSeconds: 4.5,
        width: 1280,
        height: 720,
      };
      export default function Shot() { return null; }
    `;
    const shape = await readCompositionShape(src);
    expect(shape.ok).toBe(true);
    expect(shape.config).toEqual({
      id: 'sec',
      fps: 30,
      durationInSeconds: 4.5,
      durationInFrames: 135,
      width: 1280,
      height: 720,
    });
  });

  it('supports as const, satisfies, and folded arithmetic (5 * 30 -> 150)', async () => {
    const asConst = `
      export const compositionConfig = {
        id: 'folded-const',
        fps: 30,
        durationInFrames: 5 * 30,
        width: 1920,
        height: 1080,
      } as const;
      export default function A() { return null; }
    `;
    const satisfiesSrc = `
      type Cfg = { id: string; fps: number; durationInFrames: number; width: number; height: number };
      export const compositionConfig = {
        id: 'folded-sat',
        fps: 24,
        durationInFrames: 2 * 24 + 12,
        width: 1080,
        height: 1920,
      } satisfies Cfg;
      const B = () => null;
      export default B;
    `;
    const s1 = await readCompositionShape(asConst);
    expect(s1.config).toMatchObject({ id: 'folded-const', fps: 30, durationInFrames: 150 });
    const s2 = await readCompositionShape(satisfiesSrc);
    expect(s2.config).toMatchObject({ id: 'folded-sat', fps: 24, durationInFrames: 60 });
    expect(s2.componentName).toBe('B');
  });

  it('refuses a non-literal compositionConfig with a plain reason', async () => {
    const src = `
      function computeFrames() { return Math.random() * 100; }
      export const compositionConfig = {
        id: 'dyn',
        fps: 30,
        durationInFrames: computeFrames(),
        width: 1920,
        height: 1080,
      };
      export default function Dyn() { return null; }
    `;
    const shape = await readCompositionShape(src);
    expect(shape.ok).toBe(true);
    expect(shape.hasConfig).toBe(true);
    expect(shape.config).toBeNull();
    expect(shape.configError).toMatch(/plain literal values/);
  });

  it('returns ok=false with a plain error on syntax errors', async () => {
    const shape = await readCompositionShape('export const compositionConfig = { id: "bad", ');
    expect(shape.ok).toBe(false);
    expect(shape.config).toBeNull();
    expect(shape.configError).toBeTruthy();
  });

  it('handles aliased export { cfg as compositionConfig }', async () => {
    const src = `
      const cfg = { id: 'aliased', fps: 30, durationInFrames: 75, width: 1280, height: 720 };
      export { cfg as compositionConfig };
      export default () => null;
    `;
    const shape = await readCompositionShape(src);
    expect(shape.ok).toBe(true);
    expect(shape.hasConfig).toBe(true);
    expect(shape.hasDefault).toBe(true);
    expect(shape.componentName).toBe('UserComponent');
    expect(shape.config).toMatchObject({ id: 'aliased', durationInFrames: 75 });
  });

  it('handles regex literals after division and after if/while/for headers', async () => {
    const afterDiv = `
      const ratio = 10 / /foo"bar/.source.length;
      export const compositionConfig = { id: 'div-re', fps: 30, durationInFrames: 90, width: 1920, height: 1080 };
      export default function Shot() { return ratio; }
    `;
    const afterLoop = `
      let cond = false;
      const s = 'x';
      while (cond) {
        /foo"bar/.test(s);
      }
      function helper(flag: boolean) {
        if (flag) {
          /foo}bar/.test(s);
        }
      }
      export const compositionConfig = { id: 'loop-re', fps: 30, durationInFrames: 120, width: 1920, height: 1080 };
      export default function Shot() { helper(cond); return null; }
    `;
    const s1 = await readCompositionShape(afterDiv);
    expect(s1.config).toMatchObject({ id: 'div-re', durationInFrames: 90 });
    const s2 = await readCompositionShape(afterLoop);
    expect(s2.config).toMatchObject({ id: 'loop-re', durationInFrames: 120 });
  });

  it('rejects trailing operators after a compositionConfig object literal', async () => {
    const trailingOp = `
      export const compositionConfig = { id: 'x', fps: 30, durationInFrames: 300, width: 1920, height: 1080 } + '';
      export default function Shot() { return null; }
    `;
    const trailingParenOp = `
      export const compositionConfig = ({ id: 'x', fps: 30, durationInFrames: 300, width: 1920, height: 1080 }) + '';
      export default function Shot() { return null; }
    `;
    const s1 = await readCompositionShape(trailingOp);
    expect(s1.ok).toBe(true);
    expect(s1.config).toBeNull();
    expect(s1.configError).toMatch(/plain object literal/);
    const s2 = await readCompositionShape(trailingParenOp);
    expect(s2.ok).toBe(true);
    expect(s2.config).toBeNull();
    expect(s2.configError).toMatch(/plain object literal/);
  });

  it('clones cached shapes so caller mutations do not poison the cache', async () => {
    const src = `
      export const compositionConfig = { id: 'cached', fps: 30, durationInFrames: 150, width: 1920, height: 1080 };
      export default function CachedShot() { return null; }
    `;
    const first = await readCompositionShape(src);
    expect(first.config?.durationInFrames).toBe(150);
    first.config!.durationInFrames = 999;
    first.exports.push('MUTATED');

    const second = await readCompositionShape(src);
    expect(second.config?.durationInFrames).toBe(150);
    expect(second.exports).not.toContain('MUTATED');
  });

  it('prefers PascalCase component over ALL_CAPS constants when no default export exists', async () => {
    const src = `
      export const FPS = 30;
      export function MyShot() { return null; }
    `;
    const shape = await readCompositionShape(src);
    expect(shape.hasDefault).toBe(false);
    expect(shape.componentName).toBe('MyShot');
  });
});
