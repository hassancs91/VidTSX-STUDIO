import { describe, expect, it } from 'vitest';
import { resolveProgram, type ProgramFs } from './resolve-program';

const files = (...list: string[]): ProgramFs => ({ isFile: async (p) => list.map((f) => f.toLowerCase()).includes(p.toLowerCase()) });
const env = { Path: 'C:\\nodejs;"C:\\Py thon";relative' };

describe('resolveProgram (Windows rules)', () => {
  it('finds a bare name on PATH as .exe', async () => {
    expect(await resolveProgram('node', 'C:\\p', env, files('C:\\nodejs\\node.exe'), 'win32')).toEqual({ ok: true, file: 'C:\\nodejs\\node.exe' });
    expect(await resolveProgram('python', 'C:\\p', env, files('C:\\Py thon\\python.exe'), 'win32')).toEqual({ ok: true, file: 'C:\\Py thon\\python.exe' });
  });

  it('reads a path against the command folder', async () => {
    expect(await resolveProgram('bin\\tool.exe', 'C:\\p', env, files('C:\\p\\bin\\tool.exe'), 'win32')).toEqual({ ok: true, file: 'C:\\p\\bin\\tool.exe' });
  });

  it('refuses batch files and scripts, which need a shell', async () => {
    const npx = await resolveProgram('npx', 'C:\\p', env, files('C:\\nodejs\\npx.cmd'), 'win32');
    expect(npx.ok).toBe(false);
    expect(!npx.ok && npx.error).toMatch(/needs a shell/);
    expect((await resolveProgram('run.bat', 'C:\\p', env, files('C:\\p\\run.bat'), 'win32')).ok).toBe(false);
    expect((await resolveProgram('x.ps1', 'C:\\p', env, files('C:\\p\\x.ps1'), 'win32')).ok).toBe(false);
  });

  it('says plainly when a program is not found', async () => {
    const r = await resolveProgram('nothere', 'C:\\p', env, files(), 'win32');
    expect(!r.ok && r.error).toMatch(/not found on this computer's PATH/);
  });
});
