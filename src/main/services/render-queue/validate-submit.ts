// Checks a submit request from a window before anything is stored: types,
// sizes and allowed values. Bad input gets a plain message and is never saved.

import type { RenderCodec, RenderQueueSubmitRequest } from '../../../shared/ipc/types';
import { isExportEngineId } from '../../../shared/studio/export-engines';
import { isExportSource } from '../../../shared/studio/export-source';

const CODECS: readonly RenderCodec[] = ['h264', 'h265', 'vp8', 'vp9', 'gif', 'prores', 'webp'];
const GPU_BACKENDS: readonly string[] = ['auto', 'swangle', 'swiftshader', 'angle', 'angle-egl', 'egl', 'vulkan'];
const HW_ACCEL: readonly string[] = ['disable', 'if-possible', 'required'];
// A window names its own screen (or the agent); 'flow' and 'outside' come from main only.
const WINDOW_SOURCES: readonly string[] = ['app', 'tsx-creator', 'studio', 'agent'];
const MAX_PATH = 4096;
const MAX_PROPS_BYTES = 2 * 1024 * 1024;
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

export type SubmitCheck = { ok: true; value: RenderQueueSubmitRequest } | { ok: false; error: string };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown, max: number, allowEmpty = false): v is string =>
  typeof v === 'string' && v.length <= max && (allowEmpty || v.trim().length > 0);
const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
const isNum = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const optional = (v: unknown, check: (x: unknown) => boolean): boolean => v === undefined || check(v);

function propsSize(props: Record<string, unknown>): number | null {
  try {
    return Buffer.byteLength(JSON.stringify(props), 'utf8');
  } catch {
    return null;
  }
}

/** Every rule, in order; the first one that fails names the problem. */
const RULES: Array<[string, (r: Record<string, unknown>) => boolean]> = [
  ['The job id is not valid.', (r) => optional(r.id, (v) => typeof v === 'string' && ID_PATTERN.test(v))],
  ['The composition file path is not valid.', (r) => isStr(r.filePath, MAX_PATH, true)],
  ['The file name is not valid.', (r) => isStr(r.fileName, 512)],
  ['The composition id is not valid.', (r) => isStr(r.compositionId, 256)],
  ['Pick a supported format.', (r) => CODECS.includes(r.codec as RenderCodec)],
  ['The width must be a whole number from 1 to 16384.', (r) => isInt(r.width, 1, 16384)],
  ['The height must be a whole number from 1 to 16384.', (r) => isInt(r.height, 1, 16384)],
  ['The frame rate must be from 1 to 240.', (r) => isNum(r.fps, 1, 240)],
  ['The output path is not valid.', (r) => optional(r.outputPath, (v) => isStr(v, MAX_PATH))],
  ['The bundle address is not valid.', (r) => optional(r.bundleUrl, (v) => isStr(v, MAX_PATH))],
  ['The quality (CRF) must be from 0 to 63.', (r) => optional(r.crf, (v) => isInt(v, 0, 63))],
  ['The scale must be from 0.1 to 16.', (r) => optional(r.scale, (v) => isNum(v, 0.1, 16))],
  ['Every-nth-frame must be from 1 to 100.', (r) => optional(r.everyNthFrame, (v) => isInt(v, 1, 100))],
  ['The GIF loop count is not valid.', (r) => r.numberOfGifLoops == null || isInt(r.numberOfGifLoops, 0, 1000)],
  ['Muted must be true or false.', (r) => optional(r.muted, (v) => typeof v === 'boolean')],
  ['Transparent must be true or false.', (r) => optional(r.transparent, (v) => typeof v === 'boolean')],
  ['The CPU setting is not valid.', (r) => r.cpuUsage == null || isStr(r.cpuUsage, 32)],
  ['The GPU backend is not valid.', (r) => optional(r.gpuBackend, (v) => GPU_BACKENDS.includes(v as string))],
  ['The hardware acceleration setting is not valid.', (r) => optional(r.hardwareAcceleration, (v) => HW_ACCEL.includes(v as string))],
  ['The export engine is not valid.', (r) => optional(r.exportEngine, isExportEngineId)],
  ['The verify engine is not valid.', (r) => optional(r.verifyAgainstEngine, isExportEngineId)],
  ['The export source is not valid.', (r) => optional(r.exportSource, isExportSource)],
  ['The job kind must be render or still.', (r) => optional(r.kind, (v) => v === 'render' || v === 'still')],
  ['The still frame must be a whole number from 0.', (r) => optional(r.stillFrame, (v) => isInt(v, 0, 10_000_000))],
  ['The job source is not valid.', (r) => optional(r.source, (v) => WINDOW_SOURCES.includes(v as string))],
  ['The composition settings must be an object.', (r) => optional(r.inputProps, isObject)],
  [
    'The composition settings are too large (over 2 MB).',
    (r) => !isObject(r.inputProps) || (propsSize(r.inputProps) ?? Infinity) <= MAX_PROPS_BYTES,
  ],
];

export function validateSubmit(input: unknown): SubmitCheck {
  if (!isObject(input)) return { ok: false, error: 'The render request is missing.' };
  for (const [error, rule] of RULES) {
    if (!rule(input)) return { ok: false, error };
  }
  return { ok: true, value: input as unknown as RenderQueueSubmitRequest };
}
