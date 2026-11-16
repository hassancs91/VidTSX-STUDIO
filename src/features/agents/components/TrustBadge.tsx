// The one trust tag a card or dialog shows (agents plan §1.7).

import type { TrustTag } from '../types';

// On the app's one badge set (the tones of `@shared/components/StatusBadge`):
// an outlined pill, the tone in its text and edge. Mint = built-in, plain
// outline = verified, amber = anything unverified. It is not the shared
// component itself because that one is mono, and the longest label here
// ("Unverified. Use at your own risk") has to fit a 180 px card on one line.
const TONE: Record<'success' | 'warn' | 'neutral', string> = {
  success: 'text-accent-green border-accent-green/35',
  warn: 'text-accent-amber border-accent-amber/35',
  neutral: 'text-text-secondary border-border-hover',
};

function toneFor(tag: TrustTag, builtIn: boolean): keyof typeof TONE {
  if (tag.tone === 'warning') return 'warn';
  return tag.tone === 'accent' && builtIn ? 'success' : 'neutral';
}

export function TrustBadge({ tag, title, builtIn = false }: { tag: TrustTag; title?: string; builtIn?: boolean }) {
  return (
    <span
      title={title ?? tag.notice ?? tag.label}
      className={`inline-block rounded-[5px] border px-[5px] py-[1px] text-[9px] font-medium whitespace-nowrap ${TONE[toneFor(tag, builtIn)]}`}
    >
      {tag.label}
    </span>
  );
}
