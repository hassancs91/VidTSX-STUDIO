import { useEffect, useRef, useState } from 'react';

interface CopyDetailsButtonProps {
  /** Technical details copied to the clipboard on click (never printed on screen). */
  details: string;
  className?: string;
}

/**
 * Plain-wording decision D1: technical error details stay off screen behind a
 * "Copy details" button so users can share them without staring at stack traces.
 */
export function CopyDetailsButton({ details, className = '' }: CopyDetailsButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const handleCopy = () => {
    void navigator.clipboard?.writeText(details).then(
      () => {
        setCopied(true);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setCopied(false), 1500);
      },
      () => {
        // Clipboard may be unavailable in headless contexts; fail silently.
      },
    );
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      data-copy-details
      aria-label="Copy error details"
      aria-live="polite"
      className={`rounded-[6px] border border-border-hover px-1.5 py-0.5 text-[10px] text-text-secondary hover:bg-app-hover hover:text-text-primary transition-colors shrink-0 ${className}`}
    >
      {copied ? 'Copied' : 'Copy details'}
    </button>
  );
}
