// Licence acknowledgements IPC (release 2.0, L1): the two handlers answer the
// stored list, and a storage failure or a refused id comes back as a typed
// error, never as a thrown one.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getAcceptedLicenceIds: vi.fn(),
  addAcceptedLicenceId: vi.fn(),
}));

vi.mock('../services/licence-acks', () => ({
  getAcceptedLicenceIds: mocks.getAcceptedLicenceIds,
  addAcceptedLicenceId: mocks.addAcceptedLicenceId,
}));

import { IPC } from '@shared/ipc/channels';
import type { LicenceAcksAddRequest } from '@shared/ipc/types';
import { handleLicenceAcksAdd, handleLicenceAcksGet } from './licence-acks-handlers';

const event = {} as Parameters<typeof handleLicenceAcksAdd>[0];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getAcceptedLicenceIds.mockResolvedValue([]);
});

describe('licence acknowledgement channels', () => {
  it('have the names lane B was given', () => {
    expect(IPC.LICENCE_ACKS_GET).toBe('licences:acks:get');
    expect(IPC.LICENCE_ACKS_ADD).toBe('licences:acks:add');
  });
});

describe('handleLicenceAcksGet', () => {
  it('answers the stored list', async () => {
    mocks.getAcceptedLicenceIds.mockResolvedValue(['gemma', 'openrail++']);
    expect(await handleLicenceAcksGet()).toEqual({ success: true, acceptedIds: ['gemma', 'openrail++'] });
  });

  it('answers a typed error when the settings store cannot be read', async () => {
    mocks.getAcceptedLicenceIds.mockRejectedValue(new Error('disk is gone'));
    expect(await handleLicenceAcksGet()).toEqual({ success: false, acceptedIds: [], error: 'disk is gone' });
  });
});

describe('handleLicenceAcksAdd', () => {
  it('stores the id and answers the list after the add', async () => {
    mocks.addAcceptedLicenceId.mockResolvedValue(['gemma', 'openrail++']);
    expect(await handleLicenceAcksAdd(event, { licenceId: 'openrail++' })).toEqual({
      success: true,
      acceptedIds: ['gemma', 'openrail++'],
    });
    expect(mocks.addAcceptedLicenceId).toHaveBeenCalledWith('openrail++');
  });

  it('answers a typed error and the unchanged list when the id is refused', async () => {
    mocks.getAcceptedLicenceIds.mockResolvedValue(['gemma']);
    mocks.addAcceptedLicenceId.mockRejectedValue(new Error('A licence id is required.'));
    expect(await handleLicenceAcksAdd(event, { licenceId: '' })).toEqual({
      success: false,
      acceptedIds: ['gemma'],
      error: 'A licence id is required.',
    });
  });

  it('does not throw on a call with no request body', async () => {
    mocks.addAcceptedLicenceId.mockRejectedValue(new Error('A licence id is required.'));
    const answer = await handleLicenceAcksAdd(event, undefined as unknown as LicenceAcksAddRequest);
    expect(answer.success).toBe(false);
    expect(answer.error).toBe('A licence id is required.');
    expect(mocks.addAcceptedLicenceId).toHaveBeenCalledWith(undefined);
  });

  it('still answers when the list cannot be read after a failed add', async () => {
    mocks.addAcceptedLicenceId.mockRejectedValue('not an Error');
    mocks.getAcceptedLicenceIds.mockRejectedValue(new Error('disk is gone'));
    expect(await handleLicenceAcksAdd(event, { licenceId: 'gemma' })).toEqual({
      success: false,
      acceptedIds: [],
      error: 'Failed to store the licence acknowledgement',
    });
  });
});
