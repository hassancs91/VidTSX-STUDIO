// Suspends and resumes a running render's own processes (its browser and its
// ffmpeg/compositor), found under the app's main process. Windows only: uses
// ntdll's NtSuspendProcess / NtResumeProcess through a PowerShell one-shot.
// The app's own processes (electron.exe: windows, GPU, utility) are never touched.
import { execFileSync } from 'node:child_process';

interface Proc {
  ProcessId: number;
  ParentProcessId: number;
  Name: string;
}

/** A render's processes: Remotion's browser, its compositor and ffmpeg/ffprobe. */
const RENDER_PROCESS = /^(chrome-headless-shell|chrome|ffmpeg|ffprobe|remotion)\.exe$/i;

function allProcesses(): Proc[] {
  const raw = execFileSync(
    'powershell.exe',
    ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name | ConvertTo-Json -Compress'],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 },
  );
  const parsed = JSON.parse(raw) as Proc | Proc[];
  return Array.isArray(parsed) ? parsed : [parsed];
}

/** Render processes below `rootPid`, with everything they started. */
export function renderProcesses(rootPid: number): Proc[] {
  const procs = allProcesses();
  const below = (pid: number): Proc[] => procs.filter((p) => p.ParentProcessId === pid);
  const found: Proc[] = [];
  const walk = (pid: number, inRender: boolean): void => {
    for (const child of below(pid)) {
      const isRender = inRender || RENDER_PROCESS.test(child.Name);
      if (isRender) found.push(child);
      walk(child.ProcessId, isRender);
    }
  };
  walk(rootPid, false);
  return found;
}

function ntCall(fn: 'NtSuspendProcess' | 'NtResumeProcess', pids: number[]): string {
  if (pids.length === 0) return '';
  const script = [
    "Add-Type -Name Nt -Namespace Spike -MemberDefinition '",
    '[DllImport("ntdll.dll")] public static extern int NtSuspendProcess(IntPtr h);',
    '[DllImport("ntdll.dll")] public static extern int NtResumeProcess(IntPtr h);',
    "'",
    `foreach ($id in @(${pids.join(',')})) {`,
    '  try { $p = Get-Process -Id $id -ErrorAction Stop; $r = [Spike.Nt]::' + fn + '($p.Handle); "$id=$r" }',
    '  catch { "$id=gone" }',
    '}',
  ].join('\n');
  return execFileSync('powershell.exe', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim();
}

/** Suspend these processes; returns "pid=status" lines (0 = suspended). */
export function suspend(pids: number[]): string {
  return ntCall('NtSuspendProcess', pids);
}

/** Resume these processes; returns "pid=status" lines (0 = resumed). */
export function resume(pids: number[]): string {
  return ntCall('NtResumeProcess', pids);
}
