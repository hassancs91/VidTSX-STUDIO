// Resolve a shot version to its preview module (TSX_SHOTS_DESIGN D4), fastest
// source first: this process's memo → the project's disk cache → transpile.
//
// Every tier is checked against the same key — the source file's size + mtime
// and the transpiler fingerprint — so an in-place rewrite of v<N>.tsx or a new
// app build never serves an old module (shot-module-cache.ts has the why).
// A transpile writes the disk entry in the background; the caller never waits
// on the cache.
//
// The export check (shot-export-check.ts) runs with the transpile and its answer
// is kept under the same key, so the editor can warn early and reopening a
// project checks nothing again. A refused shot still gets its module.

import fs from 'fs/promises';
import { transpileTsxCached, type TranspileOutput } from '../tsx-transpiler';
import { getTranspilerFingerprint } from '../transpiler-fingerprint';
import { getProjectCacheDir, getShotVersionPath } from './studio-paths';
import { checkShotForExport } from './shot-export-check';
import { SHOT_FILE_MISSING_REASON } from './shot-refusal-reason';
import {
  readShotModuleCache,
  writeShotModuleCache,
  type CheckedShotModule,
  type ShotModuleCacheKey,
} from './shot-module-cache';

export type ShotModuleSource = 'memory' | 'disk' | 'transpile';

export type ResolvedShotModule =
  | (CheckedShotModule & { source: ShotModuleSource })
  | { success: false; error: string; missing?: boolean; exportProblem?: string };

const memo = new Map<string, { key: ShotModuleCacheKey; result: CheckedShotModule }>();

const sameKey = (a: ShotModuleCacheKey, b: ShotModuleCacheKey): boolean =>
  a.transpiler === b.transpiler && a.sourceSize === b.sourceSize && a.sourceMtimeMs === b.sourceMtimeMs;

export async function resolveShotModule(
  projectId: string,
  shotId: string,
  version: number,
  baseUrl: string,
): Promise<ResolvedShotModule> {
  const filePath = await getShotVersionPath(projectId, shotId, version);
  let stat: { size: number; mtimeMs: number };
  try {
    stat = await fs.stat(filePath);
  } catch {
    return { success: false, error: `Shot source missing: ${shotId} v${version}`, missing: true, exportProblem: SHOT_FILE_MISSING_REASON };
  }
  const key: ShotModuleCacheKey = {
    transpiler: await getTranspilerFingerprint(),
    sourceSize: stat.size,
    sourceMtimeMs: stat.mtimeMs,
  };
  const memoKey = `${projectId}/${shotId}@${version}@${baseUrl}`;

  const remembered = memo.get(memoKey);
  if (remembered && sameKey(remembered.key, key)) {
    return { ...remembered.result, source: 'memory' };
  }

  const cacheDir = await getProjectCacheDir(projectId);
  const cached = await readShotModuleCache(cacheDir, shotId, version, key, baseUrl);
  if (cached) {
    memo.set(memoKey, { key, result: cached });
    return { ...cached, source: 'disk' };
  }

  const output: TranspileOutput = await transpileTsxCached(filePath, baseUrl);
  const { problem, checked } = await checkShotForExport(await fs.readFile(filePath, 'utf-8'), `${shotId}@${version}`);
  // An answer the app could not work out is neither shown nor kept.
  const exportProblem = checked ? problem : null;
  if (!output.success) {
    return { success: false, error: output.error, ...(exportProblem ? { exportProblem } : {}) };
  }
  const result: CheckedShotModule = { ...output, exportProblem };
  if (checked) {
    memo.set(memoKey, { key, result });
    void writeShotModuleCache(cacheDir, shotId, version, key, result, baseUrl);
  }
  return { ...result, source: 'transpile' };
}

/** Test seam: forget this process's memo. */
export function clearShotModuleMemo(): void {
  memo.clear();
}
