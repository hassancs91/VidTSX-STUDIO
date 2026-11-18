import type { ReactNode } from 'react';
import { Trash2 } from 'lucide-react';

interface Props {
  /** The row's kind (`<packId>/<itemId>`): what tests and CDP drivers look for. */
  kind: string;
  name: string;
  onRemove: () => void;
  /** The gallery card itself (a TransitionCard or a FilterCard). */
  children: ReactNode;
}

/**
 * An installed pack item's card with its Remove action (B-inv-9). The action
 * sits beside the card, not inside it: the card is itself a button, so a click
 * here never picks the card. It shows while the card is hovered or focused,
 * over the preview, in the black-and-white of the card's other media overlay.
 */
export function RemovableCard({ kind, name, onRemove, children }: Props) {
  return (
    <div className="relative grid group">
      {children}
      <button
        type="button"
        onClick={onRemove}
        title="Remove"
        aria-label={`Remove ${name}`}
        data-pack-item-remove={kind}
        className="absolute top-1 left-1 p-[3px] rounded-[4px] bg-black/60 text-white/80 hover:text-white opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-opacity"
      >
        <Trash2 size={11} strokeWidth={1.75} />
      </button>
    </div>
  );
}
