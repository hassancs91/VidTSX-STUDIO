import { describe, expect, it } from 'vitest';
import { FEW_STEP_PLANS, type FewStepPlan } from './few-step-loras';
import { VIDEO_MODEL_CATALOG } from './model-registry';
import { planVideoOffload } from './video-memory-estimate';

// Plan C2 for the video models already in the catalogue (release 2.0):
// `recommended`, the demotions, the few-step LoRA data, the rule that few-step
// defaults travel with the LoRA, and the minimums. These are pins: a failure
// here after a catalogue edit shows the new values in the diff.

const SOURCE_URL = 'https://huggingface.co/Kijai/WanVideo_comfy';

describe('C2: recommended and demotions', () => {
  it('recommends only the model that produced a clip on real hardware', () => {
    const recommended = VIDEO_MODEL_CATALOG.filter((p) => p.recommended);
    expect(recommended.map((p) => p.id)).toEqual(['wan21-t2v-1.3b-q4']);
    expect(recommended[0]?.verifiedOn).toBe('2026-09-17');
  });

  it('lists the demoted models last: LingBot, then LTX-2.3 Dev', () => {
    expect(VIDEO_MODEL_CATALOG.map((p) => p.id)).toEqual([
      'wan21-t2v-1.3b-q4',
      'wan21-t2v-1.3b-q8',
      'wan22-ti2v-5b-q4',
      'wan21-t2v-14b-q4',
      'wan21-i2v-14b-480p-q4',
      'ltx23-distilled-22b-q3ks',
      'lingbot-dense-1.3b',
      'ltx23-dev-22b-q4',
    ]);
  });

  it('says in its name that LTX-2.3 Dev is the advanced, slow one', () => {
    const dev = VIDEO_MODEL_CATALOG.find((p) => p.id === 'ltx23-dev-22b-q4');
    expect(dev?.name).toBe('LTX-2.3 Dev 22B Q4 (advanced, slow: 720p, audio+video)');
  });
});

