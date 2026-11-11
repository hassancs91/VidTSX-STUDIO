import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BulkJobLog } from './BulkJobLog';
import type { BulkJob } from '../hooks/useBulkGeneration';
import { formatBulkError } from '../services/bulk-error';

// B1: the Bulk row of a failed prompt shows its reason, not a bare ✗.
describe('BulkJobLog', () => {
  it('renders the short reason on the failed row and the full text as its hover title', () => {
    const reason = 'Reference-image generation is not supported by local models yet — use a cloud provider. Pick a cloud provider in the list above.';
    const jobs: BulkJob[] = [
      { id: 'a', prompt: 'a red teapot', status: 'done', images: [] },
      { id: 'b', prompt: 'a blue teapot', status: 'error', images: [], error: formatBulkError(reason) },
    ];
    const html = renderToStaticMarkup(createElement(BulkJobLog, { jobs }));
    expect(html).toContain('✗');
    expect(html).toContain('>Reference-image generation is not supported by local models yet — use a cloud provider.<');
    expect(html).toContain(`title="${reason}"`);
  });

  it('shows no reason line for rows that did not fail', () => {
    const jobs: BulkJob[] = [{ id: 'a', prompt: 'a red teapot', status: 'pending', images: [] }];
    const html = renderToStaticMarkup(createElement(BulkJobLog, { jobs }));
    expect(html).not.toContain('<button');
  });
});
