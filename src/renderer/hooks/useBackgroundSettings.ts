import { useCallback, useEffect, useState } from 'react';
import type { BackgroundSettings } from '@shared/ipc/types';

/** Settings > Background: reads the settings and saves one change at a time.
 *  Main checks every value; a refusal comes back as a plain message. */
export function useBackgroundSettings() {
  const [settings, setSettings] = useState<BackgroundSettings | null>(null);
  const [canStartWithWindows, setCanStartWithWindows] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await window.api.backgroundSettingsGet();
      if (res.success && res.settings) {
        setSettings(res.settings);
        setCanStartWithWindows(res.canStartWithWindows === true);
      } else setLoadError(res.error ?? 'Could not read the background settings.');
    } catch {
      setLoadError('Could not read the background settings.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const save = useCallback(async (change: Partial<BackgroundSettings>): Promise<boolean> => {
    setSaving(true);
    setSaveError(null);
    try {
      const res = await window.api.backgroundSettingsSet(change);
      if (res.success && res.settings) {
        setSettings(res.settings);
        setCanStartWithWindows(res.canStartWithWindows === true);
        return true;
      }
      setSaveError(res.error ?? 'Could not save the background settings.');
      return false;
    } catch {
      setSaveError('Could not save the background settings.');
      return false;
    } finally {
      setSaving(false);
    }
  }, []);

  return { settings, canStartWithWindows, loadError, saveError, saving, reload: load, save };
}
