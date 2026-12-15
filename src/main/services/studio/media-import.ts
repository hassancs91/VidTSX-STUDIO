import path from 'path';
import fs from 'fs/promises';
import crypto from 'crypto';
import { spawn, execFile } from 'child_process';
import { logEngine } from '../../../logging/log-engine';
import { getRemotionBinariesDir } from '../../utils/paths';
import type {
  StudioAssetKind,
  StudioAssetProbe,
  StudioMediaAsset,
} from '../../../shared/types/studio';
import { extensionsOfKind, isPlayableMediaKind, mediaKindOf } from '../../../shared/media-kinds';
import { getProjectCacheDir, getProjectDir } from './studio-paths';
import { isUserError, rawErrorMessage, toUserMessage } from '../../../shared/errors';
import { parseSvgDimensions } from './svg-dimensions';
import { gaplessDuration, readMp3Gapless } from './mp3-gapless';
import { streamHasAlpha } from './probe-alpha';

const log = logEngine.createLogger('StudioMediaImport');

// The extension → kind table is shared with the Assets screen and the library
// index (src/shared/media-kinds.ts, E1). SVG (video-10 import gap 6): the asset
// route already serves it and Chromium draws it in an <img>, so it is an image
// clip like any other — only the probe and the thumbnail differ, because
// ffmpeg/ffprobe cannot read SVG (below).
const bare = (exts: string[]): string[] => exts.map((e) => e.slice(1));

function isSvg(filePath: string): boolean {
  return path.extname(filePath).toLowerCase() === '.svg';
}

export const MEDIA_DIALOG_FILTERS = [
  {
    name: 'Media',
    extensions: bare([...extensionsOfKind('video'), ...extensionsOfKind('audio'), ...extensionsOfKind('image')]),
  },
  { name: 'Video', extensions: bare(extensionsOfKind('video')) },
  { name: 'Audio', extensions: bare(extensionsOfKind('audio')) },
  { name: 'Images', extensions: bare(extensionsOfKind('image')) },
];

/** video / audio / image from the one kind table; null for anything a timeline cannot play. */
export function classifyMediaKind(filePath: string): StudioAssetKind | null {
  const kind = mediaKindOf(filePath);
  return isPlayableMediaKind(kind) ? kind : null;
}

async function getBinaryPath(type: 'ffmpeg' | 'ffprobe'): Promise<string> {
  const { RenderInternals } = await import('@remotion/renderer');
  return RenderInternals.getExecutablePath({
    type,
    indent: false,
    logLevel: 'error',
    binariesDirectory: getRemotionBinariesDir(),
  });
}

interface FfprobeStream {
  codec_type?: string;
  codec_name?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  avg_frame_rate?: string;
  pix_fmt?: string;
  tags?: Record<string, string | undefined>;
  disposition?: { attached_pic?: number };
}

/**
 * A real picture stream — NOT an attached picture (an mp3's ID3 cover, an m4a's
 * artwork), which ffprobe also lists as `codec_type: 'video'` (E1 V1-1/V1-2).
 */
const isRealVideoStream = (s: FfprobeStream): boolean =>
  s.codec_type === 'video' && s.disposition?.attached_pic !== 1;

function parseFps(stream: FfprobeStream | undefined): number | undefined {
  const rate = stream?.r_frame_rate ?? stream?.avg_frame_rate;
  if (!rate) return undefined;
  const [num, den] = rate.split('/').map((p) => parseInt(p, 10));
  if (Number.isFinite(num) && Number.isFinite(den) && den > 0 && num > 0) {
    return Math.round((num / den) * 100) / 100;
  }
  const single = parseFloat(rate);
  return Number.isFinite(single) && single > 0 ? single : undefined;
}

/** SVG has no stream to probe: read its intrinsic size from the root tag. */
async function probeSvg(filePath: string): Promise<StudioAssetProbe> {
  // The root tag sits in the first bytes; 64 KiB covers any sane prologue.
  const handle = await fs.open(filePath, 'r');
  try {
    const buffer = Buffer.alloc(64 * 1024);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    const { width, height } = parseSvgDimensions(buffer.subarray(0, bytesRead).toString('utf8'));
    return { duration: 0, width, height, hasAudio: false, codec: 'svg' };
  } finally {
    await handle.close();
  }
}

