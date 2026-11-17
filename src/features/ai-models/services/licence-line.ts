import { needsAcknowledgement, needsNonCommercialDialog, type ModelLicence } from '@shared/model-library/licence';

/** The small level mark after the licence name (existing StatusBadge tones only). */
export interface LicenceMark {
  label: string;
  tone: 'neutral' | 'warn';
  title: string;
}

/** The licence line of a model card or an installed row (plan L2). */
export interface LicenceLineView {
  id: string;
  name: string;
  url: string;
  note?: string;
  mark?: LicenceMark;
}

function levelMark(licence: ModelLicence): LicenceMark | undefined {
  if (needsNonCommercialDialog(licence)) {
    return {
      label: 'Non-commercial',
      tone: 'warn',
      title: 'This licence does not allow commercial use. You confirm that before the first download.',
    };
  }
  if (needsAcknowledgement(licence)) {
    return {
      label: 'Conditions',
      tone: 'neutral',
      title: 'This licence sets conditions on use. You confirm once before the first download.',
    };
  }
  return undefined;
}

/** What the line shows; null for a model without licence data (custom, imported). */
export function licenceLineView(licence: ModelLicence | undefined): LicenceLineView | null {
  if (!licence) return null;
  const note = licence.note?.trim();
  const mark = levelMark(licence);
  return {
    id: licence.id,
    name: licence.name,
    url: licence.url,
    ...(note ? { note } : {}),
    ...(mark ? { mark } : {}),
  };
}

/**
 * Licence by catalogue model id. An installed model carries no licence of its
 * own but keeps its catalogue id, so its row looks the licence up here.
 */
export function licencesByModelId(
  profiles: ReadonlyArray<{ id: string; licence?: ModelLicence }>,
): Record<string, ModelLicence> {
  const map: Record<string, ModelLicence> = {};
  for (const profile of profiles) {
    if (profile.licence) map[profile.id] = profile.licence;
  }
  return map;
}
