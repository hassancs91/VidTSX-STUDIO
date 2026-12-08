// VidTSX render hook for Claude Code (a PreToolUse hook on the Bash and
// PowerShell tools). It stops a Claude session from running a render command
// directly on this PC (`npx remotion render`, `node render-all.mjs`,
// `python bake.py` and the others in render-commands.json beside this file)
// and tells it to send the render to the VidTSX render box instead, through
// the box's MCP tool `submit_command`. A command that only mentions those
// words (`grep "remotion render"`, `git commit -m "..."`) is not stopped.
//
// Plain Node.js, no packages. It never reads or sends the box's token: to see
// whether the box is running it only asks 127.0.0.1:<port> for an answer.
// Turn it off for one Claude Code session by starting it with
// VIDTSX_RENDER_HOOK=off. Install: README.md in this folder.

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_LIST_FILE = path.join(HERE, 'render-commands.json');
export const DEFAULT_PORT = 47811;

const INTERPRETERS = new Set(['node', 'nodejs', 'python', 'python3', 'py', 'pythonw', 'tsx', 'ts-node', 'bun', 'deno', 'vite-node']);
const SHELLS = new Set(['bash', 'sh', 'zsh', 'dash', 'cmd', 'powershell', 'pwsh']);
const WRAPPERS = new Set(['env', 'time', 'nice', 'sudo', 'nohup', 'cross-env', 'call', '&', '.', 'start-process', 'exec', 'timeout', 'xargs', 'stdbuf', 'ionice', 'chrt', 'taskset']);
/** Wrapper options that take the next word as their value. */
const WRAPPER_VALUES = {
  nice: ['-n', '--adjustment'],
  timeout: ['-s', '--signal', '-k', '--kill-after'],
  xargs: ['-n', '-I', '-i', '-P', '-L', '-l', '-d', '-s', '-a', '-E', '--max-args', '--max-procs', '--delimiter', '--arg-file'],
  stdbuf: ['-i', '-o', '-e'],
  env: ['-u', '--unset', '-C', '--chdir', '-S', '--split-string'],
  ionice: ['-c', '-n', '-p'],
  chrt: [],
  taskset: [],
};
/** Wrappers whose first plain word is theirs, not the program (timeout 600, taskset 0x3). */
const WRAPPER_FIRST_WORD = new Set(['timeout', 'taskset', 'chrt']);
/** Shell keywords that come before a command: `do npx remotion render`, `then ...`, `! cmd`. */
const KEYWORDS = new Set(['do', 'then', 'else', 'elif', 'if', 'while', 'until', '!', 'time', 'coproc']);
const RUNNERS = new Set(['npx', 'pnpx', 'bunx']);
/** Interpreter options that take the next word as their value (node -r dotenv/config x.mjs). */
const VALUED_OPTIONS = new Set(['-r', '--require', '--import', '--loader', '--experimental-loader', '-C', '--conditions', '--title', '--env-file', '-W', '-X', '--preload', '--cwd']);
/** Node / Python options that read a file without running it. */
const NOT_RUNNING = new Set(['--check', '-c', '--help', '-h', '--version', '-v']);

/** The editable list; a missing or broken file falls back to the built-in list. */
export function loadList(file = DEFAULT_LIST_FILE) {
  const fallback = { tool: [['remotion', 'render']], script: ['render-all.mjs', 'bake.py'], npmScript: ['render'] };
  try {
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    const strings = (v) => (Array.isArray(v) ? v.filter((s) => typeof s === 'string' && s !== '').map((s) => s.toLowerCase()) : []);
    return {
      tool: Array.isArray(raw.tool) ? raw.tool.map(strings).filter((t) => t.length > 0) : fallback.tool,
      script: strings(raw.script),
      npmScript: strings(raw.npmScript),
    };
  } catch {
    return fallback;
  }
}

/** Split a command line into simple commands (on && || ; | & and new lines,
 *  outside quotes), each as its words with quotes removed. */
