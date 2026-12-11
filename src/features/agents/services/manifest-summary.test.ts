import { describe, it, expect } from 'vitest';
import type { AgentManifest, AgentSignatureStatus, InstalledAgent } from '@shared/types/agents';
import { capabilitiesFor, needLabel, needsCardLines, publisherLabel, trustTagFor, unmetNeedsSentence } from './manifest-summary';

function manifest(overrides: Partial<AgentManifest> = {}): AgentManifest {
  return {
    formatVersion: 1,
    id: 'vidtsx/motion-post',
    name: 'Motion Post',
    version: '1.0.0',
    description: 'Brief → animated social post.',
    author: { name: 'VidTSX' },
    minAppVersion: '1.1.0',
    prompt: 'AGENT.md',
    tools: [],
    files: [],
    ...overrides,
  };
}

function installed(
  origin: InstalledAgent['origin'],
  signature: AgentSignatureStatus,
): InstalledAgent {
  return { manifest: manifest(), origin, dir: 'C:/x', signature };
}

describe('trustTagFor', () => {
  it('lets a built-in outrank its signature status', () => {
    // Built-ins ship inside the signed installer and carry no signature.json,
    // so they read as `unsigned` on disk (Stage 2 outcome). Labelling a shipped
    // agent "Unverified. Use at your own risk" would be alarming and wrong.
    const tag = trustTagFor(installed('builtin', 'unsigned'));
    expect(tag.label).toBe('Built-in');
    expect(tag.tone).toBe('accent');
    expect(tag.notice).toBeUndefined();
  });

  it('names a known publisher', () => {
    expect(trustTagFor(installed('user', 'verified')).label).toBe('Verified by VidTSX');
  });

  it('warns, but installs, for a valid signature from an unknown key', () => {
    // publishers.ts ships EMPTY until a VidTSX key exists, so this is what
    // every signed package reads as today.
    const tag = trustTagFor(installed('user', 'signed-unknown'));
    expect(tag.label).toBe('Signed, unverified publisher');
    expect(tag.tone).toBe('warning');
    expect(tag.notice).toContain('has not reviewed');
  });

  it('warns for an unsigned user package', () => {
    const tag = trustTagFor(installed('user', 'unsigned'));
    expect(tag.label).toBe('Unverified. Use at your own risk');
    expect(tag.notice).toContain('your providers and credits');
  });
});

describe('publisherLabel', () => {
  it('names who published a copy, built-in first', () => {
    expect(publisherLabel(installed('builtin', 'unsigned'))).toBe('built into VidTSX');
    expect(publisherLabel(installed('user', 'verified'))).toBe('verified by VidTSX');
    expect(publisherLabel(installed('user', 'unsigned'))).toBe('unsigned');
    expect(publisherLabel({ ...installed('user', 'signed-unknown'), keyId: 'acme-1' })).toBe(
      'signed by an unverified publisher (key "acme-1")',
    );
  });
});

describe('capabilitiesFor', () => {
  it('says so in plain words, one line per capability', () => {
    const capabilities = capabilitiesFor(
      manifest({
        tools: ['write_document', 'generate_composition', 'render_composition', 'ask_user'],
        sdkTools: ['WebSearch'],
        workspace: { sdkFileTools: true },
      }),
    );
    expect(capabilities.map((c) => c.id)).toEqual([
      'web',
      'documents',
      'compositions',
      'render',
      'ask',
      'files',
    ]);
    expect(capabilities[0].label).toBe('Browses the web');
  });

  it('names the provider a tool needs', () => {
    const labels = capabilitiesFor(manifest({ tools: ['generate_image', 'generate_video'] })).map(
      (c) => c.label,
    );
    expect(labels).toEqual([
      'Generates images with your image provider',
      'Generates video with your video provider',
    ]);
  });

  it('is empty for a chat-only agent', () => {
    expect(capabilitiesFor(manifest())).toEqual([]);
  });
});

describe('unmetNeedsSentence (RFA-2)', () => {
  it('is null when nothing is needed or everything is set up', () => {
    expect(unmetNeedsSentence(undefined)).toBeNull();
    expect(unmetNeedsSentence([])).toBeNull();
    expect(unmetNeedsSentence([{ need: 'image-provider', met: true }])).toBeNull();
  });

  it('names one missing provider with its article', () => {
    expect(
      unmetNeedsSentence([
        { need: 'image-provider', met: false },
        { need: 'video-provider', met: true },
      ]),
    ).toBe('Needs an image provider. Add one in AI → Providers.');
  });

  it('joins several missing providers', () => {
    expect(
      unmetNeedsSentence([
        { need: 'video-provider', met: false },
        { need: 'image-provider', met: false },
        { need: 'audio-provider', met: false },
      ]),
    ).toBe('Needs a video provider, an image provider and an audio provider. Add them in AI → Providers.');
  });

  it('labels every need in plain words', () => {
    expect(needLabel('agent-provider')).toBe('AI provider that can run tools');
  });
});

describe('needsCardLines (RFA-2)', () => {
  it('is null when the agent needs nothing', () => {
    expect(needsCardLines([])).toBeNull();
  });

  it('lists every need and, on a second line, the missing ones', () => {
    expect(
      needsCardLines([
        { need: 'image-provider', met: true },
        { need: 'video-provider', met: false },
        { need: 'audio-provider', met: false },
      ]),
    ).toEqual({ needs: 'Needs image, video, audio providers', missing: 'Not set up: video, audio' });
  });

  it('has no missing line when all are set up', () => {
    expect(needsCardLines([{ need: 'image-provider', met: true }])).toEqual({
      needs: 'Needs image provider',
      missing: null,
    });
  });
});
