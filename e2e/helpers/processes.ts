// Lists the processes a test's app started (its whole child tree), so a test
// can prove nothing is left running. Windows only: reads Win32_Process once.
import { execFileSync } from 'node:child_process';

interface Proc {
  ProcessId: number;
  ParentProcessId: number;
  Name: string;
}

function allProcesses(): Proc[] {
  const raw = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name | ConvertTo-Json -Compress'],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  );
  const parsed = JSON.parse(raw) as Proc | Proc[];
  return Array.isArray(parsed) ? parsed : [parsed];
}

/** Names of every process below `rootPid` (children, grandchildren, ...). */
export function descendantProcessNames(rootPid: number): string[] {
  const procs = allProcesses();
  const names: string[] = [];
  const seen = new Set<number>([rootPid]);
  let frontier = [rootPid];
  while (frontier.length > 0) {
    const next: number[] = [];
    for (const p of procs) {
      if (frontier.includes(p.ParentProcessId) && !seen.has(p.ProcessId)) {
        seen.add(p.ProcessId);
        names.push(p.Name);
        next.push(p.ProcessId);
      }
    }
    frontier = next;
  }
  return names;
}

interface ProcWithPriority extends Proc {
  Priority: number;
}

/** Name and base priority (8 = normal, 6 = below normal) of every process
 *  below `rootPid` whose name matches `pattern`. */
export function descendantPriorities(rootPid: number, pattern: RegExp): Array<{ name: string; priority: number }> {
  const raw = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,Priority | ConvertTo-Json -Compress'],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  );
  const parsed = JSON.parse(raw) as ProcWithPriority | ProcWithPriority[];
  const procs = Array.isArray(parsed) ? parsed : [parsed];
  const found: Array<{ name: string; priority: number }> = [];
  const seen = new Set<number>([rootPid]);
  let frontier = [rootPid];
  while (frontier.length > 0) {
    const next: number[] = [];
    for (const p of procs) {
      if (frontier.includes(p.ParentProcessId) && !seen.has(p.ProcessId)) {
        seen.add(p.ProcessId);
        if (pattern.test(p.Name)) found.push({ name: p.Name, priority: p.Priority });
        next.push(p.ProcessId);
      }
    }
    frontier = next;
  }
  return found;
}

export interface RenderProcState {
  pid: number;
  name: string;
  /** CPU seconds used so far. */
  cpu: number;
  /** Every thread is suspended (T20's pause). */
  suspended: boolean;
}

const STATE_SCRIPT = (pids: number[]) => [
  `foreach ($id in @(${pids.join(',')})) {`,
  '  try {',
  '    $p = Get-Process -Id $id -ErrorAction Stop',
  "    $all = @($p.Threads).Count -gt 0 -and @($p.Threads | Where-Object { $_.WaitReason -ne 'Suspended' }).Count -eq 0",
  '    "$($p.Id)|$($p.ProcessName)|$($p.TotalProcessorTime.TotalSeconds)|$all"',
  '  } catch { }',
  '}',
  'exit 0',
].join('\n');

/** CPU use and suspended state of these processes (gone ones are left out). */
export function processStates(pids: number[]): RenderProcState[] {
  if (pids.length === 0) return [];
  const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', STATE_SCRIPT(pids)], { encoding: 'utf8' });
  return out.split(/\r?\n/).filter(Boolean).map((line) => {
    const [pid, name, cpu, all] = line.trim().split('|');
    return { pid: Number(pid), name, cpu: Number(cpu.replace(',', '.')), suspended: all === 'True' };
  });
}

/** Pids of the render processes (browser, ffmpeg, compositor) below `rootPid`. */
export function renderPidsBelow(rootPid: number): number[] {
  const procs = allProcesses();
  const found: number[] = [];
  const seen = new Set<number>([rootPid]);
  let frontier = [rootPid];
  while (frontier.length > 0) {
    const next: number[] = [];
    for (const p of procs) {
      if (frontier.includes(p.ParentProcessId) && !seen.has(p.ProcessId)) {
        seen.add(p.ProcessId);
        if (/^(chrome-headless-shell|ffmpeg|ffprobe|remotion)\.exe$/i.test(p.Name)) found.push(p.ProcessId);
        next.push(p.ProcessId);
      }
    }
    frontier = next;
  }
  return found;
}
