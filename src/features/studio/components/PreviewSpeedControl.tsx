import { useCallback, useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { useDismiss } from '../hooks/useDismiss';
import { QUICK_SPEEDS, SPEED_MAX, SPEED_MIN, SPEED_STEP, formatSpeed, stepSpeed } from '../services/preview-speed';

interface Props {
  speed: number;
  /** True while an audition (or "Preview result") keeps the speed at 1×. */
  pinned: boolean;
  onChange: (speed: number) => void;
}

/** The speed button of the preview's transport row, and the panel it opens. */
export function PreviewSpeedControl({ speed, pinned, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const showing = open && !pinned;

  useEffect(() => {
    if (pinned) setOpen(false);
  }, [pinned]);
  const dismiss = useCallback((how: 'escape' | 'outside') => {
    setOpen(false);
    if (how === 'escape') buttonRef.current?.focus();
  }, []);
  useDismiss(showing, rootRef, dismiss);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={pinned}
        title={pinned ? 'Speed stays at 1× while you check a cut' : 'Preview speed. The export is not affected. Slower: Shift+comma. Faster: Shift+period.'}
        aria-label={`Preview speed: ${formatSpeed(speed)}`}
        aria-haspopup="dialog"
        aria-expanded={showing}
        data-preview-speed={speed}
        className={`h-[22px] px-1.5 rounded-[6px] text-[10px] font-mono tabular-nums hover:bg-app-hover hover:text-text-primary transition-colors disabled:opacity-40 disabled:cursor-default ${
          showing ? 'bg-app-active text-text-primary' : 'text-text-secondary'
        }`}
      >
        {formatSpeed(speed)}
      </button>
      {showing && <SpeedPanel speed={speed} onChange={onChange} />}
    </div>
  );
}

function SpeedPanel({ speed, onChange }: { speed: number; onChange: (speed: number) => void }) {
  return (
    <div
      role="dialog"
      aria-label="Preview speed"
      data-preview-speed-panel
      className="absolute left-0 bottom-full mb-1.5 z-40 w-[252px] p-2.5 flex flex-col gap-2 rounded-[8px] border border-border-hover bg-app-surface shadow-float"
      onKeyDown={(event) => {
        // Space presses the focused button here; it does not play the video.
        if (event.key === ' ') event.stopPropagation();
      }}
    >
      <div className="flex items-center justify-between">
        <label htmlFor="studio-preview-speed" className="text-[11px] text-text-secondary">
          Preview speed
        </label>
        <span className="text-[11px] font-mono tabular-nums text-text-primary">{formatSpeed(speed)}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <StepButton label="Slower" disabled={stepSpeed(speed, -1) === speed} onClick={() => onChange(stepSpeed(speed, -1))}>
          <Minus size={13} strokeWidth={1.5} />
        </StepButton>
        <input
          id="studio-preview-speed"
          type="range"
          autoFocus
          min={SPEED_MIN}
          max={SPEED_MAX}
          step={SPEED_STEP}
          value={Math.max(SPEED_MIN, speed)}
          aria-valuetext={formatSpeed(speed)}
          onChange={(event) => onChange(Number(event.target.value))}
          className="flex-1 min-w-0 accent-accent cursor-pointer"
        />
        <StepButton label="Faster" disabled={stepSpeed(speed, 1) === speed} onClick={() => onChange(stepSpeed(speed, 1))}>
          <Plus size={13} strokeWidth={1.5} />
        </StepButton>
      </div>
      <div className="flex items-center gap-1" role="group" aria-label="Quick picks">
        {QUICK_SPEEDS.map((pick) => (
          <button
            key={pick}
            type="button"
            aria-pressed={pick === speed}
            onClick={() => onChange(pick)}
            className={`flex-1 h-[22px] rounded-[6px] text-[10px] font-mono tabular-nums transition-colors ${
              pick === speed ? 'bg-app-active text-text-primary' : 'text-text-secondary hover:bg-app-hover hover:text-text-primary'
            }`}
          >
            {pick}×
          </button>
        ))}
      </div>
    </div>
  );
}

/** Stays focusable at the end of the range, so the keyboard does not lose its place. */
function StepButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-disabled={disabled}
      onClick={disabled ? undefined : onClick}
      className={`flex items-center justify-center w-[22px] h-[22px] rounded-[6px] text-text-secondary transition-colors ${
        disabled ? 'opacity-40 cursor-default' : 'hover:bg-app-hover hover:text-text-primary'
      }`}
    >
      {children}
    </button>
  );
}
