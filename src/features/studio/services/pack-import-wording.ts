// What the import dialog says an install will do, and what its button reads.
// Pure. A re-import of the version that is already installed arrives as an
// `update` whose two versions are equal: main plans it that way when items of
// the pack were removed, so the same file brings them back (B-inv-9, X243).

import type { InspectedPackage } from '@shared/ipc/types';

/** The same version again, to bring back removed items. */
export function isRestoreImport(pkg: Pick<InspectedPackage, 'action' | 'version' | 'installedVersion'>): boolean {
  return pkg.action === 'update' && pkg.installedVersion === pkg.version;
}

/** The line under the package's name; null = the downgrade's own warning box says it. */
export function importActionLine(pkg: InspectedPackage): string | null {
  if (isRestoreImport(pkg)) return `Restore the removed items of "${pkg.name}" (version ${pkg.version}).`;
  const where = pkg.format === 'pack' ? `the "${pkg.packId}" pack` : 'Imported';
  switch (pkg.action) {
    case 'new':
      return pkg.format === 'pack' ? `Installs as a new pack, "${pkg.packId}".` : 'Installs into Imported.';
    case 'update':
      return `Updates ${where} from ${pkg.installedVersion} to ${pkg.version}.`;
    case 'same':
      return `Version ${pkg.version} is already installed.`;
    case 'downgrade':
      return null;
  }
}

/** The install button's label; `pkg` is null until the file is read. */
export function importInstallLabel(pkg: InspectedPackage | null, installing: boolean): string {
  if (installing) return 'Installing…';
  if (!pkg) return 'Install';
  if (isRestoreImport(pkg)) return 'Restore';
  switch (pkg.action) {
    case 'same':
      return 'Installed';
    case 'downgrade':
      return 'Install the older version';
    case 'update':
      return 'Update';
    case 'new':
      return 'Install';
  }
}
