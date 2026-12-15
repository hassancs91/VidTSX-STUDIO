// Why a library copy or switch failed, in words the user can act on.

import { UserError } from '../../../shared/errors';

/** Its message is already plain text for the screen. */
export class LibraryCopyError extends UserError {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'LibraryCopyError';
  }
}

const BY_CODE: Record<string, string> = {
  ENOSPC: 'The drive is full. Free some space, then continue.',
  EACCES: "Windows didn't allow the Studio to read or write a file. Check the folder, then continue.",
  EPERM: "Windows didn't allow the Studio to read or write a file. Check the folder, then continue.",
  EBUSY: 'A file is open in another app. Close it, then continue.',
  ENOENT: "A folder can't be found. Check that both drives are connected, then continue.",
  ENODEV: "A drive isn't connected. Connect it, then continue.",
  EROFS: "The chosen drive can't be written to.",
};

export function plainCopyError(err: unknown): string {
  if (err instanceof LibraryCopyError) return err.message;
  const code = (err as NodeJS.ErrnoException)?.code ?? '';
  return BY_CODE[code] ?? "A file couldn't be read or written. Check that both drives are connected, then continue.";
}
