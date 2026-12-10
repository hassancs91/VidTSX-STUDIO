import { describe, expect, it } from 'vitest';
import { licenceProblems } from '@shared/model-library/licence';
import { ANALYSIS_MODELS } from './model-manifest';

describe('analysis models: licence coverage (L1)', () => {
  it('every entry has a complete licence', () => {
    expect(ANALYSIS_MODELS.flatMap((m) => licenceProblems({ id: m.id, licence: m.licence }))).toEqual([]);
  });

  it('every entry is permissive: nothing to accept before the first-use download', () => {
    expect(ANALYSIS_MODELS.filter((m) => m.licence.level !== 'permissive').map((m) => m.id)).toEqual([]);
  });

  it('each entry carries the licence its source states (pin: update it with the manifest)', () => {
    expect(ANALYSIS_MODELS.map((m) => [m.id, m.licence.id, m.licence.url])).toEqual([
      ['yunet', 'mit', 'https://github.com/opencv/opencv_zoo/blob/main/models/face_detection_yunet/LICENSE'],
      ['face-mesh', 'apache-2.0', 'https://www.apache.org/licenses/LICENSE-2.0'],
      ['modnet', 'apache-2.0', 'https://www.apache.org/licenses/LICENSE-2.0'],
    ]);
  });

  it('the licence string and the shared licence agree', () => {
    for (const m of ANALYSIS_MODELS) expect(m.license).toContain(m.licence.name);
  });
});
