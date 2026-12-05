/**
 * Review T05 finding (task T82): Image Studio's model picker is out of step with
 * the model library.
 * 1. useImageModels loads once and reloads only on provider or parameter events.
 *    Nothing tells it when the library changes (a rescan, "Download files"
 *    finishing, a download, a delete), so a MOSS-Image whose missing tokenizer was
 *    just fetched stays absent from Image Studio until the app restarts (seen in
 *    the real app: AI Models said Ready, the picker listed only SD 1.5).
 * 2. The picker offers every text-to-image model in Edit mode too, so
 *    MOSS-Image (text-to-image only, D1) is offered for "Edit Image" and the
 *    request is refused only after the click.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';

type Cleanup = void | (() => void);
const effects: Array<() => Cleanup> = [];
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useState: <T,>(initial: T) => [initial, () => undefined],
  useCallback: <T,>(fn: T) => fn,
  useEffect: (effect: () => Cleanup) => {
    effects.push(effect);
  },
}));

import { useImageModels } from './useImageModels';
import { modelsForMode, noModelsLabel } from '../services/models-for-mode';
import type { ImageModelInfoIpc } from '../../../shared/ipc/types';

function installWindow() {
  const target = new EventTarget();
  const imageModelsGet = vi.fn(async () => ({ success: true, models: [] }));
  const win = Object.assign(target, { api: { imageModelsGet } });
  vi.stubGlobal('window', win);
  return { win, imageModelsGet };
}

afterEach(() => {
  effects.length = 0;
  vi.unstubAllGlobals();
});

describe('Image Studio model picker follows the library (T82)', () => {
  it('reloads when image providers change (normal case)', async () => {
    const { win, imageModelsGet } = installWindow();
    useImageModels();
    effects.forEach((e) => e());
    await Promise.resolve();
    expect(imageModelsGet).toHaveBeenCalledTimes(1);
    win.dispatchEvent(new Event('vidtsx:image-providers-changed'));
    expect(imageModelsGet).toHaveBeenCalledTimes(2);
  });

  // The fix may choose another signal (a main-process push, for example); the
  // point that must hold: a library change reloads the picker without a restart.
  it('reloads when the image model library changes', async () => {
    const { win, imageModelsGet } = installWindow();
    useImageModels();
    effects.forEach((e) => e());
    await Promise.resolve();
    win.dispatchEvent(new Event('vidtsx:image-models-changed'));
    expect(imageModelsGet).toHaveBeenCalledTimes(2);
  });

  // Behavioural replacement of the source check (T82): ControlPanel feeds its
  // picker from modelsForMode(models, mode).
  it('Edit mode offers only models that support image-to-image', () => {
    const moss = { id: 'moss', name: 'MOSS-Image', supportedOperations: ['text-to-image'] } as unknown as ImageModelInfoIpc;
    const sd15 = { id: 'sd15', name: 'SD 1.5', supportedOperations: ['text-to-image', 'image-to-image'] } as unknown as ImageModelInfoIpc;
    expect(modelsForMode([moss, sd15], 'edit').map((m) => m.id)).toEqual(['sd15']);
    expect(modelsForMode([moss, sd15], 'generate').map((m) => m.id)).toEqual(['moss', 'sd15']);
    expect(modelsForMode([moss], 'edit')).toEqual([]);
    expect(noModelsLabel('edit')).toMatch(/edit/i);
    const src = readFileSync(join(__dirname, '..', 'components', 'ControlPanel.tsx'), 'utf-8');
    expect(src).toMatch(/modelsForMode\(models, mode\)/);
  });
});
