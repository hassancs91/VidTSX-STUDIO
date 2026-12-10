import type { VideoGenerateRequest, VideoMediaInputIpc } from '@shared/ipc/types';
import type { VideoGenerationSettings } from '../types';

function pathInputs(paths: string[] | undefined): VideoMediaInputIpc[] | undefined {
  if (!paths?.length) return undefined;
  return paths.map((value) => ({ kind: 'path', value }));
}

function base64Inputs(images: string[] | undefined): VideoMediaInputIpc[] | undefined {
  if (!images?.length) return undefined;
  return images.map((value) => ({ kind: 'base64', value }));
}

/**
 * The request the Videos screen sends for the control panel's settings.
 *
 * It names no sampling steps and no guidance: the panel has no control for
 * them and nothing between here and the runner fills them, so a local model
 * runs on its catalogue defaults (the few-step values that go with its LoRA).
 */
export function toVideoGenerateRequest(
  settings: VideoGenerationSettings,
  folderId: string | null,
): VideoGenerateRequest {
  const usingReferences = settings.mode === 'reference';
  const images = base64Inputs(settings.referenceImages);
  const videos = pathInputs(settings.referenceVideoPaths);
  const audios = pathInputs(settings.referenceAudioPaths);
  return {
    prompt: settings.prompt,
    model: settings.model,
    providerId: settings.providerId,
    durationSeconds: settings.durationSeconds,
    aspectRatio: settings.aspectRatio,
    generateAudio: settings.generateAudio,
    folderId,
    featureSource: 'video-studio',
    ...(settings.resolution ? { resolution: settings.resolution } : {}),
    // Frames and references are mutually exclusive on both providers, so
    // only the active mode's media is sent — the engine would drop the
    // other set anyway, and sending it would misreport what was used.
    ...(settings.mode === 'frames' && settings.firstFrame ? { firstFrame: settings.firstFrame } : {}),
    ...(settings.mode === 'frames' && settings.lastFrame ? { lastFrame: settings.lastFrame } : {}),
    ...(usingReferences
      ? {
          references: {
            ...(images ? { images } : {}),
            ...(videos ? { videos } : {}),
            ...(audios ? { audios } : {}),
          },
        }
      : {}),
  };
}
