import { isLocalVideoExperimental } from '@shared/feature-flags';

export interface LocalVideoLabel {
  label: string;
  tone: 'warn';
  title: string;
}

/**
 * The "Experimental" badge of AI Models → Video while the release switch marks
 * local video experimental. Null = draw nothing (the switch is off).
 */
export function localVideoExperimentalLabel(): LocalVideoLabel | null {
  if (!isLocalVideoExperimental()) return null;
  return {
    label: 'Experimental',
    tone: 'warn',
    title: 'Local video is experimental in this version: it can be slow, and it may fail on some graphics cards.',
  };
}
