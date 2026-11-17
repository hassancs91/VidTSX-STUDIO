// The built-in interior-staging flow's "Priced steps" line (A-inv-3). Since R1
// every paid node of this flow settles its own price from its config (the
// stills on fal nano-banana-pro, the clips on kling-3-pro × their seconds), so
// the line names those models and never falls back to the video tool's
// catalogue-wide hint, which lists every fal video model's rate.
import { describe, expect, it } from 'vitest';
import fs from 'fs';
import path from 'path';
import type { FlowDoc } from '../types/flows';
import { pricedSteps, pricedStepsLine, type PricedSpecs } from './priced-steps';

/** Stands for the registry's hint of the video tool: the text the line must not show for this flow. */
const CATALOGUE_WIDE = 'every fal video model and its rate';
const specs: PricedSpecs = {
  generate_image: { label: 'Generate Image', priced: true, priceHint: 'per image on cloud providers' },
  generate_video: { label: 'Generate Video', priced: true, priceHint: CATALOGUE_WIDE },
};

const flowPath = path.join(process.cwd(), 'resources', 'flows', 'vidtsx', 'interior-staging', 'flow.json');
const doc = JSON.parse(fs.readFileSync(flowPath, 'utf8')) as FlowDoc;

describe("the interior-staging flow's priced steps", () => {
  const steps = pricedSteps(doc, specs);

  it('prices each video step at the model its node is set to, for its own length', () => {
    const video = steps.filter((s) => s.label === 'Generate Video');
    expect(video.map((s) => s.nodeId)).toEqual(['n-staging', 'n-glide']);
    expect(video[0].priceHint).toMatch(/^kling-3-pro, 10 s ≈ \$/);
    expect(video[1].priceHint).toMatch(/^kling-3-pro, 6 s ≈ \$/);
    for (const step of video) expect(step.usd).toBeGreaterThan(0);
  });

  it('prices the three stills on the image model their nodes name', () => {
    const image = steps.filter((s) => s.label === 'Generate Image');
    expect(image).toHaveLength(3);
    for (const step of image) expect(step.priceHint).toMatch(/^fal nano-banana-pro, 1 image ≈ \$/);
  });

  it("never shows the video tool's catalogue-wide hint, and ends with one total", () => {
    const line = pricedStepsLine(steps);
    expect(line).not.toContain(CATALOGUE_WIDE);
    expect(line).toContain('kling-3-pro');
    expect(line).toMatch(/ — about \$[\d.]+ in all$/);
  });
});
