/**
 * Asks an installed sd-cli which compute devices it can use (`sd-cli --list-devices`).
 *
 * The engine prints one `name<TAB>description` per line on stdout and its backend log on stderr.
 * Seen on the pinned Vulkan build: `Vulkan0<TAB>NVIDIA RTX A3000 Laptop GPU`, `CPU<TAB>…`.
 *
 * The install flow runs this after a CUDA install: a CUDA build that lists no CUDA device cannot
 * use the card (an old driver, a missing runtime DLL), and the Vulkan build is installed instead.
 */
import { execFile } from 'child_process';
import path from 'path';

export interface SdCliDevice {
  /** The name `--backend` accepts, e.g. `Vulkan0`, `CPU`. */
  name: string;
  description: string;
}

export interface SdCliDeviceListing {
  devices: SdCliDevice[];
  /** Set when the exe did not start or did not exit cleanly. */
  error: string | null;
}

/** Loading the CUDA backend for the first time can take a while on a cold disk. */
const LIST_TIMEOUT_MS = 60_000;

/** stdout of `--list-devices` → the devices. A line with no tab, or with a space in its name, is not a device. */
export function parseSdCliDevices(stdout: string): SdCliDevice[] {
  const devices: SdCliDevice[] = [];
  for (const line of stdout.split(/\r?\n/)) {
    const tab = line.indexOf('\t');
    if (tab <= 0) continue;
    const name = line.slice(0, tab).trim();
    if (!name || /\s/.test(name)) continue;
    devices.push({ name, description: line.slice(tab + 1).trim() });
  }
  return devices;
}

export function hasCudaDevice(devices: readonly SdCliDevice[]): boolean {
  return devices.some((device) => /^cuda/i.test(device.name));
}

/** Never rejects: an exe that does not run gives an empty list and the reason. */
export function listSdCliDevices(exePath: string): Promise<SdCliDeviceListing> {
  return new Promise((resolve) => {
    execFile(
      exePath,
      ['--list-devices'],
      { timeout: LIST_TIMEOUT_MS, windowsHide: true, cwd: path.dirname(exePath) },
      (err, stdout) => {
        resolve({ devices: parseSdCliDevices(String(stdout ?? '')), error: err ? err.message : null });
      },
    );
  });
}
