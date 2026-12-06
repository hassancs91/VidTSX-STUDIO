import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { randomUUID } from 'crypto';
import type {
  ImageProvider,
  ImageProviderReadiness,
  ImageGenerationRequest,
  ImageGenerationResponse,
  ImageModelInfo,
  ImageOperation,
  GeneratedImage,
} from '../types';
import { ImageEngineError } from '../types';
import type { SdGenerationRequest } from '../../local-image-engine';
import { FAMILY_PARAM_SCHEMAS, imageLocalEngine } from '../../local-image-engine';
import { sdCliFailureLogFields } from '../../local-image-engine/sd-cli-failure';
import { logEngine } from '../../logging/log-engine';
import { autoMemoryMoves, type AutoMemoryMove } from '@shared/model-library/auto-memory-moves';

const log = logEngine.createLogger('LocalSdProvider');

/**
 * Optional hook applied to each sd-cli request before it is enqueued. The main
 * process injects the VRAM/RAM preflight here (block "won't fit", auto-enable
 * CPU offload) so this provider stays free of main-process imports.
 */
export type SdRequestPreparer = (request: SdGenerationRequest) => Promise<SdGenerationRequest>;

/** sd.cpp requires dimensions that are multiples of 64. */
function snap64(value: number): number {
  return Math.max(64, Math.round(value / 64) * 64);
}

/**
 * The asked size, brought down to the model's own pixel budget (RL-2). The
 * Images screen asks every provider for 1024-based sizes; an SD 1.5 model is
 * trained at 512², and at four times its pixels it draws repeated, broken
 * pictures and needs four times the memory. Same shape, never enlarged: a
 * model whose own size is 1024² gets exactly what was asked.
 */
export function fitToNativeSize(
  width: number,
  height: number,
  native?: { width: number; height: number },
): { width: number; height: number } {
  if (!native) return { width: snap64(width), height: snap64(height) };
  const scale = Math.sqrt((native.width * native.height) / (width * height));
  if (!(scale < 1)) return { width: snap64(width), height: snap64(height) };
  return { width: snap64(width * scale), height: snap64(height * scale) };
}

/** Strip an optional data-URI prefix, leaving raw base64. */
function rawBase64(data: string): string {
  const comma = data.indexOf(',');
  return data.startsWith('data:') && comma !== -1 ? data.slice(comma + 1) : data;
}

/**
 * The cloud-shaped request → one sd-cli request (`request ⊕ override` arrives
 * merged in `request.params`; the family defaults apply in the runner's
 * `buildArgs` for whatever is still unset). Pure — exported for unit tests.
 * `index` is the image's position in a multi-image request: a fixed seed
 * advances per image so the images differ, and without one every image gets
 * its own random seed (sd-cli's fixed default would make them identical).
 */
export function toSdRequest(
  request: ImageGenerationRequest,
  modelId: string,
  index: number,
  sourceImagePath?: string,
  native?: { width: number; height: number },
): SdGenerationRequest {
  const p = request.params ?? {};
  const size =
    request.width !== undefined && request.height !== undefined
      ? fitToNativeSize(request.width, request.height, native)
      : undefined;
  return {
    operation: request.operation === 'image-to-image' ? 'img2img' : 'txt2img',
    prompt: request.prompt,
    negativePrompt: p.negativePrompt,
    modelId,
    width: size?.width ?? (request.width !== undefined ? snap64(request.width) : undefined),
    height: size?.height ?? (request.height !== undefined ? snap64(request.height) : undefined),
    steps: p.steps,
    cfgScale: p.cfgScale,
    sampler: p.sampler,
    schedule: p.scheduler,
    strength: p.strength,
    seed: p.seed !== undefined ? p.seed + index : Math.floor(Math.random() * 2147483647),
    sourceImagePath,
    outputFormat: request.outputFormat === 'jpeg' ? 'jpeg' : 'png',
  };
}

/**
 * Bridges the local sd-cli engine into the cloud ImageEngine provider
 * interface, so the Image Studio (and anything else on the `image:generate`
 * IPC) can target on-device open-source models exactly like a cloud provider.
 * Mirrors `LocalLlmProvider` for the LLM engine. Requests serialize through
 * the local engine's queue — one sd-cli process runs at a time.
 */
const SD_CLI_MISSING = 'sd-cli is not installed. Set it up in AI Models → Image first.';
const NO_LOCAL_MODEL = 'No local image model is ready. Download one in AI Models → Image first.';

export interface LocalSdImageProviderOptions {
  prepare?: SdRequestPreparer;
  /**
   * Initialise the local engine on demand (models-folder scan + sd-cli path).
   * Main injects its memoized `ensureSdImageEngine`, so a flow, agent or
   * assistant call finds sd-cli without the Images screen having opened first
   * (bug F1). Called before every sd-cli check; the memo makes repeats free.
   */
  ensure?: () => Promise<void>;
}

export class LocalSdImageProvider implements ImageProvider {
  readonly id: string;

  private readonly prepare?: SdRequestPreparer;
  private readonly ensure?: () => Promise<void>;

  constructor(id: string, options?: LocalSdImageProviderOptions) {
    this.id = id;
    this.prepare = options?.prepare;
    this.ensure = options?.ensure;
  }

