import { Pause } from 'lucide-react';

interface Props {
  pause: boolean;
  onChange: (pause: boolean) => void;
}

// The checkbox drawn as the mockup's switch (cyan when on, dark thumb). Still
// the same <input type="checkbox">: only its look changes.
const SWITCH =
  "appearance-none relative shrink-0 mt-[1px] w-[26px] h-[15px] rounded-full cursor-pointer transition-colors bg-border-hover checked:bg-accent " +
  "after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:w-[11px] after:h-[11px] after:rounded-full after:bg-text-muted after:transition-transform " +
  'checked:after:translate-x-[11px] checked:after:bg-on-accent';

/** Decision 4: "pause after this node" — honoured in runs with checkpoints, ignored unattended. */
export function PauseToggle({ pause, onChange }: Props) {
  return (
    <label
      className="flex items-start gap-2 cursor-pointer select-none"
      data-pause-toggle={pause ? 'on' : 'off'}
    >
      <input type="checkbox" checked={pause} onChange={(e) => onChange(e.target.checked)} className={SWITCH} />
      <Pause size={11} strokeWidth={2} className={`shrink-0 mt-[3px] ${pause ? 'text-accent' : 'text-text-dim'}`} />
      <span className="flex-1 min-w-0">
        <span className={`block text-[11px] ${pause ? 'font-semibold text-text-primary' : 'text-text-secondary'}`}>Pause after this step</span>
        <span className="block text-[10px] text-text-dim leading-snug">
          Runs with checkpoints stop here for a pick, an approval, or an edit.
        </span>
      </span>
    </label>
  );
}
