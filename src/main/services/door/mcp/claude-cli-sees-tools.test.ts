// T34 box 1 without a model call: the real Claude Code CLI, registered with
// the exact setup command Settings copies, connects to the door's MCP server
// and asks it for its tool list (`claude mcp list` / `get` do initialize +
// tools/list as their health check). Runs on a throwaway config folder, never
// the user's own; skipped where the CLI is not installed.
import { execFile, spawnSync } from 'child_process';
import { mkdtempSync, rmSync } from 'fs';
import os from 'os';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { createDoorApp } from '../door-app';
import { closeServer, listenOnLocalhost } from '../door-listen';
import { fakeDoorQueue } from '../fake-door-queue';
import { memoryRequestIds } from '../request-ids';
import { doorMcpRoute } from './door-mcp-route';
import { claudeSetupCommand } from './setup-command';

const hasCli = spawnSync('claude', ['--version'], { timeout: 30_000 }).status === 0;

/** Async on purpose: the server answers from this same process. */
function claude(args: string[], home: string): Promise<string> {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined) env[k] = v;
  Object.assign(env, { CLAUDE_CONFIG_DIR: home, HOME: home, USERPROFILE: home, DISABLE_AUTOUPDATER: '1', DISABLE_TELEMETRY: '1', DISABLE_ERROR_REPORTING: '1', CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1' });
  for (const k of ['ANTHROPIC_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT']) delete env[k];
  return new Promise((resolve) => execFile('claude', args, { cwd: home, env, timeout: 90_000 }, (_e, out, err) => resolve(`${out}${err}`)));
}

const words = (command: string) => [...command.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2]);

describe.skipIf(!hasCli)('the Claude Code CLI and the door', () => {
  it('registers with the copied command, connects and lists the tools (no model call)', async () => {
    const token = 'k'.repeat(43);
    const fake = fakeDoorQueue();
    const methods: string[] = [];
    const app = createDoorApp({
      getToken: () => token,
      log: { info: () => undefined, warn: () => undefined },
      routes: [],
      rootRoutes: [
        (root) =>
          root.post('/mcp', (req, _res, next) => {
            const body = req.body as { method?: unknown } | Array<{ method?: unknown }>;
            for (const m of Array.isArray(body) ? body : [body]) if (typeof m?.method === 'string') methods.push(m.method);
            next();
          }),
        doorMcpRoute({
          queue: async () => fake.queue,
          submit: async () => ({ queue: fake.queue, folders: async () => ({ outside: os.tmpdir(), allowed: [] }), requests: memoryRequestIds() }),
          log: { info: () => undefined },
          version: () => '1.0.0',
        }),
      ],
    });
    const r = await listenOnLocalhost(app, 0);
    if (!r.ok) throw new Error(r.error);
    const home = mkdtempSync(path.join(os.tmpdir(), 'door-claude-home-'));
    try {
      await claude(words(claudeSetupCommand(r.port, token)).slice(1), home);
      const list = await claude(['mcp', 'list'], home);
      expect(list).toContain(`vidtsx: http://127.0.0.1:${r.port}/mcp (HTTP) - `);
      expect(list).toMatch(/\(HTTP\) - .* Connected/);
      const get = await claude(['mcp', 'get', 'vidtsx'], home);
      expect(get).toContain('Scope: User config');
      expect(get).toMatch(/Status: .* Connected/);
      expect(methods).toContain('initialize');
      expect(methods).toContain('tools/list');
    } finally {
      await closeServer(r.server);
      rmSync(home, { recursive: true, force: true });
    }
  }, 180_000);
});
