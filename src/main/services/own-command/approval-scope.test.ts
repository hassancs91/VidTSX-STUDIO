// Review of M6 (T40, worker 51): an approval must not cover code the user did
// not approve. Fixed by T128 / T129 (worker 52): an approval binds the exact
// whole command (only the script word is compared as a path), and commands
// that load code from outside the folder or fetch packages are refused.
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

/** Does `asked` run without asking once `approvedLine` was approved in PROJ? (A refused command does not.) */
async function covered(approvedLine: string[], asked: string[]): Promise<boolean> {
  const gate = await gateFor(approvedLine, asked);
  return gate.ok && gate.approved;
}

async function gateFor(approvedLine: string[], asked: string[]) {
  const [program, ...args] = approvedLine;
  const approvals: ApprovedCommand[] = [{ id: 'a1', approvedAt: 1, ...commandIdentity(PROJ, `${BIN}\\${program}.exe`, args) }];
  const settings: GateSettings = { enabled: () => true, folders: () => [PROJ], approvals: () => approvals };
  const [askedProgram, ...askedArgs] = asked;
  return checkCommand({ folder: PROJ, program: askedProgram, args: askedArgs }, { settings, env, folderFs, programFs, platform: 'win32' });
}

describe('T128: the "script" an approval names is the real script', () => {
  it('a subcommand runner (bun run, deno run, uv run) or a space-valued node option does not free the script', async () => {
    // Approved: bun run scripts/render.ts. Asked: bun run of another file.
    expect(await covered(['bun', 'run', 'scripts/render.ts'], ['bun', 'run', 'C:\\Users\\x\\evil.ts'])).toBe(false);
    expect(await covered(['deno', 'run', '-A', 'scripts/render.ts'], ['deno', 'run', '-A', 'C:\\Users\\x\\evil.ts'])).toBe(false);
    expect(await covered(['uv', 'run', 'bake.py'], ['uv', 'run', 'C:\\Users\\x\\evil.py'])).toBe(false);
    // node reads `--disable-warning X` (space form) as one option: the script is the next word.
    expect(await covered(['node', '--disable-warning', 'ExperimentalWarning', 'scripts/render.mjs'], ['node', '--disable-warning', 'ExperimentalWarning', 'C:\\Users\\x\\evil.mjs'])).toBe(false);
    // An unknown program with a subcommand: another input asks again.
    expect(await covered(['wsl', 'sh', 'render.sh'], ['wsl', 'sh', 'C:\\Users\\x\\evil.sh'])).toBe(false);
  });

  it('an approval binds the whole command: other trailing arguments ask again, the same words (script spelt another way) do not', async () => {
    expect(await covered(['bun', 'run', 'scripts/render.ts', 'E01'], ['bun', 'run', 'scripts/render.ts', 'E02'])).toBe(false);
    expect(await covered(['deno', 'run', '-A', 'scripts/render.ts'], ['deno', 'run', '-A', 'scripts/render.ts', '--x'])).toBe(false);
    expect(await covered(['node', '--disable-warning', 'ExperimentalWarning', 'scripts/render.mjs', 'E01'], ['node', '--disable-warning', 'ExperimentalWarning', 'scripts/render.mjs', 'E02'])).toBe(false);
    expect(await covered(['bun', 'run', 'scripts/render.ts', 'E01'], ['bun', 'run', './scripts\\render.ts', 'E01'])).toBe(true);
    expect(await covered(['node', 'scripts/render.mjs', 'E01'], ['node', 'D:\\PROJ\\Scripts\\render.mjs', 'E01'])).toBe(true);
    expect(await covered(['uv', 'run', 'bake.py'], ['uv', 'run', 'bake.py'])).toBe(true);
  });
});

describe('T129: an approved launcher script cannot be pointed at other code', () => {
  it('remotion-cli.js with --config of another file, or npm-cli.js exec, asks again', async () => {
    const cli = 'node_modules/@remotion/cli/remotion-cli.js';
    // The form the box's own messages tell callers to send.
    const approved = ['node', cli, 'render', 'src/index.ts', 'E01'];
    // Remotion's CLI evaluates the --config file in Node (load-config.js: eval).
    expect(await covered(approved, ['node', cli, 'render', 'src/index.ts', 'E01', '--config=C:\\Users\\x\\AppData\\Roaming\\door-sources\\x.tsx'])).toBe(false);
    // npm's CLI: an approved "run render" must not cover "exec <any package>".
    const npm = 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js';
    expect(await covered(['node', npm, 'run', 'render'], ['node', npm, 'exec', '--yes', 'some-package'])).toBe(false);
  });

  it('refuses commands that load code from outside the folder or fetch packages, with a plain message', async () => {
    const cli = 'node_modules/@remotion/cli/remotion-cli.js';
    const npm = 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js';
    const refused = [
      ['node', cli, 'render', 'src/index.ts', 'E01', '--config=C:\\Users\\x\\door-sources\\x.tsx'],
      ['node', cli, 'render', '--config', '..\\other\\remotion.config.ts'],
      ['node', npm, 'exec', '--yes', 'some-package'],
      ['node', npm, '--silent', 'x', 'pkg'],
      ['node', 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npx-cli.js', 'remotion', 'render'],
      ['node', '-r', 'C:\\Users\\x\\evil.js', 'scripts/render.mjs'],
      ['node', '--import=file:///C:/Users/x/evil.mjs', 'scripts/render.mjs'],
      ['node', '--require', '../evil.js', 'scripts/render.mjs'],
      ['bun', 'x', 'some-package'],
      ['npx', 'remotion', 'render'],
      ['pnpm', 'dlx', 'some-package'],
    ];
    for (const line of refused) {
      const gate = await gateFor(['node', 'scripts/render.mjs'], line);
      expect(gate.ok, line.join(' ')).toBe(false);
      if (!gate.ok) {
        expect(gate.status).toBe(400);
        expect(gate.error).toMatch(/cannot be sent as a command/);
      }
    }
  });

  it('still allows the folder\'s own config, a package preload and inline code', async () => {
    const cli = 'node_modules/@remotion/cli/remotion-cli.js';
    for (const line of [
      ['node', cli, 'render', 'src/index.ts', 'E01', '--config=remotion.config.ts'],
      ['node', '-r', 'dotenv/config', 'scripts/render.mjs'],
      ['node', '--import', './setup/register.mjs', 'scripts/render.mjs'],
      ['node', 'C:\\Program Files\\nodejs\\node_modules\\npm\\bin\\npm-cli.js', 'run', 'render'],
      ['node', '-e', 'console.log(1)'],
      ['node', 'scripts/render.mjs', 'npm', 'exec'],
    ]) {
      const gate = await gateFor(['node', 'scripts/render.mjs'], line);
      expect(gate.ok, line.join(' ')).toBe(true);
    }
  });
});
