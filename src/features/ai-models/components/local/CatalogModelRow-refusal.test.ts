// T81: a catalogue card under a hard floor shows the reason as text and offers
// no download; a machine that meets the floor sees the usual card. Vitest runs
// in Node with no DOM, so the row renders to static markup.
import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { applyHardFloor } from '@shared/model-library/fit-floor';
import type { FitResult } from '@shared/model-library/fit';
import type { CatalogRowData } from '../../types';
import { CatalogModelRow } from './CatalogModelRow';

const FLOOR = { label: 'MOSS-Image', minVramGB: 6, minRamGB: 16, ramFloorWaivedAtVramGB: 12 };
const OK: FitResult = { level: 'ok', canOffload: true, reason: 'Fits in 16 GB VRAM.', neededVramGB: 9 };

function row(fit: FitResult): CatalogRowData {
  return {
    id: 'moss-image-sft-q4',
    name: 'MOSS-Image SFT Q4 (GGUF)',
    family: 'moss',
    sizeLabel: '3.3 GB',
    fit,
    sourceUrl: 'https://example.invalid/moss',
    hasDownload: true,
  };
}

function render(fit: FitResult): string {
  const noop = vi.fn();
  return renderToStaticMarkup(
    createElement(CatalogModelRow, {
      row: row(fit),
      onDownload: noop,
      onPause: noop,
      onResume: noop,
      onCancel: noop,
      onOpenExternal: noop,
    }),
  );
}

describe('CatalogModelRow under a hard floor (T81)', () => {
  it('a machine that meets the floor sees Download and no refusal line', () => {
    const html = render(applyHardFloor(OK, FLOOR, { vramGB: 16, ramGB: 8 }));
    expect(html).toContain('>Download<');
    expect(html).not.toContain('data-fit-refusal');
  });

  it('a refused machine sees the reason as text and no Download or Get', () => {
    const html = render(applyHardFloor(OK, FLOOR, { vramGB: 4, ramGB: 8 }));
    expect(html).toContain('data-fit-refusal');
    expect(html).toContain('role="note"');
    expect(html).toContain('can&#x27;t run on this computer: it needs a graphics card with at least 6 GB');
    expect(html).toContain('16 GB of system memory');
    expect(html).toContain('Can&#x27;t run here');
    expect(html).not.toContain('>Download<');
    expect(html).not.toContain('data-catalog-get');
  });
});
