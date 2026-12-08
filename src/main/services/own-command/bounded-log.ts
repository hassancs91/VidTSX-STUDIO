// A command's log file with a size limit (T130): output is written until the
// limit, then one closing note, and nothing more. The command keeps running
// and its output is still read (the caller keeps draining the pipes), so a
// command that prints without end cannot fill the disk through its log.

import type { Writable } from 'stream';

/** The largest log file kept for one command job (50 MB). */
export const MAX_LOG_BYTES = 50 * 1024 * 1024;

export interface BoundedLog {
  write(chunk: Buffer | string): void;
  /** True once the limit was reached and later output is no longer written. */
  readonly cut: boolean;
}

export function boundedLog(log: Writable, maxBytes = MAX_LOG_BYTES): BoundedLog {
  let written = 0;
  let cut = false;
  return {
    get cut() {
      return cut;
    },
    write(chunk) {
      if (cut) return;
      const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk;
      const room = maxBytes - written;
      if (buf.length <= room) {
        written += buf.length;
        log.write(buf);
        return;
      }
      if (room > 0) log.write(buf.subarray(0, room));
      written = maxBytes;
      cut = true;
      log.write(`\n# the log stops here: the command printed more than ${Math.round(maxBytes / (1024 * 1024))} MB; the rest of its output was not kept\n`);
    },
  };
}
