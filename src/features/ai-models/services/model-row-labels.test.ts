import { describe, expect, it } from 'vitest';
import type { FitResult, FitRunPlan } from '@shared/model-library/fit';
import { fitBadgeView, incompleteFileRow, installedStatusLabel, missingCompanionRow } from './model-row-labels';

const RUN: FitRunPlan = {
  fullVramGB: 9.5,
  plannedVramGB: 7.2,
  fits: true,
  textEncoderOnCpu: false,
  vaeOnCpu: false,
  weightsInRam: false,
  tiledDecode: false,
};

function fit(over: Partial<FitResult> = {}): FitResult {
  return { level: 'ok', canOffload: true, reason: 'Fits in 8 GB VRAM.', neededVramGB: 5.5, ...over };
}

describe('fitBadgeView', () => {
  it('shows nothing without a fit or for an unknown level', () => {
    expect(fitBadgeView(undefined)).toBeNull();
    expect(fitBadgeView(fit({ level: 'unknown' }))).toBeNull();
  });

  it('keeps the label and tone of every level, with the reason as the tooltip', () => {
    expect(fitBadgeView(fit())).toEqual({ label: 'Fits', tone: 'success', title: 'Fits in 8 GB VRAM.' });
    expect(fitBadgeView(fit({ level: 'tight', reason: 'Close.' }))).toEqual({ label: 'Tight', tone: 'warn', title: 'Close.' });
    expect(fitBadgeView(fit({ level: 'low-ram' }))?.label).toBe('Low RAM');
    expect(fitBadgeView(fit({ level: 'offload' }))).toMatchObject({ label: 'CPU offload', tone: 'warn' });
    expect(fitBadgeView(fit({ level: 'wont-fit', canOffload: false }))).toMatchObject({ label: 'Too big', tone: 'error' });
  });

  it('says "May not fit" in the warning tone when the planned run is still over', () => {
    const view = fitBadgeView(fit({ level: 'offload', reason: 'Needs 9.5 GB.', run: { ...RUN, fits: false, weightsInRam: true } }));
    expect(view).toEqual({ label: 'May not fit', tone: 'warn', title: 'Needs 9.5 GB.' });
  });

  it('keeps the level label when the planned run fits', () => {
    expect(fitBadgeView(fit({ level: 'offload', run: { ...RUN, weightsInRam: true } }))?.label).toBe('CPU offload');
    expect(fitBadgeView(fit({ run: RUN }))?.label).toBe('Fits');
  });

  it('keeps "Too big" over "May not fit"', () => {
    const view = fitBadgeView(fit({ level: 'wont-fit', canOffload: false, run: { ...RUN, fits: false } }));
    expect(view).toMatchObject({ label: 'Too big', tone: 'error' });
  });

  it('adds the tiled decode to the tooltip of a model that fits', () => {
    expect(fitBadgeView(fit({ run: { ...RUN, tiledDecode: true } }))?.title).toBe('Fits in 8 GB VRAM. Decodes in tiles on this GPU.');
    expect(fitBadgeView(fit({ reason: 'Fits in 8 GB VRAM', run: { ...RUN, tiledDecode: true } }))?.title).toBe(
      'Fits in 8 GB VRAM. Decodes in tiles on this GPU.',
    );
    expect(fitBadgeView(fit({ reason: '', run: { ...RUN, tiledDecode: true } }))?.title).toBe('Decodes in tiles on this GPU.');
  });

  it('does not add the tiled decode on any other level', () => {
    const view = fitBadgeView(fit({ level: 'offload', reason: 'Offloads.', run: { ...RUN, tiledDecode: true } }));
    expect(view?.title).toBe('Offloads.');
  });
});

describe('missingCompanionRow', () => {
  const dirs = ['D:\\Models\\image\\loras\\wan'];

  it('writes LoRA for a missing LoRA and names its folder', () => {
    const row = missingCompanionRow({ kind: 'lora', expectedNames: ['wan-lightx2v-4step.safetensors'], searchedDirs: dirs });
    expect(row).toEqual({
      key: 'wan-lightx2v-4step.safetensors',
      label: 'LoRA',
      fileName: 'wan-lightx2v-4step.safetensors',
      folder: 'D:\\Models\\image\\loras\\wan',
    });
  });

  it('gives two missing LoRAs of one model two keys', () => {
    const a = missingCompanionRow({ kind: 'lora', expectedNames: ['high.safetensors'], searchedDirs: dirs });
    const b = missingCompanionRow({ kind: 'lora', expectedNames: ['low.safetensors'], searchedDirs: dirs });
    expect(a.key).not.toBe(b.key);
  });

  it('leaves every other kind as it reads today, without a folder', () => {
    const row = missingCompanionRow({ kind: 'vae', expectedNames: ['ae.safetensors', 'ae.sft'], searchedDirs: ['D:\\Models\\image'] });
    expect(row).toEqual({ key: 'ae.safetensors', label: 'vae', fileName: 'ae.safetensors', folder: undefined });
  });

  it('falls back to the kind when no file name is expected', () => {
    const row = missingCompanionRow({ kind: 'lora', expectedNames: [], searchedDirs: [] });
    expect(row).toEqual({ key: 'lora', label: 'LoRA', fileName: '', folder: undefined });
  });
});

describe('incompleteFileRow / installedStatusLabel (T84)', () => {
  it('names the cut-off file and how much of it is there', () => {
    const row = incompleteFileRow({ kind: 'tokenizer', fileName: 'tokenizer_qwen3.5.json', expectedBytes: 19_989_325, actualBytes: 1_000_000 });
    expect(row.label).toBe('tokenizer');
    expect(row.fileName).toBe('tokenizer_qwen3.5.json');
    expect(row.detail).toBe('1 MB of 20 MB. The download was cut short: download it again.');
  });

  it('says Incomplete, not Ready or "Needs N files", for a cut-off file', () => {
    expect(installedStatusLabel(false, 1, 0)).toBe('Incomplete');
    expect(installedStatusLabel(false, 0, 2)).toBe('Needs 2 files');
    expect(installedStatusLabel(true, 0, 0)).toBe('Ready');
  });
});
