import { CopyDetailsButton } from './CopyDetailsButton';

interface ErrorBannerProps {
  /** Friendly, user-facing error line. */
  message: string;
  /** Technical output for debugging — copied via "Copy details", never printed. */
  details?: string | null;
  onDismiss?: () => void;
}

export function ErrorBanner({ message, details, onDismiss }: ErrorBannerProps) {
  const copyText = details?.trim() || message;
  return (
    <div className="text-[11px] text-accent-red bg-accent-red/[0.07] border border-accent-red/25 rounded-[8px] px-[11px] py-[7px]">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 break-words">{message}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {copyText && <CopyDetailsButton details={copyText} />}
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="text-text-dim hover:text-text-secondary shrink-0"
              aria-label="Dismiss error"
            >
              ✕
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
