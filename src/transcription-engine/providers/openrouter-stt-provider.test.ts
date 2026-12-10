import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { execFileSync } from 'child_process';
import { existsSync, mkdtempSync } from 'fs';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

/** The ffmpeg the app runs in dev (Remotion's stripped build, no `segment` muxer). */
const APP_FFMPEG = path.join(
  process.cwd(),
  'node_modules',
  '@remotion',
  'compositor-win32-x64-msvc',
  'ffmpeg.exe',
);
const TEMP_ROOT = mkdtempSync(path.join(os.tmpdir(), 'vidtsx-openrouter-stt-'));

vi.mock('electron', () => ({
  app: { getPath: () => TEMP_ROOT, isPackaged: false },
}));
vi.mock('@remotion/renderer', () => ({
  RenderInternals: { getExecutablePath: () => APP_FFMPEG },
}));

const { OpenRouterSttProvider } = await import('./openrouter-stt-provider');

/** Not a real key: only checked to be passed through as the Bearer header. */
const FAKE_KEY = 'test-key-not-real';

let audioPath = '';

beforeAll(() => {
  if (!existsSync(APP_FFMPEG)) return;
  audioPath = path.join(TEMP_ROOT, 'tone 250s.m4a');
  execFileSync(APP_FFMPEG, [
    '-hide_banner', '-nostdin', '-y', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=250',
    '-c:a', 'aac', '-f', 'mp4', audioPath,
  ], { stdio: 'ignore', windowsHide: true });
});

afterAll(async () => {
  await fs.rm(TEMP_ROOT, { recursive: true, force: true });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubFetch(texts: string[]) {
  let i = 0;
  const impl = vi.fn(async (_url: string, _init: RequestInit) =>
    new Response(JSON.stringify({ text: texts[i++] ?? '' }), { status: 200 }),
  );
  vi.stubGlobal('fetch', impl);
  return impl;
}

interface SentBody {
  model: string;
  input_audio: { data: string; format: string };
  language?: string;
  temperature?: number;
}

describe.skipIf(!existsSync(APP_FFMPEG))('OpenRouterSttProvider (O1)', () => {
  it('prepares the audio with the app\'s ffmpeg and sends one JSON request per 120 s chunk', async () => {
    const fetchMock = stubFetch(['first part', 'second part', 'tail']);
    const provider = new OpenRouterSttProvider('openrouter', FAKE_KEY);

    const out = await provider.transcribe({
      audioPath,
      model: 'openai/whisper-1',
      language: 'en',
      signal: new AbortController().signal,
      onProgress: () => {},
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    for (const [url, init] of fetchMock.mock.calls) {
      expect(url).toBe('https://openrouter.ai/api/v1/audio/transcriptions');
      expect(init.method).toBe('POST');
      const headers = init.headers as Record<string, string>;
      expect(headers['Content-Type']).toBe('application/json');
      expect(headers.Authorization).toBe(`Bearer ${FAKE_KEY}`);
      const body = JSON.parse(String(init.body)) as SentBody;
      expect(Object.keys(body).sort()).toEqual(['input_audio', 'language', 'model']);
      expect(body.model).toBe('openai/whisper-1');
      expect(body.language).toBe('en');
      expect(body.input_audio.format).toBe('wav');
      // Raw base64 (not a data URI) of a mono 16 kHz PCM WAV.
      expect(body.input_audio.data.startsWith('data:')).toBe(false);
      const wav = Buffer.from(body.input_audio.data, 'base64');
      expect(wav.toString('ascii', 0, 4)).toBe('RIFF');
      expect(wav.readUInt16LE(22)).toBe(1);
      expect(wav.readUInt32LE(24)).toBe(16000);
    }
    const firstWav = Buffer.from(
      (JSON.parse(String(fetchMock.mock.calls[0][1].body)) as SentBody).input_audio.data,
      'base64',
    );
    expect(firstWav.length).toBe(44 + 120 * 16000 * 2);

    expect(out.result.segments.map((s) => [s.start, s.text])).toEqual([
      [0, 'first part'],
      [120, 'second part'],
      [240, 'tail'],
    ]);
    expect(out.result.duration).toBeCloseTo(250, 0);
    expect(out.result.text).toBe('first part second part tail');
  }, 30_000);

  it('leaves language out on auto and cleans its temp folder', async () => {
    const fetchMock = stubFetch(['a', 'b', 'c']);
    const provider = new OpenRouterSttProvider('openrouter', FAKE_KEY);
    await provider.transcribe({
      audioPath,
      model: 'openai/whisper-large-v3-turbo',
      language: 'auto',
      signal: new AbortController().signal,
      onProgress: () => {},
    });
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body)) as SentBody;
    expect('language' in body).toBe(false);
    await new Promise((r) => setTimeout(r, 200));
    const left = await fs.readdir(path.join(TEMP_ROOT, 'vidtsx-transcription')).catch(() => []);
    expect(left).toEqual([]);
  }, 30_000);
});
