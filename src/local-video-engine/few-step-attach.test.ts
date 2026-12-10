/**
 * C2, the attach: each of the five Wan entries lists its few-step LoRA and
 * carries the plan's steps and guidance. `model-registry-c2.test.ts` checks
 * that the two travel together; this file pins that they are there, and that
 * the shared constants were not touched to get them there.
 */
import { describe, expect, it } from 'vitest';
import { FEW_STEP_PLANS, fewStepDefaults, withFewStepLora } from './few-step-loras';
import {
  VIDEO_MODEL_CATALOG,
  WAN21_COMPANIONS,
  WAN21_I2V_COMPANIONS,
  WAN22_5B_COMPANIONS,
} from './model-registry';

function entry(id: string) {
  const found = VIDEO_MODEL_CATALOG.find((p) => p.id === id);
  if (!found) throw new Error(`catalogue has no ${id}`);
  return found;
}

const ATTACHED: Array<[id: string, steps: number, cfgScale: number, sizeLabel: string]> = [
  ['wan21-t2v-1.3b-q4', 4, 1, '866 MB (+3.3 GB shared companions)'],
  ['wan21-t2v-1.3b-q8', 4, 1, '1.5 GB (+3.3 GB shared companions)'],
  ['wan22-ti2v-5b-q4', 3, 1, '3.0 GB (+4.9 GB shared companions)'],
  ['wan21-t2v-14b-q4', 4, 1, '9.0 GB (+3.7 GB shared companions)'],
  ['wan21-i2v-14b-480p-q4', 4, 1, '10.2 GB (+5.1 GB shared companions)'],
];

describe('few-step values on the Wan entries (C2)', () => {
  it.each(ATTACHED)('%s: its LoRA is listed (last), %i steps, guidance %i', (id, steps, cfgScale, sizeLabel) => {
    const { meta, sizeLabel: label } = entry(id);
    const companions = meta.companions ?? [];
    expect(companions.filter((c) => c.kind === 'lora')).toEqual([FEW_STEP_PLANS[id].lora]);
    expect(companions[companions.length - 1]).toBe(FEW_STEP_PLANS[id].lora);
    expect(meta.defaults.steps).toBe(steps);
    expect(meta.defaults.cfgScale).toBe(cfgScale);
    expect(label).toBe(sizeLabel);
  });

  it('covers exactly the models that have a plan', () => {
    expect(ATTACHED.map(([id]) => id).sort()).toEqual(Object.keys(FEW_STEP_PLANS).sort());
    const withLora = VIDEO_MODEL_CATALOG.filter((p) => (p.meta.companions ?? []).some((c) => c.kind === 'lora'));
    expect(withLora.map((p) => p.id).sort()).toEqual(Object.keys(FEW_STEP_PLANS).sort());
  });

  it('keeps the encoder and the VAE of each entry in front of the LoRA', () => {
    expect(entry('wan21-t2v-1.3b-q4').meta.companions?.slice(0, -1)).toEqual(WAN21_COMPANIONS);
    expect(entry('wan21-t2v-1.3b-q8').meta.companions?.slice(0, -1)).toEqual(WAN21_COMPANIONS);
    expect(entry('wan22-ti2v-5b-q4').meta.companions?.slice(0, -1)).toEqual(WAN22_5B_COMPANIONS);
    expect(entry('wan21-t2v-14b-q4').meta.companions?.slice(0, -1)).toEqual(WAN21_COMPANIONS);
    expect(entry('wan21-i2v-14b-480p-q4').meta.companions?.slice(0, -1)).toEqual(WAN21_I2V_COMPANIONS);
  });

  it('never puts a LoRA into the shared companion arrays', () => {
    for (const shared of [WAN21_COMPANIONS, WAN21_I2V_COMPANIONS, WAN22_5B_COMPANIONS]) {
      expect(shared.some((c) => c.kind === 'lora')).toBe(false);
    }
    expect(WAN21_COMPANIONS).toHaveLength(2);
    expect(WAN22_5B_COMPANIONS).toHaveLength(2);
    expect(WAN21_I2V_COMPANIONS).toHaveLength(3);
  });

  it('gives every entry its own defaults object and its own companions array', () => {
    const wan = ATTACHED.map(([id]) => entry(id).meta);
    expect(new Set(wan.map((m) => m.defaults)).size).toBe(wan.length);
    expect(new Set(wan.map((m) => m.companions)).size).toBe(wan.length);
  });

  it('moves only steps and guidance (size, frames, fps and sampler of the Wan 2.1 entries stay)', () => {
    for (const id of ['wan21-t2v-1.3b-q4', 'wan21-t2v-1.3b-q8', 'wan21-t2v-14b-q4', 'wan21-i2v-14b-480p-q4']) {
      expect(entry(id).meta.defaults).toEqual({
        width: 832,
        height: 480,
        frames: 33,
        fps: 16,
        steps: 4,
        cfgScale: 1,
        sampler: 'euler',
      });
    }
  });

  it('refuses an id that has no plan', () => {
    const base = entry('wan21-t2v-1.3b-q4').meta.defaults;
    expect(() => fewStepDefaults('ltx23-dev-22b-q4', base)).toThrow(/No few-step plan/);
    expect(() => withFewStepLora('ltx23-dev-22b-q4', [])).toThrow(/No few-step plan/);
  });

  it('builds new values without changing its inputs', () => {
    const base = { width: 832, height: 480, frames: 33, fps: 16, steps: 20, cfgScale: 6, sampler: 'euler' };
    const out = fewStepDefaults('wan21-t2v-1.3b-q4', base);
    expect(out).not.toBe(base);
    expect(base.steps).toBe(20);
    expect(base.cfgScale).toBe(6);

    const list = [...WAN21_COMPANIONS];
    const withLora = withFewStepLora('wan21-t2v-1.3b-q4', list);
    expect(withLora).not.toBe(list);
    expect(list).toHaveLength(2);
    expect(withLora).toHaveLength(3);
  });
});
