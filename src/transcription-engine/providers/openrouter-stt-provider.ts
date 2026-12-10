import { app } from 'electron';
import fs from 'fs/promises';
import path from 'path';
import { OpenRouterClient, OpenRouterHttpError } from '../../shared/providers/openrouter';
import { findSttEntry } from '../../shared/presets/stt-models';
import type { SttModelFeatures } from '../../shared/presets/stt-models';
import { getRemotionBinariesDir } from '../../main/utils/paths';
import type {
  ProviderTranscribeRequest,
  SttRichResult,
  TranscriptionProvider,
} from '../types';
import { TranscriptionEngineError } from '../types';
import { round3 } from './map-stt-segments';
import { logEngine } from '../../logging/log-engine';
import { convertToPcmWav, splitPcmWav } from './wav-chunks';

const log = logEngine.createLogger('OpenRouterStt');

// OpenRouter's STT endpoint has a ~60s upstream provider timeout, so long
// recordings are split into chunks transcribed sequentially. 120s of mono
// 16kHz PCM is ~3.8 MB (~5 MB base64) — safely inside JSON body limits while
// keeping the per-chunk transcription time well under the timeout.
const CHUNK_SECONDS = 120;

const NO_FEATURES: SttModelFeatures = {
  wordTimestamps: false,
  approximateWordTimestamps: false,
  speakerLabels: false,
  highlights: false,
  sentiment: false,
  audioEvents: false,
  verbatimDisfluencies: false,
};

export class OpenRouterSttProvider implements TranscriptionProvider {
  readonly type = 'openrouter' as const;
  private readonly client: OpenRouterClient;

  constructor(
    readonly id: string,
    apiKey: string,
  ) {
    this.client = new OpenRouterClient({ apiKey });
  }

  getCapabilities(model: string): SttModelFeatures {
    return findSttEntry(`openrouter/${model}`)?.features ?? NO_FEATURES;
  }

  async transcribe(req: ProviderTranscribeRequest): Promise<SttRichResult> {
    req.onProgress(2, 'Preparing audio…');
    const workDir = path.join(
      app.getPath('temp'),
      'vidtsx-transcription',
      `openrouter-chunks-${Date.now()}`,
    );
    await fs.mkdir(workDir, { recursive: true });

    try {
      // One mono 16 kHz WAV, cut into chunks in memory: the bundled ffmpeg has
      // no `segment` muxer (O1).
      const wavPath = path.join(workDir, 'audio.wav');
      await convertToPcmWav(await getFfmpegExe(), req.audioPath, wavPath, req.signal);
      const chunks = splitPcmWav(await fs.readFile(wavPath), CHUNK_SECONDS);
      if (chunks.length === 0) {
        throw new TranscriptionEngineError('Audio produced no chunks to transcribe', this.id);
      }

      const language = req.language && req.language !== 'auto' ? req.language : undefined;
      const segments = [];
      const texts: string[] = [];
      let offset = 0;

      for (let i = 0; i < chunks.length; i++) {
        if (req.signal.aborted) throw new Error('aborted');
        req.onProgress(
          Math.round(5 + (i / chunks.length) * 90),
          `Transcribing chunk ${i + 1} of ${chunks.length}…`,
        );

        const chunk = chunks[i];
        const chunkSeconds = chunk.durationSeconds;
        const data = chunk.toWav();

        let text: string;
        try {
          const res = await this.client.transcribeAudio(
            {
              model: req.model,
              audioBase64: data.toString('base64'),
              format: 'wav',
              language,
            },
            req.signal,
          );
          text = res.text.trim();
        } catch (err) {
          if (req.signal.aborted) throw new Error('aborted');
          if (err instanceof OpenRouterHttpError) {
            throw new TranscriptionEngineError(err.message, this.id, err);
          }
          throw err;
        }

        if (text.length > 0) {
          segments.push({
            id: segments.length,
            start: round3(offset),
            end: round3(offset + chunkSeconds),
            text,
          });
          texts.push(text);
        }
        offset += chunkSeconds;
      }

      req.onProgress(100, 'Transcript ready');
      log.info('Transcription complete', { chunks: chunks.length, model: req.model });

      return {
        result: {
          language: language ?? 'auto',
          duration: round3(offset),
          segments,
          text: texts.join(' ').trim(),
        },
      };
    } finally {
      fs.rm(workDir, { recursive: true, force: true }).catch(() => {
        /* best-effort temp cleanup */
      });
    }
  }
}

/** The ffmpeg the app ships (Remotion's build; see wav-chunks.ts for what it lacks). */
async function getFfmpegExe(): Promise<string> {
  const { RenderInternals } = await import('@remotion/renderer');
  return RenderInternals.getExecutablePath({
    type: 'ffmpeg',
    indent: false,
    logLevel: 'error',
    binariesDirectory: getRemotionBinariesDir(),
  });
}
