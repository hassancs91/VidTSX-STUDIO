import type { ImageModelInfoIpc } from '../../../shared/ipc/types';
import type { ImageMode } from '../types';

/**
 * The models the picker offers in a mode (T82). Edit sends an image-to-image
 * request, so it lists only models that declare that operation (MOSS-Image is
 * text-to-image only); every other mode keeps the full list.
 */
export function modelsForMode(models: ImageModelInfoIpc[], mode: ImageMode): ImageModelInfoIpc[] {
  if (mode !== 'edit') return models;
  return models.filter((m) => m.supportedOperations.includes('image-to-image'));
}

/** What the picker says when a mode has no model (Edit with no image-to-image model). */
export function noModelsLabel(mode: ImageMode): string {
  return mode === 'edit' ? 'No model here can edit an image' : 'No models available';
}
