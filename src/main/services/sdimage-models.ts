/**
 * sd-cli binary helpers. Model discovery/import/download now live in
 * `sdimage-library.ts` (scan-based, folder-as-truth) and `sdimage-download.ts`
 * (D1 profile downloads). This file only locates the sd-cli binary and reads
 * the state of the in-app install; the install flow lives in `sdcli-install.ts`.
 */
import { app } from 'electron';
import { existsSync, readFileSync } from 'fs';
import path from 'path';
import { getBinariesDir } from '../utils/paths';
import { SDCLI_MARKER_FILE, parseSdCliMarker, sdCliEngineState } from './sdcli-builds';
import type { SdCliEngineState, SdCliInstallMarker } from './sdcli-builds';

function exeName(): string {
  return process.platform === 'win32' ? 'sd-cli.exe' : 'sd-cli';
}

/** Where the in-app install flow extracts the full release zip (exe + DLL set). */
export function getSdCliUserDir(): string {
  return path.join(app.getPath('userData'), 'sd-cli');
}

/**
 * The in-app install in userData/sd-cli wins; resources/binaries stays as a
 * dev drop-in fallback (drop the FULL release zip contents there — the exe
 * dynamically loads ggml, so a partial/mixed DLL set fails to start).
 */
export function getSdCliBinaryPath(): string {
  const userPath = path.join(getSdCliUserDir(), exeName());
  if (existsSync(userPath)) return userPath;
  return path.join(getBinariesDir(), exeName());
}

/**
 * The marker the install flow writes last. Null when there is no in-app install, when an install
 * stopped half way, or when the engine was installed by an app version before 2.0.
 */
export function readSdCliMarker(): SdCliInstallMarker | null {
  try {
    return parseSdCliMarker(readFileSync(path.join(getSdCliUserDir(), SDCLI_MARKER_FILE), 'utf8'));
  } catch {
    return null;
  }
}

/** State of the in-app install in userData/sd-cli. The dev drop-in is not part of it. */
export function getSdCliEngineState(): SdCliEngineState {
  return sdCliEngineState(existsSync(path.join(getSdCliUserDir(), exeName())), readSdCliMarker());
}

/**
 * True when an engine the runners can use is on disk. An in-app engine from an older release
 * counts as NOT installed: the runners send flags it does not know, and the Install button then
 * replaces it. The dev drop-in is used only when there is no in-app engine, and is never outdated.
 */
export function isSdCliInstalled(): boolean {
  const state = getSdCliEngineState();
  if (state !== 'missing') return state === 'current';
  return existsSync(path.join(getBinariesDir(), exeName()));
}
