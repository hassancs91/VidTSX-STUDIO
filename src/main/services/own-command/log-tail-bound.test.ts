// Review of M6 (T40, worker 51): a command that prints one endless line (no
// line break) must not grow the kept tail (and the main process's memory)
// without bound. Expected-failure until T130.
import { describe, expect, it } from 'vitest';
import { LogTail } from './output-report';

describe('T130: a command\'s log output is bounded', () => {
  it.fails('the kept tail stays under 1 MB when a command prints 9.6 MB with no line break', () => {
    const tail = new LogTail();
    const chunk = 'x'.repeat(64 * 1024);
    for (let i = 0; i < 150; i++) tail.push(chunk);
    expect(tail.text().length).toBeLessThan(1024 * 1024);
  });
});
