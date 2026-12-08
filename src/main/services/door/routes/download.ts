// GET /v1/renders/:id/file (T33): the output file of a finished job, looked
// up by job id only - nothing in the request is used as a path. The file is
// streamed with its type and size, and Range requests let a cut-off download
// carry on. Not finished: 409. Unknown id: 404. File gone from disk: 410.

import fs from 'fs/promises';
import path from 'path';
import type { DoorRoute } from '../door-app';
import { sendError } from '../door-guard';
import type { DoorQueue } from '../door-queue';
import { jobOr404 } from './renders';

const CONTENT_TYPES: Record<string, string> = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mkv': 'video/x-matroska',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

/** The file's type by its extension (octet-stream for anything else). */
export function contentTypeOf(file: string): string {
  return CONTENT_TYPES[path.extname(file).toLowerCase()] ?? 'application/octet-stream';
}

/** A download name for the header: letters, digits and . _ - only. */
export function downloadName(file: string): string {
  return path.basename(file).replace(/[^A-Za-z0-9._-]+/g, '_').slice(0, 120) || 'render';
}

export function downloadRoute(deps: { queue: () => Promise<DoorQueue> }): DoorRoute {
  return (v1) => {
    v1.get('/renders/:id/file', async (req, res, next) => {
      try {
        const job = jobOr404(await deps.queue(), req, res);
        if (!job) return;
        if (job.status !== 'done') {
          sendError(res, 409, `This job has not finished (it is ${job.status}), so there is no file to download yet.`);
          return;
        }
        const file = job.outputPath;
        let size = -1;
        try {
          const stat = await fs.stat(file);
          if (stat.isFile()) size = stat.size;
        } catch {
          // Treated as gone below.
        }
        if (size < 0) {
          sendError(res, 410, 'The rendered file is no longer on this computer (it was moved or deleted).');
          return;
        }
        res.setHeader('Content-Type', contentTypeOf(file));
        res.setHeader('Content-Disposition', `attachment; filename="${downloadName(file)}"`);
        res.sendFile(file, { acceptRanges: true, cacheControl: false, lastModified: true, dotfiles: 'allow', headers: { 'Content-Type': contentTypeOf(file) } }, (err) => {
          if (err && !res.headersSent) sendError(res, 410, 'The rendered file could not be read.');
        });
      } catch (err) {
        next(err);
      }
    });
  };
}
