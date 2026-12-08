// T38: the Claude Code render hook in docs/render-box/claude-code-hook/. Its
// matcher against commands that must be stopped and commands that must pass,
// the editable list, its two messages (box running / not running), and the
// real hook process fed what Claude Code sends it on stdin.
import { spawnSync } from 'child_process';
import http from 'http';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { pathToFileURL } from 'url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const HOOK_DIR = path.resolve(__dirname, '../../../../docs/render-box/claude-code-hook');
const HOOK = path.join(HOOK_DIR, 'vidtsx-render-hook.mjs');

interface HookList { tool: string[][]; script: string[]; npmScript: string[] }
interface HookModule {
  loadList(file?: string): HookList;
  findRenderCommand(line: unknown, list?: HookList): string | null;
  decide(input: unknown, opts: { env?: Record<string, string>; list?: HookList; boxAnswers?: (port: number) => Promise<boolean> }): Promise<{ block: boolean; message?: string }>;
  boxAnswers(port: number, timeoutMs?: number): Promise<boolean>;
}

let hook: HookModule;
let list: HookList;
beforeAll(async () => {
  hook = (await import(/* @vite-ignore */ pathToFileURL(HOOK).href)) as HookModule;
  list = hook.loadList();
});

describe('the render hook matcher (T38)', () => {
  it.each([
    'npx remotion render src/index.ts Main out/video.mp4',
    'npx -y remotion render Main',
    'npx @remotion/cli render Main out.mp4',
    'pnpm exec remotion render Main',
    'bunx remotion render',
    'node_modules/.bin/remotion render Main',
    'node_modules\\.bin\\remotion.cmd render Main',
    'remotion lambda render x',
    'node scripts/render-all.mjs E01 --scale=1',
    '"C:\\Program Files\\nodejs\\node.exe" scripts\\render-all.mjs E01',
    '& "C:\\Program Files\\nodejs\\node.exe" scripts\\render-all.mjs',
    'node --max-old-space-size=8192 render-all.mjs',
    'python bake.py --all',
    'py -3 tools/bake.py',
    'npx tsx render-all.ts',
    'npm run render',
    'pnpm render',
    'yarn render-all',
    'cd D:\\proj && npx remotion render Main',
    'cd D:/proj; npm install; npm run render -- --scale=2',
    'FOO=1 npx remotion render',
    'npx cross-env NODE_ENV=production remotion render',
    'bash -c "npx remotion render Main"',
    'cmd /c "npx remotion render Main"',
    'powershell -Command "npx remotion render Main"',
    'echo start | npx remotion render Main',
    'echo $(npx remotion render Main)',
    './scripts/render-all.mjs E01',
    'node node_modules/@remotion/cli/remotion-cli.js render Main out.mp4',
  ])('stops %s', (cmd) => {
    expect(hook.findRenderCommand(cmd, list)).not.toBeNull();
  });

  it.each([
    'grep -rn "remotion render" .',
    'rg "npx remotion render" docs',
    'Select-String -Pattern "remotion render" -Path *.md',
    'git commit -m "fix render-all.mjs and bake.py"',
    'echo "npx remotion render"',
    'cat scripts/render-all.mjs',
    'code bake.py',
    'npx remotion still Main frame.png',
    'npx remotion studio',
    'npm run build',
    'npm install remotion',
    'node scripts/other.mjs render',
    'node --check render-all.mjs',
    'node -e "console.log(\'render-all.mjs\')"',
    'python -c "print(\'bake.py\')"',
    'ls render',
    '',
  ])('lets %s pass', (cmd) => {
    expect(hook.findRenderCommand(cmd, list)).toBeNull();
  });

  it('reads its list from one editable file; a broken file falls back to the built-in list', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'vidtsx-hook-list-'));
    try {
      const file = path.join(dir, 'render-commands.json');
      writeFileSync(file, JSON.stringify({ tool: [['ffmpeg']], script: ['make-video.py'], npmScript: [] }));
      const mine = hook.loadList(file);
      expect(hook.findRenderCommand('python make-video.py', mine)).not.toBeNull();
      expect(hook.findRenderCommand('ffmpeg -i a.mp4 b.mp4', mine)).not.toBeNull();
      expect(hook.findRenderCommand('npx remotion render', mine)).toBeNull();
      writeFileSync(file, '{ not json');
      expect(hook.findRenderCommand('npx remotion render', hook.loadList(file))).not.toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the hook decision and messages (T38)', () => {
  const input = (command: string) => ({ tool_name: 'Bash', tool_input: { command }, cwd: 'D:\\proj' });

  it('box running: names the submit tool and the folder', async () => {
    const r = await hook.decide(input('npx remotion render Main'), { env: {}, list, boxAnswers: async () => true });
    expect(r.block).toBe(true);
    expect(r.message).toContain('submit_command');
    expect(r.message).toContain('D:\\proj');
  });

  it('box not running: says so and how to render directly on purpose', async () => {
    const r = await hook.decide(input('npx remotion render Main'), { env: {}, list, boxAnswers: async () => false });
    expect(r.message).toMatch(/not running/);
    expect(r.message).toContain('VIDTSX_RENDER_HOOK=off');
    expect(r.message).toContain('own terminal');
  });

  it('VIDTSX_RENDER_HOOK=off and harmless calls pass without asking the box', async () => {
    let asked = 0;
    const box = async () => ++asked > 0;
    expect(await hook.decide(input('npx remotion render'), { env: { VIDTSX_RENDER_HOOK: 'off' }, list, boxAnswers: box })).toEqual({ block: false });
    expect(await hook.decide(input('npm test'), { env: {}, list, boxAnswers: box })).toEqual({ block: false });
    expect(await hook.decide({ tool_name: 'Read', tool_input: { file_path: 'x' } }, { env: {}, list, boxAnswers: box })).toEqual({ block: false });
    expect(asked).toBe(0);
  });
});

