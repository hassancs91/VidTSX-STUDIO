// Starts an own-command job's program with no shell (T36). On Windows it runs
// inside a job object through job-object-script.ts (priority, CPU cap and
// tree kill for everything it starts); elsewhere in its own process group at
// a lowered priority (no CPU cap there), and kill ends the group.

import { spawn, type ChildProcess } from 'child_process';
import os from 'os';
import type { Readable } from 'stream';
import { encodedLauncher } from './job-object-script';
import { windowsArgs } from './command-line';

export interface LaunchSpec {
  /** The resolved program file. */
  programFile: string;
  args: string[];
  cwd: string;
  /** Cores the whole tree may use together (undefined = no cap). */
  cores?: number;
  totalCores: number;
}

export interface LaunchedCommand {
  stdout: Readable;
  stderr: Readable;
  /** Resolves with the exit code (null when ended by a signal). */
  exited: Promise<number | null>;
  /** End the program and everything it started. */
  kill(): void;
}

/** The job object's CPU rate: hundredths of a percent of all cores (1..10000). */
export function cpuRate(cores: number | undefined, totalCores: number): number {
  if (cores === undefined || !(totalCores > 0) || cores >= totalCores) return 10000;
  return Math.max(1, Math.min(10000, Math.round((Math.max(cores, 0.1) / totalCores) * 10000)));
}

function exitOf(child: ChildProcess): Promise<number | null> {
  return new Promise((resolve) => {
    child.once('error', () => resolve(-1));
    child.once('close', (code) => resolve(code));
  });
}

export function launchCommand(spec: LaunchSpec): LaunchedCommand {
  if (process.platform === 'win32') {
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', encodedLauncher()], {
      cwd: spec.cwd,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        VIDTSX_JOB_PROGRAM: spec.programFile,
        VIDTSX_JOB_ARGS: windowsArgs(spec.args),
        VIDTSX_JOB_CWD: spec.cwd,
        VIDTSX_JOB_RATE: String(cpuRate(spec.cores, spec.totalCores)),
        VIDTSX_JOB_PARENT: String(process.pid),
      },
    });
    return {
      stdout: child.stdout as Readable,
      stderr: child.stderr as Readable,
      exited: exitOf(child),
      // Ending the launcher closes the job's only handle: Windows ends the tree.
      kill: () => {
        if (child.exitCode === null) child.kill();
      },
    };
  }
  const child = spawn(spec.programFile, spec.args, { cwd: spec.cwd, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    if (child.pid) os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
  } catch {
    // Ended already; the exit is reported below.
  }
  return {
    stdout: child.stdout as Readable,
    stderr: child.stderr as Readable,
    exited: exitOf(child),
    kill: () => {
      try {
        if (child.pid) process.kill(-child.pid, 'SIGKILL');
      } catch {
        // Already gone.
      }
    },
  };
}
