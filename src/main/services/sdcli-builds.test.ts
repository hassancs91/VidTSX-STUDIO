import { describe, expect, it } from 'vitest';
import {
  SDCLI_BUILDS,
  SDCLI_RELEASE_TAG,
  chooseSdCliBuild,
  parseSdCliMarker,
  sdCliBuildDownloadBytes,
  sdCliEngineState,
  serializeSdCliMarker,
} from './sdcli-builds';

const NVIDIA = { name: 'NVIDIA GeForce RTX 3060', driverVersion: '592.82', vramTotalMB: 12288 };

describe('SDCLI_BUILDS', () => {
  it('pins master-1106-532d2c1', () => {
    expect(SDCLI_RELEASE_TAG).toBe('master-1106-532d2c1');
  });

  it('carries the sizes and digests GitHub reports for the three Windows zips', () => {
    const rows = Object.values(SDCLI_BUILDS).flatMap((b) => b.assets.map((a) => [b.id, a.fileName, a.sizeBytes, a.sha256]));
    expect(rows).toEqual([
      ['cuda12', 'sd-master-532d2c1-bin-win-cuda12-x64.zip', 412365497, 'b087219145a382cc1b1e826318289e1f672b9bb6965977734ef0deb85fe2d03a'],
      ['cuda12', 'cudart-sd-bin-win-cu12-x64.zip', 563452046, 'fe20366827d357c00797eebb58244dddab7fd9a348d70090c3871004c320f38d'],
      ['vulkan', 'sd-master-532d2c1-bin-win-vulkan-x64.zip', 30312081, '3e66222c87ca27074e1fd8ce79706eef17a8aaf39949906aa1bee7e060f22ecc'],
    ]);
  });

  it('builds every URL from the pinned tag and the file name', () => {
    for (const build of Object.values(SDCLI_BUILDS)) {
      for (const a of build.assets) {
        expect(a.url).toBe(`https://github.com/leejet/stable-diffusion.cpp/releases/download/${SDCLI_RELEASE_TAG}/${a.fileName}`);
        expect(a.sha256).toMatch(/^[0-9a-f]{64}$/);
      }
    }
  });

  it('gives the two CUDA downloads different task ids, engine zip first', () => {
    expect(SDCLI_BUILDS.cuda12.assets.map((a) => a.downloadId)).toEqual(['sdcli-binary', 'sdcli-runtime']);
    expect(SDCLI_BUILDS.vulkan.assets.map((a) => a.downloadId)).toEqual(['sdcli-binary']);
  });

  it('adds up what one build downloads', () => {
    expect(sdCliBuildDownloadBytes('vulkan')).toBe(30312081);
    expect(sdCliBuildDownloadBytes('cuda12')).toBe(412365497 + 563452046);
  });
});

describe('chooseSdCliBuild', () => {
  it('takes the CUDA build for an NVIDIA card', () => {
    expect(chooseSdCliBuild(NVIDIA).build).toBe('cuda12');
  });

  it('takes the Vulkan build when nvidia-smi found nothing', () => {
    expect(chooseSdCliBuild(null).build).toBe('vulkan');
    expect(chooseSdCliBuild({ name: null, driverVersion: null, vramTotalMB: null }).build).toBe('vulkan');
  });

  it('lets a choice made by hand win in both directions', () => {
    expect(chooseSdCliBuild(NVIDIA, 'vulkan').build).toBe('vulkan');
    expect(chooseSdCliBuild(null, 'cuda12').build).toBe('cuda12');
    expect(chooseSdCliBuild(NVIDIA, null).build).toBe('cuda12');
  });

  it('always says why', () => {
    expect(chooseSdCliBuild(NVIDIA).reason).toContain('NVIDIA GeForce RTX 3060');
    expect(chooseSdCliBuild(null).reason).toContain('Vulkan');
    expect(chooseSdCliBuild(NVIDIA, 'vulkan').reason).toContain('by hand');
  });
});

describe('install marker', () => {
  it('round-trips', () => {
    expect(parseSdCliMarker(serializeSdCliMarker('cuda12'))).toEqual({ releaseTag: SDCLI_RELEASE_TAG, build: 'cuda12' });
  });

  it('reads a missing, broken or foreign file as no marker', () => {
    expect(parseSdCliMarker(null)).toBeNull();
    expect(parseSdCliMarker('')).toBeNull();
    expect(parseSdCliMarker('{not json')).toBeNull();
    expect(parseSdCliMarker('"master-1106-532d2c1"')).toBeNull();
    expect(parseSdCliMarker('{"releaseTag":"master-1106-532d2c1","build":"rocm"}')).toBeNull();
    expect(parseSdCliMarker('{"build":"vulkan"}')).toBeNull();
  });
});

describe('sdCliEngineState', () => {
  it('is missing without the exe, whatever the marker says', () => {
    expect(sdCliEngineState(false, null)).toBe('missing');
    expect(sdCliEngineState(false, { releaseTag: SDCLI_RELEASE_TAG, build: 'vulkan' })).toBe('missing');
  });

  it('is outdated for an install with no marker (master-778) or another tag', () => {
    expect(sdCliEngineState(true, null)).toBe('outdated');
    expect(sdCliEngineState(true, { releaseTag: 'master-778-c00a9e9', build: 'vulkan' })).toBe('outdated');
  });

  it('is current for the pinned tag, either build', () => {
    expect(sdCliEngineState(true, { releaseTag: SDCLI_RELEASE_TAG, build: 'vulkan' })).toBe('current');
    expect(sdCliEngineState(true, { releaseTag: SDCLI_RELEASE_TAG, build: 'cuda12' })).toBe('current');
  });
});
