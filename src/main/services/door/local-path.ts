// Is a caller-given path a file on a local drive of this computer (T123)?
// Decided from the text alone, before any file system call: a UNC path
// (`\\host\share`, `//host/share`) or a device path (`\\?\...`, `\\.\...`)
// would make Windows connect to a host the caller names and offer it the
// signed-in user's sign-in hash. Network locations the box's own user set up
// (a mapped drive letter, a link to a share) are the user's choice and stay
// allowed; the caller cannot create them.

import path from 'path';

const SLASHES = /[\\/]/;

export function isLocalDrivePath(given: string, platform: NodeJS.Platform = process.platform): boolean {
  // Two leading slashes of either kind start a UNC or device path on Windows.
  if (SLASHES.test(given.charAt(0)) && SLASHES.test(given.charAt(1))) return false;
  if (platform === 'win32') {
    // `C:\...` or `C:/...` only: no drive-relative `C:x`, no rooted `\x`.
    return /^[A-Za-z]:[\\/]/.test(given) && path.win32.isAbsolute(given);
  }
  return path.posix.isAbsolute(given);
}
