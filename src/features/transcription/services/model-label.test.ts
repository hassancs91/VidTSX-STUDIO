import { describe, it, expect } from 'vitest';
import { STT_CATALOG } from '@shared/presets/stt-models';
import { cloudModelOptionLabel } from './model-label';

const byId = (id: string) => {
  const entry = STT_CATALOG.find((m) => m.id === id);
  if (!entry) throw new Error(`no catalog entry ${id}`);
  return entry;
};

describe('cloudModelOptionLabel (RPS-3)', () => {
  it('names the missing timings on a plain-text model before it is picked', () => {
    expect(cloudModelOptionLabel(byId('openrouter/openai/whisper-1'))).toBe(
      'Whisper 1 (OpenRouter) · ~$0.006 / minute · text only, no timings',
    );
  });

  it('leaves a timed model as it was', () => {
    const label = cloudModelOptionLabel(byId('assemblyai/universal'));
    expect(label).not.toContain('no timings');
    expect(label.startsWith('AssemblyAI')).toBe(true);
  });
});
