// Small pieces of the Studio assistant panel: the empty state and the
// composer's icon buttons.

import { Sparkles } from 'lucide-react';

export function AgentEmptyState() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-2.5 text-center px-3">
      <Sparkles size={26} strokeWidth={1.25} className="text-text-ghost" />
      <div className="font-display text-[12px] font-semibold tracking-[-0.01em] text-text-primary">Editing assistant</div>
      <div className="text-[11px] text-text-dim leading-snug max-w-[220px]">
        Ask for an editorial pass over a transcribed clip — retakes, false starts, and filler words
        come back as a cut proposal you review on the timeline before anything applies.
      </div>
    </div>
  );
}

export function AgentIconAction({
  title,
  onClick,
  children,
  tone,
  disabled,
}: {
  title: string;
  onClick: (event: React.MouseEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
  /** Look only. `send`: the composer's one spectrum control. `stop`: outlined red, never a hero. */
  tone?: 'send' | 'stop';
  disabled?: boolean;
}) {
  return (
    <button
      title={title}
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center justify-center w-[22px] h-[22px] rounded-[7px] disabled:opacity-40 ${
        tone === 'send'
          ? 'bg-spectrum text-on-accent hover:brightness-110 disabled:hover:brightness-100'
          : tone === 'stop'
            ? 'text-accent-red ring-1 ring-inset ring-accent-red/45 hover:bg-accent-red/10 transition-colors'
            : 'text-text-muted hover:bg-app-hover hover:text-text-secondary transition-colors'
      }`}
    >
      {children}
    </button>
  );
}
