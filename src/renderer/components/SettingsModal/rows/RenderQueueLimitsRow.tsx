import { useEffect, useState } from 'react';
import { Button } from '@shared/components';
import { useRenderQueueLimits, type LimitsField } from '../../../hooks/useRenderQueueLimits';

function LimitInput({
  id,
  label,
  hint,
  value,
  busy,
  invalid,
  onSave,
}: {
  id: string;
  label: string;
  hint: string;
  value: number;
  /** A save runs: the field is read-only, not disabled, so it keeps keyboard focus (T111). */
  busy: boolean;
  /** This field's value was refused: it points at the message. */
  invalid: boolean;
  onSave: (text: string) => Promise<boolean>;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = async () => {
    if (busy || text.trim() === String(value)) return;
    // Refused: show the saved value again (the message says why).
    if (!(await onSave(text))) setText(String(value));
  };
  return (
    <div className="flex items-center justify-between gap-3">
      <div>
        <label htmlFor={id} className="text-[11px] text-text-muted mb-1 block">{label}</label>
        <div className="text-[10px] text-text-dim">{hint}</div>
      </div>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        className="w-16 text-[12px] bg-app-surface border border-border rounded-md px-2 py-1 text-text-primary text-right"
        value={text}
        readOnly={busy}
        aria-busy={busy || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? LIMITS_ERROR_ID : undefined}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => void commit()}
        onKeyDown={(e) => {
          if (e.key === 'Enter') void commit();
        }}
        data-render-queue-limit={id}
      />
    </div>
  );
}

const LIMITS_ERROR_ID = 'render-queue-limits-error';

/** Settings › Render queue (T14, T15, T16): renders at once, stills at once, cores left free and free space to keep.
 *  Self-contained: reads and writes over its own IPC. */
export function RenderQueueLimitsRow() {
  const { limits, loadError, saveError, saving, reload, save } = useRenderQueueLimits();
  const [refused, setRefused] = useState<LimitsField | null>(null);
  const onSave = (field: LimitsField) => async (text: string) => {
    const ok = await save(field, text);
    setRefused(ok ? null : field);
    return ok;
  };

  if (loadError) {
    return (
      <div className="bg-app-base rounded-[10px] p-3 border border-border flex items-center justify-between" role="alert" data-render-queue-limits="error">
        <span className="text-[11px] text-accent-red">{loadError}</span>
        <Button variant="secondary" onClick={() => void reload()}>Try again</Button>
      </div>
    );
  }
  if (!limits) {
    return (
      <div className="bg-app-base rounded-[10px] p-3 border border-border text-[11px] text-text-dim" data-render-queue-limits="loading">
        Loading render queue settings…
      </div>
    );
  }
  return (
    <div className="bg-app-base rounded-[10px] p-3 border border-border flex flex-col gap-3" data-render-queue-limits="ready">
      <LimitInput
        id="render-queue-heavy"
        label="Renders at once"
        hint="How many renders and exports run together. The rest wait their turn."
        value={limits.heavyAtOnce}
        busy={saving}
        invalid={refused === 'heavyAtOnce' && saveError !== null}
        onSave={onSave('heavyAtOnce')}
      />
      <LimitInput
        id="render-queue-light"
        label="Stills at once"
        hint="Stills run beside the renders in their own lane, so a quick still never waits behind a long render."
        value={limits.lightAtOnce}
        busy={saving}
        invalid={refused === 'lightAtOnce' && saveError !== null}
        onSave={onSave('lightAtOnce')}
      />
      <LimitInput
        id="render-queue-cores-free"
        label="Cores to leave free"
        hint={`Renders never use these cores, so the PC stays usable (this PC has ${limits.totalCores}). Renders also run at low priority.`}
        value={limits.coresFree}
        busy={saving}
        invalid={refused === 'coresFree' && saveError !== null}
        onSave={onSave('coresFree')}
      />
      <LimitInput
        id="render-queue-disk-floor"
        label="Free space to keep (GB)"
        hint="A render waits while the drive it writes to has less free space than this. Renders to other drives carry on."
        value={limits.diskFloorGb}
        busy={saving}
        invalid={refused === 'diskFloorGb' && saveError !== null}
        onSave={onSave('diskFloorGb')}
      />
      {saveError && <div id={LIMITS_ERROR_ID} className="text-[10px] text-accent-red" role="alert">{saveError}</div>}
    </div>
  );
}
