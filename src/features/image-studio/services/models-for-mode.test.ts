import { describe, expect, it } from 'vitest';
import type { ImageModelInfoIpc } from '../../../shared/ipc/types';
import { modelsForMode, noModelsLabel } from './models-for-mode';

function model(id: string, ops: string[]): ImageModelInfoIpc {
  return { id, name: id, supportedOperations: ops } as unknown as ImageModelInfoIpc;
}

const MOSS = model('moss-image-sft-q4', ['text-to-image']);
const SD15 = model('sd15-base-q4', ['text-to-image', 'image-to-image']);

describe('modelsForMode (T82)', () => {
  it('Edit with an image-to-image model lists only that model', () => {
    expect(modelsForMode([MOSS, SD15], 'edit')).toEqual([SD15]);
  });

  it('Edit with no image-to-image model lists none and says why', () => {
    expect(modelsForMode([MOSS], 'edit')).toEqual([]);
    expect(noModelsLabel('edit')).toBe('No model here can edit an image');
  });

  it('Generate, References and Bulk keep the full list', () => {
    for (const mode of ['generate', 'reference', 'bulk'] as const) {
      expect(modelsForMode([MOSS, SD15], mode)).toEqual([MOSS, SD15]);
      expect(noModelsLabel(mode)).toBe('No models available');
    }
  });
});
