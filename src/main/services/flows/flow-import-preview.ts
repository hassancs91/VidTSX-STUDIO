// F2: a `.vidtsxflow` is READ before it is installed, the way an agent
// package is (`AGENTS_INSPECT`), so the import dialog can show the name,
// author, trust state and what the flow needs, and nothing lands on disk
// until the user presses Install. Opening the package validates it in full:
// a tampered manifest is refused here, before any dialog.

import type { FlowImportPreview } from '../../../shared/ipc/types';
import { openFlowPackage, type FlowPackageDeps } from './flow-package';

export async function previewFlowPackage(filePath: string, deps: FlowPackageDeps): Promise<FlowImportPreview> {
  const pkg = await openFlowPackage(filePath, deps);
  const { manifest, signature, licensee } = pkg;
  return {
    id: manifest.id,
    name: manifest.name,
    ...(manifest.description ? { description: manifest.description } : {}),
    version: manifest.version,
    author: manifest.author.name,
    signature: signature.status,
    ...(signature.status === 'verified' && signature.publisher ? { publisher: signature.publisher } : {}),
    ...(licensee ? { licensee: licensee.name } : {}),
    steps: manifest.graph.nodes.length,
    needs: [...manifest.requires.capabilities],
  };
}
