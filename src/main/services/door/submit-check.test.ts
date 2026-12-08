import { describe, expect, it } from 'vitest';
import { checkDoorSubmit } from './submit-check';

const ok = { filePath: 'C:/work/shot.tsx' };

describe('checkDoorSubmit', () => {
  it('accepts a file path with defaults (h264)', () => {
    expect(checkDoorSubmit(ok)).toEqual({ ok: true, value: { filePath: 'C:/work/shot.tsx', codec: 'h264' } });
  });
  it('accepts every optional field', () => {
    const r = checkDoorSubmit({ ...ok, compositionId: 'a', props: { x: 1 }, codec: 'vp9', outputPath: 'x.webm', crf: 20, scale: 0.5, muted: true, requestId: 'run-1:a' });
    expect(r.ok).toBe(true);
  });
  it.each([
    [null, 'body'],
    [[], 'body'],
    [{}, 'filePath'],
    [{ ...ok, source: 'x' }, 'filePath'],
    [{ filePath: 'C:/a.ts' }, 'filePath'],
    [{ filePath: '' }, 'filePath'],
    [{ filePath: 42 }, 'filePath'],
    [{ filePath: 'C:/a\0.tsx' }, 'filePath'],
    [{ source: '' }, 'source'],
    [{ ...ok, compositionId: '' }, 'compositionId'],
    [{ ...ok, props: [1] }, 'props'],
    [{ ...ok, codec: 'avi' }, 'codec'],
    [{ ...ok, outputPath: 7 }, 'outputPath'],
    [{ ...ok, crf: 64 }, 'crf'],
    [{ ...ok, crf: 1.5 }, 'crf'],
    [{ ...ok, scale: 0 }, 'scale'],
    [{ ...ok, muted: 'yes' }, 'muted'],
    [{ ...ok, requestId: 'has space' }, 'requestId'],
    [{ ...ok, requestId: 'x'.repeat(129) }, 'requestId'],
    [{ ...ok, extra: 1 }, 'extra'],
    [{ ...ok, filePath: "C:/a'; DROP TABLE render_queue;--.tsx", codec: 'nope' }, 'codec'],
  ])('refuses %j naming the field %s', (body, field) => {
    const r = checkDoorSubmit(body);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.field).toBe(field);
      expect(r.error.length).toBeGreaterThan(5);
    }
  });
  it('refuses source over 1 MB', () => {
    const r = checkDoorSubmit({ source: 'x'.repeat(1024 * 1024 + 1) });
    expect(r).toMatchObject({ ok: false, field: 'source' });
  });
});
