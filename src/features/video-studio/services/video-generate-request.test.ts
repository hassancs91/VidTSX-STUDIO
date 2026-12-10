import { describe, expect, it } from 'vitest';
import type { VideoGenerationSettings, VideoPanelMode } from '../types';
import { toVideoGenerateRequest } from './video-generate-request';

const base: VideoGenerationSettings = {
  mode: 'generate',
  providerId: 'local',
  model: 'wan21-t2v-1.3b-q4',
  prompt: 'a paper boat on a pond',
  durationSeconds: 5,
  aspectRatio: '16:9',
  generateAudio: false,
};

/** Everything the panel can hold at once, whatever the mode. */
const everything: VideoGenerationSettings = {
  ...base,
  resolution: '720p',
  firstFrame: 'FIRST',
  lastFrame: 'LAST',
  referenceImages: ['IMG'],
  referenceVideoPaths: ['C:\\clips\\a.mp4'],
  referenceAudioPaths: ['C:\\clips\\a.wav'],
};

/** Every field the Videos screen may send. Sampling steps and guidance are not among them. */
const SENT_KEYS = [
  'prompt',
  'model',
  'providerId',
  'durationSeconds',
  'aspectRatio',
  'generateAudio',
  'folderId',
  'featureSource',
  'resolution',
  'firstFrame',
  'lastFrame',
  'references',
];

const MODES: VideoPanelMode[] = ['generate', 'frames', 'reference'];

describe('toVideoGenerateRequest', () => {
  it('sends the panel settings, the folder and the feature name', () => {
    expect(toVideoGenerateRequest(base, 'folder-1')).toEqual({
      prompt: 'a paper boat on a pond',
      model: 'wan21-t2v-1.3b-q4',
      providerId: 'local',
      durationSeconds: 5,
      aspectRatio: '16:9',
      generateAudio: false,
      folderId: 'folder-1',
      featureSource: 'video-studio',
    });
  });

  it('sends "no folder" as null', () => {
    expect(toVideoGenerateRequest(base, null).folderId).toBeNull();
  });

  it('sends the resolution only when one is chosen', () => {
    expect(toVideoGenerateRequest(base, null)).not.toHaveProperty('resolution');
    expect(toVideoGenerateRequest({ ...base, resolution: '720p' }, null).resolution).toBe('720p');
  });

  it('sends frames in frames mode only, and no references with them', () => {
    const frames = toVideoGenerateRequest({ ...everything, mode: 'frames' }, null);
    expect(frames.firstFrame).toBe('FIRST');
    expect(frames.lastFrame).toBe('LAST');
    expect(frames).not.toHaveProperty('references');

    const plain = toVideoGenerateRequest({ ...everything, mode: 'generate' }, null);
    expect(plain).not.toHaveProperty('firstFrame');
    expect(plain).not.toHaveProperty('lastFrame');
    expect(plain).not.toHaveProperty('references');
  });

  it('sends only the reference kinds that have files, in reference mode only', () => {
    const request = toVideoGenerateRequest(
      { ...everything, mode: 'reference', referenceAudioPaths: [] },
      null,
    );
    expect(request.references).toEqual({
      images: [{ kind: 'base64', value: 'IMG' }],
      videos: [{ kind: 'path', value: 'C:\\clips\\a.mp4' }],
    });
    expect(request).not.toHaveProperty('firstFrame');
    expect(request).not.toHaveProperty('lastFrame');
  });

  // The pin of B5 part 3: the panel has no control for sampling steps or
  // guidance, and nothing between it and the runner fills them, so a local
  // model runs on its catalogue defaults (the few-step values). A steps or
  // guidance field added here must come with the rule for "the user changed it".
  it.each(MODES)('names no sampling steps and no guidance in %s mode', (mode) => {
    const request = toVideoGenerateRequest({ ...everything, mode }, 'folder-1');
    const keys = Object.keys(request);
    expect(keys.filter((key) => !SENT_KEYS.includes(key))).toEqual([]);
    expect(keys.filter((key) => /step|cfg|guidance/i.test(key))).toEqual([]);
  });
});