describe('C2: few-step LoRA data (Hugging Face API, 2026-11-17)', () => {
  // [model id, repo folder, file name, size label, bytes, sha256, steps, guidance]
  const PINS = [
    ['wan21-t2v-1.3b-q4', 'LoRAs/rCM', 'Wan_2_1_T2V_1_3B_480p_rCM_lora_average_rank_64_bf16.safetensors', '187 MB', 186_946_252, '1b6693d3bf6fd6cb0f504736f06c0b233122427b71b53ad38f01c921437ae8e9', 4, 1],
    ['wan21-t2v-1.3b-q8', 'LoRAs/rCM', 'Wan_2_1_T2V_1_3B_480p_rCM_lora_average_rank_64_bf16.safetensors', '187 MB', 186_946_252, '1b6693d3bf6fd6cb0f504736f06c0b233122427b71b53ad38f01c921437ae8e9', 4, 1],
    ['wan22-ti2v-5b-q4', 'FastWan', 'Wan2_2_5B_FastWanFullAttn_lora_rank_128_bf16.safetensors', '661 MB', 660_874_456, '79290493711b022e1c6e655d803715cd8a91a75cdb139856cad46f354e2f681c', 3, 1],
    ['wan21-t2v-14b-q4', 'Lightx2v', 'lightx2v_T2V_14B_cfg_step_distill_v2_lora_rank64_bf16.safetensors', '631 MB', 630_697_104, '37d49218544b9e0bfb8e831d1399f451fbc5068aff6474f42a90c928363c3573', 4, 1],
    ['wan21-i2v-14b-480p-q4', 'Lightx2v', 'lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors', '738 MB', 738_005_744, '85c4a61c30e0497aa44b91d93a893b624708461a56fe5485183b28fa07e2dfb3', 4, 1],
  ] as const;

  it.each(PINS)('%s: %s/%s', (id, folder, fileName, sizeLabel, sizeBytes, sha256, steps, cfgScale) => {
    expect(FEW_STEP_PLANS[id]).toEqual({
      lora: {
        kind: 'lora',
        fileNames: [fileName],
        sourceUrl: SOURCE_URL,
        // A5 / X54: the licence of the LoRA's origin (rCM, FastWan, LightX2V), not of the re-pack repo.
        licence: { id: 'apache-2.0', name: 'Apache-2.0', level: 'permissive', url: 'https://www.apache.org/licenses/LICENSE-2.0' },
        sizeLabel,
        downloadUrl: `${SOURCE_URL}/resolve/main/${folder}/${fileName}`,
        sizeBytes,
        sha256,
      },
      steps,
      cfgScale,
    });
  });

  it('has a plan for the five Wan models and for no other model', () => {
    const wanIds = VIDEO_MODEL_CATALOG.filter(
      (p) => p.meta.family === 'wan21' || p.meta.family === 'wan22',
    ).map((p) => p.id);
    expect(Object.keys(FEW_STEP_PLANS).sort()).toEqual([...wanIds].sort());
    expect(wanIds).toHaveLength(5);
  });

  it('names files a prompt tag can carry, with a full sha256', () => {
    for (const plan of Object.values(FEW_STEP_PLANS)) {
      expect(plan.lora.fileNames).toHaveLength(1);
      expect(plan.lora.fileNames[0]).toMatch(/^[A-Za-z0-9_.-]+\.safetensors$/);
      expect(plan.lora.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(plan.lora.strength).toBeUndefined(); // the engine default, 1.0
    }
  });
});

describe('C2: few-step defaults travel with the LoRA', () => {
  /** Steps and guidance of a model WITHOUT its LoRA (the values before C2). */
  const WITHOUT_LORA: Record<string, { steps: number; cfgScale: number }> = {
    'wan21-t2v-1.3b-q4': { steps: 20, cfgScale: 6 },
    'wan21-t2v-1.3b-q8': { steps: 20, cfgScale: 6 },
    'wan22-ti2v-5b-q4': { steps: 20, cfgScale: 5 },
    'wan21-t2v-14b-q4': { steps: 20, cfgScale: 6 },
    'wan21-i2v-14b-480p-q4': { steps: 20, cfgScale: 6 },
    'ltx23-distilled-22b-q3ks': { steps: 8, cfgScale: 1 },
    'lingbot-dense-1.3b': { steps: 20, cfgScale: 3 },
    'ltx23-dev-22b-q4': { steps: 20, cfgScale: 6 },
  };

  it.each(VIDEO_MODEL_CATALOG.map((p) => [p.id, p] as const))('%s', (id, p) => {
    const plan: FewStepPlan | undefined = FEW_STEP_PLANS[id];
    const loras = (p.meta.companions ?? []).filter((c) => c.kind === 'lora');
    const sampling = { steps: p.meta.defaults?.steps, cfgScale: p.meta.defaults?.cfgScale };

    if (loras.length > 0) {
      expect(loras).toEqual([plan?.lora]);
      expect(sampling).toEqual({ steps: plan?.steps, cfgScale: plan?.cfgScale });
    } else {
      expect(sampling).toEqual(WITHOUT_LORA[id]);
    }
  });
});

describe('C2: minimums', () => {
  // [minVramGB, minRamGB]. Wan rows: FIXLOG row 11 (bug V1 part 2).
  const MINIMUMS: Record<string, [number, number]> = {
    'wan21-t2v-1.3b-q4': [8, 16],
    'wan21-t2v-1.3b-q8': [10, 16],
    'wan22-ti2v-5b-q4': [12, 24],
    'wan21-t2v-14b-q4': [16, 32],
    'wan21-i2v-14b-480p-q4': [20, 32],
    'ltx23-distilled-22b-q3ks': [12, 40],
    'lingbot-dense-1.3b': [6, 16],
    'ltx23-dev-22b-q4': [16, 48],
  };

  it.each(VIDEO_MODEL_CATALOG.map((p) => [p.id, p] as const))('%s keeps its pinned minimums', (id, p) => {
    expect([p.requirements?.minVramGB, p.requirements?.minRamGB]).toEqual(MINIMUMS[id]);
  });

  // X37: where the memory plan stops fitting, at the Videos panel's default
  // clip (5 s). `runsFrom` = the smallest card of the list on which the plan
  // is not `over` (weights may sit in system memory); `noWeightOffloadFrom` =
  // the smallest card on which it fits with the weights on the GPU.
  const CARDS_GB = [4, 6, 8, 10, 12, 16, 20, 24] as const;
  const PANEL_DEFAULT_CLIP = {
    wan21: { width: 832, height: 480, frames: 81 },
    wan22: { width: 832, height: 480, frames: 121 },
  } as const;

  type Clip = { width: number; height: number; frames: number };

  function fitTable(
    clips: Record<'wan21' | 'wan22', Clip> = PANEL_DEFAULT_CLIP,
  ): Record<string, { runsFrom: number | null; noWeightOffloadFrom: number | null }> {
    const table: Record<string, { runsFrom: number | null; noWeightOffloadFrom: number | null }> = {};
    for (const p of VIDEO_MODEL_CATALOG) {
      const family = p.meta.family;
      if (family !== 'wan21' && family !== 'wan22') continue;
      const at = (vramGB: number) =>
        planVideoOffload({ family, modelSizeBytes: p.sizeBytes, ...clips[family] }, vramGB);
      table[p.id] = {
        runsFrom: CARDS_GB.find((gb) => at(gb)?.level !== 'over') ?? null,
        noWeightOffloadFrom:
          CARDS_GB.find((gb) => at(gb)?.level === 'fits' && at(gb)?.flags.offloadToCpu === false) ?? null,
      };
    }
    return table;
  }

  // Read 2026-11-17 on the planner as A3 left it (its constants are from the
  // old engine; the GPU re-test re-measures them). Below `runsFrom` the plan
  // is `over` even with every move of the ladder: the two 14B models on a
  // 12 GB card (the plan's tier for them), and the 1.3B Q4 on a 6 GB card.
  it('pins where each Wan model starts to fit by the estimate (X37)', () => {
    expect(fitTable()).toEqual({
      'wan21-t2v-1.3b-q4': { runsFrom: 8, noWeightOffloadFrom: 8 },
      'wan21-t2v-1.3b-q8': { runsFrom: 10, noWeightOffloadFrom: 10 },
      'wan22-ti2v-5b-q4': { runsFrom: 10, noWeightOffloadFrom: 12 },
      'wan21-t2v-14b-q4': { runsFrom: 16, noWeightOffloadFrom: 16 },
      'wan21-i2v-14b-480p-q4': { runsFrom: 20, noWeightOffloadFrom: 20 },
    });
  });

  // X52 (2026-11-17): the 5B's catalogue default went from 1280×704 to 832×480
  // (33 frames kept). The plan's answers did not move with the size. At the
  // catalogue clip an 8 GB card `fits` at both sizes (peak 6.1 of 7.3 GiB). At
  // the panel's 5 s clip the peak is the tiled decode, which follows the frame
  // count and not the size: 8.2 GiB with the weights in system memory, so the
  // estimate is `over` on 8 GB (7.3 usable) at 832×480 as at 1280×704. The
  // estimate knows nothing of the temporal tiling the runner sends since A3:
  // the GPU re-test measures the real peak.
  it('the 5B defaults to 832×480, and its fit row is the same at 1280×704 (X52)', () => {
    const p = VIDEO_MODEL_CATALOG.find((m) => m.id === 'wan22-ti2v-5b-q4');
    expect(p?.meta.defaults).toMatchObject({ width: 832, height: 480, frames: 33, fps: 24 });

    const atNativeSize = fitTable({ ...PANEL_DEFAULT_CLIP, wan22: { width: 1280, height: 704, frames: 121 } });
    expect(atNativeSize['wan22-ti2v-5b-q4']).toEqual({ runsFrom: 10, noWeightOffloadFrom: 12 });
    expect(fitTable()['wan22-ti2v-5b-q4']).toEqual(atNativeSize['wan22-ti2v-5b-q4']);

    const fiveSecondsOn8GB = planVideoOffload(
      { family: 'wan22', modelSizeBytes: p?.sizeBytes ?? 0, ...PANEL_DEFAULT_CLIP.wan22 },
      8,
    );
    expect(fiveSecondsOn8GB?.level).toBe('over');
    expect(fiveSecondsOn8GB?.flags.offloadToCpu).toBe(true);
  });

  it.each(Object.keys(MINIMUMS).filter((id) => id.startsWith('wan')))(
    '%s: minVramGB is the smallest listed card that needs no weight offload',
    (id) => {
      expect(fitTable()[id]?.noWeightOffloadFrom).toBe(MINIMUMS[id]?.[0]);
    },
  );
});
