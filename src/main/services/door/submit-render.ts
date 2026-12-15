// A render submit from outside, start to finish (T29): check the body, read the
// TSX file and its composition, check the output path, make the folder, and
// queue the job as "outside" with the caller's name. Slow work (bundling,
// rendering) runs later in the queue; this returns at once.

import fs from 'fs/promises';
import path from 'path';
import type { RenderQueueJob, RenderQueueSubmitRequest } from '../../../shared/ipc/types';
import { checkDoorSubmit, type DoorSubmit } from './submit-check';
import { compositionIn, readCompositionFile, type CompositionCheck } from './composition-file';
import { checkOutputPath } from './output-path';
import { claimOutputPath, OUTPUT_TAKEN } from './output-claim';
import type { DoorQueue } from './door-queue';

export interface SubmitDeps {
  queue: DoorQueue;
  /** <output folder>/outside, and the step 6 allowed folders. */
  folders: () => Promise<{ outside: string; allowed: string[] }>;
  /** Checks inline TSX source and stores it as a file (T30); absent = source refused.
   *  A compile error refuses the submit (400) with the compiler's first error. */
  storeSource?: (submit: DoorSubmit) => Promise<{ ok: true; filePath: string; text: string } | { ok: false; field: string; error: string; status?: number }>;
}

export type SubmitOutcome =
  | { ok: true; job: RenderQueueJob; place: number | null }
  | { ok: false; status: number; field: string; error: string };

const fail = (field: string, error: string, status = 400): SubmitOutcome => ({ ok: false, status, field, error });

export async function submitOutsideRender(body: unknown, callerName: string, deps: SubmitDeps): Promise<SubmitOutcome> {
  const checked = checkDoorSubmit(body);
  if (!checked.ok) return fail(checked.field, checked.error);
  const submit = checked.value;

  const folders = await deps.folders();
  const output = await checkOutputPath(submit.outputPath, submit.codec, folders);
  if (!output.ok) return fail('outputPath', output.error);
  // A named path is held from here until its job is queued (T124).
  const release = output.path ? await claimOutputPath(output.path, deps.queue) : () => {};
  if (!release) return fail('outputPath', OUTPUT_TAKEN, 409);
  try {
    return await queueChecked(submit, output.path, folders, callerName, deps);
  } finally {
    release();
  }
}

async function queueChecked(
  submit: DoorSubmit,
  outputPath: string | undefined,
  folders: { outside: string; allowed: string[] },
  callerName: string,
  deps: SubmitDeps,
): Promise<SubmitOutcome> {

  let filePath: string;
  let composition: CompositionCheck;
  if (submit.source !== undefined) {
    if (!deps.storeSource) return fail('source', '"source" is not accepted yet.');
    // The composition is checked before anything is stored.
    composition = await compositionIn(submit.source, submit.compositionId);
    if (!composition.ok) return fail(composition.field, composition.error);
    const stored = await deps.storeSource(submit);
    if (!stored.ok) return fail(stored.field, stored.error, stored.status);
    filePath = stored.filePath;
  } else {
    filePath = path.resolve(submit.filePath as string);
    composition = await readCompositionFile(filePath, submit.compositionId);
  }
  if (!composition.ok) return fail(composition.field, composition.error);

  await fs.mkdir(outputPath ? path.dirname(outputPath) : folders.outside, { recursive: true });
  const req: RenderQueueSubmitRequest = {
    filePath,
    fileName: path.basename(filePath),
    compositionId: composition.config.id,
    codec: submit.codec,
    width: composition.config.width,
    height: composition.config.height,
    fps: composition.config.fps,
    source: 'outside',
    ...(outputPath ? { outputPath } : {}),
    ...(submit.props ? { inputProps: submit.props } : {}),
    ...(submit.crf !== undefined ? { crf: submit.crf } : {}),
    ...(submit.scale !== undefined ? { scale: submit.scale } : {}),
    ...(submit.muted !== undefined ? { muted: submit.muted } : {}),
  };
  const job = await deps.queue.submit(req, { callerName, defaultFolder: folders.outside });
  // Read back: an idle queue may have started it already.
  return { ok: true, job: deps.queue.get(job.id) ?? job, place: deps.queue.waitingPlace(job.id) };
}
