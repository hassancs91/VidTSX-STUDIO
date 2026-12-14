// The plain words for why a shot cannot be exported: what is wrong, then what
// to do next. The shot's card, the Export dialog and the export itself all show
// this text (UI_SPEC.md "Wording rules"); the developer wording goes to the log.

import type { ShotImportClassification } from '../../../shared/studio/shot-import';

const ASK = 'Ask the assistant to fix it.';

export const SHOT_FILE_MISSING_REASON = 'Its file is missing. Generate the shot again, or take it off the timeline.';
export const SHOT_CHECK_DID_NOT_RUN_REASON = 'The app could not check its code. Restart the app and try again.';

/** The first few names, quoted: `"a", "b" and 2 more`. */
function nameList(names: readonly string[]): string {
  const quoted = names.slice(0, 2).map((name) => `"${name}"`);
  const more = names.length - quoted.length;
  return more > 0 ? `${quoted.join(', ')} and ${more} more` : quoted.join(' and ');
}

export function codeErrorReason(line?: number): string {
  return `Its code has an error${line ? ` on line ${line}` : ''}. ${ASK}`;
}

/** The most useful single reason for a source the shot rules refused. */
export function describeShotRefusal(
  why: Pick<ShotImportClassification, 'packages' | 'localFiles'>,
  hasConfig: boolean,
): string {
  if (why.localFiles.length > 0) {
    return `It needs code from another file, ${nameList(why.localFiles)}. Import the shot again to bring that code along.`;
  }
  if (why.packages.length > 0) {
    const one = why.packages.length === 1;
    return `It uses ${nameList(why.packages)}, which export does not support. Ask the assistant for a version without ${one ? 'it' : 'them'}.`;
  }
  if (!hasConfig) return `Its code does not give a length and size that export can read. ${ASK}`;
  return `Its code does not say which part to show. ${ASK}`;
}
