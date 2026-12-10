/**
 * The one licence type every model catalogue carries (plan track L, L1) and
 * the small pure rules the UI and the coverage tests share (decision 2):
 *   - permissive      → the card shows the name and the link, nothing more;
 *   - conditional     → may be "recommended", shows a note, needs one click
 *                       "I understand" before the first download;
 *   - non-commercial  → never "recommended", sits behind the dialog.
 * The licence data itself lives in `./licences.ts`.
 */

export type LicenceLevel = 'permissive' | 'conditional' | 'non-commercial';

export interface ModelLicence {
  /** Stable id. Acceptance is stored per licence id, so one click covers every model under it. */
  id: string;
  /** The licence as its source names it (SPDX id where one exists). */
  name: string;
  level: LicenceLevel;
  /** The page that carries the licence text (or, where there is none, the page that states the terms). */
  url: string;
  /** What the licence says, in plain words. Present on every conditional and non-commercial licence. */
  note?: string;
}

/** A catalogue entry as the rules below need to see it. */
export interface LicensedEntry {
  id: string;
  licence?: ModelLicence;
  recommended?: boolean;
}

/** Conditional licence: one click "I understand" before the first download. */
export function needsAcknowledgement(licence: ModelLicence): boolean {
  return licence.level === 'conditional';
}

/** Non-commercial licence: the dialog with the terms and an explicit accept. */
export function needsNonCommercialDialog(licence: ModelLicence): boolean {
  return licence.level === 'non-commercial';
}

/** Either kind of acceptance (click or dialog) is needed before the first download. */
export function needsAcceptance(licence: ModelLicence): boolean {
  return licence.level !== 'permissive';
}

/** A non-commercial model is never "recommended". */
export function mayBeRecommended(licence: ModelLicence): boolean {
  return licence.level !== 'non-commercial';
}

/**
 * The licences still to accept before a download: the model's own and its
 * companions', each id once, in the order given, minus the ids already accepted.
 */
export function licencesToAccept(
  licences: ReadonlyArray<ModelLicence | undefined>,
  acceptedIds: ReadonlyArray<string>,
): ModelLicence[] {
  const accepted = new Set(acceptedIds);
  const seen = new Set<string>();
  const out: ModelLicence[] = [];
  for (const licence of licences) {
    if (!licence || !needsAcceptance(licence)) continue;
    if (accepted.has(licence.id) || seen.has(licence.id)) continue;
    seen.add(licence.id);
    out.push(licence);
  }
  return out;
}

/**
 * The licences of a model's companion files (encoders, VAE, LoRA) that are not
 * the model's own licence, each id once. `meta` is the catalogue entry's meta:
 * only image and video entries declare companions.
 */
export function companionLicences(meta: unknown, own?: ModelLicence): ModelLicence[] {
  if (typeof meta !== 'object' || meta === null) return [];
  const companions = (meta as { companions?: unknown }).companions;
  if (!Array.isArray(companions)) return [];
  const seen = new Set<string>(own ? [own.id] : []);
  const out: ModelLicence[] = [];
  for (const companion of companions) {
    const licence = (companion as { licence?: ModelLicence } | null)?.licence;
    if (!licence || seen.has(licence.id)) continue;
    seen.add(licence.id);
    out.push(licence);
  }
  return out;
}

/** The additive licence fields of a catalogue card on its way to the renderer. */
export function licenceFieldsFor(profile: { licence?: ModelLicence; meta?: unknown }): {
  licence?: ModelLicence;
  companionLicences?: ModelLicence[];
} {
  const extra = companionLicences(profile.meta, profile.licence);
  return {
    ...(profile.licence ? { licence: profile.licence } : {}),
    ...(extra.length > 0 ? { companionLicences: extra } : {}),
  };
}

/** What is wrong with one licence object ([] = nothing). */
export function licenceDataProblems(licence: ModelLicence): string[] {
  const problems: string[] = [];
  if (licence.id.trim() === '') problems.push('licence id is empty');
  if (licence.name.trim() === '') problems.push('licence name is empty');
  if (!/^https:\/\/\S+$/.test(licence.url)) problems.push('licence url is not an https link');
  if (needsAcceptance(licence) && (licence.note ?? '').trim() === '') {
    problems.push(`a ${licence.level} licence needs a note`);
  }
  return problems;
}

/** The coverage rules for one catalogue entry ([] = the entry is fine). */
export function licenceProblems(entry: LicensedEntry): string[] {
  if (!entry.licence) return [`${entry.id}: no licence`];
  const problems = licenceDataProblems(entry.licence).map((p) => `${entry.id}: ${p}`);
  if (entry.recommended && !mayBeRecommended(entry.licence)) {
    problems.push(`${entry.id}: a non-commercial model is marked recommended`);
  }
  return problems;
}
