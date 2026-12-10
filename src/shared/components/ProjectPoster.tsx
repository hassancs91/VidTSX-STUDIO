import type { CSSProperties } from 'react';

/** The three palette colors the placeholder paints with — a subset of the
 *  library brand's `StudioBrandPalette`, so callers can pass one straight in. */
export interface PosterPalette {
  primary: string;
  secondary: string;
  accent: string;
}

/** The placeholder when a project has no brand: a quiet, flat tile from the
 *  app tokens (calm Prism: no gradient tiles behind content). A project WITH a
 *  brand still paints its own palette. */
export const DEFAULT_POSTER_PALETTE: PosterPalette = {
  primary: 'var(--color-app-raise)',
  secondary: 'var(--color-app-raise)',
  accent: 'var(--color-text-muted)',
};

interface Props {
  /** A servable image (data URL) or null for the placeholder. */
  src: string | null;
  /** Project dimensions — the box keeps this aspect (portrait stays portrait). */
  width: number;
  height: number;
  name: string;
  /** Brand palette for the placeholder; absent = the quiet token tile. */
  palette?: PosterPalette | null;
  /** Rendered height in px; width follows the aspect ratio. */
  boxHeight?: number;
  /** Fill the parent instead of keeping the project's shape: the box is
   *  100 % × 100 % with no border and no radius, and the image covers it
   *  (cropped). `boxHeight` then only sizes the placeholder's initials. */
  fill?: boolean;
  className?: string;
}

/** Up to two letters from the first words — "Product Launch" → "PL". */
export function posterInitials(name: string): string {
  const words = name
    .trim()
    .split(/[\s_-]+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w));
  if (words.length === 0) return '·';
  const first = [...words[0]][0] ?? '';
  const second = words.length > 1 ? ([...words[1]][0] ?? '') : ([...words[0]][1] ?? '');
  return (first + second).toUpperCase();
}

/**
 * A Studio project's poster (V1 completion plan §2.6): the frame main wrote to
 * `cache/poster.jpg`, or a brand-palette gradient with the project initials
 * when the project has no video. The box keeps the project's orientation, so
 * a 9:16 project shows a portrait poster inside a landscape card.
 */
export function ProjectPoster({
  src,
  width,
  height,
  name,
  palette,
  boxHeight = 94,
  fill = false,
  className = '',
}: Props) {
  const colors = palette ?? DEFAULT_POSTER_PALETTE;
  const aspect = width > 0 && height > 0 ? `${width} / ${height}` : '16 / 9';
  const box: CSSProperties = fill
    ? { width: '100%', height: '100%' }
    : {
        height: boxHeight,
        aspectRatio: aspect,
        maxWidth: '100%',
        border: '0.5px solid var(--color-border-hover)',
      };
  const frame = fill ? 'overflow-hidden' : 'rounded-[3px] overflow-hidden';
  if (src) {
    return (
      <div className={`${frame} bg-app-player ${className}`} style={box} data-poster="image">
        <img src={src} alt="" className="block w-full h-full object-cover" draggable={false} />
      </div>
    );
  }
  return (
    <div
      className={`${frame} flex items-center justify-center ${className}`}
      style={{
        ...box,
        background: `linear-gradient(135deg, ${colors.primary} 0%, ${colors.secondary} 100%)`,
      }}
      data-poster="placeholder"
    >
      <span
        className="font-medium select-none"
        style={{ color: colors.accent, fontSize: Math.round(boxHeight * 0.3), letterSpacing: '0.04em', opacity: 0.9 }}
      >
        {posterInitials(name)}
      </span>
    </div>
  );
}
