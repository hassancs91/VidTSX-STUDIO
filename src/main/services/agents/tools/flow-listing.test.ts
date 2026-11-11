// The priced listing `run_flow` carries in its description (flows plan §0.1
// item 6, W8 Stage 4): each flow's params and priced steps with a cost from
// the video catalog, and a text that only changes when a flow does.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs/promises';
import path from 'path';
import type { FlowDoc } from '../../../../shared/types/flows';

const flows = vi.hoisted(() => ({ list: [] as Array<{ doc: FlowDoc; updatedAt: number }>, calls: 0 }));

vi.mock('../../flows/flow-service', () => ({
  listFlowDocs: () => {
    flows.calls += 1;
    return flows.list;
  },
  loadFlowDoc: () => {
    throw new Error('not used');
  },
  resolveFlowRef: () => ({ error: 'not used' }),
  flowService: {},
}));

await import('./registry');
const { clearFlowListingCacheForTests, describeFlow, installedFlowsListing, pricedNodeLine, pricedNodesOf, pricedSummary } = await import('./flow-listing');

const ROOT = path.resolve(__dirname, '../../../../../resources/flows/vidtsx');
async function fixture(name: string): Promise<FlowDoc> {
  return JSON.parse(await fs.readFile(path.join(ROOT, name, 'flow.json'), 'utf-8')) as FlowDoc;
}

beforeEach(() => {
  clearFlowListingCacheForTests();
  flows.list = [];
  flows.calls = 0;
});

describe('priced listing', () => {
  it('prices add-effect from its model and duration (Kling 2.5 Turbo Pro, 5 s ≈ $0.35)', async () => {
    const doc = await fixture('add-effect');
    const priced = pricedNodesOf(doc);
    // R1: the image step is named too; it is left on the active provider, which
    // the cached listing can't know, so it carries the per-image hint, no usd.
    expect(priced).toHaveLength(2);
    expect(priced[0]).toMatchObject({ nodeId: 'n-image', toolId: 'generate_image' });
    expect(priced[0].usd).toBeUndefined();
    expect(priced[0].text).toContain('per image on a cloud provider');
    expect(priced[1]).toMatchObject({ nodeId: 'n-clip', toolId: 'generate_video', usd: 0.35 });
    expect(priced[1].text).toBe('generate_video (kling-2.5-turbo-pro, 5 s ≈ $0.35)');
    expect(pricedSummary(doc)).toContain('— at least $0.35 plus the steps without a known rate.');
  });

  it('R1: an image node pinned to a provider + model is priced from them; a local one is free', () => {
    const node = (config: Record<string, unknown>) => ({
      id: 'n',
      toolId: 'generate_image',
      position: { x: 0, y: 0 },
      config,
      pause: false,
    });
    expect(pricedNodeLine(node({ providerId: 'fal', model: 'nano-banana-2', count: 3 }))).toMatchObject({
      text: 'generate_image (fal nano-banana-2, 3 images ≈ $0.12)',
      usd: 0.12,
    });
    expect(pricedNodeLine(node({ providerId: 'local', model: 'sdxl-lightning' }))).toBeNull();
  });

  it('R1: a flow whose LLM + image steps run on the session / active provider names them, with no total', async () => {
    const summary = pricedSummary(await fixture('thumbnail'));
    expect(summary).toContain('generate_text (billed per token');
    expect(summary).not.toContain('expect about');
  });

  it('describes a flow with its id, steps, outputs, priced line and params', async () => {
    const text = describeFlow(await fixture('add-effect'));
    expect(text).toContain('"Add an effect" (id vidtsx/add-effect)');
    expect(text).toContain('steps: input_video_file → input_text → extract_frame → generate_image → generate_video; outputs: Video');
    expect(text).toContain('- video: Video (video, required, an absolute file path');
    expect(text).toContain('- effect: Effect (prompt, required)');
  });

  it('the listing is one stable string until a flow changes', async () => {
    flows.list = [{ doc: await fixture('thumbnail'), updatedAt: 1 }];
    const first = installedFlowsListing();
    const second = installedFlowsListing();
    expect(second).toBe(first);
    expect(first).toContain('"Thumbnail" (id vidtsx/thumbnail)');
    flows.list = [{ doc: await fixture('thumbnail'), updatedAt: 2 }, { doc: await fixture('add-effect'), updatedAt: 1 }];
    const third = installedFlowsListing();
    expect(third).not.toBe(first);
    expect(third).toContain('"Add an effect"');
    expect(flows.calls).toBe(3);
  });

  it('says so when nothing is installed', () => {
    expect(installedFlowsListing()).toContain('No flows are installed yet');
  });
});