  /** Run the injected engine init; a failure surfaces as this provider's error. */
  private async ensureEngine(): Promise<void> {
    if (!this.ensure) return;
    try {
      await this.ensure();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      throw new ImageEngineError(`The local image engine could not start: ${message}`, this.id, undefined, err);
    }
  }

  /** The active local model, else the first ready one — what a model-less request runs on. */
  get defaultModel(): string | undefined {
    return imageLocalEngine.getActiveModelId() || this.getSupportedModels()[0]?.id;
  }

  getSupportedModels(): ImageModelInfo[] {
    // The engine init is lazy: kick it so the next listing is complete.
    if (this.ensure) void this.ensure().catch(() => {});
    if (!imageLocalEngine.isSdCliAvailable()) return [];
    return imageLocalEngine
      .getAvailableModels()
      .filter((m) => m.issues.length === 0)
      .map((m) => {
        const supportedOperations: ImageOperation[] = [];
        if (m.meta.capabilities.txt2img) supportedOperations.push('text-to-image');
        if (m.meta.capabilities.img2img) supportedOperations.push('image-to-image');
        return {
          id: m.id,
          name: m.name,
          supportedOperations,
          endpoints: {},
          paramSchema: FAMILY_PARAM_SCHEMAS[m.meta.family],
          paramDefaults: { ...m.meta.defaults },
          ...(m.meta.family === 'moss' ? { slowWithLongPrompt: true } : {}),
        };
      });
  }

  /** sd-cli installed and a local model ready: what a request without `model` needs. */
  async readiness(): Promise<ImageProviderReadiness> {
    await this.ensureEngine();
    if (!imageLocalEngine.isSdCliAvailable()) return { ready: false, reason: SD_CLI_MISSING };
    if (!this.defaultModel) return { ready: false, reason: NO_LOCAL_MODEL };
    return { ready: true };
  }

  async generate(request: ImageGenerationRequest): Promise<ImageGenerationResponse> {
    await this.ensureEngine();
    if (!imageLocalEngine.isSdCliAvailable()) {
      throw new ImageEngineError(SD_CLI_MISSING, this.id);
    }

    const models = this.getSupportedModels();
    const modelId = request.model || this.defaultModel;
    if (!modelId) {
      throw new ImageEngineError(NO_LOCAL_MODEL, this.id);
    }

    const model = models.find((m) => m.id === modelId);
    if (model && !model.supportedOperations.includes(request.operation)) {
      throw new ImageEngineError(
        `The local model "${model.name}" does not support ${request.operation}.`,
        this.id,
      );
    }
    if (request.operation === 'multi-reference') {
      throw new ImageEngineError(
        'Reference-image generation is not supported by local models yet — use a cloud provider.',
        this.id,
      );
    }

    // img2img needs the source image on disk for sd-cli.
    let sourceImagePath: string | undefined;
    if (request.operation === 'image-to-image') {
      if (!request.sourceImage) {
        throw new ImageEngineError('Source image is required for image-to-image.', this.id);
      }
      const tempDir = path.join(os.tmpdir(), 'vidtsx-sdimage');
      await fs.mkdir(tempDir, { recursive: true });
      sourceImagePath = path.join(tempDir, `src-${randomUUID()}.png`);
      await fs.writeFile(sourceImagePath, Buffer.from(rawBase64(request.sourceImage), 'base64'));
    }

    const numImages = Math.max(1, request.numImages ?? 1);
    const images: GeneratedImage[] = [];
    const memoryMoves: AutoMemoryMove[] = [];
    const startTime = Date.now();

    try {
      for (let i = 0; i < numImages; i++) {
        if (request.signal?.aborted) {
          throw new ImageEngineError('Image generation cancelled', this.id);
        }

        const native = imageLocalEngine.tryResolve(modelId)?.defaults;
        const asked = toSdRequest(request, modelId, i, sourceImagePath, native);
        const sdRequest = this.prepare ? await this.prepare(asked) : asked;
        // X60: what the preparer switched on, named once for the caller's notice.
        for (const move of autoMemoryMoves(asked, sdRequest)) {
          if (!memoryMoves.includes(move)) memoryMoves.push(move);
        }

        const { requestId, promise } = imageLocalEngine.enqueueAwait(sdRequest);
        const onAbort = () => imageLocalEngine.cancel(requestId);
        request.signal?.addEventListener('abort', onAbort, { once: true });

        try {
          const result = await promise;
          images.push({
            base64: result.imageBase64,
            width: result.width,
            height: result.height,
            contentType: sdRequest.outputFormat === 'jpeg' ? 'image/jpeg' : 'image/png',
          });
        } finally {
          request.signal?.removeEventListener('abort', onAbort);
        }
      }
    } catch (err) {
      if (err instanceof ImageEngineError) throw err;
      const message = err instanceof Error ? err.message : 'Local image generation failed';
      // T84: the log keeps sd-cli's own output tail; the screen gets only the plain message.
      log.warn('Generation failed', { modelId, error: message, ...sdCliFailureLogFields(err) });
      throw new ImageEngineError(message, this.id, undefined, err);
    } finally {
      if (sourceImagePath) {
        fs.unlink(sourceImagePath).catch(() => {});
      }
    }

    return {
      images,
      model: modelId,
      provider: this.id,
      durationMs: Date.now() - startTime,
      ...(memoryMoves.length > 0 ? { autoMemoryMoves: memoryMoves } : {}),
    };
  }
}
