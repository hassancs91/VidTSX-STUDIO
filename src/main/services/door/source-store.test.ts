import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { createSourceStore, storedSourceName } from './source-store';
import { checkDoorSubmit, type DoorSubmit } from './submit-check';

const GOOD = "import React from 'react';\nimport { AbsoluteFill } from 'remotion';\nexport default () => <AbsoluteFill />;\n";
let root: string;
let folder: string;
const submit = (over: Partial<DoorSubmit>): DoorSubmit => ({ codec: 'h264', source: GOOD, ...over });
const store = () => createSourceStore({ folder: () => folder });

beforeEach(() => {
  root = mkdtempSync(path.join(os.tmpdir(), 'door-sources-'));
  folder = path.join(root, 'door-sources');
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe('storedSourceName', () => {
  it('keeps only letters, digits, _ and - from the caller name and adds a fresh id', () => {
    expect(storedSourceName('../../evil', 'x')).toBe('evil-x.tsx');
    expect(storedSourceName('..\\..\\Windows\\win.ini', 'x')).toBe('Windowswinini-x.tsx');
    expect(storedSourceName('my shot.tsx', 'x')).toBe('myshot-x.tsx');
    expect(storedSourceName(undefined, 'x')).toBe('x.tsx');
    expect(storedSourceName('a')).not.toBe(storedSourceName('a'));
  });
});

describe('source store', () => {
  it('stores good source in its own folder under a generated name', async () => {
    const r = await store().store(submit({ sourceName: 'intro' }));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(path.dirname(r.filePath)).toBe(folder);
    expect(path.basename(r.filePath)).toMatch(/^intro-[0-9a-f-]{36}\.tsx$/);
    expect(existsSync(r.filePath)).toBe(true);
  });

  it('a name with ../ cannot leave the folder', async () => {
    const checked = checkDoorSubmit({ source: GOOD, sourceName: '../../../outside/x' });
    expect(checked.ok).toBe(true);
    if (!checked.ok) return;
    const r = await store().store(checked.value);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(path.dirname(r.filePath)).toBe(folder);
    expect(existsSync(path.join(root, 'outside'))).toBe(false);
  });

  it('refuses a relative import or an unshipped package, naming it, and stores nothing', async () => {
    const rel = await store().store(submit({ source: `import { Box } from './box';\n${GOOD}` }));
    expect(rel).toMatchObject({ ok: false, field: 'source' });
    expect(rel.ok ? '' : rel.error).toContain('"./box"');
    const pkg = await store().store(submit({ source: `import gsap from 'gsap';\n${GOOD}` }));
    expect(pkg.ok ? '' : pkg.error).toContain('"gsap"');
    expect(existsSync(folder)).toBe(false);
  });

  it("refuses source that does not compile with the compiler's first error, and stores nothing", async () => {
    const r = await store().store(submit({ source: 'export default () => <div>;\n' }));
    expect(r).toMatchObject({ ok: false, field: 'source' });
    expect(r.ok ? '' : r.error).toMatch(/^The source does not compile: .+\(line \d+, column \d+\)$/);
    expect(existsSync(folder)).toBe(false);
  });

  it('passes on a compiler that did not run as a 500, not a compile refusal, and stores nothing (T140)', async () => {
    const broken = createSourceStore({ folder: () => folder, compile: async () => ({ ok: false, error: 'compiler did not run', status: 500 }) });
    const r = await broken.store(submit({}));
    expect(r).toEqual({ ok: false, field: 'source', error: 'compiler did not run', status: 500 });
    expect(existsSync(folder)).toBe(false);
  });

  it('removes stored files on request and never a file outside its folder', async () => {
    const s = store();
    const a = await s.store(submit({}));
    if (!a.ok) throw new Error('not stored');
    const outside = path.join(root, `x-${'0'.repeat(8)}-0000-0000-0000-${'0'.repeat(12)}.tsx`);
    writeFileSync(outside, 'keep');
    const thumb = a.filePath.replace(/\.tsx$/, '.thumb.gif');
    writeFileSync(thumb, 'gif');
    expect(await s.remove([a.filePath, outside])).toBe(1);
    expect(existsSync(a.filePath)).toBe(false);
    expect(existsSync(thumb)).toBe(false);
    expect(existsSync(outside)).toBe(true);
  });

  it('a sweep keeps held files and the render wrapper, removes the rest', async () => {
    const s = store();
    const held = await s.store(submit({}));
    const orphan = await s.store(submit({}));
    if (!held.ok || !orphan.ok) throw new Error('not stored');
    writeFileSync(path.join(folder, '_vidtsx_root_abc123.tsx'), 'wrapper');
    writeFileSync(orphan.filePath.replace(/\.tsx$/, '.thumb.gif'), 'gif');
    expect(await s.sweep([held.filePath, 'C:/elsewhere/x.tsx'])).toBe(1);
    expect(readdirSync(folder).sort()).toEqual(['_vidtsx_root_abc123.tsx', path.basename(held.filePath)].sort());
  });

  it('a sweep of a folder that does not exist removes nothing', async () => {
    expect(await store().sweep([])).toBe(0);
  });
});
