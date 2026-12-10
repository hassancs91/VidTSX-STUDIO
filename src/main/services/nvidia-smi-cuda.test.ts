import { describe, expect, it } from 'vitest';
import { parseCudaVersion } from './nvidia-smi-cuda';

// Header lines of plain `nvidia-smi` output, copied verbatim.

/** Driver 616.92 (Vagon T4 / A10G, GPU e2e test 2026-11-10/11, bug A1). */
const HEADER_616 = [
  'Tue Nov 10 08:31:02 2026',
  '+-----------------------------------------------------------------------------------------+',
  '| NVIDIA-SMI 616.92  KMD Version: 616.92  CUDA UMD Version: 13.4                          |',
  '+-----------------------------------------+------------------------+----------------------+',
].join('\r\n');

/** Older drivers (bug A1's "expected" format). */
const HEADER_OLD = [
  '+-----------------------------------------------------------------------------------------+',
  '| NVIDIA-SMI 560.94                 Driver Version: 560.94         CUDA Version: 12.6     |',
  '+-----------------------------------------+------------------------+----------------------+',
].join('\n');

/** This dev PC (RTX A3000 Laptop, driver 581.15), captured 2026-11-12. */
const HEADER_581 = [
  'Thu Nov 12 01:36:33 2026       ',
  '+-----------------------------------------------------------------------------------------+',
  '| NVIDIA-SMI 581.15                 Driver Version: 581.15         CUDA Version: 13.0     |',
  '+-----------------------------------------+------------------------+----------------------+',
  '| GPU  Name                  Driver-Model | Bus-Id          Disp.A | Volatile Uncorr. ECC |',
  '|   0  NVIDIA RTX A3000 Laptop GPU  WDDM  |   00000000:01:00.0 Off |                  N/A |',
].join('\r\n');

describe('parseCudaVersion', () => {
  it('reads "CUDA UMD Version" (driver 616+, bug A1)', () => {
    expect(parseCudaVersion(HEADER_616)).toBe('13.4');
  });

  it('reads the older "CUDA Version" label', () => {
    expect(parseCudaVersion(HEADER_OLD)).toBe('12.6');
  });

  it('reads this PC\'s real driver 581.15 output', () => {
    expect(parseCudaVersion(HEADER_581)).toBe('13.0');
  });

  it('never mistakes the KMD / driver version for the CUDA version', () => {
    expect(parseCudaVersion('| NVIDIA-SMI 616.92  KMD Version: 616.92 |')).toBeNull();
    expect(parseCudaVersion('| NVIDIA-SMI 560.94  Driver Version: 560.94 |')).toBeNull();
  });

  it('returns null for empty / unrelated output', () => {
    expect(parseCudaVersion('')).toBeNull();
    expect(parseCudaVersion('NVIDIA-SMI has failed because it couldn\'t communicate with the NVIDIA driver.')).toBeNull();
    expect(parseCudaVersion('CUDA Version: N/A')).toBeNull();
  });
});
