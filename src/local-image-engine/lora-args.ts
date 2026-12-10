/**
 * LoRA arguments for sd-cli, shared by the image runner and the video runner.
 *
 * The pinned engine (master-1106-532d2c1) has no `--lora-multiplier`. It reads LoRA files from ONE
 * folder (`--lora-model-dir <dir>`, "lora model directory") and takes each LoRA and its strength
 * from the prompt: `<lora:name:0.8>`, where `name` is the file name in that folder without its
 * extension. `--lora-apply-mode` is not sent: the engine default `auto` applies a LoRA at run time
 * when the model weights are quantized, which is what the GGUF files of the catalogue need.
 */
import path from 'path';
import type { LoraUse, ResolvedLoras } from './types';

/** The LoRA fields of a generation request: one weights file, chosen for this run. */
export interface LoraRequest {
  loraPath?: string;
  /** Strength of `loraPath` (default 1.0). */
  loraMultiplier?: number;
}

export interface LoraPlan {
  /** The value of `--lora-model-dir`. */
  dir: string;
  uses: LoraUse[];
}

const DEFAULT_STRENGTH = 1;

/** Characters that end or split a `<lora:name:strength>` tag. */
const TAG_BREAKING = /[<>:]/;

/** `…/loras/wan-4step.safetensors` → `wan-4step`, the name the prompt tag uses. */
export function loraNameOf(filePath: string): string {
  return path.parse(filePath).name;
}

/** `0.8` → `0.8`, `1` → `1.0` (the spelling of the engine's examples); not a finite number → `1.0`. */
function strengthText(strength: number | undefined): string {
  const value = typeof strength === 'number' && Number.isFinite(strength) ? strength : DEFAULT_STRENGTH;
  return Number.isInteger(value) ? value.toFixed(1) : String(value);
}

export function loraTag(use: LoraUse): string {
  return `<lora:${use.name}:${strengthText(use.strength)}>`;
}

/** Appends one tag per LoRA to the prompt. No LoRA → the prompt as it was. */
export function withLoraTags(prompt: string, uses: readonly LoraUse[]): string {
  if (uses.length === 0) return prompt;
  const tags = uses.map(loraTag).join('');
  return prompt.trim() ? `${prompt} ${tags}` : tags;
}

function sameFolder(a: string, b: string): boolean {
  const left = path.resolve(a);
  const right = path.resolve(b);
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
}

/**
 * The LoRAs of one run: the model's own (its `lora` companions, e.g. a few-step LoRA) plus the
 * file a request names. Null when no LoRA is in play, so the runner sends no LoRA flag.
 *
 * Throws when the request's file is outside the model's LoRA folder (the engine reads one folder)
 * and when a name cannot be written into a prompt tag.
 */
export function planLoras(modelLoras: ResolvedLoras | undefined, request: LoraRequest = {}): LoraPlan | null {
  const uses: LoraUse[] = (modelLoras?.uses ?? []).map((use) => ({ ...use }));
  let dir: string | null = modelLoras && uses.length > 0 ? modelLoras.dir : null;

  if (request.loraPath) {
    const requestDir = path.dirname(request.loraPath);
    if (dir !== null && !sameFolder(dir, requestDir)) {
      throw new Error(
        `The engine reads LoRA files from one folder. "${path.basename(request.loraPath)}" must be in ${dir}.`,
      );
    }
    dir = dir ?? requestDir;
    const name = loraNameOf(request.loraPath);
    const own = uses.find((use) => use.name === name);
    if (!own) {
      uses.push({ name, strength: request.loraMultiplier ?? DEFAULT_STRENGTH });
    } else if (request.loraMultiplier !== undefined) {
      own.strength = request.loraMultiplier;
    }
  }

  if (dir === null) return null;
  for (const use of uses) {
    if (!use.name || TAG_BREAKING.test(use.name)) {
      throw new Error(
        `The LoRA name "${use.name}" cannot be written into a prompt tag (no "<", ">" or ":"). Rename the file.`,
      );
    }
  }
  return { dir, uses };
}
