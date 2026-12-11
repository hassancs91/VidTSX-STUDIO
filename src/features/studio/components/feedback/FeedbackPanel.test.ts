import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { StudioFeedbackItem } from '@shared/types/studio-feedback';
import type { FeedbackSession } from '../../hooks/useFeedbackSession';
import { FeedbackBar } from './FeedbackBar';
import { FeedbackPanel } from './FeedbackPanel';

const item = (over: Partial<StudioFeedbackItem>): StudioFeedbackItem => ({
  id: 1, time: 64.37, frame: 1931, text: 'Move the logo up', status: 'open', createdAt: '', updatedAt: '', ...over,
});

function session(over: Partial<FeedbackSession>): FeedbackSession {
  const noop = () => undefined;
  return {
    fps: 30, items: [], status: 'ready', loadError: null, actionError: null, selectedId: null, draw: null,
    tool: 'brush', color: '#ff3b30', size: 0.01, frameRef: { current: null },
    reload: async () => undefined, save: async () => null, select: noop, addNote: async () => undefined,
    removeItem: async () => undefined, startDraw: async () => undefined, startDrawOn: noop,
    finishDraw: async () => undefined, commitStroke: noop, undoStroke: noop, clearStrokes: noop,
    setTool: noop, setColor: noop, setSize: noop,
    ...over,
  } as FeedbackSession;
}

const panel = (over: Partial<FeedbackSession>) =>
  renderToStaticMarkup(createElement(FeedbackPanel, { feedback: session(over), playheadSeconds: () => 0 }));

describe('FeedbackPanel states', () => {
  it('says it is loading', () => {
    const html = panel({ status: 'loading' });
    expect(html).toContain('role="status"');
    expect(html).toContain('Loading feedback');
  });

  it('says how to start when there is no feedback', () => {
    const html = panel({ status: 'ready', items: [] });
    expect(html).toContain('data-feedback-empty');
    expect(html).toContain('No feedback yet');
  });

  it('shows the plain reason and a retry when the file cannot be read, and no list', () => {
    const html = panel({ status: 'error', loadError: 'feedback.json is not valid JSON. Fix or remove the file in the project folder.' });
    expect(html).toContain('role="alert"');
    expect(html).toContain('feedback.json is not valid JSON');
    expect(html).toContain('Try again');
    expect(html).not.toContain('data-feedback-row');
  });

  it('lists items in order with open count, and opens the selected one with a labelled note box and its reply', () => {
    const html = panel({
      items: [item({}), item({ id: 2, time: 70, status: 'done', reply: 'Moved 40 px up in v2', drawing: { strokes: [] } })],
      selectedId: 2,
    });
    expect(html).toContain('1 open of 2');
    expect(html).toContain('1:04.37');
    expect(html.indexOf('data-feedback-row="1"')).toBeLessThan(html.indexOf('data-feedback-row="2"'));
    expect(html).toMatch(/<label for="feedback-text-2"/);
    expect(html).toContain('id="feedback-text-2"');
    expect(html).toContain('Done: Moved 40 px up in v2');
    expect(html).toContain('Reopen');
  });

  it('shows a refused change above the list', () => {
    const html = panel({ items: [item({})], actionError: 'The feedback could not be saved.' });
    expect(html).toContain('The feedback could not be saved.');
    expect(html).toContain('data-feedback-row="1"');
  });
});

describe('FeedbackBar', () => {
  const bar = (over: Partial<FeedbackSession>) => renderToStaticMarkup(createElement(FeedbackBar, { feedback: session(over) }));

  it('offers Note and Draw at rest', () => {
    const html = bar({});
    expect(html).toContain('data-feedback-note');
    expect(html).toContain('data-feedback-draw');
    expect(html).not.toContain('data-feedback-done');
  });

  it('offers the tools while drawing, marks the chosen one, and names every colour', () => {
    const html = bar({ draw: { id: 1, strokes: [] }, tool: 'arrow' });
    expect(html).toMatch(/aria-pressed="true"[^>]*data-feedback-tool="arrow"/);
    expect(html).toContain('aria-label="Red ink"');
    expect(html).toContain('aria-label="Undo last mark"');
    expect(html).toContain('data-feedback-done');
    expect(html).not.toContain('data-feedback-note');
  });
});
