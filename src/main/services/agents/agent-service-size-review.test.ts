// Review T12 (worker 26): agent-service.ts was already past the 300-line limit
// (414 lines at main 0724c417) and T10 grew it to 472 by adding the render
// follow/enqueue code, instead of putting that job in its own file. Expected
// failure until the fix task lands.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';

describe('agent-service.ts size (review T12)', () => {
  it.fails('is no longer than it was before milestone M2 (414 lines)', () => {
    const text = readFileSync(path.join(__dirname, 'agent-service.ts'), 'utf8');
    expect(text.split('\n').length).toBeLessThanOrEqual(415) // 414 lines + the empty string after the last newline;
  });
});
