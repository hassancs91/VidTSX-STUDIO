import { ipcRenderer } from 'electron';
import { IPC } from '../../shared/ipc/channels';
import type {
  LicenceAcksAddRequest,
  LicenceAcksAddResponse,
  LicenceAcksGetResponse,
} from '../../shared/ipc/types';

export const licencesApi = {
  // ─── Model licence acknowledgements (release 2.0, L1 / L2) ───
  licenceAcksGet: (): Promise<LicenceAcksGetResponse> => ipcRenderer.invoke(IPC.LICENCE_ACKS_GET),
  licenceAcksAdd: (data: LicenceAcksAddRequest): Promise<LicenceAcksAddResponse> =>
    ipcRenderer.invoke(IPC.LICENCE_ACKS_ADD, data),
};
