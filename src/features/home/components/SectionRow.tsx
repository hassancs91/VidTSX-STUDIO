import type { ReactNode } from 'react';

interface Props {
  title: string;
  /** Right-aligned controls ("See all" buttons). */
  children?: ReactNode;
}

/** A section's header row — the Prism section label (mono, capitals by CSS,
 *  text-muted, the size it always had) with the section's controls on the
 *  right. */
export function SectionRow({ title, children }: Props) {
  return (
    <div className="flex items-center justify-between h-[22px] mb-2">
      <span className="font-mono text-[11px] uppercase tracking-[0.14em] text-text-muted">{title}</span>
      {children && <div className="flex items-center gap-1">{children}</div>}
    </div>
  );
}
