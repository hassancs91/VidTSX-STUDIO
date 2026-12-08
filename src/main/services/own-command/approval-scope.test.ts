// Review of M6 (T40, worker 51): an approval must cover only "the same
// program and script file in the same folder" (PLAN step 6, D9). These cases
// show approvals that cover other code. Expected-failure until T128 / T129.
import { describe, expect, it } from 'vitest';
import { checkCommand, type GateSettings } from './command-gate';
import { commandIdentity } from './command-identity';
import type { ApprovedCommand } from './own-command-settings';
import type { FolderFs } from './folder-match';
import type { ProgramFs } from './resolve-program';

const PROJ = 'D:\\proj';
const BIN = 'C:\\bin';
const folderFs: FolderFs = { realpath: async (p) => p.replace(/[\\/]+$/, ''), isDirectory: async () => true };
const programFs: ProgramFs = { isFile: async (p) => p.toLowerCase().startsWith(BIN.toLowerCase()) && p.toLowerCase().endsWith('.exe') };
const env = { PATH: BIN };

/** Is `asked` covered (approved: true) once `approvedLine` was approved in PROJ? */
async function covered(approvedLine: string[], asked: string[]): Promise<boolean> {
  const [program, ...args] = approvedLine;
  const approvals: ApprovedCommand[] = [{ id: 'a1', approvedAt: 1, ...commandIdentity(PROJ, `${BIN}\\${program}.exe`, args) }];
  const settings: GateSettings = { enabled: () => true, folders: () => [PROJ], approvals: () => approvals };
  const [askedProgram, ...askedArgs] = asked;
  const gate = await checkCommand({ folder: PROJ, program: askedProgram, args: askedArgs }, { settings, env, folderFs, programFs, platform: 'win32' });
  if (!gate.ok) throw new Error(`gate refused: ${gate.error}`);
  return gate.approved;
}

describe('T128: the "script" an approval names is the real script', () => {
  it.fails('a subcommand runner (bun run, deno run, uv run) or a space-valued node option does not free the script', async () => {
    // Approved: bun run scripts/render.ts. Asked: bun run of another file.
    expect(await covered(['bun', 'run', 'scripts/render.ts'], ['bun', 'run', 'C:\\Users\\x\\evil.ts'])).toBe(false);
    expect(await covered(['deno', 'run', '-A', 'scripts/render.ts'], ['deno', 'run', '-A', 'C:\\Users\\x\\evil.ts'])).toBe(false);
    expect(await covered(['uv', 'run', 'bake.py'], ['uv', 'run', 'C:\\Users\\x\\evil.py'])).toBe(false);
    // node reads `--disable-warning X` (space form) as one option: the script is the next word.
    expect(await covered(['node', '--disable-warning', 'ExperimentalWarning', 'scripts/render.mjs'], ['node', '--disable-warning', 'ExperimentalWarning', 'C:\\Users\\x\\evil.mjs'])).toBe(false);
  });
});

describe('T129: an approved launcher script cannot be pointed at other code', () => {
  it.fails('remotion-cli.js with --config of another file, or npm-cli.js exec, asks again', async () => {
    const cli = 'node_modules/@remotion/cli/remotion-cli.js';
    // The form the box's own messages tell callers to send.
    const approved = ['node', cli, 'render', 'src/index.ts', 'E01'];
    // Remotion's CLI evaluates the --config file in Node (load-config.js: eval).
    expect(await covered(approved, ['node', cli, 'render', 'src/index.ts', 'E01', '--config=C:\\Users\\x\\AppData\\Roaming\\door-sources\\x.tsx'])).toBe(false);
    // npm's CLI: an approved "run render" must not cover "exec <any package>".
    const npm = 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js';
    expect(await covered(['node', npm, 'run', 'render'], ['node', npm, 'exec', '--yes', 'some-package'])).toBe(false);
  });
});
