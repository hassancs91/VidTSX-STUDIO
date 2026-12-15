// Sweeping `<userData>/studio-exports`: generated entries and their companion
// copies (shots, captions, transitions, filters, tracks, masks, pinned kit)
// live outside the program folder so waiting exports survive updates.
//
// Rules:
// - Never delete an entry a queue job still names (waiting, paused, running,
//   or failed/cancelled and retryable), its `.json` context sidecar, or its
//   project's companion files.
// - Unnamed entries older than 7 days are removed.
//
// No electron in here: the caller passes the folder and the queue's paths.

import fs from 'fs/promises';
import path from 'path';
import type { RenderQueueJob } from '../../../shared/ipc/types';
import { isNonRetryableExportError } from '../../../shared/studio/export-entry-error';
import { isPathInside } from '../bundle-cache-prune';

export const STUDIO_EXPORT_ENTRY_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const ENTRY_HASH_FILE = /^studio-entry-(.+)-[0-9a-f]{8}\.tsx$/i;
const COMPANION_KINDS = ['shot', 'caption', 'transition', 'filter', 'track', 'mask', 'kit'] as const;

type QueueJobSummary = Pick<RenderQueueJob, 'filePath' | 'status' | 'attached' | 'error'>;

function normalizeKey(name: string): string {
  return process.platform === 'win32' ? name.toLowerCase() : name;
}

/**
 * Entry file paths that the sweep must keep: waiting, paused, running, or
 * failed/cancelled and still retryable.
 */
export function protectedStudioExportPaths(jobs: readonly QueueJobSummary[]): string[] {
  const paths: string[] = [];
  for (const job of jobs) {
    if (!job.filePath) continue;
    if (job.status === 'queued' || job.status === 'rendering') {
      paths.push(job.filePath);
      continue;
    }
    if (
      (job.status === 'error' || job.status === 'cancelled') &&
      !job.attached &&
      !isNonRetryableExportError(job.error)
    ) {
      paths.push(job.filePath);
    }
  }
  return paths;
}

function buildProtection(dir: string, keepPaths: readonly string[]): {
  exactNames: Set<string>;
  companionPrefixes: string[];
} {
  const exactNames = new Set<string>();
  const projectIds = new Set<string>();

  for (const rawPath of keepPaths) {
    if (!rawPath || !isPathInside(rawPath, dir)) continue;
    const base = path.basename(rawPath);
    exactNames.add(normalizeKey(base));
    exactNames.add(normalizeKey(`${base}.json`));
    const match = ENTRY_HASH_FILE.exec(base);
    if (match) projectIds.add(normalizeKey(match[1]));
  }

  const companionPrefixes: string[] = [];
  for (const pid of projectIds) {
    for (const kind of COMPANION_KINDS) {
      companionPrefixes.push(`studio-entry-${pid}-${kind}-`);
    }
  }

  return { exactNames, companionPrefixes };
}

function isProtectedName(
  name: string,
  protection: { exactNames: Set<string>; companionPrefixes: string[] },
): boolean {
  const key = normalizeKey(name);
  if (protection.exactNames.has(key)) return true;
  return protection.companionPrefixes.some((prefix) => key.startsWith(prefix));
}

function isOwnedEntry(name: string, isDirectory: boolean): boolean {
  if (name.startsWith('studio-entry-')) {
    return isDirectory || /\.(tsx|json|js|bin)$/.test(name);
  }
  if (!isDirectory && (name.startsWith('_vidtsx_root_') || name.startsWith('_vidtsx_user_')) && name.endsWith('.tsx')) {
    return true;
  }
  return false;
}

export interface PruneStudioExportOptions {
  keepPaths: readonly string[];
  now?: number;
  maxAgeMs?: number;
}

/**
 * Remove expired, unreferenced prepared Studio export entries from `dir`.
 * Best-effort: a missing folder or locked file never throws.
 */
export async function pruneStudioExportEntries(
  dir: string,
  options: PruneStudioExportOptions,
): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  if (entries.length === 0) return [];

  const now = options.now ?? Date.now();
  const maxAgeMs = options.maxAgeMs ?? STUDIO_EXPORT_ENTRY_TTL_MS;
  const protection = buildProtection(dir, options.keepPaths);
  const removed: string[] = [];

  await Promise.all(
    entries
      .filter((e) => isOwnedEntry(e.name, e.isDirectory()) && !isProtectedName(e.name, protection))
      .map(async (entry) => {
        const full = path.join(dir, entry.name);
        const stat = await fs.stat(full).catch(() => null);
        if (stat && now - stat.mtimeMs > maxAgeMs) {
          try {
            await fs.rm(full, { force: true, recursive: entry.isDirectory() });
            removed.push(entry.name);
          } catch {
            // In use or locked: the next sweep tries again.
          }
        }
      }),
  );

  return removed;
}
