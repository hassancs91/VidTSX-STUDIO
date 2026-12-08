// T127: Remotion reads a `same-as…` media src as a file path; the guard
// refuses the ones Remotion could not have made, on the real module.
import { describe, expect, it, vi } from 'vitest';
import { guardSameAsAssets, isForgedSameAs, remotionDownloadModule } from './remotion-same-as-guard';

describe('same-as guard', () => {
  it('tells forged same-as paths from Remotion-made ones', () => {
    expect(isForgedSameAs('same-as/../../Users/x/song.mp3')).toBe(true);
    expect(isForgedSameAs('same-as-a\..\b-1')).toBe(true);
    expect(isForgedSameAs('same-as-a..b-1')).toBe(true);
    expect(isForgedSameAs('same-as-audio-0.5139-12')).toBe(false);
    expect(isForgedSameAs('http://127.0.0.1:3100/bundles/x/a.mp3')).toBe(false);
  });

  it('guards the real Remotion module (fails if a Remotion bump moves downloadAsset)', async () => {
    const mod = remotionDownloadModule();
    expect(typeof mod.downloadAsset).toBe('function');
    guardSameAsAssets(mod);
    guardSameAsAssets(mod);
    await expect(mod.downloadAsset({ src: 'same-as/../../secret.mp3' } as never)).rejects.toThrow(/Refused a media path/);
    // A Remotion-made one still passes straight through, untouched.
    await expect(mod.downloadAsset({ src: 'same-as-audio-1-3' } as never)).resolves.toBe('same-as-audio-1-3');
  });

  it('installs once and calls through for ordinary srcs', async () => {
    const original = vi.fn(async (_args: { src: string }) => 'C:/tmp/a.mp3');
    const mod = { downloadAsset: original };
    guardSameAsAssets(mod);
    const guarded = mod.downloadAsset;
    guardSameAsAssets(mod);
    expect(mod.downloadAsset).toBe(guarded);
    await expect(mod.downloadAsset({ src: 'http://x/a.mp3' })).resolves.toBe('C:/tmp/a.mp3');
    expect(original).toHaveBeenCalledTimes(1);
  });
});
