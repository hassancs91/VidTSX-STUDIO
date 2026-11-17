import { useEffect, useState } from 'react';

export type ToastType = 'success' | 'error' | 'info';

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastProps {
  message: string;
  type: ToastType;
  action?: ToastAction;
  /** Muted second choice rendered before the primary action (e.g. "Later"). */
  secondaryAction?: ToastAction;
  onClose: () => void;
  duration?: number;
}

const accentColors: Record<ToastType, string> = {
  success: 'var(--color-accent-green)',
  error: 'var(--color-accent-red)',
  info: 'var(--color-accent)',
};

export function Toast({ message, type, action, secondaryAction, onClose, duration = 3000 }: ToastProps) {
  const [isVisible, setIsVisible] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setIsVisible(false);
      setTimeout(onClose, 150); // Allow fade out animation
    }, duration);

    return () => clearTimeout(timer);
  }, [duration, onClose]);

  return (
    <div
      className={`flex items-center gap-3 px-3 py-2.5 rounded-[10px] bg-app-surface/90 backdrop-blur-[6px] shadow-float transition-opacity duration-150 ${
        isVisible ? 'opacity-100' : 'opacity-0'
      }`}
      style={{
        border: '0.5px solid var(--color-border-hover)',
        minWidth: '240px',
        maxWidth: '400px',
      }}
    >
      {/* Left accent bar */}
      <div
        className="w-[2px] h-8 rounded-full shrink-0"
        style={{ backgroundColor: accentColors[type] }}
      />

      {/* Message */}
      <span className="text-[12px] text-text-secondary flex-1">{message}</span>

      {/* Secondary action (muted) */}
      {secondaryAction && (
        <button
          onClick={() => {
            secondaryAction.onClick();
            onClose();
          }}
          className="text-[11px] text-text-dim hover:text-text-secondary transition-colors whitespace-nowrap"
        >
          {secondaryAction.label}
        </button>
      )}

      {/* Action button */}
      {action && (
        <button
          onClick={() => {
            action.onClick();
            onClose();
          }}
          className="text-[11px] font-semibold text-text-primary hover:text-accent transition-colors whitespace-nowrap"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}
