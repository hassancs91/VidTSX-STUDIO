import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDismiss } from '../hooks/useDismiss';
import { LOOK } from './prism-look';
import { TagEditor } from './TagEditor';

const WIDTH = 260;
const MARGIN = 8;

interface Props {
  projectName: string;
  tags: readonly string[];
  known: readonly string[];
  /** The button it opened from: it is placed under it and gives the focus back. */
  anchor: HTMLElement;
  onChange: (tags: string[]) => void;
  onClose: () => void;
}

/** The tag editor in a small panel over the project grid. In a portal, because
 *  a card clips what is inside it. */
export function ProjectTagsPopover({ projectName, tags, known, anchor, onChange, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState({ left: 0, top: 0 });

  // Kept inside the window, also when a new tag makes it taller.
  useLayoutEffect(() => {
    const at = anchor.getBoundingClientRect();
    const height = ref.current?.offsetHeight ?? 0;
    const left = Math.max(MARGIN, Math.min(at.right - WIDTH, window.innerWidth - WIDTH - MARGIN));
    const top = Math.max(MARGIN, Math.min(at.bottom + 4, window.innerHeight - height - MARGIN));
    setPlace((prev) => (prev.left === left && prev.top === top ? prev : { left, top }));
  }, [anchor, tags]);

  const dismiss = useCallback(
    (how: 'escape' | 'outside') => {
      // A press outside leaves the box first, so a typed tag is kept.
      if (how === 'outside') (document.activeElement as HTMLElement | null)?.blur();
      onClose();
      if (how === 'escape') anchor.focus();
    },
    [anchor, onClose],
  );
  useDismiss(true, ref, dismiss, anchor);

  // React events bubble through a portal to the card, whose click opens the project.
  const stop = (event: React.SyntheticEvent) => event.stopPropagation();
  return createPortal(
    <div
      ref={ref}
      role="dialog"
      aria-label={`Tags of ${projectName}`}
      data-project-tags-popover
      onClick={stop}
      onPointerDown={stop}
      className={`fixed z-50 p-2.5 ${LOOK.float}`}
      style={{ width: WIDTH, ...place }}
    >
      <TagEditor tags={tags} known={known} onChange={onChange} autoFocus />
    </div>,
    document.body,
  );
}
