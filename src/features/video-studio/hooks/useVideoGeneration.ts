import { useState, useCallback } from 'react';
import { contentSafetyBlockMessage } from '@shared/content-safety';
import { toVideoGenerateRequest } from '../services/video-generate-request';
import type { VideoGenerationSettings, VideoJobSeed } from '../types';

interface UseVideoGenerationOptions {
  activeFolderId?: string | null;
  /** Register the returned job so a card appears for it. */
  onJobSubmitted: (jobId: string, seed: VideoJobSeed) => void;
}

/**
 * Submits a job and hands the id to the job list. Everything after the submit
 * (progress, the finished clip, Content Safety on the output) arrives on the
 * `video:job-progress` push, so this hook is done once the id is back.
 */
export function useVideoGeneration({ activeFolderId, onJobSubmitted }: UseVideoGenerationOptions) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const generate = useCallback(
    async (settings: VideoGenerationSettings) => {
      const request = toVideoGenerateRequest(settings, activeFolderId ?? null);

      setIsSubmitting(true);
      setError(null);
      try {
        const result = await window.api.videoGenerate(request);
        if (!result.success) {
          // The block copy is the authority on what to tell the user; the raw
          // error is a fallback for everything else (auth, quota, network).
          setError(result.blocked ? contentSafetyBlockMessage(result.blocked) : result.error);
          return null;
        }
        onJobSubmitted(result.data.jobId, {
          prompt: settings.prompt,
          model: settings.model,
          providerId: settings.providerId,
          durationSeconds: settings.durationSeconds,
        });
        return result.data.jobId;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Video generation failed');
        return null;
      } finally {
        setIsSubmitting(false);
      }
    },
    [activeFolderId, onJobSubmitted],
  );

  return { generate, isSubmitting, error, clearError: useCallback(() => setError(null), []) };
}
