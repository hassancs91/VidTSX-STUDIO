// runStudioExport serves a builder shot's folders again before any engine
// renders (P3 part 6, D8): an export queued before a restart starts with an
// empty asset-root registry and only its sidecar's `assetRoots`.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { renderTimelineAudio } from './audio-pass';

let tmpDir = '';

vi.mock('electron', () => ({ app: { isPackaged: false, getPath: () => tmpDir } }));
vi.mock('../../../utils/paths', () => ({ getTempDir: () => tmpDir }));
vi.mock('./audio-pass', () => ({ renderTimelineAudio: vi.fn() }));
// The mux is a stand-in (X2 makes it fail); the rest of the module (the concat input args) is the real one.
vi.mock('./finishing', async (importOriginal) => ({ ...(await importOriginal<typeof import('./finishing')>()), finishExport: vi.fn() }));
// The ffmpeg runner (X2): the stream copy that joins an engine's pieces into the kept video.
const ffmpeg = vi.hoisted(() => ({ run: vi.fn() }));
vi.mock('../ffmpeg-bin', () => ({ getFfmpegBinary: async () => 'ffmpeg', runFfmpeg: ffmpeg.run }));
vi.mock('./verify', () => ({ verifyExport: vi.fn(), summaryLine: vi.fn() }));
const produce = vi.hoisted(() => vi.fn());
vi.mock('./registry', () => ({ resolveExportEngine: () => ({ produce }) }));
// The dev free-space stand-in (A2): undefined = the real drive.
const disk = vi.hoisted(() => ({ freeBytes: undefined as number | undefined }));
vi.mock('./disk-dev-overrides', () => ({ devFreeBytesFor: () => disk.freeBytes }));
// The font preflight (A4): the URLs it was asked about, and a refusal to return (null = ok).
const fonts = vi.hoisted(() => ({ asked: [] as string[][], refusal: null as string | null }));
vi.mock('./export-font-check', () => ({
  checkExportFonts: async (_jobId: string, urls: string[]) => {
    fonts.asked.push(urls);
    return fonts.refusal
      ? { ok: false, total: urls.length, failed: urls, families: ['Inter'], message: fonts.refusal }
      : { ok: true, total: urls.length, failed: [], families: [], message: '' };
  },
}));

import { assetRootUrl, clearAssetRoots, resolveAssetRootRequest } from '../../asset-roots';
import { finishExport } from './finishing';
import { cancelStudioExport, runStudioExport } from './run-export';
import type { StudioExportEntry } from '../export-entry';
import type { StudioProject } from '../../../../shared/types/studio';

let assetsDir = '';

function entryFor(): StudioExportEntry {
  return {
    entryPath: path.join(tmpDir, 'studio-entry-p1-abc.tsx'),
    compositionId: 'studio-p1',
    width: 1920,
    height: 1080,
    fps: 30,
    durationInFrames: 30,
    assetRoots: [],
  };
}

function run(jobId: string, outputPath = path.join(tmpDir, `${jobId}.mp4`)) {
  return runStudioExport({
    jobId,
    engineId: 'remotion',
    project: {} as StudioProject,
    entry: entryFor(),
    bundleUrl: 'http://localhost:4100/bundle',
    outputPath,
    render: { crf: 18, scale: 1, gpuBackend: 'auto', hardwareAcceleration: 'disable', timeoutInMilliseconds: 1000 },
    onProgress: () => {},
  });
}

afterEach(() => {
  disk.freeBytes = undefined;
  fonts.asked = [];
  fonts.refusal = null;
  produce.mockReset();
  ffmpeg.run.mockReset();
  vi.mocked(finishExport).mockReset();
});

beforeAll(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'run-export-'));
  assetsDir = path.join(tmpDir, 'shots', 'avocado', 'v1.assets');
  await fs.mkdir(assetsDir, { recursive: true });
  await fs.writeFile(path.join(assetsDir, 'avocado.glb'), 'glb');
});

