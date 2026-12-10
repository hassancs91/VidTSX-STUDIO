// Review of M6 (T40, worker 51): a command that prints one endless line (no
// line break) must not grow the kept tail (and the main process's memory)
// without bound. Fixed by T130 (worker 52).
import { describe, expect, it } from 'vitest';
import { LINE_CUT_MARK, LogTail, MAX_LINE_CHARS } from './log-tail';

describe('T130: a command\'s log output is bounded', () => {
  it('the kept tail stays under 1 MB when a command prints 9.6 MB with no line break', () => {
    const tail = new LogTail();
    const chunk = 'x'.repeat(64 * 1024);
    for (let i = 0; i < 150; i++) tail.push(chunk);
    expect(tail.text().length).toBeLessThan(1024 * 1024);
    expect(tail.text()).toBe('x'.repeat(MAX_LINE_CHARS) + LINE_CUT_MARK);
  });

  it('keeps the last lines, each cut with a mark, and a line that ends goes on normally', () => {
    const tail = new LogTail(3);
    tail.push('y'.repeat(MAX_LINE_CHARS + 10));
    tail.push('z\nshort 1\r');
    tail.push('\nshort 2\nshort 3');
    expect(tail.text().split('\n')).toEqual(['short 1', 'short 2', 'short 3']);
    const one = new LogTail(5);
    one.push('a'.repeat(MAX_LINE_CHARS + 1) + '\nnext');
    expect(one.text().split('\n')).toEqual(['a'.repeat(MAX_LINE_CHARS) + LINE_CUT_MARK, 'next']);
    for (let i = 0; i < 10_000; i++) one.push(`l${i}\n`);
    expect(one.text().split('\n')).toEqual(['l9995', 'l9996', 'l9997', 'l9998', 'l9999']);
  });
});
