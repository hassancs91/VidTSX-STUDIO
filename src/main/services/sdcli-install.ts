/**
 * One-click in-app install of the sd-cli engine (stable-diffusion.cpp): the pinned official
 * `leejet/stable-diffusion.cpp` release, downloaded on first use, nothing self-hosted. The
 * release, its builds and the build choice are data in `sdcli-builds.ts`.
 *
 * Two builds (internal/v2-models/PLAN.md, E1): CUDA 12 for NVIDIA cards (the engine zip plus
 * upstream's CUDA runtime zip, two downloads) and Vulkan for everything else (one download, any
 * GPU, CPU fallback through the ggml-cpu-* variants). After a CUDA install the engine is asked
 * for its devices; when it lists no CUDA device (an old driver, a missing DLL) the Vulkan build
 * is installed instead.
 *
 * ⚠️ Matched-set rule: the exe dynamically loads ggml, so sd-cli.exe and ALL DLLs must come from
 * the SAME release and build. Every install first removes the engine files already in
 * `userData/sd-cli/`, then extracts the full zip(s) there. The marker file is written last, so a
 * folder with an exe and no current marker is an install to replace.
 */
import fs from 'fs/promises';
import path from 'path';
import { enqueueDownload } from './download-manager';
import { getGpuFacts } from './ai-runtime/gpu';
import { getSdCliUserDir, isSdCliInstalled, readSdCliMarker } from './sdimage-models';
import { SDCLI_BUILDS, SDCLI_MARKER_FILE, chooseSdCliBuild, serializeSdCliMarker } from './sdcli-builds';
import type { SdCliBuildId } from './sdcli-builds';
import { hasCudaDevice, listSdCliDevices } from './sdcli-devices';
import { isRunning as isImageGenerationRunning } from '../../local-image-engine/sd-cli-runner';
import { isVideoRunning as isVideoGenerationRunning } from '../../local-video-engine/video-cli-runner';
import { logEngine } from '../../logging/log-engine';

const log = logEngine.createLogger('SdCliInstall');

/** `metadata.type` of every engine download: the renderer filters DOWNLOAD_PROGRESS events on it. */
export const SDCLI_DOWNLOAD_TYPE = 'sdcli-binary';

/** What an install answers while a local generation has the engine's files open. */
export const SDCLI_BUSY_MESSAGE =
  'A local image or video generation is running. Wait for it to finish, or stop it, then install the engine.';

/** Shipped in the engine zips, never run by the app. */
const UNUSED_FILES = ['sd-server.exe', 'start-server.bat', 'start-server.sh'];
/** What an engine install leaves in the folder. Licences (.txt) sit next to the binaries. */
const ENGINE_FILE = /\.(dll|exe|txt|bat|sh)$/i;

let inflight: Promise<void> | null = null;

/** True while an install download/extract is running. */
export function isSdCliInstalling(): boolean {
  return inflight !== null;
}

/**
 * True when a click on Install has work to do: no current engine on disk, an install is running
 * (the click joins it), or a build chosen by hand is not the build on disk.
 */
export function sdCliInstallNeeded(override?: SdCliBuildId | null): boolean {
  if (inflight !== null || !isSdCliInstalled()) return true;
  if (!override) return false;
  return readSdCliMarker()?.build !== override;
}

/**
 * Download + verify + extract the pinned sd-cli release into userData/sd-cli. `override` is a
 * build chosen by hand; without it the card decides. Idempotent while running (concurrent calls
 * share one install). Progress reaches the renderer through the global DOWNLOAD_PROGRESS broadcast.
 */
export function installSdCli(override?: SdCliBuildId | null): Promise<void> {
  inflight ??= doInstall(override ?? null).finally(() => {
    inflight = null;
  });
  return inflight;
}

async function doInstall(override: SdCliBuildId | null): Promise<void> {
  if (process.platform !== 'win32') {
    throw new Error('In-app sd-cli install currently supports Windows only. On macOS/Linux, build stable-diffusion.cpp from source.');
  }
  // A running generation holds the exe and its DLLs open: an install would remove the unlocked
  // files, stop at the locked ones and leave half an engine (X23). So it refuses here, before
  // the folder is touched. A call that joins an install already under way never gets here.
  if (isImageGenerationRunning() || isVideoGenerationRunning()) {
    throw new Error(SDCLI_BUSY_MESSAGE);
  }

  const dir = getSdCliUserDir();
  await fs.mkdir(dir, { recursive: true });

  const choice = chooseSdCliBuild(await getGpuFacts(), override);
  log.info('Installing sd-cli', { build: choice.build, reason: choice.reason, dir });
  await installBuild(dir, choice.build);

  // A driver that is too old for the CUDA runtime shows here, not in the download.
  if (choice.build === 'cuda12') {
    const listing = await listSdCliDevices(path.join(dir, 'sd-cli.exe'));
    if (!hasCudaDevice(listing.devices)) {
      const seen = { devices: listing.devices.map((d) => d.name), error: listing.error };
      if (override === 'cuda12') {
        log.warn('The CUDA build lists no CUDA device. It stays because it was chosen by hand.', seen);
      } else {
        log.warn('The CUDA build lists no CUDA device, so the Vulkan build is installed instead.', seen);
        await installBuild(dir, 'vulkan');
      }
    }
  }

  if (!isSdCliInstalled()) {
    throw new Error('sd-cli install finished but the executable was not found. Try again, and check disk space.');
  }
  log.info('sd-cli installed', { dir });
}

/** Clear the folder, fetch every zip of one build in order, drop what is unused, write the marker. */
async function installBuild(dir: string, buildId: SdCliBuildId): Promise<void> {
  const { assets } = SDCLI_BUILDS[buildId];
  await removeEngineFiles(dir, new Set(assets.map((a) => a.fileName)));

  for (const [index, asset] of assets.entries()) {
    // The download engine verifies the SHA-256 before extraction and deletes the archive after.
    await enqueueDownload({
      id: asset.downloadId,
      url: asset.url,
      destPath: path.join(dir, asset.fileName),
      sha256: asset.sha256,
      extraction: { format: 'zip', destDir: dir, deleteArchive: true },
      metadata: { type: SDCLI_DOWNLOAD_TYPE, build: buildId, part: String(index + 1), parts: String(assets.length) },
    });
  }

  for (const name of UNUSED_FILES) await removeFile(dir, name);
  await fs.writeFile(path.join(dir, SDCLI_MARKER_FILE), serializeSdCliMarker(buildId), 'utf8');
}

/** The matched-set rule: nothing of an earlier release or build may stay next to the new files. */
async function removeEngineFiles(dir: string, keepZips: ReadonlySet<string>): Promise<void> {
  // The marker goes first: a folder that is half cleared must not count as a current install.
  await removeFile(dir, SDCLI_MARKER_FILE);
  for (const name of await fs.readdir(dir)) {
    const staleZip = /\.zip$/i.test(name) && !keepZips.has(name);
    if (ENGINE_FILE.test(name) || staleZip) await removeFile(dir, name);
  }
}

async function removeFile(dir: string, name: string): Promise<void> {
  try {
    await fs.unlink(path.join(dir, name));
  } catch (err) {
    if (typeof err === 'object' && err !== null && (err as { code?: unknown }).code === 'ENOENT') return;
    throw new Error(`Could not remove the old engine file ${name}. Stop any running local image or video generation and try again.`);
  }
}
