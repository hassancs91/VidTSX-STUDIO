import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { StudioFeedbackItem } from '@shared/types/studio-feedback';
import { FeedbackPins } from './FeedbackPins';

function item(over: Partial<StudioFeedbackItem>): StudioFeedbackItem {
  return { id: 1, time: 2, frame: 60, text: '', status: 'open', createdAt: 'x', updatedAt: 'x', ...over };
}

function render(items: StudioFeedbackItem[], selectedId: number | null = null): string {
  return renderToStaticMarkup(
    createElement(FeedbackPins, { items, selectedId, pxPerSecond: 100, onPick: () => undefined }),
  );
}

describe('FeedbackPins', () => {
  it('draws a labelled pin at each item, placed by its time', () => {
    const html = render([item({ id: 1, time: 2, text: 'Logo too low' }), item({ id: 2, time: 5.5, status: 'done' })], 1);
    expect(html).toContain('data-feedback-pin="1"');
    expect(html).toContain('left:200px');
    expect(html).toContain('aria-label="Feedback at 0:02.00: Logo too low"');
    expect(html).toContain('aria-current="true"');
    expect(html).toContain('left:550px');
    expect(html).toContain(', done: Note');
  });

  it('draws a bar over a ranged item only', () => {
    const html = render([item({ id: 3, time: 1, end: 4, drawing: { strokes: [] } }), item({ id: 4, time: 6 })]);
    expect(html).toContain('data-feedback-range="3"');
    expect(html).toContain('width:300px');
    expect(html).not.toContain('data-feedback-range="4"');
    expect(html).toContain(': Drawing');
  });

  it('draws nothing without items', () => {
    expect(render([])).toBe('');
  });
});
