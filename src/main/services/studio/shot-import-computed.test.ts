// A React file that loads its own files by a computed path (`require('./parts/'
// + n)`) still imports as one shot: the gate calls it a relative import, so the
// real bundler gets it and puts those files inside. The same goes for a file
// it loads behind a switched-off constant, which the bundler follows too.
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

let root = '';
vi.mock('electron', () => ({ app: { getPath: () => root, isPackaged: false, getAppPath: () => process.cwd(), on: vi.fn() } }));
vi.mock('./studio-paths', () => ({ getProjectDir: async () => root }));

import { importShot } from './shot-import';

const SOURCE = `import React from 'react';
import { Card } from './Card';
export const compositionConfig = { id: 'multi', durationInFrames: 30, fps: 30, width: 100, height: 100 };
const part = (n) => require('./parts/' + n + '.ts').label;
export default function Multi() { return <Card>{part('one')}{part('two')}</Card>; }
`;

beforeAll(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'shot-import-computed-'));
  await fs.mkdir(path.join(root, 'shots'));
  await fs.mkdir(path.join(root, 'downloads', 'parts'), { recursive: true });
  await fs.writeFile(path.join(root, 'downloads', 'multi.tsx'), SOURCE);
  await fs.writeFile(path.join(root, 'downloads', 'Card.tsx'), "import React from 'react';\nexport const Card = ({ children }) => <div>{children}</div>;\n");
  await fs.writeFile(path.join(root, 'downloads', 'parts', 'one.ts'), "export const label = 'first part';\n");
  await fs.writeFile(path.join(root, 'downloads', 'parts', 'two.ts'), "export const label = 'second part';\n");
});
afterAll(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

it('bundles the files a computed path can name into the shot', async () => {
  const outcome = await importShot({ projectId: 'p1', sourcePath: path.join(root, 'downloads', 'multi.tsx') });
  expect(outcome.error).toBeUndefined();
  const code = await fs.readFile(path.join(root, 'shots', outcome.shotId!, 'v1.tsx'), 'utf-8');
  expect(code).toContain('first part');
  expect(code).toContain('second part');
}, 30_000);

it('bundles a file loaded behind a switched-off constant into the shot', async () => {
  const source = `import React from 'react';
export const compositionConfig = { id: 'debug', durationInFrames: 30, fps: 30, width: 100, height: 100 };
export default function Multi() { const DEBUG = false; return <div>{DEBUG ? require('./debug-panel').label : null}</div>; }
`;
  await fs.writeFile(path.join(root, 'downloads', 'debug.tsx'), source);
  await fs.writeFile(path.join(root, 'downloads', 'debug-panel.ts'), "export const label = 'debug text';\n");
  const outcome = await importShot({ projectId: 'p1', sourcePath: path.join(root, 'downloads', 'debug.tsx') });
  expect(outcome.error).toBeUndefined();
  const code = await fs.readFile(path.join(root, 'shots', outcome.shotId!, 'v1.tsx'), 'utf-8');
  expect(code).not.toContain('./debug-panel');
}, 30_000);
