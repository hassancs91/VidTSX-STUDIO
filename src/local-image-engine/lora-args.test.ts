import { describe, expect, it } from 'vitest';
import { loraNameOf, loraTag, planLoras, withLoraTags } from './lora-args';

describe('loraNameOf', () => {
  it('is the file name without its extension', () => {
    expect(loraNameOf('/models/loras/wan-4step.safetensors')).toBe('wan-4step');
    expect(loraNameOf('/models/loras/detail.v2.gguf')).toBe('detail.v2');
    expect(loraNameOf('detail.safetensors')).toBe('detail');
  });
});

describe('loraTag', () => {
  it('writes the name and the strength as <lora:name:strength>', () => {
    expect(loraTag({ name: 'detail', strength: 0.8 })).toBe('<lora:detail:0.8>');
    expect(loraTag({ name: 'x', strength: -0.5 })).toBe('<lora:x:-0.5>');
  });

  it('writes a whole number with one decimal, like the engine examples (1.0)', () => {
    expect(loraTag({ name: 'wan-4step', strength: 1 })).toBe('<lora:wan-4step:1.0>');
    expect(loraTag({ name: 'x', strength: 2 })).toBe('<lora:x:2.0>');
  });

  it('uses 1.0 when no strength, or no finite one, is given', () => {
    expect(loraTag({ name: 'x' })).toBe('<lora:x:1.0>');
    expect(loraTag({ name: 'x', strength: Number.NaN })).toBe('<lora:x:1.0>');
    expect(loraTag({ name: 'x', strength: Number.POSITIVE_INFINITY })).toBe('<lora:x:1.0>');
  });
});

describe('withLoraTags', () => {
  it('leaves the prompt alone when there is no LoRA', () => {
    expect(withLoraTags('a cat', [])).toBe('a cat');
  });

  it('appends one tag per LoRA after the prompt', () => {
    expect(withLoraTags('a cat', [{ name: 'a', strength: 0.8 }, { name: 'b' }])).toBe(
      'a cat <lora:a:0.8><lora:b:1.0>',
    );
  });

  it('gives only the tags for an empty prompt', () => {
    expect(withLoraTags('  ', [{ name: 'a', strength: 0.5 }])).toBe('<lora:a:0.5>');
  });
});

describe('planLoras', () => {
  it('is null when no LoRA is in play', () => {
    expect(planLoras(undefined)).toBeNull();
    expect(planLoras(undefined, {})).toBeNull();
    expect(planLoras({ dir: '/m/loras', uses: [] }, { loraMultiplier: 0.8 })).toBeNull();
  });

  it("uses the model's LoRA folder and its LoRAs", () => {
    const model = { dir: '/m/loras', uses: [{ name: 'wan-4step', strength: 1 }] };
    expect(planLoras(model)).toEqual({ dir: '/m/loras', uses: [{ name: 'wan-4step', strength: 1 }] });
  });

  it('does not change the list it was given', () => {
    const model = { dir: '/m/loras', uses: [{ name: 'wan-4step', strength: 1 }] };
    planLoras(model, { loraPath: '/m/loras/wan-4step.safetensors', loraMultiplier: 0.5 });
    expect(model.uses).toEqual([{ name: 'wan-4step', strength: 1 }]);
  });

  it('turns the LoRA file of a request into its folder and its name', () => {
    expect(planLoras(undefined, { loraPath: '/user/loras/detail.safetensors', loraMultiplier: 0.8 })).toEqual({
      dir: '/user/loras',
      uses: [{ name: 'detail', strength: 0.8 }],
    });
  });

  it('gives the LoRA of a request the strength 1 when none is named', () => {
    expect(planLoras(undefined, { loraPath: '/user/loras/detail.safetensors' })?.uses).toEqual([
      { name: 'detail', strength: 1 },
    ]);
  });

  it("adds a request LoRA that sits in the model's LoRA folder", () => {
    const model = { dir: '/m/loras', uses: [{ name: 'wan-4step', strength: 1 }] };
    expect(planLoras(model, { loraPath: '/m/loras/detail.safetensors', loraMultiplier: 0.6 })).toEqual({
      dir: '/m/loras',
      uses: [
        { name: 'wan-4step', strength: 1 },
        { name: 'detail', strength: 0.6 },
      ],
    });
  });

  it('lets a request change the strength of a model LoRA instead of listing it twice', () => {
    const model = { dir: '/m/loras', uses: [{ name: 'wan-4step', strength: 1 }] };
    expect(planLoras(model, { loraPath: '/m/loras/wan-4step.safetensors', loraMultiplier: 0.5 })?.uses).toEqual([
      { name: 'wan-4step', strength: 0.5 },
    ]);
    expect(planLoras(model, { loraPath: '/m/loras/wan-4step.safetensors' })?.uses).toEqual([
      { name: 'wan-4step', strength: 1 },
    ]);
  });

  it('refuses a request LoRA from another folder: the engine reads one folder', () => {
    const model = { dir: '/m/loras', uses: [{ name: 'wan-4step', strength: 1 }] };
    expect(() => planLoras(model, { loraPath: '/user/other/detail.safetensors' })).toThrow(/one folder/);
  });

  it('refuses a name that would break the prompt tag', () => {
    expect(() => planLoras({ dir: '/m/loras', uses: [{ name: 'a>b' }] })).toThrow(/prompt tag/);
    expect(() => planLoras({ dir: '/m/loras', uses: [{ name: 'a:b' }] })).toThrow(/prompt tag/);
    expect(() => planLoras({ dir: '/m/loras', uses: [{ name: '' }] })).toThrow(/prompt tag/);
  });
});