afterAll(async () => {
  await fs.rm(tmpDir, { recursive: true, force: true });
});

describe('runStudioExport', () => {
  it("registers the entry's asset roots before the engine renders", async () => {
    // The URL the entry baked in when it was prepared (the earlier run), then a restart.
    const url = assetRootUrl('http://localhost:4100', assetsDir, 'avocado.glb');
    const [, token] = /\/asset-root\/([0-9a-f]{16})\//.exec(url)!;
    clearAssetRoots();
    expect(resolveAssetRootRequest(token, 'avocado.glb')).toEqual({ status: 404, error: 'Unknown asset root' });

    let seenByEngine: unknown = null;
    produce.mockImplementation(async () => {
      seenByEngine = resolveAssetRootRequest(token, 'avocado.glb');
      throw new Error('stop after the engine looked');
    });
    const entry: StudioExportEntry = {
      entryPath: path.join(tmpDir, 'studio-entry-p1-abc.tsx'),
      compositionId: 'studio-p1',
      width: 1920,
      height: 1080,
      fps: 30,
      durationInFrames: 30,
      assetRoots: [assetsDir],
    };
    await expect(
      runStudioExport({
        jobId: 'job-1',
        engineId: 'remotion',
        project: {} as StudioProject,
        entry,
        bundleUrl: 'http://localhost:4100/bundle',
        outputPath: path.join(tmpDir, 'out.mp4'),
        render: { crf: 18, scale: 1, gpuBackend: 'auto', hardwareAcceleration: 'disable', timeoutInMilliseconds: 1000 },
        onProgress: () => {},
      }),
    ).rejects.toThrow('stop after the engine looked');
    expect(seenByEngine).toEqual({ file: path.join(assetsDir, 'avocado.glb') });
  });

  it('refuses an export that does not fit, with numbers, before touching anything', async () => {
    disk.freeBytes = 1000;
    const outputPath = path.join(tmpDir, 'keep-me.mp4');
    await fs.writeFile(outputPath, 'an earlier export');
    await expect(run('job-small-disk', outputPath)).rejects.toThrow(/^Not enough disk space for this export\. .+ needs about .+ and has 1 KB\.$/);
    expect(produce).not.toHaveBeenCalled();
    expect(await fs.readFile(outputPath, 'utf8')).toBe('an earlier export');
    await expect(fs.access(path.join(tmpDir, 'export', 'job-small-disk'))).rejects.toThrow();
  });

  it("refuses with the font preflight's message before touching anything (fonts not cached, upstream down)", async () => {
    fonts.refusal = 'Export not started: this video\'s shots use Google Fonts that are not downloaded yet (Inter) …';
    const outputPath = path.join(tmpDir, 'keep-me-too.mp4');
    await fs.writeFile(outputPath, 'an earlier export');
    const phases: Array<string | undefined> = [];
    const fontUrls = ['https://fonts.gstatic.com/s/inter/v20/A.woff2'];
    await expect(
      runStudioExport({
        jobId: 'job-fonts',
        engineId: 'remotion',
        project: {} as StudioProject,
        entry: { ...entryFor(), fontUrls },
        bundleUrl: 'http://localhost:4100/bundle',
        outputPath,
        render: { crf: 18, scale: 1, gpuBackend: 'auto', hardwareAcceleration: 'disable', timeoutInMilliseconds: 1000 },
        onProgress: (_phase, _percent, _frames, message) => phases.push(message),
      }),
    ).rejects.toThrow(fonts.refusal);
    expect(fonts.asked).toEqual([fontUrls]);
    expect(phases).toEqual(['Checking fonts…']);
    expect(produce).not.toHaveBeenCalled();
    expect(await fs.readFile(outputPath, 'utf8')).toBe('an earlier export');
    await expect(fs.access(path.join(tmpDir, 'export', 'job-fonts'))).rejects.toThrow();
  });

  it('runs the font preflight before the engine and goes on when it passes; an entry without fonts asks for none', async () => {
    produce.mockImplementation(async () => {
      expect(fonts.asked).toEqual([[]]);
      throw new Error('stop after the engine started');
    });
    await expect(run('job-no-fonts')).rejects.toThrow('stop after the engine started');
  });

  it('creates a missing output folder before the engine renders (E1: a fresh profile has no Videos\\VidTSX)', async () => {
    const outputDir = path.join(tmpDir, 'fresh-profile', 'Videos', 'VidTSX');
    await expect(fs.access(outputDir)).rejects.toThrow();
    let existedWhenEngineStarted = false;
    produce.mockImplementation(async () => {
      existedWhenEngineStarted = (await fs.stat(outputDir)).isDirectory();
      throw new Error('stop after the engine started');
    });
    await expect(run('job-fresh-profile', path.join(outputDir, 'first-export.mp4'))).rejects.toThrow('stop after the engine started');
    expect(existedWhenEngineStarted).toBe(true);
  });

  it('fails before rendering, with a clear message, when the output folder cannot be created', async () => {
    const blocker = path.join(tmpDir, 'not-a-folder');
    await fs.writeFile(blocker, 'a file where the folder should be');
    await expect(run('job-bad-folder', path.join(blocker, 'VidTSX', 'out.mp4'))).rejects.toThrow(/^Could not create the export folder /);
    expect(produce).not.toHaveBeenCalled();
    await expect(fs.access(path.join(tmpDir, 'export', 'job-bad-folder'))).rejects.toThrow();
  });

  it("gives the engine's Remotion temp folders the job's scratch, and removes it after a failure", async () => {
    let seen = '';
    produce.mockImplementation(async () => {
      seen = os.tmpdir();
      await fs.mkdir(path.join(seen, 'remotion-v4.0.435-assetsabcdefghij'), { recursive: true });
      await fs.writeFile(path.join(seen, 'remotion-v4.0.435-assetsabcdefghij', 'copy.mp4'), 'x');
      throw new Error('engine failed');
    });
    await expect(run('job-fails')).rejects.toThrow('engine failed');
    expect(seen).toBe(path.join(tmpDir, 'export', 'job-fails', 'remotion'));
    expect(os.tmpdir()).not.toBe(seen);
    await expect(fs.access(path.join(tmpDir, 'export', 'job-fails'))).rejects.toThrow();
    // A render that failed has no video to keep (X2 keeps one only when the mux alone failed).
    await expect(fs.access(path.join(tmpDir, 'job-fails.rendered-video.mkv'))).rejects.toThrow();
  });

  describe('a final mux that fails after the render succeeded (X2)', () => {
    const muxError = 'The finished file lost its audio track in the mux.';
    const scratchOf = (jobId: string) => path.join(tmpDir, 'export', jobId);
    const keptFor = (jobId: string) => path.join(tmpDir, `${jobId}.rendered-video.mkv`);

    /** An engine whose product is one media file that also holds the sound (the Remotion engine's shape). */
    function engineWritesVideoFile(): void {
      produce.mockImplementation(async (input: { workDir: string }) => {
        const videoPath = path.join(input.workDir, 'video.mkv');
        await fs.writeFile(videoPath, 'rendered frames');
        return { videoPath, audioPath: videoPath };
      });
    }

    it('keeps the rendered video next to the output and names its path in the error; the scratch still goes', async () => {
      engineWritesVideoFile();
      vi.mocked(finishExport).mockRejectedValueOnce(new Error(muxError));
      await expect(run('job-mux')).rejects.toMatchObject({ message: `The rendered video was kept: ${keptFor('job-mux')}\n\nThe export stopped at its last step: ${muxError}` });
      expect(await fs.readFile(keptFor('job-mux'), 'utf8')).toBe('rendered frames');
      await expect(fs.access(scratchOf('job-mux'))).rejects.toThrow();
    });

    it("joins an engine's pieces into the kept video by stream copy: a concat list is not the video", async () => {
      let listPath = '';
      produce.mockImplementation(async (input: { workDir: string }) => {
        listPath = path.join(input.workDir, 'pieces.txt');
        await fs.writeFile(listPath, "file 'piece-0.ts'");
        return { videoPath: listPath, videoDemuxer: 'concat', frames: 30, audioPath: path.join(input.workDir, 'audio.wav') };
      });
      ffmpeg.run.mockImplementation(async (_binary: string, args: string[]) => {
        await fs.writeFile(args[args.length - 1], 'joined pieces');
      });
      // X162: the error leads with where the video is and carries ffmpeg's last line; the whole text stays in `cause`.
      const muxFailure = new Error("ffmpeg exited with code 4294967283: Input #0, concat, from 'pieces.txt':\n  Stream #0:0: Video: h264\nError opening output files: Permission denied\n");
      vi.mocked(finishExport).mockRejectedValueOnce(muxFailure);
      const kept = keptFor('job-mux-pieces');
      const failure: unknown = await run('job-mux-pieces').catch((err: unknown) => err);
      expect(failure).toMatchObject({ message: `The rendered video was kept, without its sound: ${kept}\n\nThe export stopped at its last step: Error opening output files: Permission denied` });
      expect(failure instanceof Error ? failure.cause : undefined).toBe(muxFailure);
      const args = ffmpeg.run.mock.calls[0][1] as string[];
      expect(args.slice(args.indexOf('-f'), args.indexOf('-i') + 2)).toEqual(['-f', 'concat', '-safe', '0', '-i', listPath]);
      expect(args).toEqual(expect.arrayContaining(['-c:v', 'copy', '-an']));
      expect(args[args.length - 1]).toBe(kept);
      expect(await fs.readFile(kept, 'utf8')).toBe('joined pieces');
      await expect(fs.access(scratchOf('job-mux-pieces'))).rejects.toThrow();
    });

    it("reports the mux failure alone when the video cannot be kept (the join fails too)", async () => {
      produce.mockImplementation(async (input: { workDir: string }) => ({ videoPath: path.join(input.workDir, 'pieces.txt'), videoDemuxer: 'concat', frames: 30 }));
      ffmpeg.run.mockRejectedValue(new Error('No space left on device'));
      vi.mocked(finishExport).mockRejectedValueOnce(new Error(muxError));
      const failure: unknown = await run('job-mux-lost').catch((err: unknown) => err);
      expect(failure instanceof Error ? failure.message : failure).toBe(muxError);
      await expect(fs.access(keptFor('job-mux-lost'))).rejects.toThrow();
      await expect(fs.access(scratchOf('job-mux-lost'))).rejects.toThrow();
    });

    it('keeps nothing when the export is cancelled during the mux', async () => {
      engineWritesVideoFile();
      vi.mocked(finishExport).mockImplementationOnce(async () => {
        cancelStudioExport('job-mux-cancel');
        throw new Error('Cancelled');
      });
      const failure: unknown = await run('job-mux-cancel').catch((err: unknown) => err);
      expect(failure instanceof Error ? failure.message : failure).toBe('Cancelled');
      await expect(fs.access(keptFor('job-mux-cancel'))).rejects.toThrow();
      await expect(fs.access(scratchOf('job-mux-cancel'))).rejects.toThrow();
    });

    it('keeps nothing after a mux that worked', async () => {
      engineWritesVideoFile();
      vi.mocked(finishExport).mockImplementationOnce(async (o: { outputPath: string }) => {
        await fs.writeFile(o.outputPath, 'finished file');
        return {} as Awaited<ReturnType<typeof finishExport>>;
      });
      await expect(run('job-mux-ok')).resolves.toMatchObject({ outputPath: path.join(tmpDir, 'job-mux-ok.mp4'), fileSize: 13 });
      await expect(fs.access(keptFor('job-mux-ok'))).rejects.toThrow();
      await expect(fs.access(scratchOf('job-mux-ok'))).rejects.toThrow();
    });
  });

  describe('an audio pass that fails after the render succeeded (X133)', () => {
    const audioError = 'The timeline audio could not be mixed';
    const scratchOf = (jobId: string) => path.join(tmpDir, 'export', jobId);
    const keptFor = (jobId: string) => path.join(tmpDir, `${jobId}.rendered-video.mkv`);

    /** An engine that hands over the picture alone, so the audio pass runs here (step 2). */
    function engineWritesPictureOnly(): void {
      produce.mockImplementation(async (input: { workDir: string }) => {
        const videoPath = path.join(input.workDir, 'video.mkv');
        await fs.writeFile(videoPath, 'rendered frames');
        return { videoPath };
      });
    }

    afterEach(() => {
      vi.mocked(renderTimelineAudio).mockReset();
    });

    it('keeps the rendered video, picture only, and names its path in the error; no mux runs and the scratch goes', async () => {
      engineWritesPictureOnly();
      vi.mocked(renderTimelineAudio).mockRejectedValueOnce(new Error(audioError));
      await expect(run('job-audio')).rejects.toMatchObject({ message: `The rendered video was kept, without its sound: ${keptFor('job-audio')}\n\nThe export stopped at its last step: ${audioError}` });
      expect(await fs.readFile(keptFor('job-audio'), 'utf8')).toBe('rendered frames');
      expect(finishExport).not.toHaveBeenCalled();
      await expect(fs.access(scratchOf('job-audio'))).rejects.toThrow();
    });

    it("joins an engine's pieces into the kept video when the audio pass fails", async () => {
      produce.mockImplementation(async (input: { workDir: string }) => ({ videoPath: path.join(input.workDir, 'pieces.txt'), videoDemuxer: 'concat', frames: 30 }));
      ffmpeg.run.mockImplementation(async (_binary: string, args: string[]) => {
        await fs.writeFile(args[args.length - 1], 'joined pieces');
      });
      vi.mocked(renderTimelineAudio).mockRejectedValueOnce(new Error(audioError));
      const kept = keptFor('job-audio-pieces');
      await expect(run('job-audio-pieces')).rejects.toMatchObject({ message: `The rendered video was kept, without its sound: ${kept}\n\nThe export stopped at its last step: ${audioError}` });
      expect(await fs.readFile(kept, 'utf8')).toBe('joined pieces');
    });

    it('reports the audio failure alone when the video cannot be kept', async () => {
      produce.mockImplementation(async (input: { workDir: string }) => ({ videoPath: path.join(input.workDir, 'pieces.txt'), videoDemuxer: 'concat', frames: 30 }));
      ffmpeg.run.mockRejectedValue(new Error('No space left on device'));
      vi.mocked(renderTimelineAudio).mockRejectedValueOnce(new Error(audioError));
      const failure: unknown = await run('job-audio-lost').catch((err: unknown) => err);
      expect(failure instanceof Error ? failure.message : failure).toBe(audioError);
      await expect(fs.access(keptFor('job-audio-lost'))).rejects.toThrow();
    });

    it('keeps nothing when the export is cancelled during the audio pass', async () => {
      engineWritesPictureOnly();
      vi.mocked(renderTimelineAudio).mockImplementationOnce(async () => {
        cancelStudioExport('job-audio-cancel');
        throw new Error('Cancelled');
      });
      const failure: unknown = await run('job-audio-cancel').catch((err: unknown) => err);
      expect(failure instanceof Error ? failure.message : failure).toBe('Cancelled');
      await expect(fs.access(keptFor('job-audio-cancel'))).rejects.toThrow();
      await expect(fs.access(scratchOf('job-audio-cancel'))).rejects.toThrow();
    });
  });
});
