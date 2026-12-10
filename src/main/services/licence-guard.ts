// The licence guard of the model downloads (release 2.0, L2 / X73). The UI asks
// before a download (the one click on a conditional licence, the dialog on a
// non-commercial one) and stores the accepted id; main is the guard behind it:
// a catalogue model whose licence, or a companion file's, still needs
// acceptance is not downloaded. A model with nothing to accept — a permissive
// licence, or no licence at all (an imported model) — is never refused.
import { licenceFieldsFor, licencesToAccept } from '@shared/model-library/licence';
import type { ModelLicence } from '@shared/model-library/licence';
import { getAcceptedLicenceIds } from './licence-acks';

/** What the guard reads of a catalogue entry: its licence and its companions'. */
export interface LicensedDownload {
  licence?: ModelLicence;
  meta?: unknown;
  /** Second licences the entry states itself (the audio catalogue: espeak-ng data, the voice it is built on). */
  companionLicences?: ReadonlyArray<ModelLicence>;
}

export function licenceRefusalMessage(licence: ModelLicence): string {
  return `Accept the licence "${licence.name}" before downloading this model.`;
}

/**
 * Throws a plain `Error` naming the first licence still to accept (the model's
 * own first, then its companions' in catalogue order). The stored list is read
 * only when the entry has a licence that needs acceptance.
 */
export async function assertLicencesAccepted(profile: LicensedDownload): Promise<void> {
  const fields = licenceFieldsFor(profile);
  const licences = [fields.licence, ...(fields.companionLicences ?? []), ...(profile.companionLicences ?? [])];
  if (licencesToAccept(licences, []).length === 0) return;
  const pending = licencesToAccept(licences, await getAcceptedLicenceIds());
  if (pending.length > 0) throw new Error(licenceRefusalMessage(pending[0]));
}
