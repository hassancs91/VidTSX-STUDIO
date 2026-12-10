import { describe, expect, it } from 'vitest';
import { commandIdentity, sameCommand, scriptIndex, programFamily } from './command-identity';

const F = 'C:\\proj';
const NODE = 'C:\\Program Files\\nodejs\\node.exe';
const id = (args: string[], folder = F, program = NODE) => commandIdentity(folder, program, args);
const same = (a: ReturnType<typeof id>, b: ReturnType<typeof id>) => sameCommand(a, b, 'win32');

describe('the same command (program + script + folder)', () => {
  it('binds every argument (T128/T129); only the script word may be spelt another way', () => {
    expect(same(id(['scripts/render-all.mjs', '--scale=1', 'E01']), id(['scripts\\render-all.mjs', 'E02', '--scale=2']))).toBe(false);
    expect(same(id(['scripts/render-all.mjs', '--scale=1', 'E01']), id(['scripts\\render-all.mjs', '--scale=1', 'E01']))).toBe(true);
    expect(same(id(['scripts/render-all.mjs', 'E01']), id(['scripts/render-all.mjs', 'e01']))).toBe(false);
    expect(same(id(['./scripts/render-all.mjs']), id(['C:\\PROJ\\Scripts\\Render-All.mjs']))).toBe(true);
  });

  it('asks again for another script, folder or program', () => {
    expect(same(id(['scripts/render-all.mjs']), id(['scripts/other.mjs']))).toBe(false);
    expect(same(id(['scripts/render-all.mjs']), id(['scripts/render-all.mjs'], 'C:\\other'))).toBe(false);
    // The same script file reached from another folder (T37): still another folder.
    expect(same(id(['scripts/render-all.mjs']), id(['C:\\proj\\scripts\\render-all.mjs'], 'C:\\proj\\scripts'))).toBe(false);
    expect(same(id(['x.py']), id(['x.py'], F, 'C:\\Python\\python.exe'))).toBe(false);
  });

  it('options before the script must match exactly', () => {
    expect(same(id(['x.mjs']), id(['-r', './evil.js', 'x.mjs']))).toBe(false);
    expect(same(id(['--max-old-space-size=4096', 'x.mjs']), id(['--max-old-space-size=4096', 'x.mjs']))).toBe(true);
    expect(same(id(['--max-old-space-size=4096', 'x.mjs']), id(['--max-old-space-size=4096', 'x.mjs', 'more']))).toBe(false);
  });

  it('inline code must match exactly', () => {
    expect(same(id(['-e', 'console.log(1)']), id(['-e', 'console.log(1)']))).toBe(true);
    expect(same(id(['-e', 'console.log(1)']), id(['-e', 'console.log(2)']))).toBe(false);
    expect(same(id(['x.mjs']), id(['-e', 'x.mjs']))).toBe(false);
  });
});

describe('inline-code forms per program', () => {
  it.each([
    ['node.exe', ['-e', 'code'], null],
    ['node.exe', ['--eval=code'], null],
    ['node.exe', ['-p', '1'], null],
    ['node.exe', ['-r', 'reg.js', 'main.js'], 2],
    ['node.exe', ['main.js', '-e', 'x'], 0],
    ['python.exe', ['-c', 'print(1)'], null],
    ['python3.exe', ['-u', 'render.py'], 1],
    ['python.exe', ['-m', 'http.server'], null],
    ['powershell.exe', ['-Command', 'Get-Item'], null],
    ['powershell.exe', ['-c', 'x'], null],
    ['pwsh.exe', ['-NoProfile', '-File', 'r.ps1', 'a'], 2],
    ['powershell.exe', ['r.ps1'], null],
    ['cmd.exe', ['/c', 'render.bat'], null],
    ['bash.exe', ['-c', 'echo hi'], null],
    ['bash.exe', ['render.sh'], 0],
    ['ffmpeg.exe', ['-i', 'a.mp4', 'b.mp4'], null],
    ['bun.exe', ['run', 'r.ts', 'x'], 1],
    ['bun.exe', ['r.ts'], null],
    ['deno.exe', ['run', '-A', '--config', 'deno.json', 'r.ts'], 4],
    ['node.exe', ['--disable-warning', 'X', 'r.mjs'], 2],
    ['node.exe', ['--some-new-option', 'X', 'r.mjs'], null],
    ['python3.12.exe', ['--weird', 'r.py'], null],
  ])('%s %j -> script at %s', (program, args, expected) => {
    expect(scriptIndex(programFamily(program), args)).toBe(expected);
  });

  it('a command with no script must match as a whole', () => {
    const a = id([], F, 'C:\\tools\\render.exe');
    expect(a.lead).toBeNull();
    expect(same(a, id([], F, 'C:\\tools\\render.exe'))).toBe(true);
    expect(same(a, id(['x'], F, 'C:\\tools\\render.exe'))).toBe(false);
  });
});
