/**
 * Pure classifier for sd-cli (stable-diffusion.cpp) runtime failures.
 * Maps raw exit codes + stderr/stdout output to short, actionable messages
 * while the raw tail travels separately for debugging. Electron-free — unit
 * tested directly (like the model-library core).
 */

export type SdCliFailureCode =
  | 'corrupt-model'
  | 'out-of-memory'
  | 'unsupported-model'
  | 'missing-dll'
  | 'cancelled'
  | 'prompt-too-long'
  | 'spawn-failed'
  | 'unknown';

export interface SdCliFailure {
  code: SdCliFailureCode;
  message: string;
  hint?: string;
}

/** Typed error thrown by the runner so the engine can forward code + raw output. */
export class SdCliError extends Error {
  readonly code: SdCliFailureCode;
  /** Raw sd-cli output tail, for the expandable "Details" in the UI. */
  readonly details: string;

  constructor(failure: SdCliFailure, details: string) {
    super(failure.hint ? `${failure.message} ${failure.hint}` : failure.message);
    this.name = 'SdCliError';
    this.code = failure.code;
    this.details = details;
  }
}

// Windows NTSTATUS values surfaced as process exit codes when the exe itself
// can't start because a DLL is missing/mismatched. Node reports them either
// as unsigned (3221225781) or signed (-1073741515) depending on the path.
const DLL_EXIT_CODES = new Set([
  0xc0000135, -1073741515, // STATUS_DLL_NOT_FOUND
  0xc0000139, -1073741511, // STATUS_ENTRYPOINT_NOT_FOUND (mismatched DLL set)
  0xc0000142, -1073741502, // STATUS_DLL_INIT_FAILED
]);

// Spawn-level failures (binary missing/unreadable) — the runner feeds the
// spawn error message through the classifier with a null exit code.
const MISSING_DLL_PATTERNS = [
  /sd-cli process error/i,
  /\bENOENT\b/,
  /\bEACCES\b/,
  /\.dll[^\n]*(not found|missing|could not be located)/i,
  /(not found|missing|could not be located)[^\n]*\.dll/i,
];

const OUT_OF_MEMORY_PATTERNS = [
  /out of memory/i,
  /failed to allocate/i,
  /ggml[^\n]*alloc[^\n]*failed/i,
  /erroroutofdevicememory/i, // Vulkan vk::Device::allocateMemory
  /erroroutofhostmemory/i,
  /vk_error_out_of_(device|host)_memory/i,
];

const UNSUPPORTED_PATTERNS = [
  /unknown architecture/i,
  /unsupported/i,
];

const CORRUPT_PATTERNS = [
  /read tensor data failed/i,
  /load tensors from model loader failed/i,
  /failed to load model/i,
  /init model loader from file failed/i,
  // The pinned sd-cli (master-1106-532d2c1) on a truncated model / tokenizer (review T05).
  /extends beyond its model file/i,
  /get sd version from file failed/i,
  /failed to load tokenizer/i,
];

