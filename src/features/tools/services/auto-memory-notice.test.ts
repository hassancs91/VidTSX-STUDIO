import { describe, expect, it } from 'vitest';
import { autoMemoryNotice } from './auto-memory-notice';

describe('autoMemoryNotice — the AI Tester notice after main changed a run to fit the GPU', () => {
  it('says nothing when the call failed or main changed nothing', () => {
    expect(autoMemoryNotice({ success: false, autoOffloadEnabled: true })).toBeNull();
    expect(autoMemoryNotice({ success: true })).toBeNull();
    expect(autoMemoryNotice({ success: true, autoOffloadEnabled: false })).toBeNull();
  });

  it('tells the user the run was changed, that it can be slower, and why', () => {
    const notice = autoMemoryNotice({ success: true, autoOffloadEnabled: true });
    expect(notice).toMatch(/turned on for this run/);
    expect(notice).toMatch(/slower/);
    expect(notice).toMatch(/out-of-memory/);
  });

  it('names no single move: main reports only THAT it changed the run (X-I3a)', () => {
    // The preflight may have moved weights to the CPU or only decoded in tiles.
    const notice = autoMemoryNotice({ success: true, autoOffloadEnabled: true });
    expect(notice).not.toMatch(/CPU offload/i);
    expect(notice).not.toMatch(/on the CPU/i);
    expect(notice).not.toMatch(/til(e|ing)/i);
  });
});
