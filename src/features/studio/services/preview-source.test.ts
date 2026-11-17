import { describe, expect, it } from 'vitest';
import { previewSourceOf } from './preview-source';

type Asset = Parameters<typeof previewSourceOf>[0];
const asset = (path: string, hasAlpha: boolean | undefined, proxyReady: boolean): Asset => ({
  path,
  probe: { duration: 4, hasAudio: false, ...(hasAlpha !== undefined ? { hasAlpha } : {}) },
  ...(proxyReady ? { proxy: { path: 'proxies/x.mp4', status: 'ready' as const } } : {}),
});

describe('previewSourceOf (X128)', () => {
  it('a transparent WebM plays from its original, with a ready proxy or without', () => {
    expect(previewSourceOf(asset('C:/m/overlay.webm', true, true))).toBe('original');
    expect(previewSourceOf(asset('C:/m/Overlay.WEBM', true, true))).toBe('original');
    expect(previewSourceOf(asset('C:/m/overlay.webm', true, false))).toBe('original');
  });

  it('an asset without the flag keeps the rule it had: the proxy once it is ready, else the original', () => {
    for (const flag of [undefined, false]) {
      expect(previewSourceOf(asset('C:/m/cam.mp4', flag, true))).toBe('proxy');
      expect(previewSourceOf(asset('C:/m/cam.webm', flag, true))).toBe('proxy');
      expect(previewSourceOf(asset('C:/m/cam.mp4', flag, false))).toBe('original');
    }
  });

  it('a transparent file Chromium cannot play (a ProRes .mov) keeps its proxy', () => {
    expect(previewSourceOf(asset('C:/m/title.mov', true, true))).toBe('proxy');
    expect(previewSourceOf(asset('C:/m/title.mov', true, false))).toBe('original');
  });
});
