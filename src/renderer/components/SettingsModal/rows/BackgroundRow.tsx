import type { ReactNode } from 'react';
import { Button } from '@shared/components';
import { useBackgroundSettings } from '../../../hooks/useBackgroundSettings';

const BACKGROUND_ERROR_ID = 'background-settings-error';

function Toggle({ id, label, hint, checked, busy, invalid, disabled = false, onChange }: {
  id: string;
  label: string;
  hint: ReactNode;
  checked: boolean;
  busy: boolean;
  invalid: boolean;
  /** Greyed out (Start minimized while Start with Windows is off). */
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className={`flex items-center justify-between gap-3${disabled ? ' opacity-50' : ''}`}>
      <div className="min-w-0">
        <label htmlFor={id} className={`text-[11px] text-text-muted mb-1 block ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}>{label}</label>
        <div className="text-[10px] text-text-dim">{hint}</div>
      </div>
      <input
        id={id}
        type="checkbox"
        className="w-4 h-4 accent-accent cursor-pointer shrink-0 disabled:cursor-not-allowed"
        checked={checked}
        disabled={disabled}
        aria-busy={busy || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? BACKGROUND_ERROR_ID : undefined}
        // A save runs: ignore clicks without disabling, so keyboard focus stays (as T111).
        onChange={(e) => {
          if (!busy) onChange(e.target.checked);
        }}
        data-background-setting={id}
      />
    </div>
  );
}

/** Settings > Background (T24/T25): keep running in the tray when the window closes, start with Windows, start minimized.
 *  Self-contained: reads and writes over its own IPC. */
export function BackgroundRow() {
  const { settings, canStartWithWindows, loadError, saveError, saving, reload, save } = useBackgroundSettings();

  if (loadError) {
    return (
      <div className="bg-app-base rounded-[10px] p-3 border border-border flex items-center justify-between" role="alert" data-background-settings="error">
        <span className="text-[11px] text-accent-red">{loadError}</span>
        <Button variant="secondary" onClick={() => void reload()}>Try again</Button>
      </div>
    );
  }
  if (!settings) {
    return (
      <div className="bg-app-base rounded-[10px] p-3 border border-border text-[11px] text-text-dim" data-background-settings="loading">
        Loading background settings…
      </div>
    );
  }
  return (
    <div className="bg-app-base rounded-[10px] p-3 border border-border flex flex-col gap-3" data-background-settings="ready">
      <Toggle
        id="background-close-to-tray"
        label="Keep running in the tray when I close the window"
        hint="Renders carry on after you close the window. Open or quit the app from its icon in the tray, by the clock."
        checked={settings.closeToTray}
        busy={saving}
        invalid={saveError !== null}
        onChange={(closeToTray) => void save({ closeToTray })}
      />
      <Toggle
        id="background-start-with-windows"
        label="Start with Windows"
        hint={
          canStartWithWindows ? (
            'VidTSX Studio starts when you sign in to Windows, ready to render.'
          ) : (
            <>
              VidTSX Studio starts when you sign in to Windows, ready to render.{' '}
              <span data-background-dev-note>This development copy saves the setting but does not register with Windows; only the installed app does.</span>
            </>
          )
        }
        checked={settings.startWithWindows}
        busy={saving}
        invalid={saveError !== null}
        onChange={(startWithWindows) => void save({ startWithWindows })}
      />
      <Toggle
        id="background-start-minimized"
        label="Start minimized"
        hint="When Windows starts the app, it waits in the tray with no window. Starting it yourself always opens the window."
        checked={settings.startMinimized}
        busy={saving}
        invalid={saveError !== null}
        disabled={!settings.startWithWindows}
        onChange={(startMinimized) => void save({ startMinimized })}
      />
      {saveError && <div id={BACKGROUND_ERROR_ID} className="text-[10px] text-accent-red" role="alert">{saveError}</div>}
    </div>
  );
}
