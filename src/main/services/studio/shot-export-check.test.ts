// The whole export check on one source, with the words the user reads. Each row
// of the table in internal/release-1.6.1/PLAN.md step 1 is here.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import os from 'node:os';

vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => os.tmpdir(), getPath: () => os.tmpdir(), on: vi.fn() } }));
vi.mock('../../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }) },
}));
vi.mock('../module-server', () => ({ ensureModuleServer: async () => undefined, getModuleServerBaseUrl: () => server.url }));

import { checkShotForExport } from './shot-export-check';

const server = vi.hoisted(() => ({ url: 'http://127.0.0.1:1' as string | null }));
beforeEach(() => {
  server.url = 'http://127.0.0.1:1';
});

const CONFIG = `export const compositionConfig = { id: 'shot', fps: 30, width: 1280, height: 720, durationInFrames: 60 };`;
const shot = ({ head = '', body = 'null', config = CONFIG } = {}) =>
  `import React from 'react';\n${head}\n${config}\nexport default function Shot() { return ${body}; }\n`;
const problemOf = async (source: string) => (await checkShotForExport(source, 'intro@1')).problem;

describe('checkShotForExport', () => {
  it.each([
    ['a template literal', shot({ head: "const code = `\nimport fs from 'node:fs'\nrequire('three')\n`;", body: '<pre>{code}</pre>' })],
    ['a block comment', shot({ head: "/*\nimport fs from 'node:fs'\n*/" })],
    ['JSX text', shot({ body: "<pre>\nimport fs from 'fs'\n</pre>" })],
  ])('accepts imports that are only shown: %s', async (_where, source) => {
    expect(await checkShotForExport(source, 'intro@1')).toEqual({ problem: null, checked: true });
  });

  it.each([
    ['require() inside ${...}', shot({ body: "<p>{`${require('three').REVISION}`}</p>" })],
    ['import() inside ${...}', shot({ body: "<p>{`${import('three')}`}</p>" })],
    ['a static import over several lines', shot({ head: "import {\n  Mesh,\n} from 'three';" })],
    ['behind a switched-off constant', shot({ head: 'const DEBUG = false;', body: "<p>{DEBUG ? require('three') : null}</p>" })],
    ['no spaces, second statement on the line', shot({ head: "const a = 1; import{Mesh}from'three'" })],
  ])('refuses a real import: %s', async (_where, source) => {
    expect(await checkShotForExport(source, 'intro@1')).toEqual({
      problem: 'It uses "three", which export does not support. Ask the assistant for a version without it.',
      checked: true,
    });
  });

  it('says what is wrong and what to do, without developer words', async () => {
    expect(await problemOf(shot({ head: "import 'a'; import 'b'; import 'c'; import 'd';" }))).toBe(
      'It uses "a", "b" and 2 more, which export does not support. Ask the assistant for a version without them.',
    );
    expect(await problemOf(shot({ head: "import { x } from './helper';" }))).toBe(
      'It needs code from another file, "./helper". Import the shot again to bring that code along.',
    );
    const noLength = 'Its code does not give a length and size that export can read. Ask the assistant to fix it.';
    expect(await problemOf(shot({ config: '' }))).toBe(noLength);
    expect(await problemOf(shot({ config: 'const n = 60;\nexport const compositionConfig = { id: "a", durationInFrames: n };' }))).toBe(noLength);
    expect(await problemOf(`${CONFIG}\nexport function Shot() { return null; }`)).toBe(
      'Its code does not say which part to show. Ask the assistant to fix it.',
    );
  });

  it('names the line of a syntax error, also one only the import reader finds', async () => {
    expect(await problemOf(`${CONFIG}\nexport default function Shot( { return null; }`)).toBe(
      'Its code has an error on line 2. Ask the assistant to fix it.',
    );
    expect(await problemOf(shot({ head: 'const a = 1;\na = 2;' }))).toBe('Its code has an error on line 3. Ask the assistant to fix it.');
  });

  it('a check the app could not run is told apart from a refusal', async () => {
    server.url = null;
    expect(await checkShotForExport(shot(), 'intro@1')).toEqual({
      problem: 'The app could not check its code. Restart the app and try again.',
      checked: false,
    });
  });
});
