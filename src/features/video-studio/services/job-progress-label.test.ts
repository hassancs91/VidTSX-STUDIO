import { describe, expect, it } from 'vitest';
import { jobProgressLabel } from './job-progress-label';

describe('jobProgressLabel', () => {
  it('shows the sampling step when the job reports steps', () => {
    expect(jobProgressLabel({ percent: 40, step: 8, totalSteps: 20 })).toBe('Step 8/20');
  });

  it('keeps the step text when a note is set too', () => {
    expect(jobProgressLabel({ percent: 40, step: 8, totalSteps: 20, note: 'Decoding in tiles' })).toBe('Step 8/20');
  });

  it('shows the percent when the job reports no steps', () => {
    expect(jobProgressLabel({ percent: 37, step: 0, totalSteps: 0 })).toBe('37%');
  });

  it('shows 0% for a job that has not moved and has nothing to say', () => {
    expect(jobProgressLabel({ percent: 0, step: 0, totalSteps: 0 })).toBe('0%');
    expect(jobProgressLabel({ percent: 0, step: 0, totalSteps: 0, note: '' })).toBe('0%');
  });

  it('shows nothing while a job waits to retry: no steps yet, 0 percent, a note', () => {
    expect(jobProgressLabel({ percent: 0, step: 0, totalSteps: 0, note: 'Trying again with less memory' })).toBeNull();
  });

  it('shows the percent next to a note once the job has moved', () => {
    expect(jobProgressLabel({ percent: 12, step: 0, totalSteps: 0, note: 'Trying again with less memory' })).toBe('12%');
  });
});
