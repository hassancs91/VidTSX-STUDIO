import { describe, it, expect } from 'vitest';
import { pricedSteps, pricedStepsLine } from './priced-steps';

const graph = {
  nodes: [
    { id: 'n-text', toolId: 'input_text', position: { x: 0, y: 0 }, config: {}, pause: false },
    { id: 'n-img', toolId: 'generate_image', position: { x: 1, y: 0 }, config: {}, pause: false },
    { id: 'n-vid', toolId: 'generate_video', position: { x: 2, y: 0 }, config: {}, pause: false },
    { id: 'n-vid-2', toolId: 'generate_video', position: { x: 3, y: 0 }, config: {}, pause: false },
    { id: 'n-ghost', toolId: 'not_registered', position: { x: 4, y: 0 }, config: {}, pause: false },
  ],
  edges: [],
  viewport: { x: 0, y: 0, zoom: 1 },
};

const specs = {
  input_text: { label: 'Text' },
  generate_image: { label: 'Generate Image', priced: true },
  generate_video: { label: 'Generate Video', priced: true, priceHint: 'hailuo-02 $0.045/s' },
};

describe('pricedSteps', () => {
  it('lists priced nodes in graph order with their hints; unknown and free nodes are skipped', () => {
    expect(pricedSteps({ graph }, specs)).toEqual([
      { nodeId: 'n-img', label: 'Generate Image' },
      { nodeId: 'n-vid', label: 'Generate Video', priceHint: 'hailuo-02 $0.045/s' },
      { nodeId: 'n-vid-2', label: 'Generate Video', priceHint: 'hailuo-02 $0.045/s' },
    ]);
  });

  it('the line folds repeats with a count and is empty for a free flow', () => {
    expect(pricedStepsLine(pricedSteps({ graph }, specs))).toBe(
      'Priced steps: Generate Image, Generate Video ×2 (hailuo-02 $0.045/s)',
    );
    expect(pricedStepsLine([])).toBe('');
  });
});

// R1 (GPU e2e): every paid step named with the price THIS run will pay — the
// image step on its resolved provider + model × count, the video step at its
// configured model × seconds — plus the total.
describe('pricedSteps with node configs (R1)', () => {
  const node = (id: string, toolId: string, config: Record<string, unknown>) => ({
    id,
    toolId,
    position: { x: 0, y: 0 },
    config,
    pause: false,
  });
  const r1Specs = {
    generate_image: { label: 'Generate Image', priced: true, priceHint: 'per image on cloud providers' },
    generate_video: { label: 'Generate Video', priced: true, priceHint: 'fal video rates' },
    generate_text: { label: 'Generate Text', priced: true, priceHint: 'billed per token on an API key' },
  };
  const addEffect = {
    nodes: [
      node('n-image', 'generate_image', { providerId: '', model: '', width: 1280, height: 720, count: 1 }),
      node('n-clip', 'generate_video', { model: 'kling-2.5-turbo-pro', durationSeconds: 5 }),
    ],
    edges: [],
    viewport: { x: 0, y: 0, zoom: 1 },
  };
  const falActive = { activeImageProvider: 'fal', imageDefaultModels: { fal: 'nano-banana-pro' } };

  it('prices "Add an effect": the default image model on the active provider + the video model × seconds', () => {
    const steps = pricedSteps({ graph: addEffect }, r1Specs, falActive);
    expect(steps.map((s) => s.usd)).toEqual([0.15, expect.closeTo(0.35, 6)]);
    expect(pricedStepsLine(steps)).toBe(
      'Priced steps: Generate Image (fal nano-banana-pro, 1 image ≈ $0.15), ' +
        'Generate Video (kling-2.5-turbo-pro, 5 s ≈ $0.35) — about $0.50 in all',
    );
  });

  it('multiplies an image node by its count and uses its own provider + model', () => {
    const graph = { ...addEffect, nodes: [node('n', 'generate_image', { providerId: 'fal', model: 'nano-banana-2', count: 2 })] };
    expect(pricedStepsLine(pricedSteps({ graph }, r1Specs, {}))).toBe(
      'Priced steps: Generate Image (fal nano-banana-2, 2 images ≈ $0.08) — about $0.08 in all',
    );
  });

  it('drops an image step that runs on a free provider (local / subscription CLIs)', () => {
    for (const provider of ['local', 'gemini-cli', 'codex-cli']) {
      expect(pricedSteps({ graph: addEffect }, r1Specs, { activeImageProvider: provider }).map((s) => s.nodeId)).toEqual([
        'n-clip',
      ]);
    }
  });

  it('includes the Kling 3 audio surcharge when the node generates audio', () => {
    const graph = { ...addEffect, nodes: [node('v', 'generate_video', { model: 'kling-3-pro', durationSeconds: 5, generateAudio: 'on' })] };
    const [step] = pricedSteps({ graph }, r1Specs, {});
    expect(step.usd).toBeCloseTo(0.84, 6);
    expect(step.priceHint).toBe('kling-3-pro, 5 s with audio ≈ $0.84');
  });

  it('falls back to the spec hint when the provider is unknown, and says the total is a floor', () => {
    const graph = {
      ...addEffect,
      nodes: [...addEffect.nodes, node('t', 'generate_text', { prompt: 'x' })],
    };
    expect(pricedStepsLine(pricedSteps({ graph }, r1Specs, {}))).toBe(
      'Priced steps: Generate Image (per image on cloud providers), Generate Video (kling-2.5-turbo-pro, 5 s ≈ $0.35), ' +
        'Generate Text (billed per token on an API key) — at least $0.35, plus the steps without a set price',
    );
  });
});
