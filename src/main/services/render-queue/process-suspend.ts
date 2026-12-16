// Suspend and resume a render's own processes with everything they started
// (T20; method measured by the pause spike, internal/release-1.6/pause-spike.md).
// Windows: ntdll's NtSuspendProcess / NtResumeProcess through one PowerShell
// call (no admin rights needed: the processes belong to the user). Elsewhere:
// SIGSTOP / SIGCONT. The app's own processes are never passed in.

import { execFile } from 'child_process';
import { parseRows, type ProcRow } from './lower-priority';

export interface ProcessSuspender {
  /** Suspend `roots` and their descendants, skipping pids already suspended.
   *  Resolves with the pids it suspended now. */
  suspendTrees(roots: number[], skip: ReadonlySet<number>): Promise<number[]>;
  /** Resume exactly these pids (each once). Gone processes are ignored. */
  resume(pids: number[]): Promise<void>;
}

/** `roots` and every process below them, from a process listing. */
export function treeBelow(rows: ProcRow[], roots: number[]): number[] {
  const alive = new Set(rows.map((r) => r.pid));
  const found = new Set<number>(roots.filter((pid) => alive.has(pid)));
  let grew = true;
  while (grew) {
    grew = false;
    for (const row of rows) {
      if (!found.has(row.pid) && found.has(row.ppid)) {
        found.add(row.pid);
        grew = true;
      }
    }
  }
  return [...found];
}

const isPid = (n: number): boolean => Number.isInteger(n) && n > 0;

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { windowsHide: true, maxBuffer: 32 * 1024 * 1024 }, (err, stdout) => (err ? reject(err) : resolve(stdout)));
  });
}

async function listAll(): Promise<ProcRow[]> {
  if (process.platform === 'win32') {
    const out = await run('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $($_.Name)" }',
    ]);
    return parseRows(out);
  }
  return parseRows(await run('ps', ['-A', '-o', 'pid=,ppid=,comm=']));
}

/** One PowerShell call that suspends or resumes each pid; returns the pids it reached. */
async function ntCall(fn: 'NtSuspendProcess' | 'NtResumeProcess', pids: number[]): Promise<number[]> {
  const safe = pids.filter(isPid);
  if (safe.length === 0) return [];
  const script = [
    "Add-Type -Name Nt -Namespace VidTsxPause -MemberDefinition '",
    '[DllImport("ntdll.dll")] public static extern int NtSuspendProcess(IntPtr h);',
    '[DllImport("ntdll.dll")] public static extern int NtResumeProcess(IntPtr h);',
    "'",
    `foreach ($id in @(${safe.join(',')})) {`,
    `  try { $p = Get-Process -Id $id -ErrorAction Stop; if ([VidTsxPause.Nt]::${fn}($p.Handle) -eq 0) { "$id" } } catch { }`,
    '}',
    // A pid that ended since the listing leaves $? false after its caught
    // error; without this the call exits 1 although the live pids were
    // reached (T105).
    'exit 0',
  ].join('\n');
  const out = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script]);
  return out.split(/\r?\n/).map((l) => Number(l.trim())).filter(isPid);
}

function signal(pids: number[], sig: 'SIGSTOP' | 'SIGCONT'): number[] {
  const reached: number[] = [];
  for (const pid of pids.filter(isPid)) {
    try {
      process.kill(pid, sig);
      reached.push(pid);
    } catch {
      // Already gone.
    }
  }
  return reached;
}

export function createProcessSuspender(list: () => Promise<ProcRow[]> = listAll): ProcessSuspender {
  return {
    async suspendTrees(roots, skip) {
      const pids = treeBelow(await list(), roots).filter((pid) => !skip.has(pid) && pid !== process.pid);
      if (pids.length === 0) return [];
      if (process.platform !== 'win32') return signal(pids, 'SIGSTOP');
      try {
        return await ntCall('NtSuspendProcess', pids);
      } catch (err) {
        // The call failed part-way: a pid it reached stays suspended unless
        // resumed here (none was suspended before: `skip` held those).
        await ntCall('NtResumeProcess', pids).catch(() => undefined);
        throw err;
      }
    },
    async resume(pids) {
      if (pids.length === 0) return;
      if (process.platform === 'win32') await ntCall('NtResumeProcess', pids);
      else signal(pids, 'SIGCONT');
    },
  };
}
