import { useEffect, useRef, useState } from 'react';
import { MoreHorizontal, Play, PenSquare, Info, Copy, Download, Trash2 } from 'lucide-react';

export type FlowCardAction = 'run' | 'edit' | 'details' | 'duplicate' | 'export' | 'remove';

interface Props {
  /** Packaged flows (built-in, installed) are read-only: Edit is hidden, Duplicate makes an editable copy. */
  readOnly: boolean;
  /** Built-ins cannot be removed; an installed flow's Remove uninstalls it (W8 Stage 6). */
  removable?: boolean;
  onAction: (action: FlowCardAction) => void;
}

const ITEMS: { id: FlowCardAction; label: string; icon: typeof Play; editable?: boolean; removes?: boolean; danger?: boolean }[] = [
  { id: 'run', label: 'Run', icon: Play },
  { id: 'edit', label: 'Edit', icon: PenSquare, editable: true },
  { id: 'details', label: 'Details', icon: Info },
  { id: 'duplicate', label: 'Duplicate', icon: Copy },
  { id: 'export', label: 'Export…', icon: Download },
  { id: 'remove', label: 'Remove', icon: Trash2, removes: true, danger: true },
];

/** The same card menu the agents gallery has (flows plan §1.8). */
export function FlowCardMenu({ readOnly, removable = !readOnly, onAction }: Props) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  return (
    <div ref={ref} className="relative" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Flow menu"
        className="p-1 rounded bg-app-deep/80 text-text-muted hover:text-text-primary"
        data-flow-menu
      >
        <MoreHorizontal size={12} strokeWidth={1.75} />
      </button>
      {open && (
        <div
          className="absolute right-0 top-full mt-1 w-[150px] bg-app-raise/85 backdrop-blur-[14px] rounded-[10px] shadow-float z-50 p-1"
          style={{ border: '0.5px solid var(--color-border-hover)' }}
          role="menu"
        >
          {ITEMS.filter((item) => !(readOnly && item.editable) && !(item.removes && !removable)).map(({ id, label, icon: Icon, danger }) => (
            <button
              key={id}
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onAction(id);
              }}
              className={`flex items-center gap-2 w-full px-2.5 py-1.5 rounded-[6px] text-left text-[11px] hover:bg-app-active focus-visible:-outline-offset-2 ${
                danger ? 'text-accent-red' : 'text-text-secondary hover:text-text-primary'
              }`}
              data-flow-menu-item={id}
            >
              <Icon size={11} strokeWidth={1.75} />
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
