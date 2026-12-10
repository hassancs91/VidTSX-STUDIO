// Local LLM download × the licence guard (release 2.0, L2): the download of a
// catalogue model stops before any folder or network work when its licence was
// not accepted, and goes on once it was.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  mkdir: vi.fn(),
  enqueueDownload: vi.fn(),
  getAcceptedLicenceIds: vi.fn(),
}));

vi.mock('electron', () => ({ app: { getPath: () => 'X:/userData' } }));
vi.mock('fs/promises', () => ({ default: { mkdir: h.mkdir } }));
vi.mock('./download-manager', () => ({ enqueueDownload: h.enqueueDownload }));
vi.mock('./licence-acks', () => ({ getAcceptedLicenceIds: h.getAcceptedLicenceIds }));

import { LICENCES } from '@shared/model-library/licences';
import { downloadLlmModel } from './llm-local-models';

function refusal(name: string): string {
  return `Accept the licence "${name}" before downloading this model.`;
}

beforeEach(() => {
  vi.clearAllMocks();
  h.getAcceptedLicenceIds.mockResolvedValue([]);
  h.enqueueDownload.mockResolvedValue(undefined);
  h.mkdir.mockResolvedValue(undefined);
});

describe('downloadLlmModel — licence guard', () => {
  it('refuses a non-commercial model whose licence was not accepted and starts nothing', async () => {
    await expect(downloadLlmModel('qwen2.5-3b-q4km')).rejects.toThrow(refusal(LICENCES.qwenResearch.name));
    expect(h.mkdir).not.toHaveBeenCalled();
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('refuses a model under a conditional licence the same way', async () => {
    await expect(downloadLlmModel('llama-3.2-1b-q8')).rejects.toThrow(refusal(LICENCES.llama32Community.name));
    await expect(downloadLlmModel('gemma-3-4b-q4km')).rejects.toThrow(refusal(LICENCES.gemma.name));
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('an acceptance of another licence does not open the download', async () => {
    h.getAcceptedLicenceIds.mockResolvedValue([LICENCES.llama31Community.id]);
    await expect(downloadLlmModel('llama-3.2-1b-q8')).rejects.toThrow(refusal(LICENCES.llama32Community.name));
    expect(h.enqueueDownload).not.toHaveBeenCalled();
  });

  it('goes on once the licence id is stored', async () => {
    h.getAcceptedLicenceIds.mockResolvedValue([LICENCES.qwenResearch.id]);
    const finalPath = await downloadLlmModel('qwen2.5-3b-q4km');
    expect(finalPath.endsWith('qwen2.5-3b-instruct-q4_k_m.gguf')).toBe(true);
    expect(h.enqueueDownload).toHaveBeenCalledTimes(1);
    expect(h.enqueueDownload.mock.calls[0][0]).toMatchObject({ id: 'llm-model-qwen2.5-3b-q4km' });
  });

  it('downloads a permissive model without reading the stored acceptances', async () => {
    await downloadLlmModel('qwen2.5-7b-q4km');
    expect(h.getAcceptedLicenceIds).not.toHaveBeenCalled();
    expect(h.enqueueDownload).toHaveBeenCalledTimes(1);
  });

  it('still names an unknown model before anything else', async () => {
    await expect(downloadLlmModel('nope')).rejects.toThrow('Unknown LLM model: nope');
    expect(h.getAcceptedLicenceIds).not.toHaveBeenCalled();
  });
});
