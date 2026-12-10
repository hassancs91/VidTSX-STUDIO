import type { ReactNode } from "react";

interface StatusBadgeProps {
  tone: "success" | "warn" | "error" | "accent" | "info" | "neutral";
  children: ReactNode;
  title?: string;
}

// The one badge set (Prism): an outlined pill, the tone in its text and edge.
// mint = good, amber = caution, red = stop, cyan = in progress / active,
// lilac = classification, plain outline = neutral.
const TONE_CLASSES: Record<StatusBadgeProps["tone"], string> = {
  success: "text-accent-green border-accent-green/35",
  warn: "text-accent-amber border-accent-amber/35",
  error: "text-accent-red border-accent-red/35",
  accent: "text-accent border-accent/35",
  info: "text-accent-lilac border-accent-lilac/35",
  neutral: "text-text-secondary border-border-hover",
};

/**
 * Outlined status pill — the one way the app says "set / not set / ready /
 * installed / active / too big" on a row. Tones map to meaning, not color:
 * success (done/ready), warn (needs attention), error (broken/missing),
 * accent (selected/active/in progress), info (classification), neutral
 * (default state).
 */
export function StatusBadge({ tone, children, title }: StatusBadgeProps) {
  return (
    <span
      className={`inline-block px-[5px] py-[1px] rounded-[5px] border font-mono text-[9px] font-medium whitespace-nowrap ${TONE_CLASSES[tone]}`}
      title={title}
    >
      {children}
    </span>
  );
}