describe('the hook process as Claude Code runs it (T38)', () => {
  let server: http.Server;
  let port = 0;
  beforeAll(async () => {
    // Stands in for the door: any answer means "running" (401 without a token).
    server = http.createServer((_req, res) => {
      res.statusCode = 401;
      res.end();
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()));
    port = (server.address() as { port: number }).port;
  });
  afterAll(() => new Promise<void>((r) => server.close(() => r())));

  const run = (command: string, env: Record<string, string>) =>
    spawnSync(process.execPath, [HOOK], {
      input: JSON.stringify({ session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command }, cwd: 'D:\\proj' }),
      env: { ...process.env, VIDTSX_RENDER_HOOK: '', ...env },
      encoding: 'utf8',
    });

  it('exit 2 with the message on stderr for a direct render; exit 0 otherwise', async () => {
    const blocked = run('npx remotion render Main', { VIDTSX_DOOR_PORT: String(port) });
    expect(blocked.status).toBe(2);
    expect(blocked.stderr).toContain('submit_command');
    const passed = run('grep "remotion render" README.md', { VIDTSX_DOOR_PORT: String(port) });
    expect(passed.status).toBe(0);
    expect(passed.stderr).toBe('');
  });

  it('a port where nothing answers reads as "not running"; unreadable input never blocks', async () => {
    const closed = await new Promise<number>((resolve) => {
      const s = http.createServer();
      s.listen(0, '127.0.0.1', () => {
        const p = (s.address() as { port: number }).port;
        s.close(() => resolve(p));
      });
    });
    const r = run('python bake.py', { VIDTSX_DOOR_PORT: String(closed) });
    expect(r.status).toBe(2);
    expect(r.stderr).toMatch(/not running/);
    const garbage = spawnSync(process.execPath, [HOOK], { input: 'not json', encoding: 'utf8' });
    expect(garbage.status).toBe(0);
  });
});

describe('the install guide (T38)', () => {
  it('its settings.json snippet is valid JSON hooking Bash and PowerShell to this hook file', () => {
    const readme = readFileSync(path.join(HOOK_DIR, 'README.md'), 'utf8');
    const block = /```json\r?\n([\s\S]*?)```/.exec(readme)?.[1] ?? '';
    const settings = JSON.parse(`{${block}}`) as { hooks: { PreToolUse: { matcher: string; hooks: { type: string; command: string }[] }[] } };
    const entry = settings.hooks.PreToolUse[0];
    expect(entry.matcher).toBe('Bash|PowerShell');
    expect(entry.hooks[0]).toMatchObject({ type: 'command' });
    expect(entry.hooks[0].command).toMatch(/^node ".*\/vidtsx-render-hook\.mjs"$/);
  });
});
