import { isLocalVideoExperimental } from '@shared/feature-flags';

/** The id main registers the local (open source) video provider under (`video-init.ts`). */
export const LOCAL_VIDEO_PROVIDER_ID = 'local';

export interface LocalVideoNotice {
  badge: string;
  tone: 'warn';
  line: string;
}

/**
 * What the Videos panel says about local video while the release switch marks
 * it experimental: a badge and one quiet line, only when the local provider is
 * the selected one. Null = draw nothing (a cloud provider, or the switch off).
 */
export function localVideoNotice(selectedProvider: string | null): LocalVideoNotice | null {
  if (selectedProvider !== LOCAL_VIDEO_PROVIDER_ID) return null;
  if (!isLocalVideoExperimental()) return null;
  return {
    badge: 'Experimental',
    tone: 'warn',
    line: 'Local video is experimental in this version: it can be slow, and it may fail on some graphics cards.',
  };
}
