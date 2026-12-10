import type { ReactNode, ButtonHTMLAttributes, CSSProperties } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * - `hero`: the spectrum fill with dark text. The ONE main action of a view
   *   or dialog (Build, Export, Run, Send, Generate, a dialog's confirm).
   * - `primary`: the quiet solid button, for every other affirmative action.
   * - `secondary`: outlined, transparent.
   * - `danger`: outlined red, for delete and other destructive confirms.
   */
  variant: "hero" | "primary" | "secondary" | "danger";
  size?: "sm" | "md";
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonProps["variant"], string> = {
  hero: "bg-spectrum text-on-accent font-bold border-none hover:brightness-110",
  primary: "bg-app-hover text-text-primary font-semibold hover:bg-app-active",
  secondary: "bg-transparent text-text-secondary hover:bg-app-hover hover:text-text-primary",
  danger: "bg-transparent text-accent-red font-semibold hover:bg-accent-red/10",
};

const VARIANT_STYLES: Record<ButtonProps["variant"], CSSProperties> = {
  hero: {},
  primary: { border: "0.5px solid var(--color-border-hover)" },
  secondary: { border: "0.5px solid var(--color-border-hover)" },
  danger: { border: "0.5px solid color-mix(in srgb, var(--color-accent-red) 45%, transparent)" },
};

export function Button({
  variant,
  size = "sm",
  children,
  className = "",
  disabled,
  ...props
}: ButtonProps) {
  // inline-flex + gap: an icon child sits beside the label instead of above it
  // (Tailwind's preflight makes <svg> block-level, which stacked "icon / text"
  // into a two-line button).
  const baseClasses =
    "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[8px] cursor-pointer transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:brightness-100";

  const sizeClasses = size === "sm" ? "px-[10px] py-[4px]" : "px-[14px] py-[6px]";

  return (
    <button
      className={`${baseClasses} ${sizeClasses} ${VARIANT_CLASSES[variant]} ${className}`}
      style={{ fontSize: 11, ...VARIANT_STYLES[variant] }}
      disabled={disabled}
      {...props}
    >
      {children}
    </button>
  );
}
