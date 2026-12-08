// The real launcher on this PC (Windows only): no shell, low priority and the
// CPU cap for the whole tree, and kill ends the tree. Harmless scripts in a
// throwaway folder; the program is this Node itself.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'fs';
import os from 'os';
import path from 'path';
import { cpuRate, launchCommand, type LaunchedCommand } from './launch-command';

const onWindows = process.platform === 'win32';
let dir = '';

const ECHO = `console.log(JSON.stringify(process.argv.slice(2)));`;
// Starts a grandchild (node) that burns 4 threads for 2.5 s and reports its priority and CPU time.
const PARENT = `
const { spawn } = require('child_process');
const c = spawn(process.execPath, [require('path').join(__dirname, 'burn.js')], { stdio: 'inherit' });
c.on('exit', (code) => process.exit(code ?? 1));`;
const BURN = `
const os = require('os');
const { Worker } = require('worker_threads');
const spin = 'const end = Date.now() + 2500; while (Date.now() < end) {}';
const t0 = Date.now(); const c0 = process.cpuUsage();
let left = 4;
for (let i = 0; i < 4; i++) new Worker(spin, { eval: true }).on('exit', () => {
  if (--left) return;
  const c = process.cpuUsage(c0);
  console.log(JSON.stringify({ priority: os.getPriority(), cpuMs: (c.user + c.system) / 1000, wallMs: Date.now() - t0 }));
});`;
const TREE = `
const { spawn } = require('child_process');
const c = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
require('fs').writeFileSync(require('path').join(__dirname, process.argv[2]), String(c.pid));
setInterval(() => {}, 1000);`;

function collect(run: LaunchedCommand): Promise<{ code: number | null; out: string; err: string }> {
  let out = '';
  let err = '';
  run.stdout.on('data', (d: Buffer) => (out += d.toString()));
  run.stderr.on('data', (d: Buffer) => (err += d.toString()));
  return run.exited.then((code) => ({ code, out, err }));
}

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

describe.skipIf(!onWindows)('launchCommand on Windows', () => {
  beforeAll(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'vidtsx-own-cmd-'));
    writeFileSync(path.join(dir, 'echo.js'), ECHO);
    writeFileSync(path.join(dir, 'parent.js'), PARENT);
    writeFileSync(path.join(dir, 'burn.js'), BURN);
    writeFileSync(path.join(dir, 'tree.js'), TREE);
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('passes && | ; and backticks to the program as plain text, in its folder', async () => {
    const args = ['echo.js', 'a && echo hacked', '|', ';', '`whoami`', 'two words', 'quote"in', 'C:\\dir\\', '%PATH%', ''];
    const r = await collect(launchCommand({ programFile: process.execPath, args, cwd: dir, totalCores: os.cpus().length }));
    expect(r.err).toBe('');
    expect(r.code).toBe(0);
    expect(JSON.parse(r.out.trim())).toEqual(args.slice(1));
  }, 30_000);

  it('runs everything it starts at below-normal priority and inside the core limit', async () => {
    const total = os.cpus().length;
    const r = await collect(launchCommand({ programFile: process.execPath, args: ['parent.js'], cwd: dir, cores: 1, totalCores: total }));
    expect(r.code).toBe(0);
    const report = JSON.parse(r.out.trim()) as { priority: number; cpuMs: number; wallMs: number };
    expect(report.priority).toBe(os.constants.priority.PRIORITY_BELOW_NORMAL);
    // Four busy threads, one core allowed: about one core's worth of CPU time.
    if (total >= 4) expect(report.cpuMs / report.wallMs).toBeLessThan(1.6);
  }, 60_000);

  it('kill ends the program and the processes it started', async () => {
    // Each try writes its own pid file and always ends its tree: a slow first
    // try (machine under load) must not hand its grandchild to the retry.
    const name = `grandchild-${Date.now()}-${Math.random().toString(36).slice(2)}.pid`;
    const run = launchCommand({ programFile: process.execPath, args: ['tree.js', name], cwd: dir, totalCores: os.cpus().length });
    const done = collect(run);
    try {
      const pidFile = path.join(dir, name);
      const until = Date.now() + 20_000;
      while (!existsSync(pidFile) && Date.now() < until) await new Promise((r) => setTimeout(r, 200));
      expect(existsSync(pidFile), 'the tree started its grandchild').toBe(true);
      const grandchild = Number(readFileSync(pidFile, 'utf8'));
      expect(alive(grandchild)).toBe(true);
      run.kill();
      await done;
      const gone = Date.now() + 5_000;
      while (alive(grandchild) && Date.now() < gone) await new Promise((r) => setTimeout(r, 100));
      expect(alive(grandchild)).toBe(false);
    } finally {
      run.kill();
    }
  }, 40_000);
});

describe('cpuRate', () => {
  it('is the share of all cores in hundredths of a percent', () => {
    expect(cpuRate(1, 8)).toBe(1250);
    expect(cpuRate(6, 8)).toBe(7500);
    expect(cpuRate(undefined, 8)).toBe(10000);
    expect(cpuRate(8, 8)).toBe(10000);
    expect(cpuRate(0, 8)).toBe(125);
  });
});
