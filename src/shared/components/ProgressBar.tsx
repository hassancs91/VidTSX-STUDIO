interface ProgressBarProps {
  value: number;
  color?: "purple" | "green" | "amber" | "red";
}

// "purple" is the default, in-progress fill: the spectrum (Prism). The name
// stays because callers pass it.
const colorMap = {
  purple: "var(--gradient-spectrum)",
  green: "var(--color-accent-green)",
  amber: "var(--color-accent-amber)",
  red: "var(--color-accent-red)",
};

export function ProgressBar({ value, color = "purple" }: ProgressBarProps) {
  const clampedValue = Math.max(0, Math.min(100, value));

  return (
    <div className="h-[4px] bg-border-input rounded-[2px] overflow-hidden">
      <div
        className="h-full rounded-[2px] transition-[width] duration-200"
        style={{
          width: `${clampedValue}%`,
          background: colorMap[color],
        }}
      />
    </div>
  );
}