/** Which file sd-cli says it could not load, in the words a user reads. */
const BROKEN_FILE_PATTERNS: { pattern: RegExp; role: string }[] = [
  { pattern: /failed to load tokenizer '([^']+)'/i, role: 'tokenizer' },
  { pattern: /loading (?:diffusion )?model from '([^']+)' failed/i, role: 'model' },
  { pattern: /loading (?:vae|taesd) from '([^']+)' failed/i, role: 'VAE' },
  { pattern: /loading (?:llm|clip_l|clip_g|t5xxl|text encoder)[^']* from '([^']+)' failed/i, role: 'text encoder' },
];

function brokenFileIn(output: string): { role: string; fileName: string } | null {
  for (const { pattern, role } of BROKEN_FILE_PATTERNS) {
    const match = pattern.exec(output);
    if (match) return { role, fileName: match[1].split(/[\\/]/).pop() ?? match[1] };
  }
  return null;
}

/** The longest sd-cli output tail written to the log with a failure. */
export const SD_CLI_LOG_TAIL_CHARS = 4000;

/** Log fields for a failed generation: the classified code and sd-cli's output tail. */
export function sdCliFailureLogFields(err: unknown): { code?: string; outputTail?: string } {
  if (!(err instanceof SdCliError)) return {};
  const tail = err.details.length > SD_CLI_LOG_TAIL_CHARS ? err.details.slice(-SD_CLI_LOG_TAIL_CHARS) : err.details;
  return { code: err.code, outputTail: tail };
}

function matchesAny(output: string, patterns: RegExp[]): boolean {
  return patterns.some((p) => p.test(output));
}

/**
 * Classify an sd-cli failure from its exit code and combined stdout/stderr.
 * Output-based signatures win over exit-code heuristics; a null exit code
 * with no recognizable output means the process was killed (cancel).
 */
export function classifySdCliFailure(
  exitCode: number | null,
  output: string,
): SdCliFailure {
  if (matchesAny(output, MISSING_DLL_PATTERNS)) {
    return {
      code: 'missing-dll',
      message: "sd-cli couldn't start — its binary or DLLs are missing or mismatched.",
      hint: 'Use "Set up" on the AI page\'s Image tab to reinstall the engine. If it keeps failing, install the Visual C++ Redistributable 2015-2022 from https://aka.ms/vs/17/release/vc_redist.x64.exe and try again.',
    };
  }

  if (matchesAny(output, OUT_OF_MEMORY_PATTERNS)) {
    return {
      code: 'out-of-memory',
      message: 'Ran out of GPU memory. Enable CPU offload or choose a smaller model.',
      hint: 'Lowering the resolution or moving CLIP/VAE to CPU also helps.',
    };
  }

  if (matchesAny(output, UNSUPPORTED_PATTERNS)) {
    return {
      code: 'unsupported-model',
      message: "sd-cli doesn't recognize this model's architecture. This model needs a newer sd-cli build.",
    };
  }

  if (matchesAny(output, CORRUPT_PATTERNS)) {
    const broken = brokenFileIn(output);
    if (broken) {
      return {
        code: 'corrupt-model',
        message: `The ${broken.role} file "${broken.fileName}" looks incomplete or corrupt.`,
        hint: "Download it again from the AI page's Image tab (Rescan first if the row still says Ready).",
      };
    }
    return {
      code: 'corrupt-model',
      message: 'This model file looks incomplete or corrupt. Delete it and re-download.',
    };
  }

  if (exitCode !== null && DLL_EXIT_CODES.has(exitCode)) {
    return {
      code: 'missing-dll',
      message: "sd-cli couldn't start — its binary or DLLs are missing or mismatched.",
      hint: 'Use "Set up" on the AI page\'s Image tab to reinstall the engine. If it keeps failing, install the Visual C++ Redistributable 2015-2022 from https://aka.ms/vs/17/release/vc_redist.x64.exe and try again.',
    };
  }

  if (exitCode === null) {
    return {
      code: 'cancelled',
      message: 'Generation was cancelled.',
    };
  }

  return {
    code: 'unknown',
    message: `Image generation failed (sd-cli exit code ${exitCode}).`,
    hint: 'See details for the sd-cli output.',
  };
}

/**
 * Classify an error `spawn` threw synchronously (before any process existed),
 * e.g. ENAMETOOLONG when the prompt pushes the command line past Windows'
 * 32,767-character limit. Returns a plain message; the raw text goes to the log.
 */
export function classifySpawnThrow(err: unknown): SdCliFailure {
  const code = typeof err === 'object' && err !== null && 'code' in err
    ? String((err as { code: unknown }).code)
    : '';
  const message = err instanceof Error ? err.message : String(err);
  if (code === 'ENAMETOOLONG' || /ENAMETOOLONG/.test(message)) {
    return {
      code: 'prompt-too-long',
      message: 'The prompt is too long for the local image engine. Shorten the prompt (or negative prompt) and try again.',
    };
  }
  if (code === 'ENOENT' || code === 'EACCES') {
    return classifySdCliFailure(null, `sd-cli process error: ${code}`);
  }
  return {
    code: 'spawn-failed',
    message: "The local image engine couldn't start.",
    hint: "Try again. If it keeps failing, use 'Set up' on the AI page's Image tab to reinstall the engine.",
  };
}
