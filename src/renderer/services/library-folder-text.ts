// The words of the library folder dialog, and which choices each folder gets.
// Pure, so every case is tested without the screen.
import type { LibraryFolderCheck, LibraryFolderState, LibrarySwitchMode, LibrarySwitchState } from '@shared/types/library-folder';

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

export function sizeText(bytes: number): string {
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${unit === 0 || value >= 100 ? Math.round(value) : value.toFixed(1)} ${UNITS[unit]}`;
}

export function countText(count: number, one: string): string {
  return `${count.toLocaleString('en-US')} ${one}${count === 1 ? '' : 's'}`;
}

export interface FolderChoice {
  label: string;
  action: LibrarySwitchMode | 'create';
  main: boolean;
}

export interface FolderAdvice {
  lines: string[];
  /** Shown as a problem, with no choices for it. */
  problem?: string;
  choices: FolderChoice[];
}

const FILES_STAY = "Files in the old folder stay there and won't show in Assets.";

/** What the dialog says about a checked folder, and what the user can do with it. */
export function adviceFor(check: LibraryFolderCheck, toDefault: boolean): FolderAdvice {
  if (check.problem) return { lines: [], problem: check.problem, choices: [] };
  switch (check.kind) {
    case 'missing':
      return toDefault
        ? { lines: ['The Studio makes its default folder again, empty.', FILES_STAY], choices: [{ label: 'Use the default folder', action: 'use', main: true }] }
        : { lines: ["This folder doesn't exist yet."], choices: [{ label: 'Create folder', action: 'create', main: true }] };
    case 'library':
      return {
        lines: [
          `This folder already has a library. The Studio will use the files in it. ${FILES_STAY}`,
          ...(toDefault ? ['Files you added since the switch are not in it.'] : []),
        ],
        choices: [{ label: 'Use this library', action: 'use', main: true }],
      };
    case 'other':
      return {
        lines: [`This folder has other files in it. They will show in Assets. ${FILES_STAY}`],
        choices: [{ label: 'Use this folder as it is', action: 'use', main: true }],
      };
    case 'empty':
      return emptyAdvice(check);
  }
}

function emptyAdvice(check: LibraryFolderCheck): FolderAdvice {
  const startEmpty: FolderChoice = { label: 'Start with an empty library', action: 'use', main: false };
  const { copy } = check;
  if (!copy) {
    return { lines: ["This folder is empty. Your library can't be copied, because its folder can't be found."], choices: [startEmpty] };
  }
  if (copy.problem) return { lines: [], problem: copy.problem, choices: [startEmpty] };
  return {
    lines: [
      `Your library will be copied to ${check.path}. ${countText(copy.files, 'file')}, ${sizeText(copy.bytes)}.`,
      'The old folder stays as it is. Keep it until you have checked the new one.',
      ...(copy.links > 0 ? [`${countText(copy.links, 'link')} to other places won't be copied.`] : []),
    ],
    choices: [startEmpty, { label: 'Copy my library here', action: 'copy', main: true }],
  };
}

/** One line about a change that is under way, for Settings. */
export function changeText(change: LibrarySwitchState): string {
  if (change.status === 'copying') return `Copying to ${change.to}. ${progressText(change)}`;
  if (change.status === 'stopped') return `The copy to ${change.to} stopped.${change.error ? ` ${change.error}` : ''}`;
  return `The Studio switches to ${change.to} when it restarts.`;
}

export function progressText(change: LibrarySwitchState): string {
  if (change.filesTotal === 0) return 'Looking at the files.';
  return `${change.filesDone.toLocaleString('en-US')} of ${countText(change.filesTotal, 'file')}, ${sizeText(change.bytesDone)} of ${sizeText(change.bytesTotal)}.`;
}

export function progressPercent(change: LibrarySwitchState): number {
  if (change.bytesTotal === 0) return change.filesTotal > 0 ? (change.filesDone / change.filesTotal) * 100 : 0;
  return (change.bytesDone / change.bytesTotal) * 100;
}

/** The message for a library folder that is not there, or null when all is well. */
export function missingText(state: LibraryFolderState | null): { title: string; detail: string } | null {
  if (!state?.missing) return null;
  return {
    title: "Your library folder can't be found",
    detail: `${state.root} is not available. Connect the drive, then try again.`,
  };
}
