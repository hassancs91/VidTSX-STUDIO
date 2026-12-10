// Licence acknowledgements (release 2.0, L1): the ids of the model licences the
// user accepted — the one click "I understand" on a conditional licence, the
// dialog on a non-commercial one. Kept with the app settings (one key in the
// settings store), so the list survives a restart and a later download of a
// model under the same licence does not ask again.
import { getValue, setValue } from './settings-db';

const SETTINGS_KEY = 'licenceAcceptedIds';

/** A licence id is a non-empty string (`ModelLicence.id`). */
export function isLicenceId(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** The accepted ids, each once, in the order they were accepted. A stored
 *  value that is not a list of ids is read as what is usable in it. */
export async function getAcceptedLicenceIds(): Promise<string[]> {
  const stored = getValue<unknown>(SETTINGS_KEY);
  if (!Array.isArray(stored)) return [];
  return [...new Set(stored.filter(isLicenceId))];
}

/** Stores one accepted id and answers the list after the add. Adding an id
 *  twice keeps one. Throws on an empty or non-string id. */
export async function addAcceptedLicenceId(licenceId: unknown): Promise<string[]> {
  if (!isLicenceId(licenceId)) throw new Error('A licence id is required.');
  const current = await getAcceptedLicenceIds();
  if (current.includes(licenceId)) return current;
  const next = [...current, licenceId];
  setValue(SETTINGS_KEY, next);
  return next;
}
