import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE = 'button:not([disabled]), input:not([disabled])';

/**
 * The frame of the library folder dialogs. Above Settings, which can be open
 * under it: Escape and Tab stay in this one. Focus returns where it was.
 */
export function FolderDialogShell({ title, onClose, children, testId }: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  testId: string;
}) {
  const titleId = useId();
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // The path box, else the last button: the first one can remove or cancel something.
    const first = box.current?.querySelector<HTMLElement>('input:not([disabled])');
    (first ?? [...(box.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])].at(-1))?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopImmediatePropagation();
        close.current();
        return;
      }
      if (e.key !== 'Tab' || !box.current) return;
      const stops = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      if (stops.length === 0) return;
      const at = stops.indexOf(document.activeElement as HTMLElement);
      const leaving = e.shiftKey ? at <= 0 : at === -1 || at === stops.length - 1;
      if (!leaving) return;
      e.preventDefault();
      stops[e.shiftKey ? stops.length - 1 : 0].focus();
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      before?.focus?.();
    };
  }, []);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-scrim backdrop-blur-[3px]">
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-library-folder-dialog={testId}
        className="flex w-[440px] max-w-[90vw] flex-col gap-3 rounded-[14px] border border-border-hover bg-app-surface p-4 shadow-dialog"
      >
        <h2 id={titleId} className="font-display text-[13px] font-semibold tracking-[-0.01em] text-text-primary">{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function DialogText({ children }: { children: ReactNode }) {
  return <p className="break-words text-[12px] leading-relaxed text-text-secondary">{children}</p>;
}

export function DialogProblem({ children }: { children: ReactNode }) {
  return <p role="alert" className="break-words text-[12px] leading-relaxed text-accent-red">{children}</p>;
}

export function DialogButtons({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap justify-end gap-2 pt-1">{children}</div>;
}
