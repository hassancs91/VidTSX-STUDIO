import type { SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';

interface NativeSelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  /** Classes of the wrapper: the width / flex behaviour the bare select had. */
  wrapperClassName?: string;
}

// The look of the shared `Select` (src/shared/components/Select.tsx): no
// browser arrow, 26 px high, 0.5 px border, 8 / 26 px padding, thin chevron.
const LOOK =
  'block w-full appearance-none h-[26px] pl-[8px] pr-[26px] bg-app-deep border-[0.5px] border-border-input rounded-[8px] text-text-primary outline-none focus:border-accent cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

/**
 * A plain `<select>` with the Prism select look, for the places the shared
 * `Select` does not fit: it takes every native prop (`data-*` hooks,
 * `aria-label`, `<option>` children). `className` goes on the select (its
 * text size, 11 px unless given); `wrapperClassName` on the wrapper.
 */
export function NativeSelect({
  wrapperClassName = '',
  className = 'text-[11px]',
  children,
  ...rest
}: NativeSelectProps) {
  return (
    <div className={`relative ${wrapperClassName}`}>
      <select {...rest} className={`${LOOK} ${className}`}>
        {children}
      </select>
      <ChevronDown
        size={12}
        strokeWidth={1.5}
        className="absolute right-[8px] top-1/2 -translate-y-1/2 text-text-muted pointer-events-none"
      />
    </div>
  );
}
