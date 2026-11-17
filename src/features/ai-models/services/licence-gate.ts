import type { LicenceAcksGetResponse } from '@shared/ipc/types';
import {
  licencesToAccept,
  needsAcceptance,
  needsAcknowledgement,
  needsNonCommercialDialog,
  type ModelLicence,
} from '@shared/model-library/licence';

/**
 * The licence gate in front of a model download (plan L2, decision 2): a
 * conditional licence needs one click, a non-commercial one the dialog, each
 * licence id once. The level rules themselves live in
 * `@shared/model-library/licence`; this file turns them into what the UI shows.
 */
export type LicenceStepKind = 'acknowledge' | 'non-commercial-dialog';

/** What an accepted step leads to: a download, or (X94) the source page of a link-only entry. */
export type LicenceAction = 'download' | 'open-page';

export interface LicenceStep {
  kind: LicenceStepKind;
  licence: ModelLicence;
  title: string;
  /** The plain sentence above the licence's own note. */
  lead: string;
  note?: string;
  linkLabel: string;
  /** Non-commercial only: the box that enables the accept button. */
  checkboxLabel?: string;
  acceptLabel: string;
  cancelLabel: string;
  /** Set when storing the acceptance failed: the step is shown again with it. */
  error?: string;
}

/** Every word the confirm and the dialog show — the one place to change the wording. */
export const LICENCE_TEXT = {
  linkLabel: 'Read the licence',
  cancelLabel: 'Cancel',
  acknowledgeTitle: 'Licence conditions',
  acknowledgeLead: (name: string) =>
    `This download is covered by the licence "${name}", which sets conditions on its use.`,
  acknowledgeAccept: 'I understand',
  nonCommercialTitle: 'Non-commercial licence',
  nonCommercialLead: (name: string) =>
    `This download is covered by the licence "${name}". Under this licence the model may not be used commercially.`,
  nonCommercialCheckbox: 'I will not use this model for commercial work',
  nonCommercialAccept: 'Download',
  /** A link-only entry ("Get ↗", then Import): the accepting button of the confirm and of the dialog. */
  openPageAccept: 'Open the page',
  storeFailed: 'Your choice could not be saved. Try again.',
} as const;

type Licences = ReadonlyArray<ModelLicence | undefined>;

function stepFor(licence: ModelLicence, action: LicenceAction): LicenceStep | null {
  const note = licence.note?.trim();
  const openPage = action === 'open-page';
  const shared = {
    licence,
    ...(note ? { note } : {}),
    linkLabel: LICENCE_TEXT.linkLabel,
    cancelLabel: LICENCE_TEXT.cancelLabel,
  };
  if (needsNonCommercialDialog(licence)) {
    return {
      kind: 'non-commercial-dialog',
      ...shared,
      title: LICENCE_TEXT.nonCommercialTitle,
      lead: LICENCE_TEXT.nonCommercialLead(licence.name),
      checkboxLabel: LICENCE_TEXT.nonCommercialCheckbox,
      acceptLabel: openPage ? LICENCE_TEXT.openPageAccept : LICENCE_TEXT.nonCommercialAccept,
    };
  }
  if (needsAcknowledgement(licence)) {
    return {
      kind: 'acknowledge',
      ...shared,
      title: LICENCE_TEXT.acknowledgeTitle,
      lead: LICENCE_TEXT.acknowledgeLead(licence.name),
      acceptLabel: openPage ? LICENCE_TEXT.openPageAccept : LICENCE_TEXT.acknowledgeAccept,
    };
  }
  return null;
}

/**
 * What the UI must show before a download (or, with 'open-page', before the
 * source page of a link-only entry opens), in order; empty = go ahead.
 */
export function licenceSteps(
  licences: Licences,
  acceptedIds: ReadonlyArray<string>,
  action: LicenceAction = 'download',
): LicenceStep[] {
  return licencesToAccept(licences, acceptedIds).flatMap((licence) => {
    const step = stepFor(licence, action);
    return step ? [step] : [];
  });
}

/**
 * X94: "Get ↗" asks first only on a link-only entry (no Download button: the
 * user fetches the file on that page, then imports it). Beside a Download
 * button the link only shows the page, and Download itself is the gated step.
 */
export function sourcePageAsksFirst(row: { hasDownload: boolean }): boolean {
  return !row.hasDownload;
}

/** The licences one catalogue card's download is covered by: its own, then its companions'. */
export function profileLicences(
  profiles: ReadonlyArray<{ id: string; licence?: ModelLicence; companionLicences?: ModelLicence[] }>,
  id: string,
): ModelLicence[] {
  const profile = profiles.find((p) => p.id === id);
  if (!profile) return [];
  return [...(profile.licence ? [profile.licence] : []), ...(profile.companionLicences ?? [])];
}

export interface LicenceGateDeps {
  /** `window.api.licenceAcksGet`. */
  loadAccepted: () => Promise<LicenceAcksGetResponse>;
  /** `window.api.licenceAcksAdd`. */
  storeAccepted: (licenceId: string) => Promise<LicenceAcksGetResponse>;
  /** Shows one step; resolves true on accept, false on Cancel / Escape. */
  ask: (step: LicenceStep) => Promise<boolean>;
}

async function settled(call: () => Promise<LicenceAcksGetResponse>): Promise<LicenceAcksGetResponse> {
  try {
    return await call();
  } catch (err) {
    return { success: false, acceptedIds: [], error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Runs the gate for one download: true = every licence is accepted AND stored
 * (main may refuse a download whose acceptance is not stored), false = the
 * user cancelled. A list that cannot be read counts as nothing accepted.
 */
export async function runLicenceGate(
  licences: Licences,
  deps: LicenceGateDeps,
  action: LicenceAction = 'download',
): Promise<boolean> {
  if (!licences.some((licence) => licence !== undefined && needsAcceptance(licence))) return true;
  const loaded = await settled(deps.loadAccepted);
  for (const step of licenceSteps(licences, loaded.success ? loaded.acceptedIds : [], action)) {
    let error: string | undefined;
    for (;;) {
      const accepted = await deps.ask(error ? { ...step, error } : step);
      if (!accepted) return false;
      const stored = await settled(() => deps.storeAccepted(step.licence.id));
      if (stored.success) break;
      error = stored.error ?? LICENCE_TEXT.storeFailed;
    }
  }
  return true;
}
