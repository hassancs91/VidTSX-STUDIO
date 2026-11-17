import type { ReactNode } from "react";

interface BadgeProps {
  variant: "free" | "pro" | "active" | "expired" | "inactive";
  children: ReactNode;
}

// The one badge set (Prism): an outlined pill, the tone in its text and edge.
// mint = good, amber = caution, red = stop, lilac = a paid tier.
const VARIANT_CLASSES: Record<BadgeProps["variant"], string> = {
  free: "text-accent-green border-accent-green/35",
  pro: "text-accent-lilac border-accent-lilac/35",
  active: "text-accent-green border-accent-green/35",
  expired: "text-accent-red border-accent-red/35",
  inactive: "text-accent-amber border-accent-amber/35",
};

export function Badge({ variant, children }: BadgeProps) {
  return (
    <span className={`font-mono text-[9px] px-[4px] py-0 rounded-[5px] border ${VARIANT_CLASSES[variant]}`}>
      {children}
    </span>
  );
}
