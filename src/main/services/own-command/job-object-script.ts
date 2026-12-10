// The small PowerShell launcher an own-command job runs through on Windows
// (T36). It makes a Windows job object, puts itself in it and then starts the
// program, so the program and every process it starts are in the job from
// their first instruction: below-normal priority for all of them, a hard CPU
// cap (the job's share of the cores), and when the launcher ends (Cancel, or
// the app gone) Windows ends the whole tree (kill-on-close). The program is
// started directly (CreateProcess), never through cmd.exe. Its output is
// copied byte for byte to the launcher's stdout / stderr.
//
// Values arrive in environment variables (never spliced into the script) and
// are removed before the program starts.

export const LAUNCH_FAILED_EXIT = 9901;
export const LAUNCH_MARK = 'VIDTSX-LAUNCH:';

const CSHARP = String.raw`
using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
public static class VidTsxJob {
  [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr a, string n);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int cls, IntPtr info, uint len);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr proc);
  [DllImport("kernel32.dll")] static extern IntPtr GetCurrentProcess();
  [StructLayout(LayoutKind.Sequential)] struct Basic { public long A; public long B; public uint LimitFlags; public UIntPtr MinWs; public UIntPtr MaxWs; public uint ActiveProcessLimit; public UIntPtr Affinity; public uint PriorityClass; public uint SchedulingClass; }
  [StructLayout(LayoutKind.Sequential)] struct Io { public ulong A, B, C, D, E, F; }
  [StructLayout(LayoutKind.Sequential)] struct Ext { public Basic Basic; public Io Io; public UIntPtr P1, P2, P3, P4; }
  [StructLayout(LayoutKind.Sequential)] struct Rate { public uint Flags; public uint CpuRate; }
  static void Set(IntPtr job, int cls, object v) {
    int n = Marshal.SizeOf(v);
    IntPtr p = Marshal.AllocHGlobal(n);
    try {
      Marshal.StructureToPtr(v, p, false);
      if (!SetInformationJobObject(job, cls, p, (uint)n)) throw new Exception("job setting " + cls + " refused (" + Marshal.GetLastWin32Error() + ")");
    } finally { Marshal.FreeHGlobal(p); }
  }
  static void Copy(Stream from, Stream to) {
    byte[] buf = new byte[16384];
    int n;
    try { while ((n = from.Read(buf, 0, buf.Length)) > 0) { to.Write(buf, 0, n); to.Flush(); } } catch { }
  }
  public static int Run(string program, string args, string cwd, int rate, int parent) {
    IntPtr job = CreateJobObject(IntPtr.Zero, null);
    if (job == IntPtr.Zero) throw new Exception("no job object (" + Marshal.GetLastWin32Error() + ")");
    Ext ext = new Ext();
    ext.Basic.LimitFlags = 0x2000 | 0x20; // kill on job close, priority class
    ext.Basic.PriorityClass = 0x4000;     // below normal
    Set(job, 9, ext);
    if (rate > 0 && rate < 10000) { Rate r = new Rate(); r.Flags = 0x1 | 0x4; r.CpuRate = (uint)rate; Set(job, 15, r); }
    if (!AssignProcessToJobObject(job, GetCurrentProcess())) throw new Exception("could not join the job object (" + Marshal.GetLastWin32Error() + ")");
    ProcessStartInfo si = new ProcessStartInfo(program, args);
    si.WorkingDirectory = cwd;
    si.UseShellExecute = false;
    si.CreateNoWindow = true;
    si.RedirectStandardInput = true;
    si.RedirectStandardOutput = true;
    si.RedirectStandardError = true;
    foreach (string k in new string[] { "VIDTSX_JOB_PROGRAM", "VIDTSX_JOB_ARGS", "VIDTSX_JOB_CWD", "VIDTSX_JOB_RATE", "VIDTSX_JOB_PARENT" }) si.EnvironmentVariables.Remove(k);
    Process p = Process.Start(si);
    p.StandardInput.Close();
    Stream so = Console.OpenStandardOutput();
    Stream se = Console.OpenStandardError();
    Thread t1 = new Thread(() => Copy(p.StandardOutput.BaseStream, so));
    Thread t2 = new Thread(() => Copy(p.StandardError.BaseStream, se));
    t1.Start(); t2.Start();
    // The app that started this is gone: end, and the job ends the tree.
    Thread watch = new Thread(() => {
      while (true) {
        Thread.Sleep(1000);
        try { if (Process.GetProcessById(parent).HasExited) Environment.Exit(137); } catch { Environment.Exit(137); }
      }
    });
    watch.IsBackground = true;
    if (parent > 0) watch.Start();
    p.WaitForExit();
    t1.Join(); t2.Join();
    return p.ExitCode;
  }
}`;

const SCRIPT = [
  "$ErrorActionPreference = 'Stop'",
  "$ProgressPreference = 'SilentlyContinue'",
  'try {',
  `  Add-Type -TypeDefinition @'\n${CSHARP}\n'@`,
  '  $code = [VidTsxJob]::Run($env:VIDTSX_JOB_PROGRAM, $env:VIDTSX_JOB_ARGS, $env:VIDTSX_JOB_CWD, [int]$env:VIDTSX_JOB_RATE, [int]$env:VIDTSX_JOB_PARENT)',
  '} catch {',
  `  [Console]::Error.WriteLine('${LAUNCH_MARK} ' + $_.Exception.Message)`,
  `  exit ${LAUNCH_FAILED_EXIT}`,
  '}',
  'exit $code',
].join('\n');

/** The launcher as powershell.exe's -EncodedCommand value (UTF-16LE base64). */
export function encodedLauncher(): string {
  return Buffer.from(SCRIPT, 'utf16le').toString('base64');
}
