/**
 * CUDA version from the header of plain `nvidia-smi` output.
 *
 * The label changed with driver 616: older drivers print
 *   `NVIDIA-SMI 581.15  Driver Version: 581.15  CUDA Version: 13.0`
 * and 616+ print
 *   `NVIDIA-SMI 616.92  KMD Version: 616.92  CUDA UMD Version: 13.4`
 * so the word between "CUDA" and "Version" is optional (bug A1). There is no
 * `--query-gpu` field for it (`cuda_version` is "not a valid field" on 581).
 * The driver / KMD version is never matched: it has no "CUDA" before it.
 */
const CUDA_VERSION_RE = /\bCUDA(?:\s+\w+)?\s+Version\s*:\s*(\d+(?:\.\d+)*)/i;

export function parseCudaVersion(output: string): string | null {
  const match = output.match(CUDA_VERSION_RE);
  return match ? match[1] : null;
}
