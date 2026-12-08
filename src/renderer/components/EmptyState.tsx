import type { ReactNode } from "react";

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center h-full">
      <div className="text-text-ghost" style={{ width: 48, height: 48 }}>
        {icon}
      </div>
      <h2 className="font-display font-semibold text-text-secondary mt-4" style={{ fontSize: 14 }}>
        {title}
      </h2>
      <p className="text-text-muted mt-1" style={{ fontSize: 12 }}>
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          className="mt-4 bg-app-hover text-text-primary font-semibold rounded-[8px] px-[10px] py-[4px] hover:bg-app-active transition-colors"
          style={{ fontSize: 11, border: '0.5px solid var(--color-border-hover)' }}
          onClick={onAction}
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
