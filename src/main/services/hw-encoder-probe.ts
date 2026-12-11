// Whether a render's hardware video encoder really opens on this machine.
//
// Remotion 4.0.548's `hardwareAcceleration: 'if-possible'` checks only that
// the encoder is compiled into its ffmpeg (`ffmpeg -encoders`,
// probe-encoder.js). Its Windows/Linux build always has h264_nvenc and
// hevc_nvenc, so every PC gets NVENC, and on one with no NVIDIA driver
// (no nvcuda.dll) ffmpeg cannot open it: the render fails with "Cannot load
// nvcuda.dll" after all its frames are drawn (found 2026-12-09, Intel PC).
//
// The probe encodes one 256x256 frame with that encoder, using Remotion's own
// ffmpeg (a filtergraph source: its minimal build has no rawvideo demuxer and
// no lavfi decoder). Half a second, once per encoder per app run; callers
// share the answer. It never throws: any failure answers "does not open" and
// says why. On a PC where NVENC works (the RTX A3000) the encoder opens and
// the render keeps it.
//
// Only 'if-possible' is decided here: 'disable' needs no probe, and
// 'required' keeps Remotion's own behaviour (fail rather than fall back).

import { execFile } from 'child_process';
import path from 'path';
import { RenderInternals } from '@remotion/renderer';
import { logEngine } from '../../logging/log-engine';
import { getRemotionBinariesDir } from '../utils/paths';
import type { RenderHardwareAcceleration } from '../../shared/ipc/types';

const log = logEngine.createLogger('HwEncoderProbe');

const PROBE_TIMEOUT_MS = 15_000;

export interface EncoderProbe {
  opens: boolean;
  reason: string;
  ms: number;
}

/**
 * The hardware encoder Remotion picks for a codec under 'if-possible' with no
 * CRF (its getCodecName), or null when it picks none. macOS's VideoToolbox is
 * always there, so only NVENC is probed.
 */
export function hardwareEncoderFor(codec: string, platform: NodeJS.Platform = process.platform): string | null {
  if (platform !== 'win32' && platform !== 'linux') return null;
  if (codec === 'h264') return 'h264_nvenc';
  if (codec === 'h265') return 'hevc_nvenc';
  return null;
}

/** The ffmpeg arguments that encode one frame with `encoderName` and write nothing. */
export function probeArgs(encoderName: string): string[] {
  return [
    '-hide_banner', '-nostdin', '-loglevel', 'error',
    '-filter_complex', 'nullsrc=s=256x256:r=30,format=yuv420p[v]',
    '-map', '[v]', '-frames:v', '1', '-c:v', encoderName, '-f', 'null', '-',
  ];
}

/** Why the encoder did not open: ffmpeg's first line naming the encoder, else its first line. */
export function probeFailureReason(stderr: string, encoderName: string, fallback: string): string {
  const lines = stderr.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const own = lines.find((l) => l.includes(`[${encoderName} @`));
  const line = own ?? lines[0];
  return line ? line.replace(/^\[[^\]]*\]\s*/, '') : fallback;
}

function runFfmpeg(args: string[]): Promise<{ ok: boolean; stderr: string; error: string }> {
  const ffmpeg = RenderInternals.getExecutablePath({
    type: 'ffmpeg',
    indent: false,
    logLevel: 'error',
    binariesDirectory: getRemotionBinariesDir(),
  });
  return new Promise((resolve) => {
    execFile(
      ffmpeg,
      args,
      { cwd: path.dirname(ffmpeg), timeout: PROBE_TIMEOUT_MS, windowsHide: true, encoding: 'utf8' },
      (err, _stdout, stderr) => resolve({ ok: !err, stderr: String(stderr ?? ''), error: err ? err.message : '' }),
    );
  });
}

async function probe(encoderName: string): Promise<EncoderProbe> {
  const started = Date.now();
  let result: EncoderProbe;
  try {
    const run = await runFfmpeg(probeArgs(encoderName));
    result = run.ok
      ? { opens: true, reason: 'opened', ms: Date.now() - started }
      : { opens: false, reason: probeFailureReason(run.stderr, encoderName, run.error), ms: Date.now() - started };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    result = { opens: false, reason: `probe failed: ${message}`, ms: Date.now() - started };
  }
  log.info(`Hardware encoder ${encoderName}: ${result.opens ? 'opens' : 'does not open'} (${result.reason}; ${result.ms} ms)`);
  return result;
}

const probed = new Map<string, Promise<EncoderProbe>>();

/** Whether `encoderName` opens here, probed once per app run. Never rejects. */
export function probeEncoder(encoderName: string): Promise<EncoderProbe> {
  let answer = probed.get(encoderName);
  if (!answer) {
    answer = probe(encoderName);
    probed.set(encoderName, answer);
  }
  return answer;
}

export interface HardwareAccelerationRequest {
  codec: string;
  hardwareAcceleration: RenderHardwareAcceleration | undefined;
  crf: number | null | undefined;
}

/**
 * The `hardwareAcceleration` a render hands Remotion: 'if-possible' becomes
 * 'disable' when the hardware encoder Remotion would pick does not open here.
 * Everything else passes through (undefined = 'disable', the status quo).
 */
export async function resolveHardwareAcceleration(
  req: HardwareAccelerationRequest,
  probeFn: (encoderName: string) => Promise<EncoderProbe> = probeEncoder,
  platform: NodeJS.Platform = process.platform,
): Promise<RenderHardwareAcceleration> {
  const requested = req.hardwareAcceleration ?? 'disable';
  if (requested !== 'if-possible') return requested;
  // Remotion turns hardware off for any CRF itself: no encoder to probe.
  if (req.crf !== null && req.crf !== undefined) return requested;
  const encoderName = hardwareEncoderFor(req.codec, platform);
  if (!encoderName) return requested;
  const answer = await probeFn(encoderName);
  return answer.opens ? 'if-possible' : 'disable';
}

/** Tests only: forget the cached answers. */
export function resetEncoderProbe(): void {
  probed.clear();
}
