// The trust tag on a packaged flow (flows plan §1.7, W8 Stage 6) — the
// agents' three states, with `builtin` outranking the signature: a built-in
// ships inside the signed installer and carries no signature.json of its own
// (it reads `unsigned` on disk), so it says "Built-in", never "Unsigned".

import type { FlowImportPreview, FlowProjectSummary } from '@shared/ipc/types';

export interface FlowTrustTag {
  id: 'builtin' | 'verified' | 'signed-unknown' | 'unsigned' | 'none';
  label: string;
  tone: 'accent' | 'warning' | 'muted';
  notice?: string;
}

const UNVERIFIED_NOTICE = 'VidTSX has not reviewed this flow. It runs with your providers and credits.';

export function trustTagForFlow(project: Pick<FlowProjectSummary, 'source' | 'package'>): FlowTrustTag {
  if (!project.package) return { id: 'none', label: 'Your flow', tone: 'muted' };
  if (project.source === 'builtin') return { id: 'builtin', label: 'Built-in', tone: 'accent' };
  switch (project.package.signature) {
    case 'verified':
      return { id: 'verified', label: `Verified by ${project.package.publisher ?? 'VidTSX'}`, tone: 'accent' };
    case 'signed-unknown':
      return { id: 'signed-unknown', label: 'Signed, unverified publisher', tone: 'warning', notice: UNVERIFIED_NOTICE };
    default:
      return { id: 'unsigned', label: 'Unsigned', tone: 'warning', notice: UNVERIFIED_NOTICE };
  }
}

/**
 * F2: the tag in the import dialog, before the flow is installed. Same states
 * as the card, but an unsigned package reads the way an unsigned agent does in
 * ITS import dialog — "Unverified. Use at your own risk" — so every package
 * kind asks for consent in the same words. Every package shows the dialog
 * (verified ones too, as agents do); only the tag and the notice change.
 */
export function importTagForFlow(preview: Pick<FlowImportPreview, 'signature' | 'publisher'>): FlowTrustTag {
  const tag = trustTagForFlow({ source: 'installed', package: { version: '', author: '', ...preview } });
  return tag.id === 'unsigned' ? { ...tag, label: 'Unverified. Use at your own risk' } : tag;
}
