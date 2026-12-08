// Runs the real Claude Code CLI's non-model MCP commands (add / list / get)
// on a throwaway config folder, so the user's own Claude Code setup is never
// read or changed. `claude mcp list` and `get` connect to each server to show
// its health; none of these commands calls a model.
import { spawnSync } from 'node:child_process';

/** Splits a copied shell command into its words (double quotes group). */
export function commandWords(command: string): string[] {
  const words: string[] = [];
  for (const m of command.matchAll(/"([^"]*)"|(\S+)/g)) words.push(m[1] ?? m[2]);
  return words;
}

export function claudeCliAvailable(): boolean {
  const res = spawnSync('claude', ['--version'], { encoding: 'utf8', timeout: 30_000 });
  return res.status === 0;
}

export interface CliResult {
  status: number | null;
  out: string;
}

/** `claude <args>` with every config path pointed at `home` (never the user's). */
export function claudeCli(args: string[], home: string): CliResult {
  const env: Record<string, string> = {};
  for (const [k, v] of Object.entries(process.env)) if (v !== undefined) env[k] = v;
  Object.assign(env, {
    CLAUDE_CONFIG_DIR: home,
    HOME: home,
    USERPROFILE: home,
    DISABLE_AUTOUPDATER: '1',
    DISABLE_TELEMETRY: '1',
    DISABLE_ERROR_REPORTING: '1',
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1',
  });
  for (const k of ['ANTHROPIC_API_KEY', 'CLAUDE_CODE_OAUTH_TOKEN', 'CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT']) delete env[k];
  const res = spawnSync('claude', args, { cwd: home, env, encoding: 'utf8', timeout: 90_000, shell: false });
  return { status: res.status, out: `${res.stdout ?? ''}${res.stderr ?? ''}` };
}