/** ffprobe any media file (video, audio, or image). */
export async function probeMedia(filePath: string, kind: StudioAssetKind): Promise<StudioAssetProbe> {
  if (kind === 'image' && isSvg(filePath)) return probeSvg(filePath);
  const ffprobePath = await getBinaryPath('ffprobe');
  const output = await new Promise<string>((resolve, reject) => {
    const args = ['-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', filePath];
    let stdout = '';
    let stderr = '';
    const proc = spawn(ffprobePath, args);
    proc.stdout.on('data', (chunk: Buffer) => { stdout += chunk.toString(); });
    proc.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
    proc.on('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`ffprobe exited with code ${code}: ${stderr}`));
    });
    proc.on('error', reject);
  });

  const data = JSON.parse(output) as {
    streams?: FfprobeStream[];
    format?: { duration?: string };
  };
  const videoStream = data.streams?.find(isRealVideoStream);
  const audioStream = data.streams?.find((s) => s.codec_type === 'audio');
  let duration = kind === 'image' ? 0 : parseFloat(data.format?.duration ?? '0') || 0;
  // The bundled ffprobe counts a LAME mp3's encoder delay + padding in its duration:
  // (delay + padding) / sample rate — about −25 ms at 48 kHz to −160 ms at 8 kHz; the lower
  // the rate, the more (measured 44.1/48 kHz −27…−51, 22.05 kHz −54…−76, 16 kHz −72…−90,
  // 11.025 kHz −115…−151, 8 kHz −156…−160). Cover art does not block it.
  if (!videoStream && audioStream?.codec_name === 'mp3') {
    duration = gaplessDuration(duration, await readMp3Gapless(filePath));
  }

  return {
    duration,
    width: videoStream?.width,
    height: videoStream?.height,
    fps: kind === 'video' ? parseFps(videoStream) : undefined,
    hasAudio: audioStream !== undefined,
    codec: videoStream?.codec_name ?? audioStream?.codec_name,
    // A video records true OR false, so only an asset from before 2.0 (no flag
    // at all) makes the export probe it again (X126, export-alpha.ts).
    ...(kind === 'video' ? { hasAlpha: streamHasAlpha(videoStream) } : {}),
  };
}

/** First 1 MiB content hash — cheap identity for relink-when-missing. */
export async function hashFileHead(filePath: string): Promise<string | undefined> {
  try {
    const handle = await fs.open(filePath, 'r');
    try {
      const buffer = Buffer.alloc(1024 * 1024);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      const stat = await handle.stat();
      return crypto
        .createHash('sha1')
        .update(buffer.subarray(0, bytesRead))
        .update(String(stat.size))
        .digest('hex');
    } finally {
      await handle.close();
    }
  } catch {
    return undefined;
  }
}

/** Write cache/thumbs/<assetId>.jpg. Best-effort — returns null on failure. */
async function generateThumbnail(
  projectId: string,
  assetId: string,
  filePath: string,
  kind: StudioAssetKind,
  duration: number,
): Promise<string | null> {
  if (kind === 'audio') return null;
  try {
    const cacheDir = await getProjectCacheDir(projectId);
    if (kind === 'image' && isSvg(filePath)) {
      // No rasterizer in the bundled ffmpeg: the thumbnail IS the SVG, copied
      // into the cache so the pool reads it like any other thumb (the cache
      // reader serves it as image/svg+xml; an <img> never runs its scripts).
      const svgRelPath = path.join('thumbs', `${assetId}.svg`);
      const svgOutputPath = path.join(cacheDir, svgRelPath);
      await fs.mkdir(path.dirname(svgOutputPath), { recursive: true });
      await fs.copyFile(filePath, svgOutputPath);
      return svgRelPath.replace(/\\/g, '/');
    }
    const ffmpegExe = await getBinaryPath('ffmpeg');
    const relPath = path.join('thumbs', `${assetId}.jpg`);
    const outputPath = path.join(cacheDir, relPath);
    await fs.mkdir(path.dirname(outputPath), { recursive: true });

    const seek = kind === 'video' ? ['-ss', String(Math.min(1, duration / 2))] : [];
    const args = [...seek, '-i', filePath, '-frames:v', '1', '-vf', 'scale=320:-2', '-q:v', '5', '-y', outputPath];
    await new Promise<void>((resolve, reject) => {
      execFile(ffmpegExe, args, { timeout: 20_000 }, (error) => (error ? reject(error) : resolve()));
    });
    return relPath.replace(/\\/g, '/');
  } catch (err) {
    log.warn('Thumbnail generation failed', {
      assetId,
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

/** Probe + thumbnail a set of files into StudioMediaAsset entries. Does NOT
 *  touch project.json — the renderer owns the document and merges these in. */
export async function importMediaFiles(
  projectId: string,
  filePaths: string[],
): Promise<{ assets: StudioMediaAsset[]; errors: string[] }> {
  await getProjectDir(projectId); // Validates the id early.
  const assets: StudioMediaAsset[] = [];
  const errors: string[] = [];

  for (const filePath of filePaths) {
    const kind = classifyMediaKind(filePath);
    if (!kind) {
      errors.push(`${path.basename(filePath)}: unsupported file type`);
      continue;
    }
    try {
      const probe = await probeMedia(filePath, kind);
      const id = crypto.randomUUID();
      const thumbPath = await generateThumbnail(projectId, id, filePath, kind, probe.duration);
      assets.push({
        id,
        kind,
        path: filePath,
        probe,
        hash: await hashFileHead(filePath),
        ...(thumbPath ? { thumbnail: { path: thumbPath, status: 'ready' as const } } : {}),
      });
    } catch (err) {
      const fileName = path.basename(filePath);
      log.warn('Media import failed', { file: fileName, error: rawErrorMessage(err) });
      if (isUserError(err)) {
        errors.push(`${fileName}: ${err.message}`);
      } else {
        const fallback = `${fileName} couldn't be read. The file may be damaged or in a format VidTSX doesn't support.`;
        const mapped = toUserMessage(err, '');
        errors.push(mapped ? `${fileName}: ${mapped}` : fallback);
      }
    }
  }
  return { assets, errors };
}
