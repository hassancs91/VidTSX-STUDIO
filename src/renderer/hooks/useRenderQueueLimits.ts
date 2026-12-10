import { useCallback, useEffect, useState } from 'react';
import type { RenderQueueLimits } from '@shared/ipc/types';

export type LimitsField = 'heavyAtOnce' | 'coresFree' | 'lightAtOnce' | 'diskFloorGb';

/** A typed value as sent to main: a number (whole or decimal), or the raw text so main refuses it. */
export function toLimitValue(text: string): number | string {
  return /^\s*-?\d+(\.\d+)?\s*$/.test(text) ? Number(text) : text;
}

/** Settings › Render queue: reads the limits and saves one field at a time.
 *  Main checks every value; a refusal comes back as a plain message. */
export function useRenderQueueLimits() {
  const [limits, setLimits] = useState<RenderQueueLimits | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await window.api.renderQueueLimitsGet();
      if (res.success && res.limits) setLimits(res.limits);
      else setLoadError(res.error ?? 'Could not read the render queue settings.');
    } catch {
      setLoadError('Could not read the render queue settings.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = useCallback(async (field: LimitsField, text: string): Promise<boolean> => {
    setSaving(true);
    setSaveError(null);
    try {
      const res = await window.api.renderQueueLimitsSet({ [field]: toLimitValue(text) } as Record<LimitsField, number>);
      if (res.success && res.limits) {
        setLimits(res.limits);
        return true;
      }
      setSaveError(res.error ?? 'Could not save the render queue settings.');
      return false;
    } catch {
      setSaveError('Could not save the render queue settings.');
      return false;
    } finally {
      setSaving(false);
    }
  }, []);

  return { limits, loadError, saveError, saving, reload: load, save };
}
