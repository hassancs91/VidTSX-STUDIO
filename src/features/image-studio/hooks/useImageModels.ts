import { useState, useEffect, useCallback } from 'react';
import type { ImageModelInfoIpc } from '../../../shared/ipc/types';

const RELOAD_EVENTS = [
  'vidtsx:image-providers-changed',
  'vidtsx:image-model-params-changed',
  'vidtsx:image-models-changed',
] as const;

export function useImageModels() {
  const [models, setModels] = useState<ImageModelInfoIpc[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const result = await window.api.imageModelsGet();
      if (result.success) {
        const t2iModels = result.models.filter((m) =>
          m.supportedOperations.includes('text-to-image')
        );
        setModels(t2iModels);
      } else {
        setError('Failed to load image models');
      }
    } catch {
      setError('Failed to load image models');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  // Refresh when provider config changes elsewhere (e.g. Settings screen), when
  // a model's saved parameters change (the advanced panel's placeholders), or
  // when the local model library changes on AI Models (T82: every visited
  // screen stays mounted, so the picker must follow a rescan or a download).
  useEffect(() => {
    const handler = () => {
      reload();
    };
    for (const name of RELOAD_EVENTS) window.addEventListener(name, handler);
    return () => {
      for (const name of RELOAD_EVENTS) window.removeEventListener(name, handler);
    };
  }, [reload]);

  return { models, loading, error, reload };
}
