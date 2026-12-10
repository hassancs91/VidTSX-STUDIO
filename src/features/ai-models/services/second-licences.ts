import type { ModelLicence } from '@shared/model-library/licence';
import { licenceLineView } from './licence-line';

/** What the licence line shows of one licence: name, page, level mark, note. */
export type LicenceView = NonNullable<ReturnType<typeof licenceLineView>>;

/**
 * The licences an entry brings beside its own (today: the eSpeak NG data of
 * eight voices), for the "+ <name>" part of the licence line. Each licence is
 * shown once: not the entry's own again, not the same second one twice.
 */
export function secondLicenceViews(
  own: ModelLicence | undefined,
  companions: ReadonlyArray<ModelLicence> | undefined,
): LicenceView[] {
  const seen = new Set<string>(own ? [own.id] : []);
  const views: LicenceView[] = [];
  for (const licence of companions ?? []) {
    if (seen.has(licence.id)) continue;
    seen.add(licence.id);
    const view = licenceLineView(licence);
    if (view) views.push(view);
  }
  return views;
}
