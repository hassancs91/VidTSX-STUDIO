/**
 * T82: Image Studio lists "Local" only while the local library has a ready
 * model, so the provider list must reload when the library changes (AI Models
 * dispatches `vidtsx:image-models-changed` after every rescan).
 */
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

import { useActiveImageProvider } from './useActiveImageProvider';

function installWindow() {
  const target = new EventTarget();
  const imageProvidersGet = vi.fn(async () => ({ success: true, providers: [], activeProvider: null }));
  const imageModelsGet = vi.fn(async () => ({ success: true, models: [] }));
  vi.stubGlobal('window', Object.assign(target, { api: { imageProvidersGet, imageModelsGet, imageProviderSwitch: vi.fn() } }));
  return { win: target, imageProvidersGet };
}

afterEach(() => {
  effects.length = 0;
  vi.unstubAllGlobals();
});

describe('Image Studio provider list follows the library (T82)', () => {
  it('reloads on a provider change and on a library change', () => {
    const { win, imageProvidersGet } = installWindow();
    useActiveImageProvider();
    effects.forEach((e) => e());
    expect(imageProvidersGet).toHaveBeenCalledTimes(1);
    win.dispatchEvent(new Event('vidtsx:image-providers-changed'));
    expect(imageProvidersGet).toHaveBeenCalledTimes(2);
    win.dispatchEvent(new Event('vidtsx:image-models-changed'));
    expect(imageProvidersGet).toHaveBeenCalledTimes(3);
  });

  it('stops listening once unmounted', () => {
    const { win, imageProvidersGet } = installWindow();
    useActiveImageProvider();
    const cleanups = effects.map((e) => e());
    cleanups.forEach((c) => c?.());
    win.dispatchEvent(new Event('vidtsx:image-models-changed'));
    expect(imageProvidersGet).toHaveBeenCalledTimes(1);
  });
});
