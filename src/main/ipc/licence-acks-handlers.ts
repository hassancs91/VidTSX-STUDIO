// Licence acknowledgements IPC (release 2.0, L1 / L2): read the accepted
// licence ids, add one. Both answer the list, so the renderer never has to
// read again after an add.
import type { IpcMainInvokeEvent } from 'electron';
import type {
  LicenceAcksAddRequest,
  LicenceAcksAddResponse,
  LicenceAcksGetResponse,
} from '@shared/ipc/types';
import { addAcceptedLicenceId, getAcceptedLicenceIds } from '../services/licence-acks';

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

async function storedIdsOrEmpty(): Promise<string[]> {
  try {
    return await getAcceptedLicenceIds();
  } catch {
    return [];
  }
}

export async function handleLicenceAcksGet(): Promise<LicenceAcksGetResponse> {
  try {
    return { success: true, acceptedIds: await getAcceptedLicenceIds() };
  } catch (err) {
    return {
      success: false,
      acceptedIds: [],
      error: errorMessage(err, 'Failed to read the licence acknowledgements'),
    };
  }
}

export async function handleLicenceAcksAdd(
  _event: IpcMainInvokeEvent,
  data: LicenceAcksAddRequest,
): Promise<LicenceAcksAddResponse> {
  try {
    // The service refuses an empty or non-string id (it takes `unknown`: what
    // arrives over IPC is not trusted to match the type).
    const request: Partial<LicenceAcksAddRequest> | undefined = data;
    return { success: true, acceptedIds: await addAcceptedLicenceId(request?.licenceId) };
  } catch (err) {
    return {
      success: false,
      acceptedIds: await storedIdsOrEmpty(),
      error: errorMessage(err, 'Failed to store the licence acknowledgement'),
    };
  }
}