export function simpleCommands(line) {
  const out = [];
  let words = [];
  let word = '';
  let inWord = false;
  let quote = null;
  const endWord = () => {
    if (inWord) words.push(word);
    word = '';
    inWord = false;
  };
  const endCommand = () => {
    endWord();
    if (words.length > 0) out.push(words);
    words = [];
  };
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === '\\' && quote === '"' && line[i + 1] === '"') word += line[++i];
      else word += ch;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      inWord = true;
    } else if (ch === ';' || ch === '\n' || ch === '\r' || ch === '|' || (ch === '&' && (line[i + 1] === '&' || inWord || words.length > 0))) {
      if ((ch === '|' || ch === '&') && line[i + 1] === ch) i++;
      endCommand();
    } else if (ch === '(' || ch === ')' || ch === '{' || ch === '}' || ch === '`') {
      endCommand(); // Subshells and $(...) are looked at as commands of their own.
    } else if (ch === '$' && line[i + 1] === '(') {
      endCommand();
      i++;
    } else if (/\s/.test(ch)) {
      endWord();
    } else {
      word += ch;
      inWord = true;
    }
  }
  endCommand();
  return out;
}

const base = (word) => word.replace(/\\/g, '/').split('/').pop().toLowerCase();
const ALIASES = { '@remotion/cli': 'remotion', 'remotion-cli': 'remotion' };
const programName = (word) => {
  // A pinned package (remotion@4.0.435, @remotion/cli@4.0.435) is the package.
  const unpinned = word.replace(/(.)@[^/@]*$/, '$1');
  const name = base(unpinned).replace(/\.(exe|cmd|bat|ps1|com|js|mjs|cjs)$/, '');
  if (/^python\d+(\.\d+)*$/.test(name)) return 'python3'; // python3.12
  return ALIASES[unpinned] ?? ALIASES[name] ?? name;
};
const nonFlags = (words) => words.filter((w) => !w.startsWith('-'));
/** The plain words of an interpreter's arguments, past options and their values. */
function positional(words) {
  const out = [];
  for (let i = 0; i < words.length; i++) {
    if (!words[i].startsWith('-')) out.push(words[i]);
    else if (VALUED_OPTIONS.has(words[i])) i++;
  }
  return out;
}
/** A wrapper's words dropped: its options (with their values) and, for some, its first plain word. */
function skipWrapper(name, w) {
  const valued = WRAPPER_VALUES[name] ?? [];
  let i = 1;
  while (i < w.length && w[i].startsWith('-') && w[i] !== '-') i += valued.includes(w[i]) ? 2 : 1;
  if (WRAPPER_FIRST_WORD.has(name) && i < w.length) i++;
  return w.slice(i);
}

/** Drop what runs the real program: shell keywords, env assignments,
 *  wrappers, npx & co, and `pnpm|yarn <tool>` (the local bin). */
function realCommand(words, list) {
  let w = [...words];
  for (let guard = 0; guard < 10 && w.length > 0; guard++) {
    const first = programName(w[0]);
    if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(w[0]) || w[0].startsWith('$env:')) w = w.slice(1);
    else if (KEYWORDS.has(w[0])) w = w.slice(1);
    else if (WRAPPERS.has(first)) w = skipWrapper(first, w);
    else if ((first === 'pnpm' || first === 'yarn') && w[1] !== undefined && list.tool.some((t) => t[0] === programName(w[1]))) w = w.slice(1);
    else if (RUNNERS.has(first)) {
      w = w.slice(1);
      while (w.length > 0 && w[0].startsWith('-')) w = w.slice(w[0] === '-p' || w[0] === '--package' ? 2 : 1);
    } else if ((first === 'pnpm' || first === 'npm') && (w[1] === 'exec' || w[1] === 'dlx' || w[1] === 'x')) {
      w = w.slice(2);
      if (w[0] === '--') w = w.slice(1);
    } else if (first === 'bun' && w[1] === 'x') w = w.slice(2);
    else break;
  }
  return w;
}

