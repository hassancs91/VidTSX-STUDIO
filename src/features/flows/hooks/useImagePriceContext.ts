import { useEffect, useState } from 'react';
import type { PriceContext } from '@shared/flows/node-price';

/**
 * R1: what the Run form's price line needs to price an image node left on
 * "the active provider / its default model" — the active image provider and
 * each provider's default model. Read once per mount; `{}` until it arrives
 * (the line then shows the spec's hint, never a wrong price).
 */
export function useImagePriceContext(): PriceContext {
  const [ctx, setCtx] = useState<PriceContext>({});
  useEffect(() => {
    let alive = true;
    const load = async (): Promise<void> => {
      try {
        const result = await window.api.imageProvidersGet();
        if (!alive || !result.success) return;
        const imageDefaultModels: Record<string, string> = {};
        for (const p of result.providers) if (p.defaultModel) imageDefaultModels[p.id] = p.defaultModel;
        setCtx({ activeImageProvider: result.activeProvider, imageDefaultModels });
      } catch {
        // No context → the spec's hint; the line never blocks the form.
      }
    };
    void load();
    return () => {
      alive = false;
    };
  }, []);
  return ctx;
}
