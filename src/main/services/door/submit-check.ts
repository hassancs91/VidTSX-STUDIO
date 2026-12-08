// Checks a render submit from outside before anything is read or stored
// (T29/T30): types, sizes and allowed values. A bad field gets a message that
// names it. The TSX comes as a file path on this machine or as source text.

import type { RenderCodec } from '../../../shared/ipc/types';
import { isLocalDrivePath } from './local-path';

export const DOOR_CODECS: readonly RenderCodec[] = ['h264', 'h265', 'vp8', 'vp9', 'gif', 'prores', 'webp'];
const REQUEST_ID = /^[A-Za-z0-9._:-]{1,128}$/;
const MAX_PATH = 1024;
const MAX_SOURCE_BYTES = 1024 * 1024;

export interface DoorSubmit {
  filePath?: string;
  source?: string;
  /** A name for the stored source file (T30); only its letters are used. */
  sourceName?: string;
  compositionId?: string;
  props?: Record<string, unknown>;
  codec: RenderCodec;
  outputPath?: string;
  crf?: number;
  scale?: number;
  muted?: boolean;
  requestId?: string;
}

export type DoorSubmitCheck = { ok: true; value: DoorSubmit } | { ok: false; field: string; error: string };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const bad = (field: string, error: string): DoorSubmitCheck => ({ ok: false, field, error });
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= max && !v.includes('\0');

const KNOWN = new Set(['filePath', 'source', 'sourceName', 'compositionId', 'props', 'codec', 'outputPath', 'crf', 'scale', 'muted', 'requestId']);

export function checkDoorSubmit(input: unknown): DoorSubmitCheck {
  if (!isObject(input)) return bad('body', 'The body must be a JSON object.');
  const unknownField = Object.keys(input).find((k) => !KNOWN.has(k));
  if (unknownField) return bad(unknownField, `"${unknownField.slice(0, 40)}" is not a field this call takes.`);
  const r = input;
  const hasFile = r.filePath !== undefined;
  const hasSource = r.source !== undefined;
  if (hasFile === hasSource) return bad('filePath', 'Send either "filePath" (a TSX file on this computer) or "source" (the TSX itself), not both.');
  if (hasFile && !text(r.filePath, MAX_PATH)) return bad('filePath', '"filePath" must be a path to a .tsx file.');
  if (hasFile && !/\.tsx$/i.test(r.filePath as string)) return bad('filePath', '"filePath" must end in .tsx.');
  if (hasFile && !isLocalDrivePath(r.filePath as string)) {
    return bad('filePath', '"filePath" must be a full path to a file on a local drive of this computer, not a network path.');
  }
  if (hasSource && (!text(r.source, MAX_SOURCE_BYTES) || Buffer.byteLength(r.source as string, 'utf8') > MAX_SOURCE_BYTES)) {
    return bad('source', '"source" must be TSX text of at most 1 MB.');
  }
  if (r.sourceName !== undefined && !text(r.sourceName, 100)) return bad('sourceName', '"sourceName" must be a short name.');
  if (r.compositionId !== undefined && !text(r.compositionId, 256)) return bad('compositionId', '"compositionId" must be a non-empty name.');
  if (r.props !== undefined && !isObject(r.props)) return bad('props', '"props" must be an object.');
  const codec = r.codec ?? 'h264';
  if (!DOOR_CODECS.includes(codec as RenderCodec)) return bad('codec', `"codec" must be one of ${DOOR_CODECS.join(', ')}.`);
  if (r.outputPath !== undefined && !text(r.outputPath, MAX_PATH)) return bad('outputPath', '"outputPath" must be a file path.');
  if (r.crf !== undefined && !(Number.isInteger(r.crf) && (r.crf as number) >= 0 && (r.crf as number) <= 63)) return bad('crf', '"crf" must be a whole number from 0 to 63.');
  if (r.scale !== undefined && !(typeof r.scale === 'number' && r.scale >= 0.1 && r.scale <= 16)) return bad('scale', '"scale" must be from 0.1 to 16.');
  if (r.muted !== undefined && typeof r.muted !== 'boolean') return bad('muted', '"muted" must be true or false.');
  if (r.requestId !== undefined && !(typeof r.requestId === 'string' && REQUEST_ID.test(r.requestId))) {
    return bad('requestId', '"requestId" must be 1 to 128 letters, digits or . _ : -');
  }
  return { ok: true, value: { ...(r as unknown as DoorSubmit), codec: codec as RenderCodec } };
}