function matchesWords(words, list, depth) {
  const w = realCommand(words, list);
  if (w.length === 0) return false;
  let program = programName(w[0]);
  let rest = w.slice(1);
  // node node_modules/@remotion/cli/remotion-cli.js render: the tool run by node.
  if (INTERPRETERS.has(program)) {
    const first = positional(rest)[0];
    if (first !== undefined && list.tool.some((t) => t[0] === programName(first))) {
      program = programName(first);
      rest = rest.slice(rest.indexOf(first) + 1);
    }
  }
  // A shell running a line of its own: look inside that line.
  if (SHELLS.has(program) && depth < 3) {
    const at = rest.findIndex((a) => /^([-/](c|command)|-encodedcommand)$/i.test(a));
    if (at >= 0 && rest[at + 1] !== undefined) return findRenderCommand(rest.slice(at + 1).join(' '), list, depth + 1) !== null;
    return false;
  }
  // A render tool: remotion render ...
  for (const tool of list.tool) {
    if (program !== tool[0]) continue;
    const words2 = nonFlags(rest).map((a) => a.toLowerCase());
    if (tool.slice(1).every((t, i) => words2[i] === t)) return true;
  }
  // A package.json script: npm run render, yarn render, pnpm render.
  if (['npm', 'pnpm', 'yarn', 'bun'].includes(program)) {
    const args = nonFlags(rest);
    const name = args[0] === 'run' || args[0] === 'run-script' ? args[1] : program === 'npm' || program === 'bun' ? undefined : args[0];
    if (name && list.npmScript.includes(name.toLowerCase())) return true;
  }
  // A render script run by an interpreter, or run as a program itself.
  if (list.script.includes(base(w[0]))) return true;
  if (INTERPRETERS.has(program)) {
    if (rest.some((a) => NOT_RUNNING.has(a)) && program !== 'python' && program !== 'python3' && program !== 'py') return false;
    if (rest.some((a) => a === '-c' || a === '-m' || a === '-e' || a === '--eval')) return false;
    const args = positional(rest).filter((a) => a !== 'run');
    if (args[0] && list.script.includes(base(args[0]))) return true;
  }
  return false;
}

/** The first simple command that renders directly, as text, or null. */
export function findRenderCommand(line, list = loadList(), depth = 0) {
  if (typeof line !== 'string' || line.trim() === '') return null;
  for (const words of simpleCommands(line)) {
    if (matchesWords(words, list, depth)) return words.join(' ');
  }
  return null;
}

export function blockMessage(found, opts) {
  const { boxRunning, port, cwd } = opts;
  const head = `Stopped by the VidTSX render hook: "${found}" would render directly on this PC.`;
  if (!boxRunning) {
    return [
      head,
      `The VidTSX render box is not running (nothing answers on 127.0.0.1:${port}), so the render cannot be sent to it.`,
      'Tell the user: start VidTSX and turn on Settings > Outside access, then send the render with the MCP tool submit_command.',
      'To run this render directly on purpose, the user can run it in their own terminal, or start Claude Code with VIDTSX_RENDER_HOOK=off set.',
    ].join('\n');
  }
  return [
    head,
    'Send it to the VidTSX render box instead: call the MCP tool submit_command (server "vidtsx")',
    `with folder = the project folder${cwd ? ` (${cwd})` : ''} and command = the same command line, then follow it with wait or status.`,
    'The box runs the command with no shell, so name the program itself: instead of "npx remotion render ..." send',
    '"node node_modules/@remotion/cli/remotion-cli.js render ...", and instead of "npm run render" send the node or python command that script runs.',
    'For a single TSX composition use the submit tool. The box runs renders one at a time at low priority beside the user\'s own work.',
    'A command new for its folder waits until the user approves it in VidTSX; tell the user to answer there.',
  ].join('\n');
}

/** Does anything answer on the box's port? (No token: any HTTP answer counts.) */
export function boxAnswers(port, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/v1/renders', timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(true);
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(false));
  });
}

/** The whole hook for one tool call: { block: false } or { block: true, message }. */
export async function decide(input, opts = {}) {
  const env = opts.env ?? process.env;
  if (String(env.VIDTSX_RENDER_HOOK ?? '').toLowerCase() === 'off') return { block: false };
  const command = input && typeof input === 'object' && input.tool_input && typeof input.tool_input === 'object' ? input.tool_input.command : undefined;
  const found = findRenderCommand(command, opts.list ?? loadList(opts.listFile));
  if (!found) return { block: false };
  const port = Number(env.VIDTSX_DOOR_PORT) || DEFAULT_PORT;
  const boxRunning = await (opts.boxAnswers ?? boxAnswers)(port);
  return { block: true, message: blockMessage(found, { boxRunning, port, cwd: typeof input.cwd === 'string' ? input.cwd : '' }) };
}

async function main() {
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  let input;
  try {
    input = JSON.parse(text);
  } catch {
    process.exit(0); // Never break a session over input it cannot read.
  }
  const result = await decide(input);
  if (!result.block) process.exit(0);
  process.stderr.write(`${result.message}\n`);
  process.exit(2); // Claude Code: exit code 2 blocks the tool call and shows stderr to Claude.
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) await main();
