// Render child processes run at below-normal priority, so the PC stays usable
// while a render runs (release-1.6 PLAN step 2, T14). Remotion starts its
// browser, compositor and ffmpeg itself and takes no priority option, and a
// Windows child only inherits a LOWERED class, never the main process's
// normal one. So while any render runs, a light poll finds the render
// processes below the app's main process and lowers each one it sees.

import os from 'os';
import { execFile } from 'child_process';

export interface ProcRow {
  pid: number;
  ppid: number;
  name: string;
}

/** Remotion's browser, its compositor and ffmpeg/ffprobe (Windows and macOS names). */
const RENDER_PROCESS = /^(chrome-headless-shell|chrome|ffmpeg|ffprobe|remotion)(\.exe)?$/i;

/** Render processes started (directly or through each other) by `rootPid`. */
export function renderPidsBelow(rows: ProcRow[], rootPid: number): number[] {
  const byPid = new Map(rows.map((r) => [r.pid, r]));
  const found: number[] = [];
  for (const row of rows) {
    if (!RENDER_PROCESS.test(row.name)) continue;
    // Walk up through render processes only, until the app's main process.
    let parent = byPid.get(row.ppid);
    let ppid = row.ppid;
    const seen = new Set<number>([row.pid]);
    while (ppid !== rootPid && parent && RENDER_PROCESS.test(parent.name) && !seen.has(parent.pid)) {
      seen.add(parent.pid);
      ppid = parent.ppid;
      parent = byPid.get(ppid);
    }
    if (ppid === rootPid) found.push(row.pid);
  }
  return found;
}

function run(cmd: string, args: string[]): Promise<string> {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { windowsHide: true, maxBuffer: 8 * 1024 * 1024 }, (err, stdout) => (err ? reject(err) : resolve(stdout)));
  });
}

/** Every render-named process on the machine with its parent. */
export async function listRenderProcesses(): Promise<ProcRow[]> {
  if (process.platform === 'win32') {
    const filter = "Name like 'chrome%' or Name like 'ffmpeg%' or Name like 'ffprobe%' or Name like 'remotion%'";
    const out = await run('powershell.exe', [
      '-NoProfile', '-NonInteractive', '-Command',
      `Get-CimInstance Win32_Process -Filter "${filter}" | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $($_.Name)" }`,
    ]);
    return parseRows(out);
  }
  return parseRows(await run('ps', ['-A', '-o', 'pid=,ppid=,comm=']));
}

export function parseRows(out: string): ProcRow[] {
  const rows: ProcRow[] = [];
  for (const line of out.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s+(\d+)\s+(.+?)\s*$/.exec(line);
    if (m) rows.push({ pid: Number(m[1]), ppid: Number(m[2]), name: m[3].split(/[\\/]/).pop() ?? m[3] });
  }
  return rows;
}

export interface PriorityLoweringOptions {
  rootPid: number;
  everyMs?: number;
  list?: () => Promise<ProcRow[]>;
  lower?: (pid: number) => void;
  log?: { info(msg: string, meta?: Record<string, unknown>): void; warn(msg: string, meta?: Record<string, unknown>): void };
}

export interface PriorityLowering {
  /** Poll while renders run; stop when none do. */
  setActive(active: boolean): void;
  /** One pass now (tests, and the first pass after a start). */
  tick(): Promise<number[]>;
}

export function createPriorityLowering(opts: PriorityLoweringOptions): PriorityLowering {
  const list = opts.list ?? listRenderProcesses;
  const lower = opts.lower ?? ((pid: number) => os.setPriority(pid, os.constants.priority.PRIORITY_BELOW_NORMAL));
  const lowered = new Set<number>();
  let timer: ReturnType<typeof setInterval> | null = null;
  let busy = false;
  let warned = false;

  const tick = async (): Promise<number[]> => {
    if (busy) return [];
    busy = true;
    const fresh: number[] = [];
    try {
      for (const pid of renderPidsBelow(await list(), opts.rootPid)) {
        if (lowered.has(pid)) continue;
        try {
          lower(pid);
          lowered.add(pid);
          fresh.push(pid);
        } catch {
          // The process ended between the listing and now.
        }
      }
      if (fresh.length > 0) opts.log?.info('Render processes set to below-normal priority', { pids: fresh });
    } catch (err) {
      if (!warned) opts.log?.warn('Could not list render processes to lower their priority', { error: err instanceof Error ? err.message : String(err) });
      warned = true;
    } finally {
      busy = false;
    }
    return fresh;
  };

  return {
    tick,
    setActive(active) {
      if (active && !timer) {
        timer = setInterval(() => void tick(), opts.everyMs ?? 3_000);
        timer.unref?.();
      } else if (!active && timer) {
        clearInterval(timer);
        timer = null;
        lowered.clear();
      }
    },
  };
}
