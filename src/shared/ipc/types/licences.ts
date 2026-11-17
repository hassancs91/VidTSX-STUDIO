// Model licence acknowledgements IPC (release 2.0, L1 / L2). The renderer asks
// before a download whose licence needs acceptance (`licencesToAccept` in
// `@shared/model-library/licence`), then stores the accepted `ModelLicence.id`
// here. Main keeps the list with the app settings and is the guard on download.

/** licences:acks:get — the ids of the licences the user has accepted. */
export interface LicenceAcksGetResponse {
  success: boolean;
  acceptedIds: string[];
  error?: string;
}

/** licences:acks:add — store one accepted licence id (`ModelLicence.id`).
 *  Adding an id twice keeps one; an empty or non-string id is refused. */
export interface LicenceAcksAddRequest {
  licenceId: string;
}

/** Same shape as the get answer: the list after the add (on a refused add,
 *  the unchanged list with `success: false`). */
export type LicenceAcksAddResponse = LicenceAcksGetResponse;
